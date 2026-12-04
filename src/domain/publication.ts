import type { Handoff, Snapshot } from '../core/types'

export function publicationCheck(run: Snapshot) {
  const { scope, contacts, references } = run.parameters
  if (scope !== '公开候选' || contacts !== '遮盖' || references !== '遮盖') {
    return '内部校读方案只能在浏览器内复核。签发前请选择公开候选，并启用联络方式和登记码两项遮盖。'
  }
  if (!run.result.findings.length) return '请先生成包含公开候选卷段的遮盖预览。'
  return ''
}

export function publicationExport(run: Snapshot, handoff: Handoff) {
  return {
    at: run.at,
    revision: run.revision,
    handoffAt: handoff.at,
    preview: run.previews.map((page, index) => ({
      order: index + 1,
      roll: page.roll,
      folio: Number.isFinite(page.folio) ? page.folio : null,
      text: page.output,
      intervals: page.intervals,
    })),
    acrossPages: run.across.map(match => ({
      roll: match.roll,
      fromFolio: match.fromFolio,
      toFolio: match.toFolio,
      label: match.label,
      parts: match.parts.map(part => ({ folio: part.folio, start: part.start, end: part.end })),
    })),
    seamsToReview: run.seams.map(warning => ({
      roll: warning.roll,
      fromFolio: Number.isFinite(warning.fromFolio) ? warning.fromFolio : null,
      toFolio: Number.isFinite(warning.toFolio) ? warning.toFolio : null,
      kind: warning.kind,
      detail: warning.detail,
    })),
  }
}
