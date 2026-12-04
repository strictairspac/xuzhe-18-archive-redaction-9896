import { meta } from './workspace'
import type { InputValue, State } from './types'
import { seedRecords } from '../domain/records'

const key = meta.slug + ':workspace:v2'
const legacyKey = meta.slug + ':workspace:v1'
export const STORAGE_REVISION = 2

function normalizeFolio(value: InputValue | undefined): number {
  const num = Number(value)
  return Number.isFinite(num) && num >= 1 ? Math.trunc(num) : 0
}

/** v1 记录把卷号、页次合写在 volume 字段；迁移时拆成独立的 roll 与 folio，无法解析的页次置 0 留待核对。 */
function migrateV1(raw: unknown): State | undefined {
  const data = raw as { items?: Array<{ values?: Record<string, InputValue> }> } | null
  if (!data || !Array.isArray(data.items)) return undefined
  for (const item of data.items) {
    const values = item.values ?? {}
    if (values.roll !== undefined) continue
    const source = String(values.volume ?? '').trim()
    const matched = source.match(/(\d+)\s*$/u)
    values.folio = matched ? Number(matched[1]) : 0
    values.roll = matched ? source.slice(0, matched.index).trim() || '未分卷' : source || '未分卷'
    delete values.volume
  }
  const state = normalize({ ...data, revision: 1, rollRevisions: {}, previewCache: [] })
  return state
}

export function normalize(data: unknown): State | undefined {
  if (!data || typeof data !== 'object') return undefined
  const candidate = data as Partial<State>
  if (!Array.isArray(candidate.items) || !Array.isArray(candidate.runs) || !Array.isArray(candidate.handoffs)) return undefined
  if (!['operator', 'reviewer', 'reader'].includes(candidate.role as string)) return undefined
  const role = candidate.role as State['role']
  for (const item of candidate.items) {
    item.values = { ...item.values }
    item.values.roll = String(item.values.roll ?? '未分卷')
    item.values.folio = normalizeFolio(item.values.folio)
  }
  const rollRevisions: Record<string, number> = {}
  for (const [roll, rev] of Object.entries(candidate.rollRevisions ?? {})) {
    const n = Number(rev)
    if (Number.isFinite(n)) rollRevisions[roll] = n
  }
  return {
    items: candidate.items,
    runs: candidate.runs,
    handoffs: candidate.handoffs,
    role,
    revision: Number.isFinite(candidate.revision) ? Number(candidate.revision) : 1,
    rollRevisions,
    previewCache: Array.isArray(candidate.previewCache) ? candidate.previewCache : [],
  }
}

export function readState(): State | undefined {
  try {
    const current = normalize(JSON.parse(localStorage.getItem(key) ?? 'null'))
    if (current) return current
    const migrated = migrateV1(JSON.parse(localStorage.getItem(legacyKey) ?? 'null'))
    if (migrated) writeState(migrated)
    return migrated
  } catch {
    return undefined
  }
}

export function writeState(state: State) {
  try {
    localStorage.setItem(key, JSON.stringify(state))
    return ''
  } catch {
    return '浏览器无法保存本次更改，请释放存储空间后重试，或先导出交接凭证。'
  }
}

/** 其他窗口提交后按 storage 事件回灌同一版状态；本窗口自己的写入不会触发该事件。 */
export function onRemoteChange(apply: (state: State) => void) {
  const listener = (event: StorageEvent) => {
    if (event.key !== key) return
    try {
      const state = normalize(JSON.parse(event.newValue ?? 'null'))
      if (state) apply(state)
    } catch {
      /* 远端写入了无法解析的数据时保留本窗口状态 */
    }
  }
  window.addEventListener('storage', listener)
  return () => window.removeEventListener('storage', listener)
}

export function freshState(): State {
  return { items: structuredClone(seedRecords), runs: [], handoffs: [], role: 'operator', revision: 1, rollRevisions: {}, previewCache: [] }
}
