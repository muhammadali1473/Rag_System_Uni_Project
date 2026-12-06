import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { AlertTriangle, Inbox, Loader2, X } from 'lucide-react'

export const cx = (...a) => a.filter(Boolean).join(' ')

export function Spinner({ size = 16, className }) {
  return <Loader2 size={size} className={cx('animate-spin', className)} />
}

export function Skeleton({ className }) {
  return <div className={cx('skeleton', className)} />
}

export function Card({ children, className, ...p }) {
  return <div className={cx('card', className)} {...p}>{children}</div>
}

export function PageHeader({ title, subtitle, actions }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">{title}</h1>
        {subtitle && <p className="muted mt-1 max-w-3xl text-sm">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}

export function Button({ variant = 'ghost', loading, children, className, icon: Icon, ...p }) {
  return (
    <button className={cx(`btn-${variant}`, className)} disabled={loading || p.disabled} {...p}>
      {loading ? <Spinner /> : Icon ? <Icon size={16} /> : null}
      {children}
    </button>
  )
}

export function Badge({ children, className }) {
  return <span className={cx('chip', 'bg-brand-500/15 text-brand-500', className)}>{children}</span>
}

export function Empty({ icon: Icon = Inbox, title, hint, children }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 px-6 py-14 text-center">
      <div className="rounded-2xl bg-brand-500/10 p-3 text-brand-500"><Icon size={26} /></div>
      <div className="font-medium">{title}</div>
      {hint && <div className="muted max-w-md text-sm">{hint}</div>}
      {children}
    </div>
  )
}

export function ErrorNote({ children, onRetry }) {
  if (!children) return null
  return (
    <div className="flex items-start gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-500">
      <AlertTriangle size={16} className="mt-0.5 shrink-0" />
      <div className="flex-1 break-words">{children}</div>
      {onRetry && <button onClick={onRetry} className="underline">Retry</button>}
    </div>
  )
}

export function Note({ children, tone = 'info' }) {
  const t = tone === 'warn' ? 'border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400'
    : 'border-brand-500/30 bg-brand-500/10 text-brand-600 dark:text-brand-300'
  return <div className={cx('rounded-xl border p-3 text-sm', t)}>{children}</div>
}

export function StatCard({ icon: Icon, label, value, sub, loading, accent }) {
  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="card p-4">
      <div className="mb-3 flex items-center justify-between">
        <span className="muted text-xs font-medium uppercase tracking-wide">{label}</span>
        {Icon && <span className={cx('rounded-lg p-1.5', accent || 'bg-brand-500/10 text-brand-500')}><Icon size={15} /></span>}
      </div>
      {loading ? <Skeleton className="h-8 w-24" /> : <div className="truncate text-2xl font-semibold tracking-tight">{value}</div>}
      {sub && <div className="muted mt-1 truncate text-xs">{sub}</div>}
    </motion.div>
  )
}

export function Tabs({ tabs, value, onChange }) {
  return (
    <div className="scroll-thin mb-5 flex gap-1 overflow-x-auto rounded-xl border p-1" style={{ borderColor: 'var(--line)' }}>
      {tabs.map((t) => (
        <button key={t.id} onClick={() => onChange(t.id)}
          className={cx('relative flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition',
            value === t.id ? 'text-white' : 'muted hover:text-current')}>
          {value === t.id && <motion.span layoutId={`tab-${tabs[0].id}`} className="absolute inset-0 rounded-lg bg-brand-500 shadow-glow" />}
          <span className="relative flex items-center gap-1.5">{t.icon && <t.icon size={14} />}{t.label}</span>
        </button>
      ))}
    </div>
  )
}

export function Drawer({ open, onClose, title, children, width = 'max-w-2xl' }) {
  useEffect(() => {
    const h = (e) => e.key === 'Escape' && onClose()
    if (open) window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [open, onClose])
  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div className="fixed inset-0 z-40 bg-black/50 backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }}
            exit={{ opacity: 0 }} onClick={onClose} />
          <motion.aside className={cx('fixed right-0 top-0 z-50 flex h-full w-full flex-col border-l bg-white dark:bg-ink-900', width)}
            style={{ borderColor: 'var(--line)' }} initial={{ x: '100%' }} animate={{ x: 0 }} exit={{ x: '100%' }}
            transition={{ type: 'spring', damping: 30, stiffness: 300 }}>
            <div className="flex items-center justify-between border-b px-5 py-3" style={{ borderColor: 'var(--line)' }}>
              <h2 className="truncate font-semibold">{title}</h2>
              <button onClick={onClose} className="btn-ghost !p-1.5"><X size={16} /></button>
            </div>
            <div className="scroll-thin flex-1 overflow-y-auto p-5">{children}</div>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  )
}

export function Progress({ value, className }) {
  return (
    <div className={cx('h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-white/10', className)}>
      <motion.div className="h-full rounded-full bg-gradient-to-r from-brand-500 to-fuchsia-400" animate={{ width: `${value}%` }} />
    </div>
  )
}

export function Bar({ label, value, max = 1, right }) {
  const w = Math.max(0, Math.min(100, (value / (max || 1)) * 100))
  return (
    <div className="text-sm">
      <div className="mb-1 flex justify-between"><span className="truncate">{label}</span><span className="muted tabular-nums">{right ?? `${(value * 100).toFixed(1)}%`}</span></div>
      <div className="h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-white/10">
        <motion.div className="h-full rounded-full bg-brand-500" initial={{ width: 0 }} animate={{ width: `${w}%` }} />
      </div>
    </div>
  )
}

export function Base64Img({ b64, alt, className }) {
  if (!b64) return null
  return <img alt={alt} className={cx('w-full rounded-xl', className)} src={`data:image/png;base64,${b64}`} />
}

export function Select({ value, onChange, options, className, ...p }) {
  return (
    <select value={value ?? ''} onChange={(e) => onChange(e.target.value)} className={cx('input', className)} {...p}>
      {options.map((o) => (typeof o === 'string'
        ? <option key={o} value={o}>{o}</option>
        : <option key={o.value} value={o.value}>{o.label}</option>))}
    </select>
  )
}

/** Multi-select checklist in a popover-like box. */
export function MultiPick({ items, value, onChange, empty = 'Nothing to pick' }) {
  const [q, setQ] = useState('')
  const shown = items.filter((i) => i.label.toLowerCase().includes(q.toLowerCase()))
  const toggle = (id) => onChange(value.includes(id) ? value.filter((x) => x !== id) : [...value, id])
  return (
    <div className="rounded-xl border p-2" style={{ borderColor: 'var(--line)' }}>
      {items.length > 6 && <input className="input mb-2 !py-1" placeholder="Filter…" value={q} onChange={(e) => setQ(e.target.value)} />}
      <div className="scroll-thin max-h-44 space-y-1 overflow-y-auto">
        {shown.length === 0 && <div className="muted p-2 text-xs">{empty}</div>}
        {shown.map((i) => (
          <label key={i.id} className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1 text-sm hover:bg-slate-100 dark:hover:bg-white/5">
            <input type="checkbox" className="accent-indigo-500" checked={value.includes(i.id)} onChange={() => toggle(i.id)} />
            <span className="truncate">{i.label}</span>
          </label>
        ))}
      </div>
    </div>
  )
}
