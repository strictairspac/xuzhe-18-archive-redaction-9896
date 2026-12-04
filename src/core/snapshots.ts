import { assembleResult } from '../domain/analysis'
import type { Item, Parameters, PreviewCache, PreviewEntry, SeamMatch, SeamWarning, Snapshot } from './types'

export function createSnapshot(
  items: Item[],
  values: Parameters,
  scenario: string,
  revision: number,
  caches: PreviewCache[],
  reused: boolean,
): Snapshot {
  const inputs = items.map(item => item.name + ' · ' + item.id)
  const parameters = { ...values }
  const previews: PreviewEntry[] = caches.flatMap(cache => cache.payload.pages)
  const seams: SeamWarning[] = caches.flatMap(cache => cache.payload.seams)
  const across: SeamMatch[] = caches.flatMap(cache => cache.payload.across)
  return {
    id: crypto.randomUUID(),
    at: new Date().toISOString(),
    scenario, parameters, inputs,
    result: assembleResult(caches.map(cache => cache.payload), parameters, items.length),
    revision,
    cacheKey: caches.map(cache => cache.key).join('||'),
    fromCache: reused,
    previews,
    seams,
    across,
  }
}
