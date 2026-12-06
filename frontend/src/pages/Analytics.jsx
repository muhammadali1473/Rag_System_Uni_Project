import { useState } from 'react'
import { Bar as RBar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { BarChart3, Image as ImageIcon } from 'lucide-react'
import { PageWrap } from '../layouts/AppLayout'
import { Base64Img, Button, Card, Empty, ErrorNote, PageHeader, Skeleton } from '../components/ui'
import { useAsync } from '../hooks/useAsync'
import { useApp } from '../context/AppContext'
import { api } from '../services/api'
import { CHART_COLORS, toChartData } from '../utils/format'
import { ChartTooltip } from './Dashboard'

function Hist({ title, obj, color = '#6366f1', horizontal }) {
  const data = toChartData(obj)
  return (
    <Card className="p-4">
      <div className="mb-3 font-medium">{title}</div>
      {data.length ? (
        <ResponsiveContainer width="100%" height={240}>
          <BarChart data={data} layout={horizontal ? 'vertical' : 'horizontal'}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--line)" />
            {horizontal
              ? (<><XAxis type="number" allowDecimals={false} tick={{ fontSize: 11, fill: 'var(--muted)' }} /><YAxis type="category" dataKey="name" width={120} tick={{ fontSize: 11, fill: 'var(--muted)' }} /></>)
              : (<><XAxis dataKey="name" tick={{ fontSize: 11, fill: 'var(--muted)' }} /><YAxis allowDecimals={false} tick={{ fontSize: 11, fill: 'var(--muted)' }} /></>)}
            <Tooltip {...ChartTooltip} />
            <RBar dataKey="value" fill={color} radius={6} />
          </BarChart>
        </ResponsiveContainer>
      ) : <Empty title="No data yet" />}
    </Card>
  )
}

export default function Analytics() {
  const { theme } = useApp()
  const dash = useAsync(api.dashboard)
  const over = useAsync(api.dataOverview)
  const [showViz, setShowViz] = useState(false)
  const viz = useAsync(() => api.visualizations(theme), [theme, showViz], { immediate: false })
  const d = dash.data
  const dist = over.data?.statistics?.distributions

  return (
    <PageWrap>
      <PageHeader title="Analytics" subtitle="Real aggregates computed by the backend (SQL, Pandas, NumPy). Nothing here is hard-coded." />
      <ErrorNote onRetry={dash.reload}>{dash.error || over.error}</ErrorNote>
      {dash.loading && !d ? <div className="grid gap-4 md:grid-cols-2"><Skeleton className="h-72" /><Skeleton className="h-72" /></div> : (
        <div className="grid gap-4 md:grid-cols-2">
          <Hist title="Documents by file type" obj={d?.by_file_type} />
          <Hist title="Documents by category" obj={d?.by_category} color="#8b5cf6" />
          <Hist title="ML-predicted topics" obj={d?.ml?.predicted_topics} color="#38bdf8" horizontal />
          <Hist title="Topic-cluster sizes (K-Means, chunks)" obj={d?.topic_clusters} color="#34d399" />
        </div>
      )}

      <Card className="mt-4 p-4">
        <div className="mb-3 font-medium">Corpus distribution statistics (Pandas)</div>
        {dist && Object.keys(dist).length ? (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="muted text-left text-xs uppercase">{['Feature', 'Mean', 'Median', 'Std', 'Min', 'Q1', 'Q3', 'Max'].map((h) => <th key={h} className="py-2 pr-4">{h}</th>)}</tr></thead>
              <tbody>
                {Object.entries(dist).map(([k, s]) => (
                  <tr key={k} className="border-t" style={{ borderColor: 'var(--line)' }}>
                    <td className="py-2 pr-4 font-medium">{k}</td>
                    {['mean', 'median', 'std', 'min', 'q1', 'q3', 'max'].map((m) => <td key={m} className="py-2 pr-4 tabular-nums">{s[m]}</td>)}
                  </tr>))}
              </tbody>
            </table>
          </div>
        ) : <Empty icon={BarChart3} title="No statistics yet" hint="Upload and process documents first." />}
      </Card>

      <Card className="mt-4 p-4">
        <div className="mb-3 flex items-center justify-between">
          <div className="font-medium">Matplotlib / Seaborn figures</div>
          <Button variant="primary" icon={ImageIcon} loading={viz.loading} onClick={() => { setShowViz(true); viz.reload() }}>Render figures</Button>
        </div>
        <ErrorNote>{viz.error}</ErrorNote>
        {viz.data && <p className="muted mb-3 text-sm">{viz.data.note}</p>}
        <div className="grid gap-4 md:grid-cols-2">
          {viz.data?.figures?.map((f) => (
            <div key={f.title}><div className="mb-1 text-sm font-medium">{f.title} <span className="muted text-xs">· {f.library}</span></div><Base64Img b64={f.image_base64} alt={f.title} /></div>
          ))}
        </div>
        {!viz.data && !viz.loading && <div className="muted text-sm">Click “Render figures” to generate server-side charts from the live database.</div>}
      </Card>
    </PageWrap>
  )
}
