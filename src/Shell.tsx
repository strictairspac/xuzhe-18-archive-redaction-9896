import { useState, useSyncExternalStore } from 'react'
import { Link, NavLink } from 'react-router-dom'
import type { Role } from './core/types'
import { meta, roles, routes } from './core/workspace'
import { useWorkspace, workspace } from './store'
import { Button } from './library'
import WorkspaceRoutes from './router'

export default function Shell() {
  const { role } = useWorkspace()
  const [error, setError] = useState('')
  const stale = useSyncExternalStore(workspace.subscribe, workspace.isStale)
  return <div className="shell">
    <header className="masthead">
      <Link className="brand" to="/"><span className="brand-mark" aria-hidden="true">{meta.brand.slice(0, 1)}</span>{meta.brand}</Link>
      <nav aria-label="业务模块">
        {routes.map((path, index) => <NavLink key={path} to={path} end>{meta.modules[index]}</NavLink>)}
      </nav>
      <label className="switch-role">演示身份<select value={role} onChange={event => setError(workspace.role(event.target.value as Role))}>
        {roles.map(item => <option key={item.value} value={item.value}>{item.label}</option>)}
      </select></label>
    </header>
    {stale && <div className="stale-banner" role="alert">
      <span>另一窗口已提交改页或预演，本窗口内容不是最新版；为保证页序与正文取自同一版，写入已暂停。</span>
      <Button primary onClick={() => workspace.resync()}>取用最新版</Button>
    </div>}
    {error && <p className="feedback" role="alert">{error}</p>}
    <WorkspaceRoutes />
  </div>
}
