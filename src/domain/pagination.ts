import { maskText, type Rule } from './masking'
import type { CrossPart, Item, PreviewEntry, PreviewPayload, SeamMatch, SeamWarning } from '../core/types'

/** 每条纸卷页次记录携带的版面坐标 */
export type PageRef = {
  item: Item
  id: string
  roll: string
  folio: number
  folioText: string
  text: string
}

const FOLIO_RE = /^\s*(\d+)\s*$/u

/** 读取分开录入的卷号与页次；页次从 1 起，缺失、为 0 或非法时记为 NaN，留待接缝核对。 */
export function parseRollFolio(raw: { roll?: unknown; folio?: unknown } | unknown): { roll: string; folio: number; folioText: string } {
  const source = raw as { roll?: unknown; folio?: unknown }
  const roll = String(source?.roll ?? '').trim() || '未分卷'
  const folioRaw = String(source?.folio ?? '').trim()
  const matched = folioRaw.match(FOLIO_RE)
  const parsed = matched ? Number(matched[1]) : Number.NaN
  const folio = parsed >= 1 ? parsed : Number.NaN
  return { roll, folio, folioText: folioRaw }
}

export function toPageRef(item: Item): PageRef {
  const { roll, folio, folioText } = parseRollFolio({ roll: item.values.roll, folio: item.values.folio })
  return { item, id: item.id, roll, folio, folioText, text: String(item.values.text ?? '') }
}

/** 卷号按中文序，页次数字升序；无法解析页次的排在可读页之后，再按名称、id 兜底，保证页序稳定。 */
export function orderPages(pages: PageRef[]): PageRef[] {
  return [...pages].sort((a, b) =>
    a.roll.localeCompare(b.roll, 'zh-CN') ||
    (Number.isFinite(a.folio) ? 0 : 1) - (Number.isFinite(b.folio) ? 0 : 1) ||
    (Number.isFinite(a.folio) && Number.isFinite(b.folio) ? a.folio - b.folio : 0) ||
    a.item.name.localeCompare(b.item.name, 'zh-CN') ||
    a.id.localeCompare(b.id))
}

/** 重号：同卷内页次重复（同页次出现 n 次即产生 n-1 条接缝）；缺页：可读页次之间跳号，每个缺口一条；无法解析页次单列一条。 */
export function auditSeams(roll: string, pages: PageRef[]): SeamWarning[] {
  const warnings: SeamWarning[] = []
  const readable = pages.filter(page => Number.isFinite(page.folio))
  const counts = new Map<number, number>()
  for (const page of readable) counts.set(page.folio, (counts.get(page.folio) ?? 0) + 1)
  for (const [folio, count] of counts) {
    for (let n = 1; n < count; n++) {
      warnings.push({
        key: `${roll}#dup#${folio}#${n}`,
        roll, fromFolio: folio, toFolio: folio, kind: 'duplicate',
        detail: `${roll} 第 ${folio} 页重号 ${count} 次，接缝留待人工核对，跳过该缝的跨页拼接。`,
      })
    }
  }
  const folios = [...new Set(readable.map(page => page.folio))].sort((a, b) => a - b)
  for (let i = 1; i < folios.length; i++) {
    const prev = folios[i - 1]
    const next = folios[i]
    for (let gap = prev + 1; gap < next; gap++) {
      warnings.push({
        key: `${roll}#miss#${gap}`,
        roll, fromFolio: prev, toFolio: next, kind: 'missing',
        detail: `${roll} 第 ${prev} 页后缺第 ${gap} 页（下接第 ${next} 页），接缝留待人工核对，跳过该缝的跨页拼接。`,
      })
    }
  }
  for (const page of pages.filter(row => !Number.isFinite(row.folio))) {
    warnings.push({
      key: `${roll}#bad#${page.id}`,
      roll, fromFolio: Number.NaN, toFolio: Number.NaN, kind: 'missing',
      detail: `《${page.item.name}》的卷页号“${page.folioText || '空'}”无法解析页次，相邻接缝留待人工核对。`,
    })
  }
  return warnings
}

/** 一条规则是否允许跨过两页之间的断行；含行首/行尾锚点的规则不得跨页拼接。 */
function canSpanAcross(pattern: RegExp): boolean {
  const source = pattern.source
  return !/(^|[^\\])\^|(^|[^\\])\$/.test(source)
}

const CUT = 24

/**
 * 在同卷相邻两页之间拼接候选串，找出跨过接缝的完整命中。
 * 候选只取两页各自接缝处的 CUT 个码点：跨页命中必须同时落在两页的候选里，
 * 因此即使只选了其中一页，半截号码也会被识别并按该页原文坐标遮盖。
 */
export function stitchAcross(prev: PageRef, next: PageRef, rules: Rule[], keywords: string[]): SeamMatch[] {
  const matches: SeamMatch[] = []
  const prevLetters = [...prev.text]
  const nextLetters = [...next.text]
  const prevTail = prevLetters.slice(-CUT)
  const nextHead = nextLetters.slice(0, CUT)
  if (!prevTail.length || !nextHead.length) return matches
  const prevBase = prevLetters.length - prevTail.length
  const joined = prevTail.join('') + nextHead.join('')
  const cutLen = prevTail.length

  const register = (start: number, size: number, label: string) => {
    const end = start + size
    if (start >= cutLen || end <= cutLen) return // 未跨过接缝，交给单页匹配
    const parts: CrossPart[] = []
    if (start < cutLen) {
      parts.push({ itemId: prev.id, roll: prev.roll, folio: prev.folio, start: prevBase + start + 1, end: prevBase + Math.min(end, cutLen), label, across: `${prev.roll} 第 ${prev.folio}–${next.folio} 页` })
    }
    if (end > cutLen) {
      parts.push({ itemId: next.id, roll: next.roll, folio: next.folio, start: Math.max(start - cutLen, 0) + 1, end: end - cutLen, label, across: `${prev.roll} 第 ${prev.folio}–${next.folio} 页` })
    }
    matches.push({
      key: `${prev.id}->${next.id}#${start}#${end}#${label}`,
      roll: prev.roll, fromFolio: prev.folio, toFolio: next.folio, label, parts,
    })
  }

  for (const rule of rules) {
    if (!canSpanAcross(rule.pattern)) continue
    for (const match of joined.matchAll(rule.pattern)) register(match.index ?? 0, match[0].length, rule.label)
  }
  for (const keyword of keywords) {
    let start = joined.indexOf(keyword)
    while (start >= 0) {
      register(start, keyword.length, '追加词')
      start = joined.indexOf(keyword, start + 1)
    }
  }
  return matches
}

type BuildOptions = {
  rules: Rule[]
  keywords: string[]
  selectedIds: string[]
}

/**
 * 计算单卷预演。接缝核对覆盖整卷；跨页拼接只走页次连续、无重号的相邻缝；
 * 画面只渲染所选页，半截号码作为附加区间并回各页，坐标均按该页原文从 1 起计。
 */
export function buildRollPayload(roll: string, rollPages: PageRef[], { rules, keywords, selectedIds }: BuildOptions): PreviewPayload {
  const ordered = orderPages(rollPages)
  const seams = auditSeams(roll, ordered)
  const duplicateFolios = new Set(seams.filter(warning => warning.kind === 'duplicate').map(warning => warning.fromFolio))

  const across: SeamMatch[] = []
  const extrasByPage = new Map<string, { start: number; end: number; label: string }[]>()
  for (let i = 1; i < ordered.length; i++) {
    const prev = ordered[i - 1]
    const next = ordered[i]
    const clean = Number.isFinite(prev.folio) && Number.isFinite(next.folio)
      && next.folio === prev.folio + 1
      && !duplicateFolios.has(prev.folio)
      && !duplicateFolios.has(next.folio)
    if (!clean) continue
    for (const seam of stitchAcross(prev, next, rules, keywords)) {
      across.push(seam)
      for (const part of seam.parts) {
        const list = extrasByPage.get(part.itemId) ?? []
        list.push({ start: part.start - 1, end: part.end, label: seam.label })
        extrasByPage.set(part.itemId, list)
      }
    }
  }

  const pages: PreviewEntry[] = []
  let maskedChars = 0
  let matchedPages = 0
  for (const page of ordered) {
    if (!selectedIds.includes(page.id)) continue
    const { output, spans, masked } = maskText(page.text, rules, keywords, extrasByPage.get(page.id) ?? [])
    if (spans.length) matchedPages += 1
    maskedChars += masked
    pages.push({
      itemId: page.id,
      roll: page.roll,
      folio: page.folio,
      title: page.item.name,
      output,
      intervals: spans.length ? spans.map(hit => `${hit.start + 1}–${hit.end} ${hit.labels.join('/')}`).join(' · ') : '未匹配',
      hits: spans.length,
      tone: spans.length ? 'neutral' : 'good',
      masked,
    })
  }

  return { pages, seams, across, matchedPages, maskedChars }
}
