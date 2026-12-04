import { useState } from 'react'
import { Link } from 'react-router-dom'
import { meta } from '../core/workspace'
import { controls, scenarios } from '../domain/controls'
import { useWorkspace, workspace } from '../store'
import { Button, StatusPill } from '../library'
import FieldInput from '../components/FieldInput'
import ResultPanel from '../components/ResultPanel'
import ScenarioPicker from '../components/ScenarioPicker'
import SectionHead from '../components/SectionHead'
import SeamPanel from '../components/SeamPanel'
import { toPageRef } from '../domain/pagination'

export default function Workbench() {
  const { items, role, runs } = useWorkspace()
  const [scenarioIndex, setScenario] = useState(0)
  const [values, setValues] = useState({ ...scenarios[0].values })
  const [excluded, setExcluded] = useState<string[]>([])
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const run = runs[0]
  function choose(index: number) {
    setScenario(index)
    setValues({ ...scenarios[index].values })
    setError('')
    setNotice('')
  }
  function toggle(id: string) {
    setExcluded(excluded.includes(id) ? excluded.filter(value => value !== id) : [...excluded, id])
  }
  const ordered = [...items].sort((a, b) => {
    const pa = toPageRef(a)
    const pb = toPageRef(b)
    return pa.roll.localeCompare(pb.roll, 'zh-CN') || pa.folio - pb.folio || a.id.localeCompare(b.id)
  })
  return <main>
    <SectionHead title={meta.modules[2]} hint="选择方案与输入页，生成可以复核的结果。预演按卷缓存，补页或改页后仅相关卷失效重算。" />
    <div className="work-grid">
      <form className="panel" noValidate onSubmit={event => {
        event.preventDefault()
        setNotice('')
        const message = workspace.run(values, scenarios[scenarioIndex].name, items.filter(item => !excluded.includes(item.id)).map(item => item.id))
        if (message && !message.includes('缓存')) setError(message)
        else { setError(''); setNotice(message) }
      }}>
        <h2>演算方案</h2><ScenarioPicker active={scenarioIndex} onChoose={choose} />
        <div className="form-grid compact">
          {controls.map(field => <FieldInput key={field.key} field={field} value={values[field.key] ?? ''}
            onValue={value => setValues({ ...values, [field.key]: value })} />)}
        </div>
        <fieldset className="checklist"><legend>输入页（按卷号、页次排序）</legend>
          {ordered.map(item => {
            const ref = toPageRef(item)
            return <label key={item.id}><input type="checkbox" checked={!excluded.includes(item.id)} onChange={() => toggle(item.id)} />
              <span className="page-tag">{ref.roll} · 第 {Number.isFinite(ref.folio) ? ref.folio : '?'} 页</span>{item.name}</label>
          })}
        </fieldset>
        <div className="actions"><Button primary type="submit" disabled={role === 'reader'}>{meta.action}</Button>
          {run && <Link className="app-link" to="/handoff">转到{meta.modules[3]}</Link>}</div>
        {error && <p className="feedback" role="alert">{error}</p>}
        {notice && <p className="cache-note" role="status">{notice}</p>}
      </form>
      {run ? <div className="result-stack">
        <section className="panel run-meta">
          <StatusPill tone={run.fromCache ? 'good' : 'neutral'}>{run.fromCache ? '卷级缓存复用' : '本次重算'}</StatusPill>
          <small>工作区版本 #{run.revision} · 快照 {run.id.slice(0, 8)} · 页序与正文取自同一版</small>
        </section>
        <ResultPanel result={run.result} />
        <SeamPanel run={run} />
      </div> : <section className="panel"><h2>等待演算</h2><p>{meta.method}</p>
        <p>纸卷分开录入时标明卷号与页次；联络号断在同卷相邻两页时，即使只选一页也会盖住该页的半截号码，缺页或重号接缝留待核对。</p>
      </section>}
    </div>
  </main>
}
