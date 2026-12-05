import { NavLink, Outlet } from 'react-router-dom'
import { useEffect, useState } from 'react'
import { ToastHost } from './UI'
const nav = [
  { to: '/', label: 'Головна', icon: '🏠', end: true },
  { to: '/library', label: 'Мої тести', icon: '📚' },
  { to: '/study', label: 'Навчання', icon: '🧠' },
  { to: '/stats', label: 'Статистика', icon: '📊' },
  { to: '/settings', label: 'Налаштування', icon: '⚙️' },
]
export function applyTheme(t: string) {
  const d = t === 'dark' || (t === 'system' && matchMedia('(prefers-color-scheme: dark)').matches)
  document.documentElement.classList.toggle('dark', d)
}
export default function Layout() {
  const [theme, setTheme] = useState(() => localStorage.getItem('ss.theme') || 'system')
  useEffect(() => { localStorage.setItem('ss.theme', theme); applyTheme(theme) }, [theme])
  const cls = ({ isActive }: { isActive: boolean }) => `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition ${isActive ? 'bg-pr text-prt' : 'text-mu hover:bg-card hover:text-tx'}`
  return (
    <div className="min-h-screen md:flex">
      <aside className="hidden md:flex md:w-60 md:flex-col md:gap-1 md:p-4 md:sticky md:top-0 md:h-screen border-r border-bd">
        <div className="px-3 py-3 mb-2 text-lg font-extrabold tracking-tight">🎓 StudySpace</div>
        {nav.map((n) => <NavLink key={n.to} to={n.to} end={n.end} className={cls}><span>{n.icon}</span>{n.label}</NavLink>)}
        <button className="btn btn-sm mt-auto" onClick={() => setTheme(document.documentElement.classList.contains('dark') ? 'light' : 'dark')}>🌓 Тема</button>
      </aside>
      <main className="flex-1 min-w-0 px-4 pt-5 pb-28 md:pb-10 md:px-8 max-w-4xl w-full mx-auto"><Outlet /></main>
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-card/95 backdrop-blur border-t border-bd grid grid-cols-5" style={{ paddingBottom: 'env(safe-area-inset-bottom,0px)' }}>
        {nav.map((n) => <NavLink key={n.to} to={n.to} end={n.end} className={({ isActive }) => `flex flex-col items-center gap-0.5 py-2 text-[11px] font-semibold ${isActive ? 'text-pr' : 'text-mu'}`}><span className="text-lg leading-none">{n.icon}</span>{n.label}</NavLink>)}
      </nav>
      <ToastHost />
    </div>
  )
}
