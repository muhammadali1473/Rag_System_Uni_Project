import { Link } from 'react-router-dom'
import { Bar as RBar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { AlertTriangle, CheckCircle2, Cpu, Database, FileText, Layers, MessageSquare, Network, Sparkles, Upload, Workflow } from 'lucide-react'
import { PageWrap } from '../layouts/AppLayout'
import { Badge, Card, Empty, ErrorNote, PageHeader, Skeleton, StatCard } from '../components/ui'
import { useAsync } from '../hooks/useAsync'
import { api } from '../services/api'
import { CHART_COLORS, fmtNum, timeAgo, toChartData } from '../utils/format'

export function Integrations({ d }) {
  const i = d?.integrations
  const rows = i ? [
    ['Grok (xAI)', i.grok, i.grok ? `model ${i.grok_model}` : 'XAI_API_KEY missing'],
    ['Web search (Tavily)', i.web_search, i.web_search ? 'configured' : 'TAVILY_API_KEY missing'],
    ['OCR (Tesseract)', i.ocr?.available, i.ocr?.available ? `v${i.ocr.version}` : 'binary not installed'],
  ] : []
  return (
    <div className="space-y-2">
      {rows.map(([n, ok, sub]) => (
        <div key={n} className="flex items-center justify-between rounded-xl border px-3 py-2 text-sm" style={{ borderColor: 'var(--line)' }}>
          <div><div className="font-medium">{n}</div><div className="muted text-xs">{sub}</div></div>
          <Badge className={ok ? '!bg-emerald-500/15 !text-emerald-500' : '!bg-amber-500/15 !text-amber-500'}>{ok ? 'ready' : 'not configured'}</Badge>
        </div>
      ))}
    </div>
  )
}

export const ChartTooltip = { contentStyle: { background: 'var(--surface)', border: '1px solid var(--line)', borderRadius: 12, fontSize: 12 } }

export default function Dashboard() {
  const { data: d, loading, error, reload } = useAsync(api.dashboard)
  const L = loading && !d
  return (
    <PageWrap>
      <PageHeader title={<>Welcome to <span className="gradient-text">IntelliRAG</span></>}
        subtitle="Live statistics from your backend: documents, vector index, ML activity and conversations."
        actions={<Link to="/documents" className="btn-primary"><Upload size={16} />Upload documents</Link>} />
      <ErrorNote onRetry={reload}>{error}</ErrorNote>

      <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatCard loading={L} icon={FileText} label="Total documents" value={fmtNum(d?.total_documents)} sub={`${fmtNum(d?.total_words)} words`} />
        <StatCard loading={L} icon={Layers} label="Document chunks" value={fmtNum(d?.total_chunks)} sub="embedded & indexed" />
        <StatCard loading={L} icon={CheckCircle2} label="Processed" value={fmtNum(d?.processed_documents)} sub={`${d?.processing_documents ?? 0} in progress`} accent="bg-emerald-500/10 text-emerald-500" />
        <StatCard loading={L} icon={AlertTriangle} label="Failed" value={fmtNum(d?.failed_documents)} sub="see My Documents for reasons" accent="bg-rose-500/10 text-rose-500" />
        <StatCard loading={L} icon={Cpu} label="Embedding model" value={d?.embedding_model?.split('/').pop()} sub="pretrained · inference only" />
        <StatCard loading={L} icon={Database} label="Vector database" value={d ? `${fmtNum(d.vector_store.vectors)} vectors` : ''} sub={d ? `${d.vector_store.backend} · dim ${d.vector_store.dimension ?? '—'} · ${d.vector_store.status}` : ''} />
        <StatCard loading={L} icon={Workflow} label="ML activity" value={fmtNum(d?.ml?.classifications_run)} sub={d ? `${d.ml.labelled_examples} labels · ${d.ml.training_runs} training runs` : ''} />
        <StatCard loading={L} icon={Network} label="Topic clusters" value={fmtNum(Object.keys(d?.topic_clusters || {}).length)} sub="K-Means over chunks" />
      </div>

      <div className="mt-5 grid gap-4 lg:grid-cols-3">
        <Card className="p-4 lg:col-span-2">
          <div className="mb-3 font-medium">Uploads (last 14 days)</div>
          {L ? <Skeleton className="h-56" /> : d?.uploads_per_day?.length ? (
            <ResponsiveContainer width="100%" height={230}>
              <BarChart data={d.uploads_per_day}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--line)" />
                <XAxis dataKey="date" tick={{ fontSize: 11, fill: 'var(--muted)' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: 'var(--muted)' }} />
                <Tooltip {...ChartTooltip} />
                <RBar dataKey="count" fill="#6366f1" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          ) : <Empty icon={Upload} title="No uploads yet" hint="Upload documents to see activity." />}
        </Card>
        <Card className="p-4">
          <div className="mb-3 font-medium">File types</div>
          {L ? <Skeleton className="h-56" /> : Object.keys(d?.by_file_type || {}).length ? (
            <ResponsiveContainer width="100%" height={230}>
              <PieChart>
                <Pie data={toChartData(d.by_file_type)} dataKey="value" nameKey="name" innerRadius={50} outerRadius={85} paddingAngle={3}>
                  {toChartData(d.by_file_type).map((_, i) => <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />)}
                </Pie>
                <Tooltip {...ChartTooltip} />
              </PieChart>
            </ResponsiveContainer>
          ) : <Empty title="No documents" />}
        </Card>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Card className="p-4">
          <div className="mb-3 font-medium">Predicted topics (ML)</div>
          {Object.keys(d?.ml?.predicted_topics || {}).length ? (
            <ResponsiveContainer width="100%" height={200}>
              <BarChart data={toChartData(d.ml.predicted_topics)} layout="vertical">
                <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11, fill: 'var(--muted)' }} />
                <YAxis type="category" dataKey="name" width={110} tick={{ fontSize: 11, fill: 'var(--muted)' }} />
                <Tooltip {...ChartTooltip} />
                <RBar dataKey="value" fill="#8b5cf6" radius={[0, 6, 6, 0]} />
              </BarChart>
            </ResponsiveContainer>
          ) : <Empty icon={Workflow} title="No classifications yet" hint="Label documents, train and classify in the ML Lab." />}
        </Card>
        <Card className="p-4">
          <div className="mb-3 flex items-center justify-between font-medium">Recent conversations
            <Link to="/history" className="text-xs text-brand-500">View all</Link></div>
          {d?.recent_conversations?.length ? (
            <div className="space-y-1">
              {d.recent_conversations.map((c) => (
                <Link key={c.id} to={`/chat/${c.id}`} className="flex items-center gap-2 rounded-lg px-2 py-2 text-sm hover:bg-slate-100 dark:hover:bg-white/5">
                  <MessageSquare size={14} className="text-brand-500" />
                  <span className="flex-1 truncate">{c.title}</span><span className="muted text-xs">{timeAgo(c.updated_at)}</span>
                </Link>
              ))}
            </div>
          ) : <Empty icon={Sparkles} title="No conversations" hint="Ask your first question."><Link to="/chat" className="btn-primary mt-2">Start a chat</Link></Empty>}
        </Card>
        <Card className="p-4">
          <div className="mb-3 font-medium">Integrations</div>
          {L ? <Skeleton className="h-32" /> : <Integrations d={d} />}
        </Card>
      </div>
    </PageWrap>
  )
}
