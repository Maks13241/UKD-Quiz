import { useRef } from 'react'
import { ImagePlus } from 'lucide-react'
import type { MatchData, MatchItem, Question } from '../lib/types'
import { getMatch, matchLabel, newItem } from '../lib/util'
import { fileToDataUrl } from './imageUtil'
import { toast } from './UI'

type Side = 'left' | 'right'
/** Редактор завдання на відповідність: дві колонки (текст і/або зображення) + призначення правильних пар за id. */
export default function MatchEditor({ q, set }: { q: Question; set: (p: Partial<Question>) => void }) {
  const m = getMatch(q)
  const save = (n: MatchData) => set({ match: n, pairs: undefined })
  const upd = (side: Side, id: string, p: Partial<MatchItem>) => save({ ...m, [side]: m[side].map((x) => (x.id === id ? { ...x, ...p } : x)) })
  const add = (side: Side) => save({ ...m, [side]: [...m[side], newItem()] })
  const del = (side: Side, id: string) => save({ ...m, [side]: m[side].filter((x) => x.id !== id), pairs: m.pairs.filter((p) => p[side] !== id) })
  const move = (side: Side, i: number, d: number) => { const a = [...m[side]], j = i + d; if (j < 0 || j >= a.length) return;[a[i], a[j]] = [a[j], a[i]]; save({ ...m, [side]: a }) }
  const setPair = (l: string, r: string) => { const has = m.pairs.some((p) => p.left === l); save({ ...m, pairs: r ? (has ? m.pairs.map((p) => (p.left === l ? { left: l, right: r } : p)) : [...m.pairs, { left: l, right: r }]) : m.pairs.filter((p) => p.left !== l) }) }
  const col = (side: Side, title: string) => (
    <div className="min-w-0 space-y-2" data-testid={'mcol-' + side}>
      <div className="text-xs font-semibold text-mu">{title}</div>
      {m[side].map((it, i) => <ItemRow key={it.id} side={side} it={it} i={i} n={m[side].length} onChange={(p) => upd(side, it.id, p)} onDel={() => del(side, it.id)} onMove={(d) => move(side, i, d)} />)}
      <button className="btn btn-sm" data-testid={'add-' + side} onClick={() => add(side)}>+ Елемент</button>
    </div>
  )
  return (
    <div className="mt-3 space-y-3" data-testid="match-editor">
      {q.matchNote && (
        <div className="rounded-xl border border-wa/40 bg-wab p-3 text-sm text-wa" role="alert" data-testid="match-note">
          <b>Потрібна перевірка.</b> {q.matchNote}
          <div className="mt-2"><button className="btn btn-sm" data-testid="match-verified" onClick={() => set({ matchNote: undefined })}>Позначити як перевірене</button></div>
        </div>
      )}
      <div className="grid gap-3 md:grid-cols-2">{col('left', 'Ліва колонка (терміни, матриці, графи…)')}{col('right', 'Права колонка (варіанти; зайві дозволені)')}</div>
      <div className="rounded-xl border border-bd p-3">
        <div className="text-xs font-semibold text-mu mb-2">Правильні пари</div>
        <div className="space-y-2">
          {m.left.map((l, i) => {
            const p = m.pairs.find((x) => x.left === l.id)
            return (
              <div key={l.id} className="grid gap-2 sm:grid-cols-[1fr_auto_1fr] items-center">
                <div className="text-sm wrap flex items-center gap-2 min-w-0">{l.image && <img className="qimg" style={{ maxHeight: 40, width: 'auto' }} src={l.image} alt="" />}<span>{i + 1}. {matchLabel(l, i)}</span></div>
                <span className="hidden sm:block text-mu">→</span>
                <select className="inp" data-testid={'pair-' + i} aria-label={'Правильна пара для елемента ' + (i + 1)} value={p?.right || ''} onChange={(e) => setPair(l.id, e.target.value)}>
                  <option value="">— не вказано —</option>
                  {m.right.map((r, k) => <option key={r.id} value={r.id}>{String.fromCharCode(1040 + k)}. {matchLabel(r, k)}</option>)}
                </select>
              </div>)
          })}
        </div>
        {m.left.some((l) => !m.pairs.some((p) => p.left === l.id)) && <p className="text-xs text-wa mt-2">Для кожного елемента зліва потрібна правильна пара. Питання не потрапить у тест, доки пари не вказано.</p>}
      </div>
    </div>
  )
}

function ItemRow({ side, it, i, n, onChange, onDel, onMove }: { side: Side; it: MatchItem; i: number; n: number; onChange: (p: Partial<MatchItem>) => void; onDel: () => void; onMove: (d: number) => void }) {
  const fi = useRef<HTMLInputElement>(null)
  return (
    <div className="rounded-xl border border-bd p-2 space-y-2">
      <div className="flex items-center gap-1.5">
        <span className="chip chip-n shrink-0">{side === 'left' ? i + 1 : String.fromCharCode(1040 + i)}</span>
        <input className="inp" data-testid={`m-${side}-${i}`} aria-label={`Текст елемента ${i + 1}`} placeholder={it.image ? '(зображення)' : 'Текст'} value={it.text} onChange={(e) => onChange({ text: e.target.value })} />
      </div>
      {it.image && <img className="qimg" style={{ maxHeight: 110, width: 'auto' }} src={it.image} alt="" />}
      <div className="flex gap-1.5 flex-wrap">
        <input ref={fi} type="file" accept="image/*" hidden onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ''; if (!f) return; try { onChange({ image: await fileToDataUrl(f) }) } catch { toast('Не вдалося додати зображення') } }} />
        <button className="btn btn-sm" onClick={() => fi.current?.click()} aria-label="Додати або замінити зображення"><ImagePlus size={13} aria-hidden />{it.image ? 'Замінити' : 'Зображення'}</button>
        {it.image && <button className="btn btn-sm" onClick={() => onChange({ image: undefined })}>Прибрати</button>}
        <button className="btn btn-sm" disabled={i === 0} onClick={() => onMove(-1)} aria-label="Вгору">↑</button>
        <button className="btn btn-sm" disabled={i === n - 1} onClick={() => onMove(1)} aria-label="Вниз">↓</button>
        <button className="btn btn-sm" onClick={onDel} aria-label="Видалити елемент">✕</button>
      </div>
    </div>
  )
}
