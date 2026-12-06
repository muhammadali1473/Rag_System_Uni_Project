import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { CheckCircle2, AlertTriangle, Info, X } from 'lucide-react'

const Ctx = createContext(null)
export const useApp = () => useContext(Ctx)

const ICONS = { success: CheckCircle2, error: AlertTriangle, info: Info }
const COLORS = { success: 'text-emerald-400', error: 'text-rose-400', info: 'text-brand-400' }

export function AppProvider({ children }) {
  const [theme, setTheme] = useState(() => {
    try { return localStorage.getItem('intellirag-theme') || 'dark' } catch { return 'dark' }
  })
  const [toasts, setToasts] = useState([])

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark')
    try { localStorage.setItem('intellirag-theme', theme) } catch { /* ignore */ }
  }, [theme])

  const dismiss = useCallback((id) => setToasts((t) => t.filter((x) => x.id !== id)), [])
  const toast = useCallback((message, type = 'info') => {
    const id = Math.random().toString(36).slice(2)
    setToasts((t) => [...t, { id, message, type }])
    setTimeout(() => dismiss(id), type === 'error' ? 7000 : 3500)
  }, [dismiss])

  const value = useMemo(() => ({
    theme, setTheme, toggleTheme: () => setTheme((t) => (t === 'dark' ? 'light' : 'dark')),
    toast, notifyError: (e) => toast(typeof e === 'string' ? e : e?.message || 'Error', 'error'),
  }), [theme, toast])

  return (
    <Ctx.Provider value={value}>
      {children}
      <div className="fixed bottom-4 right-4 z-[100] flex w-80 max-w-[calc(100vw-2rem)] flex-col gap-2">
        <AnimatePresence>
          {toasts.map((t) => {
            const Icon = ICONS[t.type]
            return (
              <motion.div key={t.id} initial={{ opacity: 0, y: 12, scale: .96 }} animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, x: 40 }} className="card flex items-start gap-2 p-3 text-sm shadow-xl">
                <Icon size={18} className={`mt-0.5 shrink-0 ${COLORS[t.type]}`} />
                <div className="flex-1 break-words">{t.message}</div>
                <button onClick={() => dismiss(t.id)} className="muted hover:text-current"><X size={14} /></button>
              </motion.div>
            )
          })}
        </AnimatePresence>
      </div>
    </Ctx.Provider>
  )
}
