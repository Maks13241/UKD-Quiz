import { Link, useNavigate, useParams } from 'react-router-dom'
import { getAttempt, useQuery } from '../lib/db'
import { fmtDur, pct } from '../lib/util'
import { Spinner } from '../components/UI'

export default function Results() {
  const { id = '' } = useParams(), nav = useNavigate()
  const a = useQuery(() => getAttempt(id), [id])
  if (a === undefined) return <Spinner />
  if (!a) return <div className="card">Результат не знайдено. <Link className="text-pr" to="/">На головну</Link></div>
  const p = pct(a.correct, a.total), wrong = a.items.filter((x) => !x.ok)
  return (
    <div className="animate-up max-w-2xl mx-auto">
      <div className="card text-center"><div className={`text-6xl font-extrabold ${p >= 60 ? 'text-ok' : 'text-er'}`}>{p}%</div><div className="text-mu mt-1">Правильно {a.correct} із {a.total} · {fmtDur(a.durationSec)}</div>{a.points !== undefined && a.points !== a.correct && <div className="text-sm mt-1" data-testid="points">Бали: <b>{a.points}</b> із {a.total} (часткові відповіді враховано)</div>}</div>
      <div className="flex gap-2 flex-wrap mt-3">
        {wrong.length > 0 && <button className="btn btn-p flex-1" onClick={() => nav('/quiz/run', { state: { cfg: { mode: 'mistakes', setIds: a.setIds, ids: wrong.map((x) => x.qid), count: 0, shuf: true, shufo: true, limitMin: 0 } } })}>🔁 Повторити помилки ({wrong.length})</button>}
        <Link className="btn flex-1" to="/quiz">Новий тест</Link><Link className="btn" to="/">На головну</Link>
      </div>
      <h2 className="font-bold mt-6 mb-2">Розбір відповідей</h2>
      <div className="space-y-2">{a.items.map((x, i) => <div key={i} className={`card !p-3 text-sm border-l-4 ${x.ok ? '!border-l-ok' : '!border-l-er'}`}><span className={x.ok ? 'text-ok' : 'text-er'}>{x.ok ? '✓' : '✕'}</span> <span className="wrap whitespace-pre-wrap">{x.t}</span>{!x.ok && x.txt && <div className="text-mu mt-1">Ваша відповідь: {x.txt}</div>}{!x.ok && x.score !== undefined && x.score > 0 && <div className="text-wa mt-1">Частково: {Math.round(x.score * 100)}%</div>}</div>)}</div>
    </div>
  )
}
