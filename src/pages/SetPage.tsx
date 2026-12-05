import { useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { deleteQuestion, getSet, putQuestion, putQuestions, putSet, setQuestions, useQuery } from '../lib/db'
import { emptyQuestion } from '../lib/util'
import type { Question } from '../lib/types'
import QuestionEditor from '../components/QuestionEditor'
import { PageTitle, Spinner } from '../components/UI'

const PAGE = 25
export default function SetPage() {
  const { id = '' } = useParams()
  const s = useQuery(() => getSet(id), [id])
  const qs0 = useQuery(() => setQuestions(id), [id])
  const [local, setLocal] = useState<Question[] | null>(null)
  const [f, setF] = useState<'all' | 'bad' | 'flag'>('all'), [q, setQ] = useState(''), [pg, setPg] = useState(0)
  const timers = useRef<Record<string, number>>({})
  useEffect(() => { if (qs0 && local === null) setLocal(qs0) }, [qs0, local])
  useEffect(() => () => { Object.values(timers.current).forEach(clearTimeout) }, [])
  if (s === undefined || !local) return <Spinner />
  if (!s) return <div className="card">Набір не знайдено. <Link className="text-pr" to="/library">До списку</Link></div>
  const change = (n: Question) => {
    setLocal((l) => l!.map((x) => (x.id === n.id ? n : x)))
    clearTimeout(timers.current[n.id]); timers.current[n.id] = window.setTimeout(() => putQuestion(n), 350)
  }
  const flush = () => { Object.entries(timers.current).forEach(([k, t]) => { clearTimeout(t); const n = local.find((x) => x.id === k); if (n) putQuestion(n) }); timers.current = {} }
  const shown = local.map((x, i) => ({ x, i })).filter(({ x }) => (f === 'all' || (f === 'bad' ? x.needsReview : x.flagged)) && (!q || (x.text + ' ' + x.options.map((o) => o.text).join(' ') + ' ' + x.tags.join(' ') + ' ' + x.topic).toLowerCase().includes(q.toLowerCase())))
  const pc = Math.max(1, Math.ceil(shown.length / PAGE)), cur = Math.min(pg, pc - 1)
  const bad = local.filter((x) => x.needsReview).length, fl = local.filter((x) => x.flagged).length
  return (
    <div className="animate-up">
      <Link to="/library" className="text-sm text-mu hover:text-pr" onClick={flush}>← Мої тести</Link>
      <PageTitle title={s.name} sub={`${local.length} питань · зміни зберігаються автоматично`}>
        <Link className="btn btn-p" to={'/quiz?set=' + id} onClick={flush}>▶ Пройти</Link>
      </PageTitle>
      <div className="card mb-3 grid gap-2 sm:grid-cols-2">
        <div><label className="lbl">Назва</label><input className="inp" value={s.name} onChange={(e) => putSet({ ...s, name: e.target.value, updatedAt: Date.now() })} /></div>
        <div><label className="lbl">Предмет</label><input className="inp" value={s.subject} onChange={(e) => putSet({ ...s, subject: e.target.value, updatedAt: Date.now() })} /></div>
      </div>
      <div className="flex gap-2 flex-wrap mb-3 items-center">
        <input className="inp flex-1 min-w-[160px]" placeholder="Пошук у питаннях…" value={q} onChange={(e) => { setQ(e.target.value); setPg(0) }} />
        {([['all', 'Усі'], ['bad', `Потребують перевірки (${bad})`], ['flag', `⚑ (${fl})`]] as const).map(([k, l]) => <button key={k} className={`btn btn-sm ${f === k ? 'btn-p' : ''}`} onClick={() => { setF(k); setPg(0) }}>{l}</button>)}
        <button className="btn btn-sm" onClick={async () => { const n = emptyQuestion(id, local.length); await putQuestions([n]); setLocal([...local, n]); setF('all'); setQ(''); setPg(Math.floor(local.length / PAGE)) }}>+ Питання</button>
      </div>
      {bad > 0 && f === 'all' && <p className="text-sm text-wa mb-3">⚠ {bad} питань без правильної відповіді не потраплять у тест, доки ви їх не виправите.</p>}
      <div className="space-y-3">{shown.slice(cur * PAGE, cur * PAGE + PAGE).map(({ x, i }) => <QuestionEditor key={x.id} q={x} index={i} onChange={change} onDelete={async () => { await deleteQuestion(x.id); setLocal(local.filter((y) => y.id !== x.id)) }} />)}</div>
      {!shown.length && <p className="text-mu text-sm">Нічого не знайдено.</p>}
      {pc > 1 && <div className="flex justify-center items-center gap-3 mt-4"><button className="btn btn-sm" disabled={!cur} onClick={() => { setPg(cur - 1); scrollTo(0, 0) }}>←</button><span className="text-sm">{cur + 1} / {pc}</span><button className="btn btn-sm" disabled={cur >= pc - 1} onClick={() => { setPg(cur + 1); scrollTo(0, 0) }}>→</button></div>}
    </div>
  )
}
