export type InputValue = string | number
export type Field = { key: string; label: string; type: 'number' | 'text' | 'select'; unit?: string; min?: number; max?: number; step?: number; options?: string[] }
export type Item = { id: string; name: string; group: string; values: Record<string, InputValue>; note: string }
export type Scenario = { name: string; description: string; values: Record<string, InputValue> }
export type Tone = 'good' | 'warn' | 'neutral'
export type Finding = { id: string; title: string; detail: string; value: string; tone: Tone }
export type Metric = { label: string; value: string; detail: string }
export type Mark = { label: string; value: number; limit?: number; group?: string }
export type Plot = { title: string; unit: string; marks: Mark[]; variant: 'bars' | 'line' | 'range' | 'matrix' | 'stack' }
export type Result = { headline: string; summary: string; metrics: Metric[]; findings: Finding[]; plot: Plot }
export type Parameters = Record<string, InputValue>

export type Role = 'operator' | 'reviewer' | 'reader'

/** 同卷相邻两页之间的接缝核对结论 */
export type SeamKind = 'normal' | 'missing' | 'duplicate'
export type SeamWarning = {
  key: string
  roll: string
  fromFolio: number
  toFolio: number
  kind: Exclude<SeamKind, 'normal'>
  detail: string
}

/** 一条跨页命中在某一页上的半截区间，坐标为该页原文从 1 起计的闭区间 */
export type CrossPart = { itemId: string; roll: string; folio: number; start: number; end: number; label: string; across: string }
export type SeamMatch = {
  key: string
  roll: string
  fromFolio: number
  toFolio: number
  label: string
  parts: CrossPart[]
}

/** 单页预演条目，findings 内已渲染为可直接显示的文本，结构化坐标保留给导出 */
export type PreviewEntry = {
  itemId: string
  roll: string
  folio: number
  title: string
  output: string
  intervals: string
  hits: number
  tone: Tone
  masked: number
}

export type PreviewPayload = {
  pages: PreviewEntry[]
  seams: SeamWarning[]
  across: SeamMatch[]
  matchedPages: number
  maskedChars: number
}

/** 按卷缓存的预演：键由卷号、卷版本、所选页与参数决定 */
export type PreviewCache = {
  key: string
  roll: string
  rollRevision: number
  selectedIds: string[]
  parameters: Parameters
  at: string
  payload: PreviewPayload
}

export type Snapshot = {
  id: string
  at: string
  scenario: string
  parameters: Parameters
  inputs: string[]
  result: Result
  revision: number
  cacheKey: string
  fromCache: boolean
  previews: PreviewEntry[]
  seams: SeamWarning[]
  across: SeamMatch[]
}
export type Handoff = { runId: string; at: string; note: string }
export type State = {
  items: Item[]
  runs: Snapshot[]
  handoffs: Handoff[]
  role: Role
  revision: number
  rollRevisions: Record<string, number>
  previewCache: PreviewCache[]
}
