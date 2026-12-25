import { Link, useNavigate } from 'react-router-dom'
import { Brain, FileUp, PenLine, Play } from 'lucide-react'
import { allProgress, allQuestions, getMeta, listAttempts, listSets, useQuery } from '../lib/db'
import { dayKey, fmtDate, pct, pl } from '../lib/util'
import { Empty, PageTitle, Spinner, Stat } from '../components/UI'
import type { Run } from '../lib/types'

export default function Home() {
  const nav = useNavigate()
  const d = useQuery(async () => ({ sets: await listSets(), qs: await allQuestions(), att: await listAttempts(), pr: await allProgress(), sess: await getMeta<Run>('session'), goal: (await getMeta<number>('goal')) || 20 }))
  if (!d) return <Spinner />
  const total = d.att.reduce((s, a) => s + a.total, 0), right = d.att.reduce((s, a) => s + a.correct, 0)
  const today = dayKey(Date.now()), doneToday = d.att.filter((a) => dayKey(a.finishedAt) === today).reduce((s, a) => s + a.total, 0)
  const due = d.pr.filter((p) => p.due <= Date.now()).length
  const days = Array.from({ length: 7 }, (_, i) => { const t = Date.now() - (6 - i) * 864e5; const k = dayKey(t); return { k, n: d.att.filter((a) => dayKey(a.finishedAt) === k).reduce((s, a) => s + a.total, 0), l: new Date(t).toLocaleDateString('uk-UA', { weekday: 'short' }) } })
  const mx = Math.max(1, ...days.map((x) => x.n))
  return (
    <div className="animate-up">
      <PageTitle title="Вітаємо в StudySpace" sub="Готуйтеся до іспитів: тести, повторення й статистика — безкоштовно." />
      {d.sess && !d.sess.done && <div className="card flex items-center gap-3 mb-3 !border-pr"><div className="flex-1 min-w-0"><b>Незавершений тест</b><div className="text-sm text-mu">Питання {d.sess.i + 1} із {d.sess.qs.length}</div></div><button className="btn btn-p" onClick={() => nav('/quiz/run', { state: { resume: true } })}>Продовжити</button></div>}
      {!d.sets.length ? (
        <Empty icon={<FileUp size={24} />} title="Тут поки порожньо" text="Завантажте PDF або Word з питаннями — і тест буде готовий."><Link className="btn btn-p" to="/import">Імпортувати файл</Link><Link className="btn" to="/library"><PenLine size={15} aria-hidden />Створити вручну</Link></Empty>
      ) : (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <Stat label="Пройдено тестів" value={d.att.length} />
            <Stat label="Правильних відповідей" value={right} hint={`із ${total}`} />
            <Stat label="Успішність" value={total ? pct(right, total) + '%' : '—'} />
            <Stat label="Питань у базі" value={d.qs.length} hint={`${d.sets.length} ${pl(d.sets.length, 'набір', 'набори', 'наборів')}`} />
          </div>
          <div className="card mt-3">
            <div className="flex justify-between text-sm font-semibold mb-1.5"><span>Ціль на сьогодні</span><span>{Math.min(doneToday, d.goal)} / {d.goal}</span></div>
            <div className="h-2.5 rounded-full bg-bd overflow-hidden"><div className="h-full bg-pr transition-all" style={{ width: Math.min(100, pct(doneToday, d.goal)) + '%' }} /></div>
            <div className="flex items-end gap-1.5 h-16 mt-4" aria-label="Активність за 7 днів">{days.map((x) => <div key={x.k} className="flex-1 flex flex-col items-center gap-1"><div className="w-full rounded-md bg-pr/80" style={{ height: Math.max(3, (x.n / mx) * 44) }} title={x.n + ' питань'} /><span className="text-[10px] text-mu">{x.l}</span></div>)}</div>
          </div>
          <div className="grid sm:grid-cols-2 gap-3 mt-3">
            <Link to="/study" className="card card-link"><b className="flex items-center gap-2"><Brain size={16} className="text-pr" aria-hidden />Повторення на сьогодні</b><div className="text-sm text-mu mt-0.5">{due ? `${due} питань чекають повторення` : 'Інтервальне повторення — почніть із будь-якого набору'}</div></Link>
            <Link to="/quiz" className="card card-link"><b className="flex items-center gap-2"><Play size={16} className="text-pr" aria-hidden />Пройти тест</b><div className="text-sm text-mu mt-0.5">Навчання, іспит, тренування помилок</div></Link>
          </div>
          <h2 className="font-bold mt-6 mb-2">Останні результати</h2>
          {!d.att.length ? <p className="text-mu text-sm">Ви ще не проходили тестів.</p> : <div className="space-y-2">{d.att.slice(0, 5).map((a) => <Link key={a.id} to={'/results/' + a.id} className="card card-link !p-3 flex items-center gap-3"><div className="flex-1 min-w-0 text-sm"><b>{pct(a.correct, a.total)}%</b> · {a.correct} із {a.total}<div className="text-xs text-mu">{fmtDate(a.finishedAt)} · {a.mode === 'exam' ? 'іспит' : a.mode === 'study' ? 'навчання' : a.mode === 'srs' ? 'повторення' : 'помилки'}</div></div><span className="text-mu">›</span></Link>)}</div>}
        </>
      )}
    </div>
  )
}
