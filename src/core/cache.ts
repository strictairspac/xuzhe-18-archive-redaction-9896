import type { Parameters, PreviewCache } from './types'

/** 稳定序列化：对象键排序，保证同参数在不同窗口生成相同缓存键。 */
export function stableStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value)
  if (Array.isArray(value)) return '[' + value.map(stableStringify).join(',') + ']'
  const record = value as Record<string, unknown>
  return '{' + Object.keys(record).sort().map(key => JSON.stringify(key) + ':' + stableStringify(record[key])).join(',') + '}'
}

export const CACHE_PREFIX = 'preview-v2'

/** 卷级缓存键：卷号 + 卷版本 + 所选页 + 演算参数；任一项变化都会未命中并触发该卷重算。 */
export function previewKey(roll: string, rollRevision: number, selectedIds: string[], parameters: Parameters): string {
  return [
    CACHE_PREFIX,
    roll,
    'rev' + rollRevision,
    'ids' + [...selectedIds].sort().join('~'),
    stableStringify(parameters),
  ].join('|')
}

export function findCache(cache: PreviewCache[], key: string): PreviewCache | undefined {
  return cache.find(entry => entry.key === key)
}

export function putCache(cache: PreviewCache[], entry: PreviewCache): PreviewCache[] {
  return [entry, ...cache.filter(existing => existing.key !== entry.key)].slice(0, 40)
}
