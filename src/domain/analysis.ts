import type { Item, Parameters, PreviewPayload, Result, SeamWarning } from '../core/types'
import type { Rule } from './masking'
import { buildRollPayload, toPageRef } from './pagination'

export function parseKeywords(raw: unknown): string[] {
  const text = String(raw ?? '').trim()
  if (!text || text === '无') return []
  return [...new Set(text.split(/[,，、]/u).map(word => word.trim()).filter(Boolean))]
}

export function buildRules(parameters: Parameters): { rules: Rule[]; keywords: string[] } {
  const keywords = parseKeywords(parameters.keywords)
  const rules: Rule[] = []
  if (parameters.contacts === '遮盖') {
    rules.push({ label: '邮箱', pattern: /[A-Z0-9._%+-]+@[A-Z0-9](?:[A-Z0-9.-]*[A-Z0-9])?\.[A-Z]{2,}/giu })
    rules.push({ label: '联络号', pattern: /(?<!\d)(?:1\d{10}|\d{3,4}[ -]\d{3,4}[ -]\d{4})(?!\d)/gu })
  }
  if (parameters.references === '遮盖') rules.push({ label: '登记码', pattern: /(?<![A-Z0-9])LM-\d{4}(?![A-Z0-9])/giu })
  return { rules, keywords }
}

function seamToFinding(warning: SeamWarning): Result['findings'][number] {
  const place = Number.isFinite(warning.fromFolio)
    ? `${warning.roll} 第 ${warning.fromFolio} 页接缝`
    : `${warning.roll} 页次解析`
  return {
    id: warning.key,
    title: `接缝核对 · ${place}`,
    detail: warning.detail,
    value: warning.kind === 'missing' ? '缺页/待核' : '重号/待核',
    tone: 'warn',
  }
}

/** 把各卷预演缓存拼成展示用 Result；演算重算与缓存复用走同一套汇总，保证画面一致。 */
export function assembleResult(entries: PreviewPayload[], parameters: Parameters, totalInputCount: number): Result {
  const seamFindings = entries.flatMap(payload => payload.seams.map(seamToFinding))
  const pageCount = entries.reduce((sum, payload) => sum + payload.pages.length, 0)
  const totalHits = entries.reduce((sum, payload) => sum + payload.pages.reduce((hits, page) => hits + page.hits, 0), 0)
  const maskedChars = entries.reduce((sum, payload) => sum + payload.maskedChars, 0)
  const matchedPages = entries.reduce((sum, payload) => sum + payload.matchedPages, 0)
  const seamCount = entries.reduce((sum, payload) => sum + payload.seams.length, 0)
  const acrossCount = entries.reduce((sum, payload) => sum + payload.across.length, 0)

  const findings = [
    ...entries.flatMap(payload => payload.pages.map(page => ({
      id: page.itemId,
      title: `${page.roll} · 第 ${Number.isFinite(page.folio) ? page.folio : '?'} 页 · ${page.title}`,
      detail: page.output,
      value: page.intervals,
      tone: page.tone,
    }))),
    ...seamFindings,
  ]

  return {
    headline: pageCount ? `遮盖 ${totalHits} 处，覆盖 ${matchedPages} 页` : '当前范围没有待复核卷段',
    summary: `区间坐标按各页原文从 1 起算闭区间；跨页拼接 ${acrossCount} 处，接缝待核对 ${seamCount} 处。复核标记与上下文后，再将遮盖后的预览交给编目。`,
    metrics: [
      { label: '本轮预览范围', value: `${pageCount} / ${totalInputCount} 页`, detail: String(parameters.scope ?? '未指定') },
      { label: '已盖码点', value: String(maskedChars), detail: '重叠区间的同一个字只计一次' },
      { label: '跨页拼接', value: String(acrossCount), detail: '同卷相邻页接缝处的半截号码' },
      { label: '接缝待核对', value: String(seamCount), detail: '缺页、重号或页次无法解析' },
      { label: '仍需通读页', value: String(pageCount - matchedPages), detail: '当前规则在这些页里未匹配' },
    ],
    findings,
    plot: {
      title: '逐页遮盖长度', unit: '码点', variant: 'bars',
      marks: entries.flatMap(payload => payload.pages.map(page => ({
        label: `${page.roll}·${Number.isFinite(page.folio) ? page.folio : '?'}`,
        value: page.masked,
        group: page.roll,
      }))),
    },
  }
}

/** 按卷汇总预演，再拼成与旧版结构兼容的 Result；跨页接缝警告作为额外发现一并交复核。 */
export function evaluate(items: Item[], parameters: Parameters): Result {
  const included = items.filter(item => parameters.scope === '全部' || item.values.publication === parameters.scope)
  const { rules, keywords } = buildRules(parameters)
  const selectedIds = included.map(item => item.id)

  const byRoll = new Map<string, Item[]>()
  for (const item of included) {
    const roll = toPageRef(item).roll
    const list = byRoll.get(roll) ?? []
    list.push(item)
    byRoll.set(roll, list)
  }

  const entries: PreviewPayload[] = []
  for (const [roll, rollItems] of byRoll) {
    entries.push(buildRollPayload(roll, rollItems.map(toPageRef), { rules, keywords, selectedIds }))
  }
  return assembleResult(entries, parameters, items.length)
}
