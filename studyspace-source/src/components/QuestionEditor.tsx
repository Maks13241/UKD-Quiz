import { useRef } from 'react'
import type { QType, Question } from '../lib/types'
import { isValid, uid } from '../lib/util'
import { ConfirmBtn, toast } from './UI'

async function fileToDataUrl(f: File): Promise<string> {
  const url = await new Promise<string>((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result as string); r.onerror = rej; r.readAsDataURL(f) })
  const img = await new Promise<HTMLImageElement>((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url })
  const k = Math.min(1, 1000 / Math.max(img.width, img.height)); const c = document.createElement('canvas')
  c.width = Math.round(img.width * k); c.height = Math.round(img.height * k)
  const x = c.getContext('2d')!; x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height)
  return c.toDataURL('image/jpeg', 0.85)
}
interface P { q: Question; index: number; onChange: (q: Question) => void; onDelete: () => void }
export default function QuestionEditor({ q, index, onChange, onDelete }: P) {
  const fi = useRef<HTMLInputElement>(null)
  const set = (p: Partial<Question>) => { const n = { ...q, ...p }; n.needsReview = !isValid(n); onChange(n) }
  const setType = (type: QType) => {
    if (type === 'text') return set({ type, options: [], answers: q.answers.length ? q.answers : [''] })
    const options = q.options.length ? q.options : [0, 1, 2, 3].map(() => ({ id: uid(), text: '', correct: false }))
    set({ type, options: type === 'single' ? options.map((o, i, a) => ({ ...o, correct: o.correct && a.findIndex((x) => x.correct) === i })) : options })
  }
  const toggle = (id: string) => set({ options: q.options.map((o) => (q.type === 'single' ? { ...o, correct: o.id === id } : o.id === id ? { ...o, correct: !o.correct } : o)) })
  const valid = isValid(q)
  return (
    <div className="card animate-up" data-testid={'qe-' + index}>
      <div className="flex items-center gap-2 flex-wrap mb-2">
        <b className="text-sm">№{index + 1}</b>
        {valid ? <span className="chip">{q.type === 'text' ? 'відкрита відповідь' : q.type === 'multi' ? 'кілька відповідей' : 'одна відповідь'}</span> : <span className="chip chip-w">потрібна перевірка</span>}
        {q.flagged && <span className="chip chip-w">⚑ проблемне</span>}
        <span className="flex-1" />
        <button className={`btn btn-sm ${q.flagged ? '!bg-wab !text-wa !border-wa' : ''}`} onClick={() => set({ flagged: !q.flagged })} title="Позначити як проблемне" aria-label="Прапорець">⚑</button>
        <ConfirmBtn label="Видалити" onConfirm={onDelete} />
      </div>
      <label className="lbl">Питання</label>
      <textarea className="inp wrap" rows={2} value={q.text} placeholder={q.imageOnly ? '(питання подано зображенням)' : 'Текст питання'} onChange={(e) => set({ text: e.target.value })} />
      {q.images.map((u, i) => <div key={i} className="mt-2 flex gap-2 items-start"><div className="flex-1 min-w-0"><img className="qimg" src={u} alt="" /></div><button className="btn btn-sm" onClick={() => set({ images: q.images.filter((_, j) => j !== i) })} aria-label="Прибрати зображення">✕</button></div>)}
      <div className="flex gap-2 flex-wrap mt-2 items-center">
        <select className="inp !w-auto" value={q.type} onChange={(e) => setType(e.target.value as QType)} aria-label="Тип питання">
          <option value="single">Одна правильна</option><option value="multi">Кілька правильних</option><option value="text">Впишіть відповідь</option>
        </select>
        <input ref={fi} type="file" accept="image/*" hidden onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ''; if (!f) return; try { set({ images: [...q.images, await fileToDataUrl(f)] }) } catch { toast('Не вдалося додати зображення') } }} />
        <button className="btn btn-sm" onClick={() => fi.current?.click()}>🖼 Додати зображення</button>
      </div>
      {q.type === 'text' ? (
        <div className="mt-3"><label className="lbl">Правильні відповіді (кілька допустимих — через «;»)</label><input className="inp" value={q.answers.join('; ')} onChange={(e) => set({ answers: e.target.value.split(/[;|]/).map((s) => s.trim()) })} /></div>
      ) : (
        <div className="mt-3 space-y-2">
          <label className="lbl">Варіанти (галочка — правильний)</label>
          {q.options.map((o) => (
            <div key={o.id} className="flex items-start gap-2">
              <input type="checkbox" className="mt-3 h-5 w-5 accent-pr shrink-0" checked={o.correct} onChange={() => toggle(o.id)} aria-label="Правильна відповідь" />
              <div className="flex-1 min-w-0">
                {o.image && <img className="qimg mb-1" style={{ maxHeight: 90, width: 'auto' }} src={o.image} alt="" />}
                <input className="inp" value={o.text} placeholder={o.image ? '(варіант-зображення)' : 'Текст варіанта'} onChange={(e) => set({ options: q.options.map((x) => (x.id === o.id ? { ...x, text: e.target.value } : x)) })} />
              </div>
              <button className="btn btn-sm mt-1.5" onClick={() => set({ options: q.options.filter((x) => x.id !== o.id) })} aria-label="Прибрати варіант">✕</button>
            </div>
          ))}
          <button className="btn btn-sm" onClick={() => set({ options: [...q.options, { id: uid(), text: '', correct: false }] })}>+ Варіант</button>
        </div>
      )}
      <details className="mt-3"><summary className="cursor-pointer text-xs font-semibold text-mu">Пояснення, тема, теги, складність</summary>
        <div className="grid gap-2 mt-2 sm:grid-cols-2">
          <div className="sm:col-span-2"><label className="lbl">Пояснення правильної відповіді</label><textarea className="inp" rows={2} value={q.explanation} onChange={(e) => set({ explanation: e.target.value })} /></div>
          <div><label className="lbl">Тема / категорія</label><input className="inp" value={q.topic} onChange={(e) => set({ topic: e.target.value })} /></div>
          <div><label className="lbl">Теги (через кому)</label><input className="inp" value={q.tags.join(', ')} onChange={(e) => set({ tags: e.target.value.split(',').map((s) => s.trim()).filter(Boolean) })} /></div>
          <div><label className="lbl">Складність</label><select className="inp" value={q.difficulty} onChange={(e) => set({ difficulty: Number(e.target.value) as 1 | 2 | 3 })}><option value={1}>Легка</option><option value={2}>Середня</option><option value={3}>Складна</option></select></div>
        </div>
      </details>
    </div>
  )
}
