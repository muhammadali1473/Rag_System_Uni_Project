import { useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import {
  BarChart3, Brain, Database, FileText, FlaskConical, History, LayoutDashboard, Menu, MessageSquarePlus, Moon,
  Network, Search, Settings, Sparkles, Sun, X,
} from 'lucide-react'
import { useApp } from '../context/AppContext'
import { api } from '../services/api'

const NAV = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/chat', label: 'New Chat', icon: MessageSquarePlus, newChat: true },
  { to: '/assistant', label: 'AI Research Assistant', icon: Sparkles },
  { to: '/documents', label: 'My Documents', icon: FileText },
  { to: '/history', label: 'Research History', icon: History },
  null,
  { to: '/data-lab', label: 'Data Science Lab', icon: Database },
  { to: '/ml-lab', label: 'Machine Learning Lab', icon: FlaskConical },
  { to: '/dl-lab', label: 'Deep Learning Lab', icon: Network },
  { to: '/analytics', label: 'Analytics', icon: BarChart3 },
  null,
  { to: '/settings', label: 'Settings', icon: Settings },
]

export function Logo() {
  return (
    <div className="flex items-center gap-2.5">
      <div className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-brand-500 to-fuchsia-500 shadow-glow">
        <Brain size={19} className="text-white" />
      </div>
      <div className="leading-tight">
        <div className="text-[17px] font-semibold tracking-tight">Intelli<span className="gradient-text">RAG</span></div>
        <div className="muted text-[10px] uppercase tracking-widest">Research Intelligence</div>
      </div>
    </div>
  )
}

function SidebarBody({ onNavigate }) {
  const { theme, toggleTheme } = useApp()
  const nav = useNavigate()
  return (
    <div className="flex h-full flex-col">
      <div className="p-4"><Logo /></div>
      <nav className="scroll-thin flex-1 space-y-0.5 overflow-y-auto px-3">
        {NAV.map((n, i) => n === null
          ? <div key={i} className="my-2 border-t" style={{ borderColor: 'var(--line)' }} />
          : (
            <NavLink key={n.to + n.label} to={n.to} end={n.end}
              onClick={(e) => {
                onNavigate?.()
                if (n.newChat) { e.preventDefault(); nav('/chat', { state: { fresh: Date.now() } }) }
              }}
              className={({ isActive }) => `group flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition ${
                isActive && !n.newChat ? 'bg-brand-500/15 text-brand-500' : 'muted hover:bg-slate-100 hover:text-current dark:hover:bg-white/5'}`}>
              <n.icon size={17} />{n.label}
            </NavLink>
          ))}
      </nav>
      <div className="flex items-center justify-between border-t p-3" style={{ borderColor: 'var(--line)' }}>
        <span className="muted text-xs">v1.0 · Grok + FAISS</span>
        <button onClick={toggleTheme} className="btn-ghost !p-2" title="Toggle theme">
          {theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
        </button>
      </div>
    </div>
  )
}

export default function AppLayout() {
  const [open, setOpen] = useState(false)
  const [offline, setOffline] = useState(false)
  const loc = useLocation()
  useEffect(() => { setOpen(false) }, [loc.pathname])
  useEffect(() => { api.health().then(() => setOffline(false)).catch(() => setOffline(true)) }, [loc.pathname])

  return (
    <div className="flex h-full">
      <aside className="hidden w-64 shrink-0 border-r lg:block" style={{ borderColor: 'var(--line)', background: 'var(--surface)' }}>
        <SidebarBody />
      </aside>

      <AnimatePresence>
        {open && (
          <>
            <motion.div className="fixed inset-0 z-40 bg-black/50 lg:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setOpen(false)} />
            <motion.aside className="fixed left-0 top-0 z-50 h-full w-72 border-r lg:hidden" style={{ background: 'var(--surface)', borderColor: 'var(--line)' }}
              initial={{ x: -300 }} animate={{ x: 0 }} exit={{ x: -300 }} transition={{ type: 'spring', damping: 30, stiffness: 300 }}>
              <button className="btn-ghost absolute right-3 top-4 !p-1.5" onClick={() => setOpen(false)}><X size={16} /></button>
              <SidebarBody onNavigate={() => setOpen(false)} />
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center gap-3 border-b px-4 py-3 lg:hidden" style={{ borderColor: 'var(--line)' }}>
          <button className="btn-ghost !p-2" onClick={() => setOpen(true)}><Menu size={18} /></button>
          <Logo />
        </header>
        {offline && (
          <div className="border-b border-rose-500/30 bg-rose-500/10 px-4 py-2 text-center text-sm text-rose-500">
            Backend unreachable. Start it with <code>uvicorn app.main:app --reload</code> in <code>backend/</code>
            {' '}(or set VITE_API_BASE_URL).
          </div>
        )}
        <main className="scroll-thin relative flex-1 overflow-y-auto">
          <div className="hero-glow pointer-events-none absolute inset-x-0 top-0 h-72" />
          <Outlet />
        </main>
      </div>
    </div>
  )
}

export const PageWrap = ({ children, wide }) => (
  <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .25 }}
    className={`relative mx-auto w-full px-4 py-6 md:px-8 md:py-8 ${wide ? 'max-w-[1500px]' : 'max-w-7xl'}`}>
    {children}
  </motion.div>
)

export { Search }
