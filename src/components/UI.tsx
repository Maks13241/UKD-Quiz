import { useEffect, useState, type ReactNode } from 'react'
export const toast = (m: string) => window.dispatchEvent(new CustomEvent('ss-toast', { detail: m }))
export function ToastHost() {
  const [m, s] = useState('')
  useEffect(() => {
    let t: number
    const f = (e: Event) => { s((e as CustomEvent).detail); clearTimeout(t); t = window.setTimeout(() => s(''), 2600) }
    window.addEventListener('ss-toast', f); return () => window.removeEventListener('ss-toast', f)
  }, [])
  return m ? <div role="status" className="fixed left-1/2 -translate-x-1/2 bottom-24 md:bottom-8 z-50 max-w-[90%] rounded-xl bg-tx text-bg px-4 py-2.5 text-sm shadow-lg animate-up">{m}</div> : null
}
/** Кнопка з підтвердженням у два кліки (без вікон confirm()). */
export function ConfirmBtn({ onConfirm, label, confirmLabel = 'Точно?', className = '' }: { onConfirm: () => void; label: ReactNode; confirmLabel?: string; className?: string }) {
  const [armed, setArmed] = useState(false)
  useEffect(() => { if (!armed) return; const t = setTimeout(() => setArmed(false), 2600); return () => clearTimeout(t) }, [armed])
  return <button className={`btn btn-sm ${armed ? '!border-er !text-er' : ''} ${className}`} onClick={() => (armed ? (setArmed(false), onConfirm()) : setArmed(true))}>{armed ? confirmLabel : label}</button>
}
export const Empty = ({ icon, title, text, children }: { icon: ReactNode; title: string; text?: string; children?: ReactNode }) => (
  <div className="card text-center py-10 animate-up"><div className="mx-auto mb-3 grid h-12 w-12 place-items-center rounded-2xl bg-pr/10 text-pr">{icon}</div><div className="font-bold">{title}</div>{text && <p className="text-mu text-sm mt-1 mb-4">{text}</p>}<div className="flex gap-2 justify-center flex-wrap">{children}</div></div>
)
export const PageTitle = ({ title, sub, children }: { title: string; sub?: string; children?: ReactNode }) => (
  <div className="flex items-start gap-3 flex-wrap mb-4"><div className="basis-full sm:basis-0 sm:flex-1 min-w-0"><h1 className="text-2xl font-bold tracking-tight wrap">{title}</h1>{sub && <p className="text-mu text-sm mt-0.5">{sub}</p>}</div>{children}</div>
)
export const Spinner = () => <div className="text-mu text-sm py-10 text-center">Завантаження…</div>
export function Stat({ label, value, hint }: { label: string; value: ReactNode; hint?: string }) {
  return <div className="card !p-3"><div className="text-xs text-mu font-semibold">{label}</div><div className="text-2xl font-extrabold mt-0.5">{value}</div>{hint && <div className="text-xs text-mu mt-0.5">{hint}</div>}</div>
}
