import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { BookOpenCheck, RotateCcw, Timer } from 'lucide-react'
import { allProgress, allQuestions, listSets, useQuery } from '../lib/db'
import { isValid, pl } from '../lib/util'
import type { Mode, QuizCfg } from '../lib/types'
import { Empty, PageTitle, Spinner, toast } from '../components/UI'

const MI = { study: BookOpenCheck, exam: Timer, mistakes: RotateCcw, srs: RotateCcw } as const
const modes: { k: Mode; t: string; d: string }[] = [
  { k: 'study', t: 'Навчання', d: 'Миттєва перевірка, пояснення, без таймера' },
  { k: 'exam', t: 'Іспит', d: 'Таймер, без підказок, результат наприкінці' },
  { k: 'mistakes', t: 'Робота над помилками', d: 'Лише питання, де ви помилялись' },
]
export default function QuizSetup() {
  const nav = useNavigate(), [sp] = useSearchParams()
  const d = useQuery(async () => ({ sets: await listSets(), qs: await allQuestions(), pr: await allProgress() }))
  const [sel, setSel] = useState<string[] | null>(null), [mode, setMode] = useState<Mode>('study'), [count, setCount] = useState(0), [shuf, setShuf] = useState(true), [shufo, setShufo] = useState(true), [lim, setLim] = useState<number | null>(null)
  if (!d) return <Spinner />
  if (!d.sets.length) return <Empty icon={<BookOpenCheck size={24} />} title="Спершу додайте тест" text="Імпортуйте документ або створіть набір вручну."><Link className="btn btn-p" to="/import">Імпорт</Link></Empty>
  const chosen = sel ?? (sp.get('set') ? [sp.get('set')!] : d.sets.map((s) => s.id))
  const prog = new Map(d.pr.map((p) => [p.qid, p]))
  const pool = d.qs.filter((q) => chosen.includes(q.setId) && isValid(q) && (mode !== 'mistakes' || (prog.get(q.id) && (!prog.get(q.id)!.lastOk || prog.get(q.id)!.wrong > prog.get(q.id)!.right))))
  const n = count > 0 ? Math.min(count, pool.length) : pool.length
  const limit = lim ?? Math.max(1, Math.round(n * 0.75))
  const start = () => {
    if (!pool.length) return toast(mode === 'mistakes' ? 'Помилок ще немає — спершу пройдіть тест' : 'У вибраних наборах немає готових питань')
    const cfg: QuizCfg = { mode, setIds: chosen, count, shuf, shufo, limitMin: mode === 'exam' ? limit : 0 }
    nav('/quiz/run', { state: { cfg } })
  }
  return (
    <div className="animate-up">
      <PageTitle title="Новий тест" />
      <div className="card"><label className="lbl">Режим</label><div className="grid gap-2 sm:grid-cols-3">{modes.map((m) => <button key={m.k} onClick={() => setMode(m.k)} className={`text-left rounded-xl border-2 p-3 transition ${mode === m.k ? 'border-pr' : 'border-bd'}`}><b className="text-sm flex items-center gap-1.5">{(() => { const I = MI[m.k]; return <I size={15} className="text-pr" aria-hidden /> })()}{m.t}</b><div className="text-xs text-mu mt-0.5">{m.d}</div></button>)}</div></div>
      <div className="card mt-3"><label className="lbl">Набори</label><div className="space-y-1.5">{d.sets.map((s) => { const c = d.qs.filter((q) => q.setId === s.id && isValid(q)).length; return <label key={s.id} className="flex items-center gap-2.5 text-sm"><input type="checkbox" className="h-4 w-4 accent-pr" checked={chosen.includes(s.id)} onChange={() => setSel(chosen.includes(s.id) ? chosen.filter((x) => x !== s.id) : [...chosen, s.id])} /><span className="flex-1 wrap">{s.name}</span><span className="chip chip-n">{c}</span></label> })}</div></div>
      <div className="card mt-3 grid gap-3 sm:grid-cols-2">
        <div><label className="lbl">Кількість питань (0 — усі)</label><input className="inp" type="number" min={0} value={count} onChange={(e) => setCount(Math.max(0, Number(e.target.value) || 0))} /></div>
        {mode === 'exam' && <div><label className="lbl">Час, хвилин (0 — без таймера)</label><input className="inp" type="number" min={0} value={limit} onChange={(e) => setLim(Math.max(0, Number(e.target.value) || 0))} /></div>}
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="h-4 w-4 accent-pr" checked={shuf} onChange={(e) => setShuf(e.target.checked)} />Перемішувати питання</label>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="h-4 w-4 accent-pr" checked={shufo} onChange={(e) => setShufo(e.target.checked)} />Перемішувати варіанти</label>
      </div>
      <button className="btn btn-p w-full mt-4 !py-3.5 !text-base" onClick={start}>Почати ({n} {pl(n, 'питання', 'питання', 'питань')})</button>
    </div>
  )
}
