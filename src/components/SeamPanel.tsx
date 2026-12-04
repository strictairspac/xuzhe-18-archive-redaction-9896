import type { Snapshot } from '../core/types'
import { StatusPill } from '../library'

function folioText(value: number) {
  return Number.isFinite(value) ? `第 ${value} 页` : '页次待核'
}

/** 同卷相邻页的接缝核对与跨页半截号码：缺页/重号警告、跨页命中逐缝列出。 */
export default function SeamPanel({ run }: { run?: Snapshot }) {
  const seams = run?.seams ?? []
  const across = run?.across ?? []
  if (!seams.length && !across.length) {
    return <section className="panel"><h2>接缝核对</h2><p>所选卷内没有跨页拼接，也没有缺页或重号接缝。</p></section>
  }
  return <section className="panel seam-panel">
    <h2>接缝核对 · 同卷相邻页</h2>
    {seams.length > 0 && <>
      <h3>留待人工核对的接缝（{seams.length}）</h3>
      <ul className="seam-list">
        {seams.map(warning => <li key={warning.key}>
          <StatusPill tone="warn">{warning.kind === 'missing' ? '缺页/待核' : '重号/待核'}</StatusPill>
          <div><strong>{warning.roll} · {folioText(warning.fromFolio)}{Number.isFinite(warning.toFolio) && warning.toFolio !== warning.fromFolio ? ` → ${folioText(warning.toFolio)}` : ''}</strong>
            <p>{warning.detail}</p></div>
        </li>)}
      </ul>
    </>}
    {across.length > 0 && <>
      <h3>跨页拼接的半截号码（{across.length}）</h3>
      <ul className="seam-list">
        {across.map(match => <li key={match.key}>
          <StatusPill tone="neutral">{match.label}</StatusPill>
          <div><strong>{match.roll} · 第 {match.fromFolio}–{match.toFolio} 页接缝</strong>
            <p>{match.parts.map(part => `第 ${part.folio} 页 ${part.start}–${part.end}`).join(' ；')} · 两半截均已按各页原文坐标遮盖</p></div>
        </li>)}
      </ul>
    </>}
  </section>
}
