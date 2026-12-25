import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { FileUp, Loader2 } from 'lucide-react'
import { importFile, importImages, isImageFile, type ImportedFile } from '../lib/import/importer'
import { listSets, putQuestions, putSet, setQuestions, useQuery } from '../lib/db'
import { pl, uid } from '../lib/util'
import type { Question, QSet } from '../lib/types'
import QuestionEditor from '../components/QuestionEditor'
import { PageTitle, toast } from '../components/UI'

interface Item { fi: number; q: Question }
const PAGE = 20
export default function ImportPage() {
  const nav = useNavigate()
  const sets = useQuery(listSets)
  const [busy, setBusy] = useState(''), [files, setFiles] = useState<ImportedFile[]>([]), [items, setItems] = useState<Item[]>([])
  const [names, setNames] = useState<string[]>([]), [target, setTarget] = useState('new'), [onlyBad, setOnlyBad] = useState(false), [pg, setPg] = useState(0), [saving, setSaving] = useState(false), [drag, setDrag] = useState(false)

  const run = async (list: File[]) => {
    const fs = list.filter((f) => /\.(pdf|docx?)$/i.test(f.name) || f.type === 'application/pdf')
    const imgs = list.filter(isImageFile)
    if (!fs.length && !imgs.length) return toast('Потрібні файли PDF, Word (.docx) або зображення PNG/JPG/WEBP')
    const out: ImportedFile[] = []
    for (const f of fs) { setBusy(`Читаю «${f.name}»…`); out.push(await importFile(f, (p, n) => setBusy(`Читаю «${f.name}» — ${p} із ${n}…`))) }
    if (imgs.length) out.push(await importImages(imgs, setBusy))
    setBusy('')
    const ok = out.filter((o) => !o.error)
    setFiles(out); setNames(out.map((o) => o.file)); setPg(0); setOnlyBad(false)
    setItems(out.flatMap((o, fi) => o.questions.map((q) => ({ fi, q }))))
    if (!ok.length) toast('Не вдалося розпізнати жодного питання')
  }
  const total = items.length, bad = items.filter((x) => x.q.needsReview).length
  const shown = items.map((x, i) => ({ ...x, i })).filter((x) => !onlyBad || x.q.needsReview)
  const pc = Math.max(1, Math.ceil(shown.length / PAGE)), cur = Math.min(pg, pc - 1)
  const save = async () => {
    setSaving(true)
    try {
      let last = ''
      const toSave = items.filter((x) => x.q.text.trim() || x.q.images.length || x.q.imageOnly)
      for (let fi = 0; fi < files.length; fi++) {
        const mine = toSave.filter((x) => x.fi === fi); if (!mine.length) continue
        let setId = target, base = 0
        if (target === 'new') { const s: QSet = { id: uid(), name: names[fi].trim() || 'Новий набір', subject: '', description: files[fi].how ? 'Розпізнано за: ' + files[fi].how : '', origin: 'import', createdAt: Date.now(), updatedAt: Date.now() }; await putSet(s); setId = s.id }
        else { base = (await setQuestions(target)).length; const s = sets!.find((x) => x.id === target)!; await putSet({ ...s, updatedAt: Date.now() }) }
        await putQuestions(mine.map((x, k) => ({ ...x.q, id: uid(), setId, order: base + k })), false); last = setId
      }
      toast('Збережено'); nav(files.filter((f) => !f.error).length === 1 || target !== 'new' ? '/set/' + last : '/library')
    } finally { setSaving(false) }
  }
  const upd = (idx: number, q: Question) => setItems((l) => l.map((x, i) => (i === idx ? { ...x, q } : x)))
  return (
    <div className="animate-up">
      <PageTitle title="Імпорт тестів" sub="PDF, Word (.docx) або скриншоти (PNG, JPG, WEBP — можна кілька одразу). Усе обробляється у вашому браузері й нікуди не надсилається." />
      {!files.length && (
        <label className={`block rounded-2xl border-2 border-dashed p-10 text-center cursor-pointer transition ${drag ? 'border-pr bg-card' : 'border-bd bg-card'}`}
          onDragOver={(e) => { e.preventDefault(); setDrag(true) }} onDragLeave={() => setDrag(false)} onDrop={(e) => { e.preventDefault(); setDrag(false); run([...e.dataTransfer.files]) }}>
          <input type="file" hidden multiple accept="application/pdf,.pdf,.docx,.doc,image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp" data-testid="file-input" onChange={(e) => { const l = [...(e.target.files || [])]; e.target.value = ''; run(l) }} />
          <div className="mx-auto mb-3 grid h-12 w-12 place-items-center rounded-2xl bg-pr/10 text-pr"><FileUp size={24} aria-hidden /></div><b>Перетягніть файли чи скриншоти сюди або натисніть, щоб обрати</b>
          <p className="text-mu text-sm mt-1">Правильні відповіді розпізнаються за кольором, жирним шрифтом, виділенням або рядком «Відповідь: Б». Перед збереженням ви все перевірите.</p>
        </label>
      )}
      {busy && <div className="card mt-3 text-sm" role="status"><Loader2 className="inline animate-spin mr-1.5 text-pr" size={15} aria-hidden />{busy}</div>}
      {files.map((f, i) => f.error ? <div key={i} className="card mt-3 !border-er text-er text-sm">✕ «{f.file}»: {f.error}</div> : null)}
      {files.some((f) => !f.error) && (
        <>
          <div className="card mt-3 space-y-3">
            <b>Перевірка перед збереженням</b>
            <div className="text-sm text-mu">Розпізнано питань: <b className="text-tx">{total}</b>{bad > 0 && <> · <b className="text-wa">потребують виправлення: {bad}</b> (без правильної відповіді — не потраплять у тест, доки не виправите)</>}</div>
            {files.map((f) => f.notes?.map((n, k) => <div key={f.file + k} className="text-xs text-wa">⚠ {n}</div>))}
            {files.map((f, i) => f.previews?.length ? <details key={'pv' + i} className="text-xs"><summary className="cursor-pointer font-semibold text-mu">Показати оригінали скриншотів ({f.previews.length})</summary><div className="grid gap-2 mt-2 sm:grid-cols-2">{f.previews.map((u, k) => <img key={k} src={u} alt={'Скриншот ' + (k + 1)} className="rounded-lg border border-bd w-full" />)}</div></details> : null)}
            {files.map((f, i) => !f.error && <div key={i} className="text-xs text-mu">«{f.file}»: розпізнано за — {f.how}{f.gaps.length > 0 && <span className="text-wa"> · можливо, пропущено питання №{f.gaps.join(', ')}</span>}</div>)}
            <div className="grid gap-2 sm:grid-cols-2">
              <div><label className="lbl">Куди зберегти</label><select className="inp" value={target} onChange={(e) => setTarget(e.target.value)}><option value="new">Створити новий набір (за файлом)</option>{sets?.map((s) => <option key={s.id} value={s.id}>Додати до: {s.name}</option>)}</select></div>
              {target === 'new' && files.map((f, i) => !f.error && <div key={i}><label className="lbl">Назва набору</label><input className="inp" value={names[i] ?? ''} onChange={(e) => setNames(names.map((n, k) => (k === i ? e.target.value : n)))} /></div>)}
            </div>
            <div className="flex gap-2 flex-wrap"><button className="btn btn-p" disabled={saving} onClick={save}>Зберегти {total} {pl(total, 'питання', 'питання', 'питань')}</button><button className="btn" onClick={() => { setFiles([]); setItems([]) }}>Скасувати</button>{bad > 0 && <button className={`btn ${onlyBad ? 'btn-p' : ''}`} onClick={() => { setOnlyBad(!onlyBad); setPg(0) }}>Лише проблемні ({bad})</button>}</div>
          </div>
          <div className="space-y-3 mt-3">{shown.slice(cur * PAGE, cur * PAGE + PAGE).map((x) => <QuestionEditor key={x.q.id} q={x.q} index={x.i} onChange={(q) => upd(x.i, q)} onDelete={() => setItems((l) => l.filter((_, k) => k !== x.i))} />)}</div>
          {pc > 1 && <div className="flex justify-center items-center gap-3 mt-4"><button className="btn btn-sm" disabled={!cur} onClick={() => { setPg(cur - 1); scrollTo(0, 0) }}>←</button><span className="text-sm">{cur + 1} / {pc}</span><button className="btn btn-sm" disabled={cur >= pc - 1} onClick={() => { setPg(cur + 1); scrollTo(0, 0) }}>→</button></div>}
        </>
      )}
    </div>
  )
}
