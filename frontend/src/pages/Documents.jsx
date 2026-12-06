import { useCallback, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import {
  CheckSquare, Download, FileText, GitCompare, HelpCircle, LayoutGrid, List, RefreshCw, ScanText, Search, Square, Tag, Trash2,
  UploadCloud, Wand2, X,
} from 'lucide-react'
import { PageWrap } from '../layouts/AppLayout'
import { Bar, Badge, Button, Card, Drawer, Empty, ErrorNote, Note, PageHeader, Progress, Select, Skeleton, Spinner, cx } from '../components/ui'
import Markdown from '../components/Markdown'
import { useApp } from '../context/AppContext'
import { useAsync, useDebounced, usePolling } from '../hooks/useAsync'
import { api, errMsg } from '../services/api'
import { STATUS_STYLE, fmtBytes, fmtNum, pct, timeAgo } from '../utils/format'

const ACCEPT = '.pdf,.ppt,.pptx,.doc,.docx,.txt,.csv,.xlsx,.xls,.md,.markdown,.json,.html,.htm,.rtf,.png,.jpg,.jpeg,.tiff,.bmp'
const SUMMARY_FORMATS = ['paragraph', 'bullets', 'key_points', 'concepts', 'definitions', 'topics', 'research_explanation', 'exam_notes']
const QUESTION_KINDS = ['mcq', 'short', 'long', 'flashcards', 'exam_notes']

function StatusBadge({ d }) {
  return <span className={cx('chip', STATUS_STYLE[d.status])}>{d.status}{d.status === 'processing' || d.status === 'queued' ? ` ${d.progress}%` : ''}</span>
}

/* ---------------- detail drawer ---------------- */
function DocDetail({ id, onClose, onChanged, categories }) {
  const { toast } = useApp()
  const { data: d, loading, error, reload } = useAsync(() => api.document(id), [id])
  const mlCats = useAsync(api.mlCategories)
  const [tab, setTab] = useState('text')
  const [cls, setCls] = useState(null)
  const [busy, setBusy] = useState('')
  const [cat, setCat] = useState('')
  const [label, setLabel] = useState('Machine Learning')

  const wrap = (name, fn) => async () => {
    setBusy(name)
    try { await fn() } catch (e) { toast(errMsg(e), 'error') } finally { setBusy('') }
  }
  const classify = wrap('classify', async () => { setCls(await api.classify({ document_id: id })); onChanged(); reload() })
  const addLabel = wrap('label', async () => { await api.addLabel({ document_id: id, label }); toast(`Labelled as ${label}. Train the model in the ML Lab.`, 'success'); onChanged(); reload() })
  const saveCat = wrap('cat', async () => { await api.patchDocument(id, { category: cat }); toast('Category updated', 'success'); onChanged(); reload() })
  const reprocess = wrap('re', async () => { await api.reprocess(id); toast('Reprocessing started', 'info'); onChanged(); reload() })

  return (
    <Drawer open onClose={onClose} title={d?.filename || 'Document'} width="max-w-3xl">
      {loading && !d ? <div className="space-y-3"><Skeleton className="h-6 w-1/2" /><Skeleton className="h-40" /></div> : error ? <ErrorNote onRetry={reload}>{error}</ErrorNote> : d && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <StatusBadge d={d} /><Badge>{d.file_type.toUpperCase()}</Badge><span className="muted">{fmtBytes(d.size_bytes)} · {d.page_count} pages/sections · {fmtNum(d.word_count)} words</span>
            {d.used_ocr && <Badge className="!bg-amber-500/15 !text-amber-500">OCR used</Badge>}
          </div>
          {d.error && <ErrorNote>{d.error}</ErrorNote>}
          {d.metadata?.warnings?.length > 0 && <Note tone="warn">{d.metadata.warnings.join(' ')}</Note>}

          <div className="flex flex-wrap gap-2">
            <a className="btn-ghost" href={api.fileUrl(d.id)}><Download size={15} />Download</a>
            <Button icon={RefreshCw} loading={busy === 're'} onClick={reprocess}>Reprocess</Button>
            <Button icon={ScanText} loading={busy === 'classify'} onClick={classify} disabled={d.status !== 'processed'}>Classify (ML)</Button>
          </div>

          <Card className="p-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <div><label className="label">Category</label>
                <div className="flex gap-2"><input className="input" list="cats" defaultValue={d.category} onChange={(e) => setCat(e.target.value)} />
                  <datalist id="cats">{categories.map((c) => <option key={c} value={c} />)}</datalist>
                  <Button icon={Tag} loading={busy === 'cat'} onClick={saveCat} disabled={!cat}>Save</Button></div></div>
              <div><label className="label">Training label (for the classifier)</label>
                <div className="flex gap-2"><Select value={label} onChange={setLabel} options={mlCats.data?.categories || ['Machine Learning']} />
                  <Button loading={busy === 'label'} onClick={addLabel} disabled={d.status !== 'processed'}>Label</Button></div>
                {d.user_label && <div className="muted mt-1 text-xs">Current label: {d.user_label}</div>}</div>
            </div>
            {(cls || d.predicted_label) && (
              <div className="mt-3 border-t pt-3" style={{ borderColor: 'var(--line)' }}>
                <div className="mb-2 text-sm">Predicted: <b>{cls?.label || d.predicted_label}</b> <span className="muted">· confidence {pct(cls?.confidence ?? d.predicted_confidence)}</span></div>
                {cls && <div className="space-y-2">{Object.entries(cls.probabilities).slice(0, 5).map(([k, v]) => <Bar key={k} label={k} value={v} />)}
                  <div className="muted text-xs">{cls.algorithm} · trained on {cls.trained_on_samples} samples</div></div>}
              </div>)}
          </Card>

          <div className="flex gap-1 border-b" style={{ borderColor: 'var(--line)' }}>
            {[['text', 'Extracted text'], ['chunks', `Chunks (${d.chunks.length})`], ['headings', `Headings (${d.headings.length})`], ['tables', `Tables (${d.tables.length})`], ['meta', 'Metadata']].map(([k, l]) => (
              <button key={k} onClick={() => setTab(k)} className={cx('border-b-2 px-3 py-2 text-sm font-medium', tab === k ? 'border-brand-500 text-brand-500' : 'muted border-transparent')}>{l}</button>))}
          </div>
          {tab === 'text' && <pre className="scroll-thin max-h-[50vh] overflow-auto whitespace-pre-wrap rounded-xl bg-slate-100 p-3 text-xs leading-5 dark:bg-black/30">{d.extracted_text?.slice(0, 20000) || '(no text)'}</pre>}
          {tab === 'chunks' && <div className="space-y-2">{d.chunks.slice(0, 60).map((c) => (
            <div key={c.id} className="rounded-xl border p-3 text-xs" style={{ borderColor: 'var(--line)' }}>
              <div className="muted mb-1 flex gap-2"><span>#{c.index}</span>{c.page && <span>page {c.page}</span>}<span>{c.tokens} tokens</span>{c.cluster_id != null && <Badge>cluster {c.cluster_id}</Badge>}</div>{c.text}</div>))}
            {d.chunks.length > 60 && <div className="muted text-xs">Showing first 60 of {d.chunks.length} chunks.</div>}</div>}
          {tab === 'headings' && (d.headings.length ? <ul className="space-y-1 text-sm">{d.headings.map((h, i) => <li key={i} style={{ paddingLeft: (h.level - 1) * 14 }}>{h.text} <span className="muted text-xs">p.{h.page}</span></li>)}</ul> : <Empty title="No headings detected" />)}
          {tab === 'tables' && (d.tables.length ? d.tables.map((t, i) => (
            <div key={i} className="mb-4 overflow-x-auto"><div className="muted mb-1 text-xs">Table {i + 1} · page/sheet {t.page}{t.sheet ? ` · ${t.sheet}` : ''}</div>
              <table className="w-full text-xs"><tbody>{t.rows.slice(0, 30).map((r, ri) => <tr key={ri} className={ri === 0 ? 'font-semibold' : ''}>{r.map((c, ci) => <td key={ci} className="border px-2 py-1" style={{ borderColor: 'var(--line)' }}>{c}</td>)}</tr>)}</tbody></table></div>
          )) : <Empty title="No tables extracted" />)}
          {tab === 'meta' && <pre className="overflow-auto rounded-xl bg-slate-100 p-3 text-xs dark:bg-black/30">{JSON.stringify(d.metadata, null, 2)}</pre>}
        </div>
      )}
    </Drawer>
  )
}

/* ---------------- intelligence modal ---------------- */
function IntelPanel({ ids, names, onClose }) {
  const { toast } = useApp()
  const [kind, setKind] = useState('summarize')
  const [fmt, setFmt] = useState('paragraph')
  const [qKind, setQKind] = useState('mcq')
  const [count, setCount] = useState(5)
  const [diff, setDiff] = useState('medium')
  const [method, setMethod] = useState('both')
  const [instr, setInstr] = useState('')
  const [loading, setLoading] = useState(false)
  const [out, setOut] = useState(null)

  const go = async () => {
    setLoading(true); setOut(null)
    try {
      if (kind === 'summarize') setOut({ md: (await api.summarize({ document_ids: ids, format: fmt, instructions: instr || null })).output })
      else if (kind === 'questions') setOut({ md: (await api.generateQuestions({ document_ids: ids, kind: qKind, count: Number(count), difficulty: diff })).output })
      else {
        const r = await api.compare({ document_ids: ids, method, explain: true })
        setOut({ md: r.explanation, err: r.explanation_error, compare: r })
      }
    } catch (e) { toast(errMsg(e), 'error') } finally { setLoading(false) }
  }
  return (
    <Drawer open onClose={onClose} title={`Document intelligence · ${ids.length} selected`} width="max-w-3xl">
      <div className="space-y-4">
        <div className="muted text-xs">{names.join(', ')}</div>
        <div className="flex gap-2">
          {[['summarize', Wand2, 'Summarize'], ['questions', HelpCircle, 'Questions'], ['compare', GitCompare, 'Compare']].map(([k, I, l]) => (
            <Button key={k} variant={kind === k ? 'primary' : 'ghost'} icon={I} onClick={() => { setKind(k); setOut(null) }} disabled={k === 'compare' && ids.length < 2}>{l}</Button>))}
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          {kind === 'summarize' && <><div className="sm:col-span-1"><label className="label">Output format</label><Select value={fmt} onChange={setFmt} options={SUMMARY_FORMATS} /></div>
            <div className="sm:col-span-2"><label className="label">Extra instructions</label><input className="input" value={instr} onChange={(e) => setInstr(e.target.value)} placeholder="optional" /></div></>}
          {kind === 'questions' && <><div><label className="label">Type</label><Select value={qKind} onChange={setQKind} options={QUESTION_KINDS} /></div>
            <div><label className="label">Count</label><input type="number" min="1" max="25" className="input" value={count} onChange={(e) => setCount(e.target.value)} /></div>
            <div><label className="label">Difficulty</label><Select value={diff} onChange={setDiff} options={['easy', 'medium', 'hard']} /></div></>}
          {kind === 'compare' && <div><label className="label">Similarity method</label><Select value={method} onChange={setMethod} options={['both', 'tfidf', 'semantic']} /></div>}
        </div>
        <Button variant="primary" loading={loading} onClick={go} icon={Wand2}>Run</Button>
        {loading && <div className="muted flex items-center gap-2 text-sm"><Spinner /> Working…</div>}
        {out?.compare && (
          <Card className="p-3">
            <div className="mb-2 text-sm font-medium">Measured similarity (real scores)</div>
            <div className="space-y-2">{out.compare.pairs.map((p, i) => (
              <div key={i} className="rounded-xl border p-3 text-sm" style={{ borderColor: 'var(--line)' }}>
                <div className="mb-1 font-medium">{p.a} ↔ {p.b}</div>
                {p.tfidf_cosine != null && <Bar label="TF-IDF cosine" value={p.tfidf_cosine} />}
                {p.semantic_cosine != null && <div className="mt-2"><Bar label="Semantic cosine (MiniLM)" value={p.semantic_cosine} /></div>}
                {p.shared_terms?.length > 0 && <div className="mt-2 flex flex-wrap gap-1">{p.shared_terms.map((t) => <Badge key={t}>{t}</Badge>)}</div>}
              </div>))}</div>
          </Card>)}
        {out?.err && <Note tone="warn">{out.err}</Note>}
        {out?.md && <Card className="p-4"><Markdown>{out.md}</Markdown></Card>}
      </div>
    </Drawer>
  )
}

/* ---------------- upload zone ---------------- */
function UploadZone({ onUploaded }) {
  const { toast } = useApp()
  const [drag, setDrag] = useState(false)
  const [queue, setQueue] = useState([])
  const [category, setCategory] = useState('Uncategorized')
  const [rejected, setRejected] = useState([])
  const inputRef = useRef(null)

  const start = async (list) => {
    const files = [...list]
    if (!files.length) return
    const entry = { id: Math.random().toString(36).slice(2), names: files.map((f) => f.name), progress: 0 }
    setQueue((q) => [...q, entry])
    try {
      const r = await api.uploadDocuments(files, category, (p) => setQueue((q) => q.map((x) => (x.id === entry.id ? { ...x, progress: p } : x))))
      setRejected((x) => [...x, ...r.rejected])
      if (r.accepted.length) toast(`${r.accepted.length} file(s) uploaded — processing in the background`, 'success')
      onUploaded()
    } catch (e) { toast(errMsg(e), 'error') }
    setTimeout(() => setQueue((q) => q.filter((x) => x.id !== entry.id)), 1200)
  }

  return (
    <div>
      <div onDragOver={(e) => { e.preventDefault(); setDrag(true) }} onDragLeave={() => setDrag(false)}
        onDrop={(e) => { e.preventDefault(); setDrag(false); start(e.dataTransfer.files) }}
        onClick={() => inputRef.current?.click()}
        className={cx('card cursor-pointer border-2 border-dashed p-8 text-center transition', drag ? 'border-brand-500 bg-brand-500/10' : 'hover:border-brand-500/60')}>
        <input ref={inputRef} type="file" multiple accept={ACCEPT} hidden onChange={(e) => { start(e.target.files); e.target.value = '' }} />
        <motion.div animate={{ y: drag ? -4 : 0 }} className="mx-auto mb-3 grid h-12 w-12 place-items-center rounded-2xl bg-brand-500/15 text-brand-500"><UploadCloud /></motion.div>
        <div className="font-medium">Drop files here or click to browse</div>
        <div className="muted mt-1 text-xs">PDF · PPT/PPTX · DOC/DOCX · TXT · CSV · XLSX · Markdown · images (OCR) — multiple files supported</div>
        <div className="mt-3 flex items-center justify-center gap-2" onClick={(e) => e.stopPropagation()}>
          <span className="muted text-xs">Category:</span>
          <input className="input !w-48 !py-1" value={category} onChange={(e) => setCategory(e.target.value)} />
        </div>
      </div>
      <AnimatePresence>
        {queue.map((q) => (
          <motion.div key={q.id} initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="mt-2 overflow-hidden">
            <div className="card p-3 text-sm"><div className="mb-1 flex justify-between"><span className="truncate">{q.names.join(', ')}</span><span className="muted">{q.progress}%</span></div><Progress value={q.progress} /></div>
          </motion.div>))}
      </AnimatePresence>
      {rejected.length > 0 && (
        <div className="mt-2 space-y-1">{rejected.map((r, i) => (
          <div key={i} className="flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-500">
            <X size={14} /><b>{r.filename}</b> — {r.reason}
            <button className="ml-auto text-xs underline" onClick={() => setRejected((x) => x.filter((_, j) => j !== i))}>dismiss</button></div>))}</div>)}
    </div>
  )
}

/* ---------------- page ---------------- */
export default function Documents() {
  const { toast } = useApp()
  const [view, setView] = useState('grid')
  const [q, setQ] = useState('')
  const [status, setStatus] = useState('')
  const [category, setCategory] = useState('')
  const [ftype, setFtype] = useState('')
  const [selected, setSelected] = useState([])
  const [open, setOpen] = useState(null)
  const [intel, setIntel] = useState(false)
  const dq = useDebounced(q)
  const params = useMemo(() => ({ q: dq || undefined, status: status || undefined, category: category || undefined, file_type: ftype || undefined }), [dq, status, category, ftype])
  const { data, loading, error, reload } = useAsync(() => api.documents(params), [params])
  const all = useAsync(() => api.documents({}), [])
  const docs = data?.documents || []
  const refresh = useCallback(() => { reload(); all.reload() }, [reload, all])
  const active = docs.some((d) => d.status === 'processing' || d.status === 'queued')
  usePolling(reload, 2500, active)

  const categories = useMemo(() => [...new Set((all.data?.documents || []).map((d) => d.category))], [all.data])
  const types = useMemo(() => [...new Set((all.data?.documents || []).map((d) => d.file_type))], [all.data])
  const toggle = (id) => setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]))
  const del = async (d) => {
    if (!window.confirm(`Delete “${d.filename}”? Its chunks and vectors will be removed.`)) return
    try { const r = await api.deleteDocument(d.id); toast(`Deleted (${r.vectors_removed} vectors removed)`, 'success'); setSelected((s) => s.filter((x) => x !== d.id)); refresh() } catch (e) { toast(errMsg(e), 'error') }
  }
  const selDocs = docs.filter((d) => selected.includes(d.id))

  return (
    <PageWrap>
      <PageHeader title="My Documents" subtitle="Upload, process and explore your knowledge base. Extraction, chunking, embedding and indexing run in the background."
        actions={<>
          <Button icon={Wand2} variant="primary" disabled={!selDocs.some((d) => d.status === 'processed')} onClick={() => setIntel(true)}>Intelligence{selected.length ? ` (${selected.length})` : ''}</Button>
        </>} />
      <UploadZone onUploaded={refresh} />

      <div className="my-5 flex flex-wrap items-center gap-2">
        <div className="relative min-w-[200px] flex-1"><Search size={15} className="muted absolute left-3 top-3" /><input className="input !pl-9" placeholder="Search by filename…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <Select className="!w-36" value={status} onChange={setStatus} options={[{ value: '', label: 'All statuses' }, 'processed', 'processing', 'queued', 'failed']} />
        <Select className="!w-40" value={category} onChange={setCategory} options={[{ value: '', label: 'All categories' }, ...categories]} />
        <Select className="!w-32" value={ftype} onChange={setFtype} options={[{ value: '', label: 'All types' }, ...types]} />
        <div className="flex rounded-xl border p-0.5" style={{ borderColor: 'var(--line)' }}>
          {[['grid', LayoutGrid], ['table', List]].map(([k, I]) => <button key={k} onClick={() => setView(k)} className={cx('rounded-lg p-1.5', view === k ? 'bg-brand-500 text-white' : 'muted')}><I size={16} /></button>)}
        </div>
      </div>
      <ErrorNote onRetry={reload}>{error}</ErrorNote>

      {loading && !data ? <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-40" />)}</div>
        : docs.length === 0 ? <Card><Empty icon={FileText} title="No documents found" hint="Upload documents above to build your knowledge base." /></Card>
          : view === 'grid' ? (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {docs.map((d) => (
                <motion.div layout key={d.id} className={cx('card cursor-pointer p-4 transition hover:border-brand-500/60', selected.includes(d.id) && 'ring-2 ring-brand-500')} onClick={() => setOpen(d.id)}>
                  <div className="mb-2 flex items-start gap-2">
                    <button className="mt-0.5 text-brand-500" onClick={(e) => { e.stopPropagation(); toggle(d.id) }}>{selected.includes(d.id) ? <CheckSquare size={17} /> : <Square size={17} className="muted" />}</button>
                    <div className="min-w-0 flex-1"><div className="truncate font-medium">{d.filename}</div><div className="muted text-xs">{fmtBytes(d.size_bytes)} · {timeAgo(d.created_at)}</div></div>
                    <Badge>{d.file_type}</Badge>
                  </div>
                  <p className="muted mb-3 line-clamp-3 min-h-[3.75rem] text-xs leading-5">{d.status === 'failed' ? d.error : d.preview || 'Waiting for extraction…'}</p>
                  {(d.status === 'processing' || d.status === 'queued') && <Progress value={d.progress} className="mb-2" />}
                  <div className="flex flex-wrap items-center gap-1.5"><StatusBadge d={d} /><Badge className="!bg-slate-500/15 !text-slate-500 dark:!text-slate-300">{d.category}</Badge>
                    {d.predicted_label && <Badge className="!bg-fuchsia-500/15 !text-fuchsia-500">{d.predicted_label}</Badge>}
                    <button className="ml-auto text-rose-500" onClick={(e) => { e.stopPropagation(); del(d) }}><Trash2 size={15} /></button></div>
                </motion.div>))}
            </div>
          ) : (
            <Card className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead><tr className="muted border-b text-left text-xs uppercase" style={{ borderColor: 'var(--line)' }}>{['', 'File', 'Type', 'Category', 'Status', 'Pages', 'Words', 'ML label', 'Size', ''].map((h, i) => <th key={i} className="px-3 py-2">{h}</th>)}</tr></thead>
                <tbody>{docs.map((d) => (
                  <tr key={d.id} className="cursor-pointer border-b hover:bg-slate-100/60 dark:hover:bg-white/5" style={{ borderColor: 'var(--line)' }} onClick={() => setOpen(d.id)}>
                    <td className="px-3 py-2" onClick={(e) => { e.stopPropagation(); toggle(d.id) }}>{selected.includes(d.id) ? <CheckSquare size={16} className="text-brand-500" /> : <Square size={16} className="muted" />}</td>
                    <td className="max-w-[260px] truncate px-3 py-2 font-medium">{d.filename}</td><td className="px-3 py-2">{d.file_type}</td><td className="px-3 py-2">{d.category}</td>
                    <td className="px-3 py-2"><StatusBadge d={d} /></td><td className="px-3 py-2 tabular-nums">{d.page_count}</td><td className="px-3 py-2 tabular-nums">{fmtNum(d.word_count)}</td>
                    <td className="px-3 py-2">{d.predicted_label ? `${d.predicted_label} (${pct(d.predicted_confidence, 0)})` : '—'}</td><td className="px-3 py-2">{fmtBytes(d.size_bytes)}</td>
                    <td className="px-3 py-2"><button className="text-rose-500" onClick={(e) => { e.stopPropagation(); del(d) }}><Trash2 size={15} /></button></td>
                  </tr>))}</tbody>
              </table>
            </Card>)}

      {open && <DocDetail id={open} onClose={() => setOpen(null)} onChanged={refresh} categories={categories} />}
      {intel && <IntelPanel ids={selDocs.filter((d) => d.status === 'processed').map((d) => d.id)} names={selDocs.map((d) => d.filename)} onClose={() => setIntel(false)} />}
    </PageWrap>
  )
}
