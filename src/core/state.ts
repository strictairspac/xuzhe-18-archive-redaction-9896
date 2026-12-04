import { publicationCheck } from '../domain/publication'
import { fields } from '../domain/records'
import { controls } from '../domain/controls'
import { buildRules } from '../domain/analysis'
import { buildRollPayload, toPageRef } from '../domain/pagination'
import { findCache, previewKey, putCache } from './cache'
import { assertCurrentRevision, CONFLICT, nextRevision } from './concurrency'
import { freshState, onRemoteChange, readState, writeState } from './storage'
import { createSnapshot } from './snapshots'
import { validateFields } from './validation'
import type { Item, Parameters, PreviewCache, Role, State } from './types'

export function createWorkspace() {
  let current: State = readState() ?? freshState()
  const observers = new Set<() => void>()
  // 收到其他窗口的更新后置为陈旧：本窗口尚未基于新版重新读取，禁止落盘
  let stale = false

  /**
   * 乐观并发：写操作基于读取时的 baseRevision，且要求本窗口状态不落后于远端。
   * 另一窗口通过 storage 事件推进版本后，本窗口先进入陈旧态，提交被拒绝，
   * 强制重新取用同一版页序与正文后再写。
   */
  function publish(draft: Omit<State, 'revision'>, baseRevision: number) {
    if (stale) return CONFLICT
    const conflict = assertCurrentRevision(baseRevision, current.revision)
    if (conflict) return conflict
    const next: State = { ...draft, revision: nextRevision(current) }
    const error = writeState(next)
    if (error) return error
    current = next
    stale = false
    for (const refresh of observers) refresh()
    return ''
  }

  /** 受影响的卷：新增/删除/改页后，只有这些卷的预演缓存失效，其他卷照旧。 */
  function touchedRolls(previous: Item[], incoming: Item[]): string[] {
    const rolls = new Set<string>()
    for (const item of [...previous, ...incoming]) rolls.add(toPageRef(item).roll)
    return [...rolls]
  }

  /** 推进受影响卷的卷版本并丢弃这些卷的缓存；不动全局 revision（由 publish 统一推进）。 */
  function bumpRolls(state: State, rolls: string[]): Omit<State, 'revision'> {
    const rollRevisions = { ...state.rollRevisions }
    for (const roll of rolls) rollRevisions[roll] = (rollRevisions[roll] ?? 0) + 1
    const kept = state.previewCache.filter(entry => !rolls.includes(entry.roll))
    return { ...state, rollRevisions, previewCache: kept }
  }

  onRemoteChange(remote => {
    current = remote
    stale = true
    for (const refresh of observers) refresh()
  })

  return {
    state: () => current,
    isStale: () => stale,
    /** 用户确认取用最新版后解除陈旧态；页序与正文以 current 为准。 */
    resync() {
      if (!stale) return ''
      stale = false
      for (const refresh of observers) refresh()
      return ''
    },
    subscribe(refresh: () => void) {
      observers.add(refresh)
      return () => { observers.delete(refresh) }
    },
    role(role: Role) {
      const baseRevision = current.revision
      return publish({ ...current, role }, baseRevision)
    },
    save(source: Item) {
      if (current.role !== 'operator') return '当前身份仅可查看原始记录。'
      const item = { ...source, name: source.name.trim(), group: source.group.trim(), values: { ...source.values } }
      if (!item.name || !item.group) return '请填写记录名称和分组。'
      const error = validateFields(fields, item.values)
      if (error) return error
      const baseRevision = current.revision
      const previous = item.id ? current.items.filter(existing => existing.id === item.id) : []
      const rolls = touchedRolls(previous, [item])
      if (!item.id) {
        const withItem = { ...current, items: [...current.items, { ...item, id: crypto.randomUUID() }] }
        return publish(bumpRolls(withItem, rolls), baseRevision)
      }
      const withItem = { ...current, items: current.items.map(existing => existing.id === item.id ? item : existing) }
      return publish(bumpRolls(withItem, rolls), baseRevision)
    },
    remove(id: string) {
      if (current.role !== 'operator') return '当前身份仅可查看原始记录。'
      const baseRevision = current.revision
      const previous = current.items.filter(item => item.id === id)
      const rolls = touchedRolls(previous, [])
      const removed = { ...current, items: current.items.filter(item => item.id !== id) }
      return publish(bumpRolls(removed, rolls), baseRevision)
    },
    run(parameters: Parameters, scenario: string, selected: string[]) {
      if (current.role === 'reader') return '访客仅可查看已有结论。'
      const items = current.items.filter(item => selected.includes(item.id))
      if (!items.length) return '请至少选择一条记录。'
      const error = validateFields(controls, parameters)
      if (error) return error
      const baseRevision = current.revision
      const { rules, keywords } = buildRules(parameters)
      const selectedIds = items.map(item => item.id)

      // 按卷分组：同卷相邻页一起参与接缝核对与跨页拼接，缓存也按卷独立。
      const rollOf = new Map(items.map(item => [item.id, toPageRef(item).roll]))
      const rolls = [...new Set(rollOf.values())]
      let previewCache = current.previewCache
      const caches: PreviewCache[] = []
      let recomputed = 0
      for (const roll of rolls) {
        const rollItems = items.filter(item => rollOf.get(item.id) === roll)
        const rollRevision = current.rollRevisions[roll] ?? 0
        const key = previewKey(roll, rollRevision, selectedIds.filter(id => rollOf.get(id) === roll), parameters)
        const hit = findCache(previewCache, key)
        if (hit) {
          caches.push(hit)
          continue
        }
        const payload = buildRollPayload(roll, rollItems.map(toPageRef), { rules, keywords, selectedIds })
        const entry: PreviewCache = { key, roll, rollRevision, selectedIds: rollItems.map(item => item.id), parameters: { ...parameters }, at: new Date().toISOString(), payload }
        previewCache = putCache(previewCache, entry)
        caches.push(entry)
        recomputed += 1
      }

      try {
        const reusedAny = caches.length > recomputed
        const run = createSnapshot(items, parameters, scenario, baseRevision + 1, caches, reusedAny)
        const draft: Omit<State, 'revision'> = { ...current, runs: [run, ...current.runs], previewCache }
        const message = publish(draft, baseRevision)
        if (message) return message
        if (recomputed === 0) return '命中卷级缓存，本次预演未重算。'
        if (recomputed < caches.length) return `部分卷复用缓存，${recomputed} 个卷已重算。`
        return ''
      } catch {
        return '演算未完成，请检查当前输入和参数。'
      }
    },
    sign(runId: string, note: string) {
      if (current.role !== 'reviewer') return '请切换到复核员后签发。'
      if (!note.trim()) return '请填写交接说明。'
      const run = current.runs.find(row => row.id === runId)
      if (!run) return '这份演算记录已经不存在。'
      const blocked = publicationCheck(run)
      if (blocked) return blocked
      if (current.handoffs.some(handoff => handoff.runId === runId)) return '这份记录已签发。'
      const baseRevision = current.revision
      const handoffs = [{ runId, at: new Date().toISOString(), note: note.trim() }, ...current.handoffs]
      return publish({ ...current, handoffs }, baseRevision)
    },
  }
}

export const workspace = createWorkspace()
