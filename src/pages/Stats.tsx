import { Link } from 'react-router-dom'
import { BarChart3 } from 'lucide-react'
import { allProgress, allQuestions, listAttempts, listSets, useQuery } from '../lib/db'
import { dayKey, fmtDur, pct } from '../lib/util'
import { isDifficult, isMastered } from '../lib/srs'
import { Empty, PageTitle, Spinner, Stat } from '../components/UI'

export default function Stats() {
  const d = useQuery(async () => ({ att: await listAttempts(), pr: await allProgress(), qs: await allQuestions(), sets: await listSets() }))
  if (!d) return <Spinner />
  if (!d.att.length) return <Empty icon={<BarChart3 size={24} />} title="Статистики ще немає" text="Пройдіть перший тест — і тут з’являться ваші результати."><Link className="btn btn-p" to="/quiz">Пройти тест</Link></Empty>
  const total = d.att.reduce((s, a) => s + a.total, 0), right = d.att.reduce((s, a) => s + a.correct, 0), secs = d.att.reduce((s, a) => s + a.durationSec, 0)
  const days = Array.from({ length: 14 }, (_, i) => { const t = Date.now() - (13 - i) * 864e5, k = dayKey(t), at = d.att.filter((a) => dayKey(a.finishedAt) === k); const n = at.reduce((s, a) => s + a.total, 0), c = at.reduce((s, a) => s + a.correct, 0); return { k, n, c, l: new Date(t).getDate() } })
  const mx = Math.max(1, ...days.map((x) => x.n))
  const bySet = d.sets.map((s) => { const at = d.att.filter((a) => a.setIds.includes(s.id)); const n = at.reduce((x, a) => x + a.total, 0), c = at.reduce((x, a) => x + a.correct, 0); return { s, n, p: pct(c, n) } }).filter((x) => x.n)
  const prog = new Map(d.pr.map((p) => [p.qid, p]))
  const mastered = d.qs.filter((q) => isMastered(prog.get(q.id))).length, hard = d.qs.filter((q) => isDifficult(prog.get(q.id))).sort((a, b) => prog.get(b.id)!.wrong - prog.get(a.id)!.wrong).slice(0, 8)
  const seen = d.qs.filter((q) => prog.has(q.id)).length
  const ready = d.qs.length ? Math.round((d.qs.reduce((s, q) => { const p = prog.get(q.id); return s + (p ? (p.right + 1) / (p.right + p.wrong + 2) * Math.min(1, p.reps / 3 + 0.34) : 0) }, 0) / d.qs.length) * 100) : 0
  return (
    <div className="animate-up">
      <PageTitle title="Статистика" />
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3"><Stat label="Спроб" value={d.att.length} /><Stat label="Правильних" value={pct(right, total) + '%'} hint={`${right} із ${total}`} /><Stat label="Вивчено" value={mastered} hint={`бачили ${seen} із ${d.qs.length}`} /><Stat label="Час навчання" value={fmtDur(secs).replace(/ \d+ с$/, '')} /></div>
      <div className="card mt-3"><b className="text-sm">Відповіді за 14 днів</b>
        <div className="flex items-end gap-1 h-32 mt-3" role="img" aria-label="Графік відповідей за 14 днів">{days.map((x) => <div key={x.k} className="flex-1 flex flex-col items-center justify-end gap-1 h-full"><div className="w-full rounded-t-md bg-bd overflow-hidden flex flex-col justify-end" style={{ height: Math.max(2, (x.n / mx) * 100) + '%' }} title={`${x.c} із ${x.n}`}><div className="bg-pr" style={{ height: pct(x.c, x.n) + '%' }} /></div><span className="text-[10px] text-mu">{x.l}</span></div>)}</div>
        <p className="text-xs text-mu mt-2">Висота — кількість відповідей, заливка — частка правильних.</p></div>
      {bySet.length > 0 && <div className="card mt-3"><b className="text-sm">Успішність за наборами</b><div className="space-y-2.5 mt-3">{bySet.map(({ s, p, n }) => <div key={s.id}><div className="flex justify-between text-sm"><span className="wrap">{s.name}</span><b>{p}%</b></div><div className="h-2 rounded-full bg-bd overflow-hidden mt-1"><div className="h-full bg-pr" style={{ width: p + '%' }} /></div><div className="text-xs text-mu">{n} відповідей</div></div>)}</div></div>}
      <div className="card mt-3"><b className="text-sm">Орієнтовна готовність: {ready}%</b><p className="text-xs text-mu mt-1">Це оцінка на основі ваших тренувань (скільки питань ви знаєте й наскільки стабільно), а не гарантія успішного складання іспиту.</p></div>
      {hard.length > 0 && <><h2 className="font-bold mt-6 mb-2">Найскладніші питання</h2><div className="space-y-2">{hard.map((q) => <div key={q.id} className="card !p-3 text-sm wrap">{q.text || '(питання-зображення)'}<div className="text-xs text-mu mt-1">помилок: {prog.get(q.id)!.wrong}</div></div>)}</div></>}
    </div>
  )
}
