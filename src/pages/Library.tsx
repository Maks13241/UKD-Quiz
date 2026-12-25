import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { BookOpen, Copy, Pencil, Play, Plus, Upload } from 'lucide-react'
import { allQuestions, deleteSet, listSets, putQuestions, putSet, setQuestions, useQuery } from '../lib/db'
import { pl, uid } from '../lib/util'
import type { QSet } from '../lib/types'
import { ConfirmBtn, Empty, PageTitle, Spinner, toast } from '../components/UI'

export default function Library() {
  const nav = useNavigate()
  const d = useQuery(async () => ({ sets: await listSets(), qs: await allQuestions() }))
  const [q, setQ] = useState(''), [adding, setAdding] = useState(false), [name, setName] = useState(''), [subj, setSubj] = useState(''), [sel, setSel] = useState<string[]>([])
  if (!d) return <Spinner />
  const cnt = (id: string) => d.qs.filter((x) => x.setId === id)
  const list = d.sets.filter((s) => (s.name + ' ' + s.subject).toLowerCase().includes(q.toLowerCase()))
  const create = async () => {
    if (!name.trim()) return toast('Введіть назву набору')
    const s: QSet = { id: uid(), name: name.trim(), subject: subj.trim(), description: '', origin: 'manual', createdAt: Date.now(), updatedAt: Date.now() }
    await putSet(s); setAdding(false); setName(''); setSubj(''); nav('/set/' + s.id)
  }
  const copy = async (s: QSet, merge?: QSet[]) => {
    const n: QSet = { ...s, id: uid(), name: merge ? 'Об’єднаний набір' : s.name + ' (копія)', origin: 'manual', createdAt: Date.now(), updatedAt: Date.now() }
    await putSet(n); let order = 0; const out = []
    for (const src of merge || [s]) for (const x of await setQuestions(src.id)) out.push({ ...x, id: uid(), setId: n.id, order: order++, options: x.options.map((o) => ({ ...o, id: uid() })) })
    await putQuestions(out); setSel([]); toast(merge ? 'Набори об’єднано' : 'Копію створено')
  }
  return (
    <div className="animate-up">
      <PageTitle title="Мої тести" sub="Ваші набори питань. Приватні — зберігаються тільки на вашому пристрої.">
        <Link className="btn btn-p" to="/import"><Upload size={15} aria-hidden />Імпорт</Link><button className="btn" onClick={() => setAdding(!adding)}><Plus size={15} aria-hidden />Створити</button>
      </PageTitle>
      {adding && <div className="card mb-3 grid gap-2 sm:grid-cols-[1fr_1fr_auto] items-end"><div><label className="lbl">Назва набору</label><input className="inp" autoFocus value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && create()} /></div><div><label className="lbl">Предмет</label><input className="inp" value={subj} onChange={(e) => setSubj(e.target.value)} /></div><button className="btn btn-p" onClick={create}>Створити</button></div>}
      {d.sets.length > 0 && <div className="flex gap-2 mb-3 flex-wrap"><input className="inp flex-1 min-w-[180px]" placeholder="Пошук наборів…" value={q} onChange={(e) => setQ(e.target.value)} />{sel.length > 1 && <button className="btn btn-p" onClick={() => copy(d.sets.find((s) => s.id === sel[0])!, d.sets.filter((s) => sel.includes(s.id)))}>Об’єднати вибрані ({sel.length})</button>}</div>}
      {!d.sets.length ? <Empty icon={<BookOpen size={24} />} title="Наборів ще немає" text="Імпортуйте документ або створіть набір вручну."><Link className="btn btn-p" to="/import">Імпорт</Link><button className="btn" onClick={() => setAdding(true)}>Створити вручну</button></Empty> :
        !list.length ? <p className="text-mu text-sm">Нічого не знайдено.</p> :
        <div className="space-y-3">{list.map((s) => { const qs = cnt(s.id), bad = qs.filter((x) => x.needsReview).length, fl = qs.filter((x) => x.flagged).length; return (
          <div key={s.id} className="card card-link" data-testid="set-card">
            <div className="flex items-start gap-3">
              <input type="checkbox" className="mt-1.5 h-4 w-4 accent-pr" checked={sel.includes(s.id)} onChange={() => setSel(sel.includes(s.id) ? sel.filter((x) => x !== s.id) : [...sel, s.id])} aria-label="Вибрати для об’єднання" />
              <div className="flex-1 min-w-0"><Link to={'/set/' + s.id} className="font-bold wrap hover:text-pr">{s.name}</Link>
                <div className="flex gap-1.5 flex-wrap mt-1.5"><span className="chip chip-n">{qs.length} {pl(qs.length, 'питання', 'питання', 'питань')}</span>{s.subject && <span className="chip chip-n">{s.subject}</span>}{bad > 0 && <span className="chip chip-w">без відповіді: {bad}</span>}{fl > 0 && <span className="chip chip-w">⚑ {fl}</span>}</div></div>
            </div>
            <div className="flex gap-2 flex-wrap mt-3">
              <button className="btn btn-sm btn-p" disabled={!qs.length} onClick={() => nav('/quiz?set=' + s.id)}><Play size={13} aria-hidden />Пройти</button>
              <Link className="btn btn-sm" to={'/set/' + s.id}><Pencil size={13} aria-hidden />Редагувати тест</Link>
              <button className="btn btn-sm" onClick={() => copy(s)}><Copy size={13} aria-hidden />Копія</button>
              <ConfirmBtn label="Видалити" onConfirm={async () => { await deleteSet(s.id); toast('Набір видалено') }} />
            </div>
          </div>) })}</div>}
    </div>
  )
}
