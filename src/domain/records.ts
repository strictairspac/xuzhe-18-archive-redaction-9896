import type { Field, Item } from '../core/types'

export const fields: Field[] = [
  {key: 'text', label: '档案样本文段', type: 'text'},
  {key: 'roll', label: '卷号', type: 'text'},
  {key: 'folio', label: '页次', type: 'number', min: 1, step: 1},
  {key: 'publication', label: '预计出卷范围', type: 'select', options: ['公开候选', '馆内校读']},
]

export const seedRecords: Item[] = [
  {id: 'J01', name: '来件接洽便条', group: '募集联络卷', values: {text: '🗂 来件清点由值日编辑接洽，史料示例邮箱 receipt7@example.invalid，可发目录摘要。', roll: '甲卷', folio: 3, publication: '公开候选'}, note: '纸面上保留换行，预览时首个图形按一个位置核对。'},
  {id: 'J02', name: '联络回签栏（上半截）', group: '募集联络卷', values: {text: '回签编号 LM-5821，演示电话 000-555-', roll: '甲卷', folio: 4, publication: '公开候选'}, note: '联络号断在本页页脚，后半截续到甲卷第 5 页；即使只选本页预演也要盖住半截号码。'},
  {id: 'J03', name: '联络回签栏（下半截）', group: '募集联络卷', values: {text: '0138，晚间可交至桐梅公房传达台。', roll: '甲卷', folio: 5, publication: '公开候选'}, note: '本页只录到号码尾段，与甲卷第 4 页接缝处拼成完整联络号。'},
  {id: 'J04', name: '旧录音请转交', group: '募集联络卷', values: {text: '榆桥路入口原本用来转交录音盒，协作邮箱 field.note@example.invalid 整理版可取。', roll: '甲卷', folio: 7, publication: '公开候选'}, note: '甲卷第 6 页暂缺，第 5 页到本页的接缝留待核对，不做跨页拼接。'},
  {id: 'J05', name: '小菜棚口述摘要', group: '社区口述卷', values: {text: '雨季的木架会绑两层麻绳，旧棚号从榆桥路边开始数。', roll: '丙卷', folio: 11, publication: '公开候选'}, note: '复核口语中出现的地名。'},
  {id: 'J06', name: '小喇叭修补记录', group: '社区口述卷', values: {text: '先换花纹纸壳，再用一段白绳绕过音孔。', roll: '丙卷', folio: 12, publication: '公开候选'}, note: '这段保留给图册题注。'},
  {id: 'J07', name: '小喇叭修补附记', group: '社区口述卷', values: {text: '修补附记另纸誊录，门卡在桐梅公房器材格。', roll: '丙卷', folio: 12, publication: '公开候选'}, note: '与丙卷第 12 页重号，接缝留待核对。'},
  {id: 'J08', name: '馆内重听预约样条', group: '馆内记录', values: {text: '馆藏练习登记 LM-1205，门卡在桐梅公房器材格，测试邮箱 internal@example.invalid。', roll: '内卷', folio: 1, publication: '馆内校读'}, note: '出馆预演中排除此页。'},
]
