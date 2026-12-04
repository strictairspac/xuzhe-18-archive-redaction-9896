import { useState } from 'react'
import { meta } from '../core/workspace'
import { groupNames, matchingRecords } from '../core/records'
import { emptyRecord } from '../core/validation'
import type { Item } from '../core/types'
import { fields } from '../domain/records'
import { toPageRef } from '../domain/pagination'
import { Button } from '../library'
import { useWorkspace, workspace } from '../store'
import SectionHead from '../components/SectionHead'
import RecordTable from '../components/RecordTable'
import RecordEditor from '../components/RecordEditor'

export default function Records() {
  const { items, role } = useWorkspace()
  const [query, setQuery] = useState('')
  const [group, setGroup] = useState('')
  const [edited, setEdited] = useState<Item>()
  const editable = role === 'operator'
  const visible = matchingRecords(items, query, group).sort((a, b) => {
    const pa = toPageRef(a)
    const pb = toPageRef(b)
    return pa.roll.localeCompare(pb.roll, 'zh-CN')
      || (Number.isFinite(pa.folio) ? 0 : 1) - (Number.isFinite(pb.folio) ? 0 : 1)
      || (Number.isFinite(pa.folio) && Number.isFinite(pb.folio) ? pa.folio - pb.folio : 0)
      || a.id.localeCompare(b.id)
  })

  return <main>
    <SectionHead title={meta.modules[1]} hint="纸卷分开录入，标明卷号与页次；断在两页的联络号由遮盖预演按同卷相邻页拼接。演算可直接引用这里的记录。">
      {editable && <Button primary onClick={() => setEdited(emptyRecord(fields))}>新增记录</Button>}
    </SectionHead>
    <section className="panel">
      <div className="filters">
        <label className="field"><span>搜索记录</span><input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="名称、分组、备注或字段值" /></label>
        <label className="field"><span>分组</span><select value={group} onChange={event => setGroup(event.target.value)}><option value="">全部分组</option>
          {groupNames(items).map(name => <option key={name}>{name}</option>)}</select></label>
        <small>{visible.length} / {items.length} 条</small>
      </div>
      <RecordTable items={visible} fields={fields} editable={editable} onEdit={setEdited} />
    </section>
    {edited && editable && <RecordEditor source={edited} onSave={workspace.save} onRemove={workspace.remove} onClose={() => setEdited(undefined)} />}
  </main>
}
