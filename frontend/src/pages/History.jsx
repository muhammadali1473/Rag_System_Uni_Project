import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ExternalLink, Globe, MessageSquare, Search, Trash2 } from 'lucide-react'
import { PageWrap } from '../layouts/AppLayout'
import { Badge, Button, Card, Empty, ErrorNote, Note, PageHeader, Skeleton } from '../components/ui'
import Markdown from '../components/Markdown'
import { useApp } from '../context/AppContext'
import { useAsync } from '../hooks/useAsync'
import { api, errMsg } from '../services/api'
import { timeAgo } from '../utils/format'

export default function History() {
  const { toast } = useApp()
  const conv = useAsync(api.conversations)
  const status = useAsync(api.researchStatus)
  const [query, setQuery] = useState('')
  const [synth, setSynth] = useState(true)
  const [loading, setLoading] = useState(false)
  const [res, setRes] = useState(null)

  const search = async () => {
    if (query.trim().length < 2) return
    setLoading(true); setRes(null)
    try { setRes(await api.researchSearch({ query, max_results: 6, synthesize: synth })) } catch (e) { toast(errMsg(e), 'error') } finally { setLoading(false) }
  }
  const del = async (id) => {
    if (!window.confirm('Delete this conversation?')) return
    try { await api.deleteConversation(id); conv.reload() } catch (e) { toast(errMsg(e), 'error') }
  }
  const list = conv.data?.conversations || []

  return (
    <PageWrap>
      <PageHeader title="Research History" subtitle="Your saved conversations, plus a standalone web research panel." />
      <div className="grid gap-5 lg:grid-cols-5">
        <div className="lg:col-span-3">
          <div className="mb-2 font-medium">Conversations</div>
          <ErrorNote onRetry={conv.reload}>{conv.error}</ErrorNote>
          {conv.loading && !conv.data ? <div className="space-y-2">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-16" />)}</div>
            : list.length === 0 ? <Card><Empty icon={MessageSquare} title="No conversations yet" hint="Chats you have appear here."><Link to="/chat" className="btn-primary mt-2">Start a chat</Link></Empty></Card>
              : <div className="space-y-2">{list.map((c) => (
                <Card key={c.id} className="flex items-center gap-3 p-3 transition hover:border-brand-500/60">
                  <Link to={`/chat/${c.id}`} className="flex min-w-0 flex-1 items-center gap-3">
                    <div className="rounded-xl bg-brand-500/10 p-2 text-brand-500"><MessageSquare size={16} /></div>
                    <div className="min-w-0"><div className="truncate font-medium">{c.title}</div><div className="muted text-xs">{c.message_count} messages · {timeAgo(c.updated_at)}</div></div>
                  </Link>
                  <Badge>{c.mode}</Badge>
                  <button className="text-rose-500" onClick={() => del(c.id)}><Trash2 size={16} /></button>
                </Card>))}</div>}
        </div>

        <div className="lg:col-span-2">
          <div className="mb-2 flex items-center justify-between font-medium"><span className="flex items-center gap-2"><Globe size={16} className="text-brand-500" />Web research</span>
            {status.data && <Badge className={status.data.web_search_configured ? '!bg-emerald-500/15 !text-emerald-500' : '!bg-amber-500/15 !text-amber-500'}>{status.data.web_search_configured ? 'Tavily ready' : 'not configured'}</Badge>}</div>
          <Card className="p-4">
            {status.data && !status.data.web_search_configured && <div className="mb-3"><Note tone="warn">No search provider configured. Set TAVILY_API_KEY in backend/.env — until then no live research can be performed.</Note></div>}
            <div className="flex gap-2"><input className="input" placeholder="Search the web…" value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && search()} />
              <Button variant="primary" icon={Search} loading={loading} onClick={search}>Search</Button></div>
            <label className="mt-2 flex items-center gap-2 text-sm"><input type="checkbox" className="accent-indigo-500" checked={synth} onChange={(e) => setSynth(e.target.checked)} />Synthesize an answer with Grok</label>
            {res && (
              <div className="mt-4 space-y-3">
                {!res.performed && <Note tone="warn">Live search was NOT performed. {res.reason}</Note>}
                {res.synthesis && <Card className="p-3"><Markdown>{res.synthesis}</Markdown></Card>}
                {res.synthesis_error && <Note tone="warn">{res.synthesis_error}</Note>}
                {res.results.map((r, i) => (
                  <a key={i} href={r.url} target="_blank" rel="noreferrer" className="block rounded-xl border p-3 text-sm transition hover:border-brand-500/60" style={{ borderColor: 'var(--line)' }}>
                    <div className="flex items-center gap-1 font-medium text-brand-500"><span className="cite !mx-0">{i + 1}</span><span className="truncate">{r.title}</span><ExternalLink size={12} className="shrink-0" /></div>
                    <div className="muted truncate text-xs">{r.url}</div><p className="muted mt-1 line-clamp-3 text-xs">{r.snippet}</p></a>))}
              </div>)}
          </Card>
        </div>
      </div>
    </PageWrap>
  )
}
