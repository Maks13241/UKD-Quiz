import { useNavigate } from 'react-router-dom'
import { Brain } from 'lucide-react'
import { allProgress, allQuestions, getMeta, setMeta, useQuery } from '../lib/db'
import { isValid } from '../lib/util'
import { isDifficult, isMastered } from '../lib/srs'
import { Empty, PageTitle, Spinner, Stat } from '../components/UI'
import { Link } from 'react-router-dom'

export default function Study() {
  const nav = useNavigate()
  const d = useQuery(async () => ({ qs: (await allQuestions()).filter(isValid), pr: await allProgress(), newLimit: (await getMeta<number>('newLimit')) || 10 }))
  if (!d) return <Spinner />
  if (!d.qs.length) return <Empty icon={<Brain size={24} />} title="Немає питань для повторення" text="Спершу імпортуйте або створіть тест."><Link className="btn btn-p" to="/import">Імпорт</Link></Empty>
  const prog = new Map(d.pr.map((p) => [p.qid, p])), now = Date.now()
  const due = d.qs.filter((q) => { const p = prog.get(q.id); return p && p.due <= now })
  const fresh = d.qs.filter((q) => !prog.has(q.id)).slice(0, d.newLimit)
  const list = [...due, ...fresh]
  const mastered = d.qs.filter((q) => isMastered(prog.get(q.id))).length, hard = d.qs.filter((q) => isDifficult(prog.get(q.id)))
  return (
    <div className="animate-up">
      <PageTitle title="Навчання" sub="Інтервальне повторення: що ви знаєте добре — з’являється рідше, що ні — частіше." />
      <div className="grid grid-cols-3 gap-3"><Stat label="Повторити" value={due.length} /><Stat label="Нових" value={fresh.length} /><Stat label="Опановано" value={mastered} hint={`із ${d.qs.length}`} /></div>
      <button className="btn btn-p w-full mt-4 !py-3.5 !text-base" disabled={!list.length} onClick={() => nav('/quiz/run', { state: { cfg: { mode: 'srs', setIds: [], ids: list.map((q) => q.id), count: 0, shuf: true, shufo: true, limitMin: 0 } } })}>{list.length ? `Почати повторення (${list.length})` : 'На сьогодні все повторено 🎉'}</button>
      <div className="card mt-3 flex items-center gap-3"><label className="text-sm flex-1" htmlFor="nl">Нових питань на день</label><input id="nl" type="number" min={0} max={200} className="inp !w-24" defaultValue={d.newLimit} onChange={(e) => setMeta('newLimit', Math.max(0, Number(e.target.value) || 0))} /></div>
      {hard.length > 0 && <><h2 className="font-bold mt-6 mb-2">Складні питання</h2><div className="space-y-2">{hard.slice(0, 8).map((q) => <div key={q.id} className="card !p-3 text-sm wrap">{q.text || '(питання-зображення)'}<div className="text-xs text-mu mt-1">помилок: {prog.get(q.id)!.wrong} · правильних: {prog.get(q.id)!.right}</div></div>)}</div></>}
    </div>
  )
}
