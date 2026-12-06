import { useCallback, useEffect, useRef, useState } from 'react'
import { useLocation, useParams } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { BookOpen, ExternalLink, FileText, Globe, Layers, PanelRight, Paperclip, RefreshCw, Send, SlidersHorizontal, Square } from 'lucide-react'
import Markdown, { CopyButton } from '../components/Markdown'
import { Badge, Button, Dots, MultiPick, Note, Select } from '../components/ui'
import { LogoMark } from '../layouts/AppLayout'
import { useApp } from '../context/AppContext'
import { useAsync } from '../hooks/useAsync'
import { api, errMsg, streamChat } from '../services/api'
import { cx } from '../components/ui'

const EASE = [0.22, 1, 0.36, 1]
const MODES = [
  { id: 'document', label: 'Documents', icon: FileText },
  { id: 'web', label: 'Web', icon: Globe },
  { id: 'combined', label: 'Both', icon: Layers },
]
const SUGGESTIONS = [
  'Summarise my documents',
  'Compare the main topics',
  'List the key definitions',
  'Write 5 exam questions',
]

function SourceCard({ s, active }) {
  return (
    <motion.div layout initial={{ opacity: 0, x: 14 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.4, delay: Math.min(s.index, 6) * 0.05, ease: EASE }}
      id={`src-${s.index}`} className={cx('rounded-xl border p-3.5 text-sm transition', active && 'shadow-glow')}
      style={{ borderColor: active ? 'rgba(200,162,76,.7)' : 'var(--line)' }}>
      <div className="mb-1.5 flex items-center gap-2">
        <span className="cite !mx-0">{s.index}</span>
        {s.type === 'web' ? (
          <a href={s.url} target="_blank" rel="noreferrer" className="flex min-w-0 items-center gap-1 font-medium text-brand-500 hover:underline">
            <span className="truncate">{s.title || s.url}</span><ExternalLink size={12} className="shrink-0" /></a>
        ) : (
          <span className="min-w-0 flex-1 truncate font-medium">{s.filename}{s.page ? ` · p.${s.page}` : ''}</span>
        )}
        {s.type === 'document' && <Badge className="shrink-0">{(s.similarity * 100).toFixed(0)}%</Badge>}
        {s.type === 'web' && <Badge className="shrink-0">Web</Badge>}
      </div>
      <p className="muted line-clamp-4 text-xs leading-5">{s.snippet}</p>
    </motion.div>
  )
}

function Message({ m, last, onRegenerate, onCite, busy }) {
  const user = m.role === 'user'
  return (
    <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.45, ease: EASE }} className={cx('flex gap-3', user && 'justify-end')}>
      {!user && <div className="mt-1 shrink-0"><LogoMark size={26} /></div>}
      <div className={cx('max-w-[88%] min-w-0', user && 'rounded-2xl rounded-tr-sm px-4 py-2.5 font-medium text-[#1a1408]')}
        style={user ? { background: 'linear-gradient(135deg,#e6d08c,#c8a24c 55%,#a8822f)' } : undefined}>
        {user ? <p className="whitespace-pre-wrap text-[15px]">{m.content}</p> : (
          <>
            {m.notes?.map((n, i) => <div key={i} className="mb-2"><Note tone="warn">{n}</Note></div>)}
            {m.content ? <Markdown streaming={m.streaming} onCite={onCite}>{m.content}</Markdown>
              : m.streaming && <div className="py-2"><Dots /></div>}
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
  const scrollRef = useRef(null)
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

  useEffect(() => { const el = scrollRef.current; if (el) el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' }) }, [messages])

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
      toast(`${r.accepted.length} file(s) uploaded`, 'success')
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
        <div ref={scrollRef} className="scroll-thin flex-1 overflow-y-auto px-5 py-8 md:px-10">
          <div className="mx-auto max-w-3xl space-y-7">
            {empty ? (
              <div className="pt-10 text-center md:pt-20">
                <motion.div animate={{ y: [0, -8, 0] }} transition={{ duration: 6, repeat: Infinity, ease: 'easeInOut' }} className="mx-auto mb-6 w-fit"><LogoMark size={64} /></motion.div>
                <motion.h1 initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7, ease: EASE }}
                  className="font-display text-5xl font-semibold md:text-6xl">Ask <span className="gradient-text">anything</span></motion.h1>
                <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.3 }} className="muted mt-3 text-base">Answers come from your documents.</motion.p>
                {processed.length === 0 && !docs.loading && <div className="mx-auto mt-6 max-w-sm"><Note tone="warn">No documents yet. Use the paperclip to add one.</Note></div>}
                <div className="mx-auto mt-10 grid max-w-xl gap-3 sm:grid-cols-2">
                  {SUGGESTIONS.map((s, i) => (
                    <motion.button key={s} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.35 + i * 0.08, duration: 0.5, ease: EASE }}
                      onClick={() => send(s)} className="card card-hover px-4 py-3.5 text-left text-sm">{s}</motion.button>
                  ))}
                </div>
              </div>
            ) : messages.map((m, i) => (
              <Message key={i} m={m} last={i === messages.length - 1} busy={busy} onRegenerate={regenerate}
                onCite={(n) => { setShowSources(true); setActiveSrc(n); setTimeout(() => document.getElementById(`src-${n}`)?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 50) }} />
            ))}
            {error && (
              <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-400">
                {error}{/XAI_API_KEY|Grok|xAI/i.test(error) && <div className="muted mt-1 text-xs">Check the AI key in backend/.env.</div>}
              </div>
            )}
          </div>
        </div>

        <div className="border-t px-5 py-4 md:px-10" style={{ borderColor: 'var(--line)', background: 'var(--bg)' }}>
          <div className="mx-auto max-w-3xl">
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <div className="flex rounded-xl border p-0.5" style={{ borderColor: 'var(--line)' }}>
                {MODES.map((m) => (
                  <button key={m.id} onClick={() => setMode(m.id)}
                    className={cx('relative flex items-center gap-1.5 rounded-[10px] px-3 py-1.5 text-xs font-medium transition-colors', mode === m.id ? 'text-[#1a1408]' : 'muted hover:text-current')}>
                    {mode === m.id && <motion.span layoutId="mode-pill" transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                      className="absolute inset-0 rounded-[10px]" style={{ background: 'linear-gradient(135deg,#e6d08c,#c8a24c 55%,#a8822f)' }} />}
                    <span className="relative flex items-center gap-1.5"><m.icon size={13} strokeWidth={1.7} />{m.label}</span>
                  </button>))}
              </div>
              <Button className="!px-3 !py-1.5 text-xs" icon={SlidersHorizontal} onClick={() => setShowOpts((v) => !v)}>Options</Button>
              {docIds.length > 0 && <Badge>{docIds.length} selected</Badge>}
              <div className="flex-1" />
              <Button className="!px-3 !py-1.5 text-xs" icon={PanelRight} onClick={() => setShowSources((v) => !v)}>Sources</Button>
            </div>
            {webMissing && <div className="mb-2"><Note tone="warn">Web search is not set up.</Note></div>}
            <AnimatePresence>
              {showOpts && (
                <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
                  <div className="card mb-3 grid gap-4 p-4 md:grid-cols-2">
                    <div><label className="label">Style</label>
                      <Select value={style} onChange={setStyle} options={[{ value: '', label: 'Default' }, ...Object.keys(styles.data?.styles || {}).map((k) => ({ value: k, label: styles.data.styles[k] }))]} /></div>
                    <div><label className="label">Instructions</label>
                      <input className="input" placeholder="e.g. Keep it short" value={instructions} onChange={(e) => setInstructions(e.target.value)} maxLength={1500} /></div>
                    <div><label className="label">Passages: {topK}</label><input type="range" min="1" max="20" value={topK} onChange={(e) => setTopK(e.target.value)} className="w-full" /></div>
                    <div><label className="label">Strictness: {Number(threshold).toFixed(2)}</label><input type="range" min="0" max="0.8" step="0.05" value={threshold} onChange={(e) => setThreshold(e.target.value)} className="w-full" /></div>
                    <div className="md:col-span-2"><label className="label">Only these documents</label>
                      <MultiPick items={processed.map((d) => ({ id: d.id, label: d.filename }))} value={docIds} onChange={setDocIds} empty="No documents" /></div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
            <div className="card flex items-end gap-2 p-2 transition focus-within:border-brand-500/60 focus-within:shadow-glow">
              <input ref={fileRef} type="file" multiple hidden onChange={(e) => { upload(e.target.files); e.target.value = '' }} />
              <button className="btn-ghost !border-transparent !p-2" title="Add documents" onClick={() => fileRef.current?.click()}><Paperclip size={17} strokeWidth={1.5} /></button>
              <textarea rows={1} value={input} onChange={(e) => setInput(e.target.value)} placeholder="Ask a question"
                onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send() } }}
                className="max-h-40 min-h-[40px] flex-1 resize-none bg-transparent px-2 py-2 text-sm outline-none placeholder:opacity-60" />
              {busy ? <Button variant="danger" icon={Square} onClick={stop}>Stop</Button>
                : <Button variant="primary" icon={Send} onClick={() => send()} disabled={!input.trim()}>Send</Button>}
            </div>
          </div>
        </div>
      </div>

      <AnimatePresence>
        {showSources && (
          <motion.aside initial={{ opacity: 0, width: 0 }} animate={{ opacity: 1, width: 320 }} exit={{ opacity: 0, width: 0 }} transition={{ duration: 0.35, ease: EASE }}
            className="scroll-thin hidden shrink-0 overflow-y-auto overflow-x-hidden border-l xl:block" style={{ borderColor: 'var(--line)', background: 'var(--surface)' }}>
            <div className="w-80 p-5">
              <div className="mb-4 flex items-center gap-2"><BookOpen size={14} strokeWidth={1.6} className="text-brand-500" /><span className="label !mb-0">Sources</span></div>
              {lastSources.length === 0 ? <p className="muted text-sm">Sources appear here.</p>
                : <div className="space-y-2.5">{lastSources.map((s) => <SourceCard key={s.index} s={s} active={activeSrc === s.index} />)}</div>}
            </div>
          </motion.aside>
        )}
      </AnimatePresence>
    </div>
  )
}
