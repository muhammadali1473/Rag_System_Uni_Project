export const fmtBytes = (n = 0) => (n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1048576).toFixed(1)} MB`)
export const fmtNum = (n) => (n == null ? '—' : Number(n).toLocaleString())
export const pct = (x, d = 1) => (x == null ? '—' : `${(x * 100).toFixed(d)}%`)
export const timeAgo = (iso) => {
  if (!iso) return ''
  const s = (Date.now() - new Date(iso).getTime()) / 1000
  if (s < 60) return 'just now'
  if (s < 3600) return `${Math.floor(s / 60)}m ago`
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`
  return `${Math.floor(s / 86400)}d ago`
}
export const CHART_COLORS = ['#6366f1', '#8b5cf6', '#a78bfa', '#38bdf8', '#34d399', '#fbbf24', '#f472b6', '#fb7185', '#94a3b8']
export const toChartData = (obj = {}) => Object.entries(obj || {}).map(([name, value]) => ({ name, value }))
export const STATUS_STYLE = {
  processed: 'bg-emerald-500/15 text-emerald-500', processing: 'bg-amber-500/15 text-amber-500',
  queued: 'bg-sky-500/15 text-sky-500', failed: 'bg-rose-500/15 text-rose-500',
}
export const downloadHref = (url) => url
