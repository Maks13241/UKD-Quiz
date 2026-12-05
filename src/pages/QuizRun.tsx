import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { allProgress, allQuestions, getMeta, getQuestion, putQuestion, saveAttempt, setMeta } from '../lib/db'
import { check, guardAll, isValid, shuffle, uid } from '../lib/util'
import { nextProgress } from '../lib/srs'
import type { Attempt, AttemptItem, Question, QuizCfg, Run } from '../lib/types'
import { ConfirmBtn, Spinner, toast } from '../components/UI'

async function build(cfg: QuizCfg): Promise<Run | null> {
  const [qs, pr] = await Promise.all([allQuestions(), allProgress()])
  const prog = new Map(pr.map((p) => [p.qid, p]))
  let pool = qs.filter((q) => isValid(q))
  if (cfg.ids) pool = pool.filter((q) => cfg.ids!.includes(q.id))
  else {
    pool = pool.filter((q) => cfg.setIds.includes(q.setId))
    if (cfg.mode === 'mistakes') pool = pool.filter((q) => { const p = prog.get(q.id); return p && (!p.lastOk || p.wrong > p.right) })
  }
  if (!pool.length) return null
  if (cfg.shuf) pool = shuffle(pool)
  if (cfg.count > 0) pool = pool.slice(0, cfg.count)
  const prep = (q: Question): Question => { let o = q.options; if (cfg.shufo && !o.some((x) => guardAll.test(x.text))) o = shuffle(o); return { ...q, options: o } }
  return { cfg, qs: pool.map(prep), i: 0, items: {}, startedAt: Date.now(), done: false }
}

export default function QuizRun() {
  const loc = useLocation(), nav = useNavigate()
  const [run, setRun] = useState<Run | null>(null), [err, setErr] = useState('')
  const [sel, setSel] = useState<string[]>([]), [txt, setTxt] = useState(''), [shown, setShown] = useState(false), [left, setLeft] = useState<number | null>(null)
  const finishing = useRef(false)
  useEffect(() => {
    (async () => {
      const s = loc.state as { resume?: boolean; cfg?: QuizCfg } | null
      if (s?.resume) { const r = await getMeta<Run>('session'); if (r) return setRun(r) }
      if (!s?.cfg) return nav('/quiz', { replace: true })
      const r = await build(s.cfg); if (!r) return setErr('Немає питань для цього тесту.')
      setRun(r); await setMeta('session', r)
    })()
    // eslint-disable-next-line
  }, [])
  const finish = async (r: Run) => {
    if (finishing.current) return; finishing.current = true
    const now = Date.now(), prs = new Map((await allProgress()).map((p) => [p.qid, p]))
    const items: AttemptItem[] = r.qs.map((q, i) => r.items[i] || { qid: q.id, t: q.text || '(питання-зображення)', ok: false, sel: [], txt: '' })
    const upd = items.map((it) => { const n = nextProgress(prs.get(it.qid), it.qid, it.ok, now); prs.set(it.qid, n); return n })
    const a: Attempt = { id: uid(), mode: r.cfg.mode, setIds: r.cfg.setIds, startedAt: r.startedAt, finishedAt: now, total: items.length, correct: items.filter((x) => x.ok).length, durationSec: Math.round((now - r.startedAt) / 1000), items }
    await saveAttempt(a, upd); await setMeta('session', undefined); nav('/results/' + a.id, { replace: true })
  }
  const runRef = useRef<Run | null>(null); runRef.current = run
  useEffect(() => {
    if (!run || run.cfg.mode !== 'exam' || !run.cfg.limitMin) return
    const tick = () => { const l = Math.round(run.cfg.limitMin * 60 - (Date.now() - run.startedAt) / 1000); setLeft(Math.max(0, l)); if (l <= 0 && runRef.current) { toast('Час вичерпано'); finish(runRef.current) } }
    tick(); const t = setInterval(tick, 1000); return () => clearInterval(t)
    // eslint-disable-next-line
  }, [run?.startedAt])
  if (err) return <div className="card">{err} <button className="btn btn-sm ml-2" onClick={() => nav('/quiz')}>Назад</button></div>
  if (!run) return <Spinner />
  const q = run.qs[run.i], n = run.qs.length, exam = run.cfg.mode === 'exam', fb = !exam
  const answered = q.type === 'text' ? txt.trim() !== '' : sel.length > 0
  const confirm = async () => {
    if (!answered) return
    const ok = check(q, sel, txt)
    const it: AttemptItem = { qid: q.id, t: q.text || '(питання-зображення)', ok, sel, txt }
    const nr = { ...run, items: { ...run.items, [run.i]: it } }; setRun(nr); setMeta('session', nr)
    if (fb) setShown(true); else go(nr)
  }
  const go = async (r: Run) => {
    if (r.i + 1 >= n) return finish(r)
    const nr = { ...r, i: r.i + 1 }; setRun(nr); setSel([]); setTxt(''); setShown(false); setMeta('session', nr); scrollTo(0, 0)
  }
  const flag = async () => { const f = !q.flagged; setRun({ ...run, qs: run.qs.map((x, i) => (i === run.i ? { ...x, flagged: f } : x)) }); const o = await getQuestion(q.id); if (o) await putQuestion({ ...o, flagged: f }); toast(f ? 'Питання позначено як проблемне' : 'Позначку знято') }
  const cur = run.items[run.i], ok = cur?.ok
  const mm = left !== null ? Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0') : ''
  return (
    <div className="animate-up max-w-2xl mx-auto">
      <div className="flex items-center gap-2">
        <ConfirmBtn label="← Вийти" confirmLabel="Завершити тест?" onConfirm={() => finish(run)} />
        <span className="flex-1" />{left !== null && <span className={`font-bold tabular-nums ${left < 60 ? 'text-er' : ''}`} aria-label="Залишилось часу">⏱ {mm}</span>}<b>{run.i + 1} / {n}</b>
      </div>
      <div className="h-2 rounded-full bg-bd mt-3 overflow-hidden"><div className="h-full bg-pr transition-all" style={{ width: (run.i / n) * 100 + '%' }} /></div>
      <div className="card mt-4">
        <div className="flex items-center gap-2 mb-2"><span className="text-xs text-mu flex-1">{q.type === 'multi' ? 'Оберіть усі правильні варіанти' : q.type === 'single' ? 'Оберіть одну відповідь' : 'Впишіть відповідь'}</span>
          <button className={`btn btn-sm ${q.flagged ? '!bg-wab !text-wa !border-wa' : ''}`} onClick={flag} aria-label="Позначити помилку в питанні" title="Є помилка в питанні">⚑{q.flagged ? ' Позначено' : ''}</button></div>
        {!q.imageOnly && <h2 className="text-lg font-bold leading-snug whitespace-pre-wrap wrap" data-testid="qtext">{q.text}</h2>}
        {q.images.map((u, i) => <img key={i} className="qimg my-2" src={u} alt="" />)}
        <div className="mt-4 space-y-2.5">
          {q.type === 'text' ? <input className="inp !text-base" autoFocus disabled={shown} value={txt} placeholder="Ваша відповідь" onChange={(e) => setTxt(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && !shown && confirm()} />
            : q.options.map((o, i) => { const s = sel.includes(o.id); const st = shown ? (o.correct ? (s ? 'border-ok bg-okb' : 'border-ok border-dashed') : s ? 'border-er bg-erb' : 'border-bd') : s ? 'border-pr' : 'border-bd'
              return <button key={o.id} disabled={shown} data-testid="opt" onClick={() => setSel(q.type === 'multi' ? (s ? sel.filter((x) => x !== o.id) : [...sel, o.id]) : [o.id])} className={`flex w-full gap-3 items-start text-left rounded-2xl border-2 p-3 transition bg-card ${st} ${shown ? '' : 'hover:border-pr'}`}>
                <span className={`mt-0.5 grid h-7 w-7 shrink-0 place-items-center text-xs font-bold border-2 ${q.type === 'multi' ? 'rounded-lg' : 'rounded-full'} ${s && !shown ? 'bg-pr text-prt border-pr' : shown && o.correct ? 'bg-ok text-bg border-ok' : shown && s ? 'bg-er text-bg border-er' : 'border-bd'}`}>{shown && o.correct ? '✓' : shown && s ? '✕' : 'АБВГДЕЖЗИК'[i]}</span>
                <span className="flex-1 wrap">{o.image ? <img className="qimg" src={o.image} alt={o.text} /> : o.text}</span></button> })}
        </div>
        {shown && <div className={`mt-4 rounded-xl p-3 text-sm ${ok ? 'bg-okb text-ok' : 'bg-erb text-er'}`}><b>{ok ? '✓ Правильно!' : '✕ Неправильно'}</b>{!ok && q.type === 'text' && <div>Правильно: {q.answers.join(' / ')}</div>}{q.explanation && <div className="mt-1 text-tx whitespace-pre-wrap">💡 {q.explanation}</div>}</div>}
      </div>
      <button className="btn btn-p w-full mt-4 !py-3.5 !text-base" disabled={!shown && !answered} onClick={() => (shown ? go(run) : confirm())}>{shown ? (run.i + 1 >= n ? 'Завершити' : 'Далі →') : exam ? (run.i + 1 >= n ? 'Завершити' : 'Підтвердити') : 'Перевірити'}</button>
    </div>
  )
}
