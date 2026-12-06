import { useCallback, useEffect, useRef, useState } from 'react'
import { useLocation, useParams } from 'react-router-dom'
import { motion } from 'framer-motion'
import {
  BookOpen, ExternalLink, FileText, Globe, Layers, PanelRight, Paperclip, RefreshCw, Send, SlidersHorizontal, Sparkles, Square, User,
} from 'lucide-react'
import Markdown, { CopyButton } from '../components/Markdown'
import { Badge, Button, MultiPick, Note, Select, Spinner } from '../components/ui'
import { useApp } from '../context/AppContext'
import { useAsync } from '../hooks/useAsync'
import { api, errMsg, streamChat } from '../services/api'
import { cx } from '../components/ui'

const MODES = [
  { id: 'document', label: 'Document', icon: FileText, hint: 'Answer from uploaded documents' },
  { id: 'web', label: 'Web research', icon: Globe, hint: 'Search online (needs Tavily key)' },
  { id: 'combined', label: 'Combined', icon: Layers, hint: 'Documents + web together' },
]
const SUGGESTIONS = [
  'Summarise the key ideas across my uploaded documents.',
  'Explain supervised learning and compare it with unsupervised learning using my uploaded lectures.',
  'What are the most important definitions I should memorise?',
  'Create 5 exam-style questions from my documents.',
]

function SourceCard({ s, active }) {
  return (
    <div id={`src-${s.index}`} className={cx('rounded-xl border p-3 text-sm transition', active && 'ring-2 ring-brand-500')} style={{ borderColor: 'var(--line)' }}>
      <div className="mb-1 flex items-center gap-2">
        <span className="cite !mx-0">{s.index}</span>
        {s.type === 'web' ? (
          <a href={s.url} target="_blank" rel="noreferrer" className="flex min-w-0 items-center gap-1 font-medium text-brand-500 hover:underline">
            <span className="truncate">{s.title || s.url}</span><ExternalLink size={12} className="shrink-0" /></a>
        ) : (
          <span className="min-w-0 flex-1 truncate font-medium">{s.filename}{s.page ? ` · p.${s.page}` : ''}</span>
        )}
        {s.type === 'document' && <Badge className="shrink-0">{(s.similarity * 100).toFixed(0)}% match</Badge>}
        {s.type === 'web' && <Badge className="shrink-0 !bg-sky-500/15 !text-sky-500">web</Badge>}
      </div>
      {s.heading && <div className="muted mb-1 text-xs">{s.heading}</div>}
      <p className="muted line-clamp-4 text-xs leading-5">{s.snippet}</p>
    </div>
  )
}

function Message({ m, last, onRegenerate, onCite, busy }) {
  const user = m.role === 'user'
  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className={cx('flex gap-3', user && 'justify-end')}>
      {!user && <div className="mt-1 grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-brand-500 to-fuchsia-500"><Sparkles size={15} className="text-white" /></div>}
      <div className={cx('max-w-[88%] min-w-0', user && 'rounded-2xl rounded-tr-md bg-brand-500 px-4 py-2.5 text-white')}>
        {user ? <p className="whitespace-pre-wrap text-[15px]">{m.content}</p> : (
          <>
            {m.notes?.map((n, i) => <div key={i} className="mb-2"><Note tone="warn">{n}</Note></div>)}
            {m.content ? <Markdown streaming={m.streaming} onCite={onCite}>{m.content}</Markdown>
              : m.streaming && <div className="muted flex items-center gap-2 text-sm"><Spinner /> Retrieving context and thinking…</div>}
            {!m.streaming && m.content && (
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <CopyButton text={m.content} />
                {last && <Button className="!px-2 !py-1 text-xs" icon={RefreshCw} onClick={onRegenerate} disabled={busy}>Regenerate</Button>}
                {m.sources?.length > 0 && <span className="muted text-xs">{m.sources.length} source{m.sources.length > 1 ? 's' : ''}</span>}
              </div>
            )}
          </>
        )}
      </div>
      {user && <div className="mt-1 grid h-8 w-8 shrink-0 place-items-center rounded-xl border" style={{ borderColor: 'var(--line)' }}><User size={15} /></div>}
    </motion.div>
  )
}

export default function Chat({ assistant }) {
  const { id: routeId } = useParams()
  const location = useLocation()
  const { toast } = useApp()
  const [messages, setMessages] = useState([])
  const [convId, setConvId] = useState(routeId || null)
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [mode, setMode] = useState(assistant ? 'combined' : 'document')
  const [docIds, setDocIds] = useState([])
  const [style, setStyle] = useState('')
  const [instructions, setInstructions] = useState('')
  const [topK, setTopK] = useState(6)
  const [threshold, setThreshold] = useState(0.2)
  const [showOpts, setShowOpts] = useState(false)
  const [showSources, setShowSources] = useState(true)
  const [activeSrc, setActiveSrc] = useState(null)
  const abortRef = useRef(null)
  const endRef = useRef(null)
  const fileRef = useRef(null)

  const docs = useAsync(() => api.documents({ status: 'processed' }))
  const styles = useAsync(api.styles)
  const research = useAsync(api.researchStatus)

  // reset on "New chat" / load existing conversation
  useEffect(() => {
    setError(null)
    if (routeId) {
      setConvId(routeId)
      api.conversation(routeId).then((c) => {
        setMode(c.mode || 'document')
        setMessages(c.messages.map((m) => ({ role: m.role, content: m.content, sources: m.sources, notes: m.meta?.notes })))
      }).catch((e) => setError(errMsg(e)))
    } else {
      setConvId(null); setMessages([])
      setMode(assistant ? 'combined' : 'document')
    }
  }, [routeId, location.state?.fresh, assistant])

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: 'smooth' }) }, [messages])

  const lastSources = [...messages].reverse().find((m) => m.role === 'assistant' && m.sources?.length)?.sources || []

  const run = useCallback(async (text, regenerate = false) => {
    setBusy(true); setError(null)
    const ctrl = new AbortController()
    abortRef.current = ctrl
    setMessages((prev) => {
      const base = regenerate && prev.at(-1)?.role === 'assistant' ? prev.slice(0, -1) : [...prev, { role: 'user', content: text }]
      return [...base, { role: 'assistant', content: '', streaming: true, sources: [] }]
    })
    const patchLast = (fn) => setMessages((prev) => prev.map((m, i) => (i === prev.length - 1 ? fn(m) : m)))
    await streamChat({
      message: text, conversation_id: convId, mode, regenerate,
      document_ids: docIds.length ? docIds : null,
      style: style || null, instructions: instructions || null, top_k: Number(topK), threshold: Number(threshold),
    }, {
      signal: ctrl.signal,
      onMeta: (ev) => {
        if (ev.conversation_id && !convId) { setConvId(ev.conversation_id); window.history.replaceState(null, '', `/chat/${ev.conversation_id}`) }
        patchLast((m) => ({ ...m, sources: ev.sources, notes: ev.notes }))
      },
      onToken: (t) => patchLast((m) => ({ ...m, content: m.content + t })),
      onDone: () => patchLast((m) => ({ ...m, streaming: false })),
      onError: (msg) => { setError(msg); patchLast((m) => ({ ...m, streaming: false })) },
    })
    patchLast((m) => ({ ...m, streaming: false }))
    setBusy(false)
  }, [convId, mode, docIds, style, instructions, topK, threshold])

  const send = (text = input) => {
    const t = text.trim()
    if (!t || busy) return
    setInput('')
    run(t)
  }
  const regenerate = () => {
    const lastUser = [...messages].reverse().find((m) => m.role === 'user')
    if (lastUser && convId) run(lastUser.content, true)
  }
  const stop = () => abortRef.current?.abort()

  const upload = async (files) => {
    if (!files?.length) return
    try {
      const r = await api.uploadDocuments([...files], 'Uncategorized')
      toast(`Uploaded ${r.accepted.length} file(s); processing in background.`, 'success')
      r.rejected.forEach((x) => toast(`${x.filename}: ${x.reason}`, 'error'))
      setTimeout(docs.reload, 4000)
    } catch (e) { toast(errMsg(e), 'error') }
  }

  const webMissing = mode !== 'document' && research.data && !research.data.web_search_configured
  const processed = docs.data?.documents || []
  const empty = messages.length === 0

  return (
    <div className="flex h-full min-h-0">
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="scroll-thin flex-1 overflow-y-auto px-4 py-6 md:px-8">
          <div className="mx-auto max-w-3xl space-y-6">
            {empty ? (
              <div className="pt-8 text-center md:pt-16">
                <div className="mx-auto mb-4 grid h-14 w-14 place-items-center rounded-2xl bg-gradient-to-br from-brand-500 to-fuchsia-500 shadow-glow"><Sparkles className="text-white" /></div>
                <h1 className="text-3xl font-semibold tracking-tight">{assistant ? 'AI Research Assistant' : 'Ask your documents anything'}</h1>
                <p className="muted mx-auto mt-2 max-w-lg text-sm">Answers are grounded in retrieved passages with numbered citations. If your documents don’t cover it, the assistant says so.</p>
                {processed.length === 0 && !docs.loading && <div className="mx-auto mt-5 max-w-md"><Note tone="warn">No processed documents yet. Use the paperclip to upload some, or switch to Web research.</Note></div>}
                <div className="mx-auto mt-8 grid max-w-2xl gap-2 sm:grid-cols-2">
                  {SUGGESTIONS.map((s) => (
                    <button key={s} onClick={() => send(s)} className="card p-3 text-left text-sm transition hover:border-brand-500/60 hover:shadow-glow">{s}</button>
                  ))}
                </div>
              </div>
            ) : messages.map((m, i) => (
              <Message key={i} m={m} last={i === messages.length - 1} busy={busy} onRegenerate={regenerate}
                onCite={(n) => { setShowSources(true); setActiveSrc(n); setTimeout(() => document.getElementById(`src-${n}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 50) }} />
            ))}
            {error && (
              <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-500">
                {error}{/XAI_API_KEY|Grok|xAI/i.test(error) && <div className="muted mt-1 text-xs">Add XAI_API_KEY to backend/.env and restart the backend.</div>}
              </div>
            )}
            <div ref={endRef} />
          </div>
        </div>

        <div className="border-t px-4 py-3 md:px-8" style={{ borderColor: 'var(--line)' }}>
          <div className="mx-auto max-w-3xl">
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <div className="flex rounded-xl border p-0.5" style={{ borderColor: 'var(--line)' }}>
                {MODES.map((m) => (
                  <button key={m.id} title={m.hint} onClick={() => setMode(m.id)}
                    className={cx('flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition', mode === m.id ? 'bg-brand-500 text-white' : 'muted hover:text-current')}>
                    <m.icon size={13} />{m.label}
                  </button>))}
              </div>
              <Button className="!px-2.5 !py-1 text-xs" icon={SlidersHorizontal} onClick={() => setShowOpts((v) => !v)}>Options</Button>
              {docIds.length > 0 && <Badge>{docIds.length} doc filter</Badge>}
              <div className="flex-1" />
              <Button className="!px-2.5 !py-1 text-xs" icon={PanelRight} onClick={() => setShowSources((v) => !v)}>Sources</Button>
            </div>
            {webMissing && <div className="mb-2"><Note tone="warn">Web search is not configured on the server (TAVILY_API_KEY). Answers will not include live web results.</Note></div>}
            {showOpts && (
              <div className="card mb-2 grid gap-3 p-3 md:grid-cols-2">
                <div><label className="label">Answer style</label>
                  <Select value={style} onChange={setStyle} options={[{ value: '', label: 'Default' }, ...Object.keys(styles.data?.styles || {}).map((k) => ({ value: k, label: styles.data.styles[k] }))]} /></div>
                <div><label className="label">Custom instructions</label>
                  <input className="input" placeholder="e.g. Use bullet points and keep it under 200 words" value={instructions} onChange={(e) => setInstructions(e.target.value)} maxLength={1500} /></div>
                <div><label className="label">Top-K passages: {topK}</label><input type="range" min="1" max="20" value={topK} onChange={(e) => setTopK(e.target.value)} className="w-full accent-indigo-500" /></div>
                <div><label className="label">Similarity threshold: {Number(threshold).toFixed(2)}</label><input type="range" min="0" max="0.8" step="0.05" value={threshold} onChange={(e) => setThreshold(e.target.value)} className="w-full accent-indigo-500" /></div>
                <div className="md:col-span-2"><label className="label">Restrict to documents (none = search all)</label>
                  <MultiPick items={processed.map((d) => ({ id: d.id, label: d.filename }))} value={docIds} onChange={setDocIds} empty="No processed documents" /></div>
              </div>
            )}
            <div className="card flex items-end gap-2 p-2">
              <input ref={fileRef} type="file" multiple hidden onChange={(e) => { upload(e.target.files); e.target.value = '' }} />
              <button className="btn-ghost !p-2" title="Upload documents" onClick={() => fileRef.current?.click()}><Paperclip size={17} /></button>
              <textarea rows={1} value={input} onChange={(e) => setInput(e.target.value)} placeholder="Ask a question about your documents…"
                onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send() } }}
                className="max-h-40 min-h-[40px] flex-1 resize-none bg-transparent px-2 py-2 text-sm outline-none" />
              {busy ? <Button variant="danger" icon={Square} onClick={stop}>Stop</Button>
                : <Button variant="primary" icon={Send} onClick={() => send()} disabled={!input.trim()}>Send</Button>}
            </div>
          </div>
        </div>
      </div>

      {showSources && (
        <aside className="scroll-thin hidden w-80 shrink-0 overflow-y-auto border-l p-4 xl:block" style={{ borderColor: 'var(--line)' }}>
          <div className="mb-3 flex items-center gap-2 font-medium"><BookOpen size={16} className="text-brand-500" />Retrieved sources</div>
          {lastSources.length === 0 ? <p className="muted text-sm">Sources used for the latest answer appear here. Click a citation chip [n] to jump to its source.</p>
            : <div className="space-y-2">{lastSources.map((s) => <SourceCard key={s.index} s={s} active={activeSrc === s.index} />)}</div>}
        </aside>
      )}
    </div>
  )
}
