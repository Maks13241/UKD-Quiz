import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { allProgress, allQuestions, getMeta, getQuestion, putQuestion, saveAttempt, setMeta } from '../lib/db'
import { clozeAnswers, clozeParts, grade, guardAll, isValid, norm, sameWord, shuffle, uid } from '../lib/util'
import { nextProgress } from '../lib/srs'
import type { Attempt, AttemptItem, Question, QuizCfg, Run, RunQ } from '../lib/types'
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
  // без перемішування питання йдуть у порядку наборів і їхнього розташування в наборі (IndexedDB не гарантує порядок)
  pool.sort((x, y) => (cfg.ids ? cfg.ids.indexOf(x.id) - cfg.ids.indexOf(y.id) : cfg.setIds.indexOf(x.setId) - cfg.setIds.indexOf(y.setId) || x.order - y.order))
  if (cfg.shuf) pool = shuffle(pool)
  if (cfg.count > 0) pool = pool.slice(0, cfg.count)
  const prep = (q: Question): RunQ => {
    let o = q.options; if (cfg.shufo && !o.some((x) => guardAll.test(x.text))) o = shuffle(o)
    if (q.type !== 'match') return { ...q, options: o }
    const ids = (q.pairs || []).map((p) => p.id); let ro = ids
    if (cfg.shufo) for (let k = 0; k < 6; k++) { ro = shuffle(ids); if (ids.length < 2 || ro.join() !== ids.join()) break }
    return { ...q, options: o, rorder: ro }
  }
  return { cfg, qs: pool.map(prep), i: 0, items: {}, startedAt: Date.now(), done: false }
}

export default function QuizRun() {
  const loc = useLocation(), nav = useNavigate()
  const [run, setRun] = useState<Run | null>(null), [err, setErr] = useState('')
  const [sel, setSel] = useState<string[]>([]), [txt, setTxt] = useState(''), [blanks, setBlanks] = useState<string[]>([]), [mt, setMt] = useState<Record<string, string>>({}), [shown, setShown] = useState(false), [left, setLeft] = useState<number | null>(null)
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
    const items: AttemptItem[] = r.qs.map((q, i) => r.items[i] || { qid: q.id, t: titleOf(q), ok: false, score: 0, sel: [], txt: '' })
    const upd = items.map((it) => { const n = nextProgress(prs.get(it.qid), it.qid, it.ok, now); prs.set(it.qid, n); return n })
    const a: Attempt = { id: uid(), mode: r.cfg.mode, setIds: r.cfg.setIds, startedAt: r.startedAt, finishedAt: now, total: items.length, correct: items.filter((x) => x.ok).length, points: Math.round(items.reduce((t, x) => t + (x.score ?? (x.ok ? 1 : 0)), 0) * 100) / 100, durationSec: Math.round((now - r.startedAt) / 1000), items }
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
  const answered = q.type === 'text' ? txt.trim() !== '' : q.type === 'cloze' ? blanks.some((b) => (b || '').trim() !== '') : q.type === 'match' ? Object.values(mt).some(Boolean) : sel.length > 0
  const confirm = async () => {
    if (!answered) return
    const g = grade(q, { sel, txt, blanks, match: mt }), ok = g.ok
    const it: AttemptItem = { qid: q.id, t: titleOf(q), ok, score: g.score, sel, txt, blanks, match: mt }
    const nr = { ...run, items: { ...run.items, [run.i]: it } }; setRun(nr); setMeta('session', nr)
    if (fb) setShown(true); else go(nr)
  }
  const go = async (r: Run) => {
    if (r.i + 1 >= n) return finish(r)
    const nr = { ...r, i: r.i + 1 }; setRun(nr); setSel([]); setTxt(''); setBlanks([]); setMt({}); setShown(false); setMeta('session', nr); scrollTo(0, 0)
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
        <div className="flex items-center gap-2 mb-2"><span className="text-xs text-mu flex-1">{q.type === 'multi' ? 'Оберіть усі правильні варіанти' : q.type === 'single' ? 'Оберіть одну відповідь' : q.type === 'cloze' ? 'Впишіть пропущені слова' : q.type === 'match' ? 'Встановіть відповідність' : 'Впишіть відповідь'}</span>
          <button className={`btn btn-sm ${q.flagged ? '!bg-wab !text-wa !border-wa' : ''}`} onClick={flag} aria-label="Позначити помилку в питанні" title="Є помилка в питанні">⚑{q.flagged ? ' Позначено' : ''}</button></div>
        {!q.imageOnly && q.type !== 'cloze' && q.text.trim() !== '' && <h2 className="text-lg font-bold leading-snug whitespace-pre-wrap wrap" data-testid="qtext">{q.text}</h2>}
        {q.images.map((u, i) => <img key={i} className="qimg my-2" src={u} alt="" />)}
        <div className="mt-4 space-y-2.5">
          {q.type === 'cloze' ? <ClozeBody q={q} blanks={blanks} setBlanks={setBlanks} shown={shown} onEnter={() => !shown && answered && confirm()} />
            : q.type === 'match' ? <MatchBody q={q} mt={mt} setMt={setMt} shown={shown} />
            : q.type === 'text' ? <input className="inp !text-base" autoFocus disabled={shown} value={txt} placeholder="Ваша відповідь" onChange={(e) => setTxt(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && !shown && confirm()} />
            : q.options.map((o, i) => { const s = sel.includes(o.id); const st = shown ? (o.correct ? (s ? 'border-ok bg-okb' : 'border-ok border-dashed') : s ? 'border-er bg-erb' : 'border-bd') : s ? 'border-pr' : 'border-bd'
              return <button key={o.id} disabled={shown} data-testid="opt" onClick={() => setSel(q.type === 'multi' ? (s ? sel.filter((x) => x !== o.id) : [...sel, o.id]) : [o.id])} className={`flex w-full gap-3 items-start text-left rounded-2xl border-2 p-3 transition bg-card ${st} ${shown ? '' : 'hover:border-pr'}`}>
                <span className={`mt-0.5 grid h-7 w-7 shrink-0 place-items-center text-xs font-bold border-2 ${q.type === 'multi' ? 'rounded-lg' : 'rounded-full'} ${s && !shown ? 'bg-pr text-prt border-pr' : shown && o.correct ? 'bg-ok text-bg border-ok' : shown && s ? 'bg-er text-bg border-er' : 'border-bd'}`}>{shown && o.correct ? '✓' : shown && s ? '✕' : 'АБВГДЕЖЗИК'[i]}</span>
                <span className="flex-1 wrap">{o.image ? <img className="qimg" src={o.image} alt={o.text} /> : o.text}</span></button> })}
        </div>
        {shown && <div className={`mt-4 rounded-xl p-3 text-sm ${ok ? 'bg-okb text-ok' : 'bg-erb text-er'}`}><b>{ok ? '✓ Правильно!' : cur && cur.score && cur.score > 0 ? `◐ Частково: ${Math.round(cur.score * 100)}%` : '✕ Неправильно'}</b>{!ok && q.type === 'cloze' && <div>Правильно: {clozeAnswers(q).map((a) => a[0]).join(', ')}</div>}{!ok && q.type === 'text' && <div>Правильно: {q.answers.join(' / ')}</div>}{q.explanation && <div className="mt-1 text-tx whitespace-pre-wrap">💡 {q.explanation}</div>}</div>}
      </div>
      <button className="btn btn-p w-full mt-4 !py-3.5 !text-base" disabled={!shown && !answered} onClick={() => (shown ? go(run) : confirm())}>{shown ? (run.i + 1 >= n ? 'Завершити' : 'Далі →') : exam ? (run.i + 1 >= n ? 'Завершити' : 'Підтвердити') : 'Перевірити'}</button>
    </div>
  )
}

export const titleOf = (q: Question) => (q.type === 'cloze' ? q.text.replace(/\{\{[^{}]*\}\}/g, '____') : q.text) || '(питання-зображення)'

function ClozeBody({ q, blanks, setBlanks, shown, onEnter }: { q: RunQ; blanks: string[]; setBlanks: (b: string[]) => void; shown: boolean; onEnter: () => void }) {
  const ans = clozeAnswers(q)
  return (
    <p className="text-lg leading-[2.6rem] whitespace-pre-wrap wrap" data-testid="cloze">
      {clozeParts(q.text).map((p, k) => {
        if (typeof p === 'string') return <span key={k} className="font-semibold">{p}</span>
        const v = blanks[p] || '', okb = sameWord2(ans[p], v, !!q.caseSensitive)
        const w = Math.min(28, Math.max(7, ...ans[p].map((a) => a.length + 2)))
        return <input key={k} data-testid={'blank-' + p} aria-label={'Пропуск ' + (p + 1)} autoFocus={p === 0} disabled={shown} value={v} style={{ width: w + 'ch' }}
          className={`mx-1 inline-block rounded-lg border-2 bg-bg px-2 py-0.5 text-base outline-none align-baseline ${shown ? (okb ? 'border-ok bg-okb text-ok' : 'border-er bg-erb text-er') : 'border-bd focus:border-pr'}`}
          onChange={(e) => { const n = [...blanks]; n[p] = e.target.value; setBlanks(n) }} onKeyDown={(e) => e.key === 'Enter' && onEnter()} />
      })}
    </p>
  )
}
const sameWord2 = (vars: string[], v: string, cs: boolean) => vars.some((a) => sameWord(a, v, cs))

function MatchBody({ q, mt, setMt, shown }: { q: RunQ; mt: Record<string, string>; setMt: (m: Record<string, string>) => void; shown: boolean }) {
  const pairs = q.pairs || [], order = (q.rorder && q.rorder.length === pairs.length ? q.rorder : pairs.map((p) => p.id)).map((id) => pairs.find((p) => p.id === id)!).filter(Boolean)
  const used = new Set(Object.values(mt).filter(Boolean))
  return (
    <div className="space-y-3" data-testid="match">
      {pairs.map((p, i) => {
        const chosen = pairs.find((x) => x.id === mt[p.id]), good = !!chosen && norm(chosen.right) === norm(p.right)
        return (
          <div key={p.id} className={`rounded-2xl border-2 p-3 ${shown ? (good ? 'border-ok bg-okb' : 'border-er bg-erb') : 'border-bd bg-card'}`}>
            <div className="font-semibold wrap whitespace-pre-wrap">{i + 1}. {p.left}</div>
            <select className="inp mt-2" data-testid={'match-' + i} aria-label={'Відповідність для: ' + p.left} disabled={shown} value={mt[p.id] || ''}
              onChange={(e) => { const n = { ...mt }; if (e.target.value) n[p.id] = e.target.value; else delete n[p.id]; setMt(n) }}>
              <option value="">— оберіть —</option>
              {order.map((o) => <option key={o.id} value={o.id} disabled={used.has(o.id) && mt[p.id] !== o.id}>{o.right}</option>)}
            </select>
            {shown && !good && <div className="text-xs mt-1.5 text-ok wrap">Правильно: {p.right}</div>}
          </div>
        )
      })}
    </div>
  )
}
