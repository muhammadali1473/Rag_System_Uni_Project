import { useMemo, useState } from 'react'
import { BarChart3, Binary, Database, Download, Eraser, Image as ImageIcon, Sigma, Table2 } from 'lucide-react'
import { PageWrap } from '../layouts/AppLayout'
import { Badge, Base64Img, Button, Card, Empty, ErrorNote, Note, PageHeader, Select, Skeleton, Tabs } from '../components/ui'
import { useApp } from '../context/AppContext'
import { useAsync, useDebounced } from '../hooks/useAsync'
import { api, errMsg } from '../services/api'
import { fmtNum } from '../utils/format'

const TABS = [
  { id: 'overview', label: 'Overview', icon: BarChart3 }, { id: 'dataset', label: 'Dataset Explorer', icon: Table2 },
  { id: 'pre', label: 'Preprocessing', icon: Eraser }, { id: 'numpy', label: 'NumPy Lab', icon: Sigma },
  { id: 'viz', label: 'Visualizations', icon: ImageIcon },
]

function Overview() {
  const { data: o, loading, error, reload } = useAsync(api.dataOverview)
  if (loading && !o) return <Skeleton className="h-64" />
  const st = o?.statistics
  return (
    <div className="space-y-4">
      <ErrorNote onRetry={reload}>{error}</ErrorNote>
      <Note>Computed with <b>Pandas</b> DataFrames built from the live database (<code>/api/data/overview</code>).</Note>
      {!st?.available ? <Card><Empty icon={Database} title="No data yet" hint={st?.reason || 'Upload documents first.'} /></Card> : (
        <div className="grid gap-4 md:grid-cols-2">
          <Card className="p-4"><div className="mb-2 font-medium">Documents DataFrame</div>
            <div className="muted text-sm">{o.documents.rows} rows × {o.documents.columns.length} columns</div>
            <div className="mt-3 max-h-64 overflow-auto"><table className="w-full text-xs"><thead><tr className="muted text-left"><th className="py-1">Column</th><th>dtype</th><th>missing</th></tr></thead>
              <tbody>{o.documents.columns.map((c) => <tr key={c} className="border-t" style={{ borderColor: 'var(--line)' }}><td className="py-1">{c}</td><td>{o.documents.dtypes[c]}</td><td>{o.documents.missing[c]}</td></tr>)}</tbody></table></div></Card>
          <Card className="p-4"><div className="mb-2 font-medium">Numeric distributions</div>
            <table className="w-full text-xs"><thead><tr className="muted text-left"><th className="py-1">Feature</th><th>mean</th><th>median</th><th>std</th><th>min</th><th>max</th></tr></thead>
              <tbody>{Object.entries(st.distributions).map(([k, s]) => <tr key={k} className="border-t" style={{ borderColor: 'var(--line)' }}><td className="py-1">{k}</td><td>{s.mean}</td><td>{s.median}</td><td>{s.std}</td><td>{s.min}</td><td>{s.max}</td></tr>)}</tbody></table>
            <div className="mt-3 flex flex-wrap gap-1">{Object.entries(st.by_status).map(([k, v]) => <Badge key={k}>{k}: {v}</Badge>)}</div></Card>
          <Card className="p-4 md:col-span-2"><div className="mb-2 font-medium">Chunks DataFrame</div>
            <div className="muted text-sm">{o.chunks.rows} rows × {o.chunks.columns.length} columns ({o.chunks.columns.join(', ')})</div></Card>
        </div>)}
    </div>
  )
}

function DatasetExplorer() {
  const [table, setTable] = useState('documents')
  const [q, setQ] = useState('')
  const [clean, setClean] = useState(false)
  const dq = useDebounced(q)
  const [offset, setOffset] = useState(0)
  const params = useMemo(() => ({ table, q: dq || undefined, clean: clean || undefined, limit: 50, offset }), [table, dq, clean, offset])
  const { data, loading, error, reload } = useAsync(() => api.dataset(params), [params])
  const [open, setOpen] = useState(null)
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Select className="!w-40" value={table} onChange={(v) => { setTable(v); setOffset(0) }} options={['documents', 'chunks']} />
        <input className="input !w-64" placeholder="Search across all columns…" value={q} onChange={(e) => { setQ(e.target.value); setOffset(0) }} />
        {table === 'documents' && <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="accent-indigo-500" checked={clean} onChange={(e) => setClean(e.target.checked)} />Apply cleaning</label>}
        <div className="flex-1" />
        <a className="btn-ghost" href={api.exportUrl(table, 'csv')}><Download size={15} />CSV</a>
        <a className="btn-ghost" href={api.exportUrl(table, 'xlsx')}><Download size={15} />Excel</a>
      </div>
      <ErrorNote onRetry={reload}>{error}</ErrorNote>
      {data?.cleaning_log && <Note>Cleaning log: {JSON.stringify(data.cleaning_log)}</Note>}
      {loading && !data ? <Skeleton className="h-64" /> : !data?.rows?.length ? <Card><Empty icon={Table2} title="No rows" hint="Upload and process documents to populate the dataset." /></Card> : (
        <Card className="overflow-hidden">
          <div className="scroll-thin max-h-[60vh] overflow-auto">
            <table className="w-full text-xs"><thead className="sticky top-0 bg-white dark:bg-ink-850"><tr className="muted text-left">{data.columns.map((c) => <th key={c} className="whitespace-nowrap px-3 py-2">{c}</th>)}</tr></thead>
              <tbody>{data.rows.map((r, i) => (
                <tr key={i} className="cursor-pointer border-t hover:bg-slate-100/60 dark:hover:bg-white/5" style={{ borderColor: 'var(--line)' }} onClick={() => setOpen(r)}>
                  {data.columns.map((c) => <td key={c} className="max-w-[220px] truncate px-3 py-1.5">{r[c] == null ? <span className="muted">null</span> : String(r[c])}</td>)}</tr>))}</tbody></table>
          </div>
          <div className="flex items-center justify-between border-t px-3 py-2 text-xs" style={{ borderColor: 'var(--line)' }}>
            <span className="muted">{offset + 1}–{Math.min(offset + 50, data.total)} of {fmtNum(data.total)}</span>
            <div className="flex gap-2"><Button className="!py-1" disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - 50))}>Prev</Button>
              <Button className="!py-1" disabled={offset + 50 >= data.total} onClick={() => setOffset(offset + 50)}>Next</Button></div>
          </div>
        </Card>)}
      {open && <Card className="p-4"><div className="mb-2 flex justify-between font-medium">Row detail<button className="muted text-xs" onClick={() => setOpen(null)}>close</button></div>
        <div className="space-y-1 text-xs">{Object.entries(open).map(([k, v]) => <div key={k} className="grid grid-cols-[140px_1fr] gap-2"><span className="muted">{k}</span><span className="whitespace-pre-wrap break-words">{v == null ? 'null' : String(v)}</span></div>)}</div></Card>}
    </div>
  )
}

function Chips({ items, tone }) {
  return <div className="flex flex-wrap gap-1">{items.map((t, i) => <span key={i} className={`chip ${tone || 'bg-slate-500/15'}`}>{t}</span>)}</div>
}

function Preprocess() {
  const { toast } = useApp()
  const docs = useAsync(() => api.documents({ status: 'processed' }))
  const [text, setText] = useState('')
  const [docId, setDocId] = useState('')
  const [loading, setLoading] = useState(false)
  const [r, setR] = useState(null)
  const run = async () => {
    setLoading(true)
    try { setR(await api.preprocess(docId ? { document_id: docId } : { text })) } catch (e) { toast(errMsg(e), 'error') } finally { setLoading(false) }
  }
  return (
    <div className="space-y-4">
      <Note>NLTK tokenisation, stop-word removal and lemmatisation; spaCy NER when the model is installed.</Note>
      <Card className="p-4"><div className="grid gap-3 md:grid-cols-3">
        <div className="md:col-span-2"><label className="label">Text to preprocess</label><textarea rows={4} className="input" placeholder="Paste text, or choose a document →" value={text} onChange={(e) => setText(e.target.value)} disabled={!!docId} /></div>
        <div><label className="label">Or a processed document</label><Select value={docId} onChange={setDocId} options={[{ value: '', label: '— none —' }, ...(docs.data?.documents || []).map((d) => ({ value: d.id, label: d.filename }))]} />
          <Button variant="primary" className="mt-3 w-full" loading={loading} disabled={!docId && text.trim().length < 5} onClick={run}>Run pipeline</Button></div>
      </div></Card>
      {r && (<>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">{[['Tokens', r.stats.token_count], ['Unique tokens', r.stats.unique_tokens], ['Stop-words removed', r.stats.stopwords_removed], ['Unique lemmas', r.stats.unique_lemmas], ['Sentences', r.stats.sentence_count], ['Original chars', r.stats.original_chars], ['Cleaned chars', r.stats.cleaned_chars], ['After stop-words', r.stats.tokens_after_stopword_removal]].map(([l, v]) => (
          <Card key={l} className="p-3"><div className="muted text-xs">{l}</div><div className="text-xl font-semibold">{fmtNum(v)}</div></Card>))}</div>
        <div className="muted text-xs">Lemmatizer: {r.stats.lemmatizer} · Stop-words: {r.stats.stopword_list}</div>
        <div className="grid gap-4 md:grid-cols-2">
          <Card className="p-4"><div className="mb-2 font-medium">1 · Original</div><pre className="scroll-thin max-h-48 overflow-auto whitespace-pre-wrap text-xs">{r.original_text}</pre></Card>
          <Card className="p-4"><div className="mb-2 font-medium">2 · Cleaned</div><pre className="scroll-thin max-h-48 overflow-auto whitespace-pre-wrap text-xs">{r.cleaned_text}</pre></Card>
          <Card className="p-4"><div className="mb-2 font-medium">3 · Tokens</div><Chips items={r.tokens.slice(0, 120)} /></Card>
          <Card className="p-4"><div className="mb-2 font-medium">4 · Without stop-words</div><Chips items={r.tokens_without_stopwords.slice(0, 120)} tone="bg-sky-500/15 text-sky-500" /></Card>
          <Card className="p-4"><div className="mb-2 font-medium">5 · Lemmas</div><Chips items={r.lemmas.slice(0, 120)} tone="bg-brand-500/15 text-brand-500" /></Card>
          <Card className="p-4"><div className="mb-2 font-medium">Keywords</div><div className="space-y-1">{r.keywords.map((k) => <div key={k.keyword} className="flex justify-between text-sm"><span>{k.keyword}</span><span className="muted">{k.count} · {(k.frequency * 100).toFixed(1)}%</span></div>)}</div></Card>
          <Card className="p-4 md:col-span-2"><div className="mb-2 font-medium">Named entities (spaCy)</div>
            {r.entities.available ? <Chips items={r.entities.entities.map((e) => `${e.text} · ${e.label}`)} tone="bg-emerald-500/15 text-emerald-500" /> : <Note tone="warn">{r.entities.reason}</Note>}</Card>
        </div></>)}
    </div>
  )
}

function Mat({ m }) {
  return <table className="text-xs"><tbody>{m.map((r, i) => <tr key={i}>{r.map((v, j) => <td key={j} className="border px-2 py-1 tabular-nums" style={{ borderColor: 'var(--line)' }}>{typeof v === 'number' ? +v.toFixed(4) : v}</td>)}</tr>)}</tbody></table>
}
const parseVec = (s) => s.split(/[,\s]+/).filter(Boolean).map(Number)
const parseMat = (s) => s.trim().split('\n').map((r) => parseVec(r)).filter((r) => r.length)

function NumpyLab() {
  const { toast } = useApp()
  const [a, setA] = useState('1, 2, 3, 4')
  const [b, setB] = useState('2, 0, 1, 3')
  const [ma, setMa] = useState('2 1\n1 3')
  const [mb, setMb] = useState('1 0\n4 2')
  const [vr, setVr] = useState(null)
  const [mr, setMr] = useState(null)
  const emb = useAsync(api.numpyEmbeddings, [], { immediate: false })
  const run = (fn, set) => async () => { try { set(await fn()) } catch (e) { toast(errMsg(e), 'error') } }
  return (
    <div className="space-y-4">
      <Note>All results are computed by <b>NumPy</b> on the server (<code>/api/data/numpy/*</code>).</Note>
      <div className="grid gap-4 md:grid-cols-2">
        <Card className="p-4"><div className="mb-2 font-medium">Vector operations</div>
          <label className="label">Vector A</label><input className="input mb-2" value={a} onChange={(e) => setA(e.target.value)} />
          <label className="label">Vector B</label><input className="input mb-3" value={b} onChange={(e) => setB(e.target.value)} />
          <Button variant="primary" onClick={run(() => api.numpyVector({ a: parseVec(a), b: parseVec(b) }), setVr)}>Compute</Button>
          {vr && <div className="mt-3 space-y-1 text-sm">
            {[['A + B', vr.addition.join(', ')], ['A − B', vr.subtraction.join(', ')], ['A ∘ B', vr.hadamard_product.join(', ')], ['A · B', vr.dot_product], ['‖A‖', vr.norm_a?.toFixed(5)], ['‖B‖', vr.norm_b?.toFixed(5)], ['Euclidean distance', vr.euclidean_distance?.toFixed(5)], ['Cosine similarity', vr.cosine_similarity?.toFixed(5)], ['Angle (°)', vr.angle_degrees?.toFixed(3)]].map(([k, v]) => <div key={k} className="flex justify-between gap-3"><span className="muted">{k}</span><span className="tabular-nums">{v}</span></div>)}
            <div className="muted pt-1 text-xs">{vr.cosine_formula}</div></div>}</Card>
        <Card className="p-4"><div className="mb-2 font-medium">Matrix operations</div>
          <label className="label">Matrix A (one row per line)</label><textarea rows={3} className="input mb-2 font-mono" value={ma} onChange={(e) => setMa(e.target.value)} />
          <label className="label">Matrix B (optional)</label><textarea rows={3} className="input mb-3 font-mono" value={mb} onChange={(e) => setMb(e.target.value)} />
          <Button variant="primary" onClick={run(() => api.numpyMatrix({ a: parseMat(ma), b: mb.trim() ? parseMat(mb) : null }), setMr)}>Compute</Button>
          {mr && <div className="mt-3 space-y-2 text-sm">
            {mr.determinant_a != null && <div>det(A) = {mr.determinant_a.toFixed(5)} · trace = {mr.trace_a} · rank = {mr.rank_a}</div>}
            {mr.eigenvalues_a && <div>eigenvalues: {mr.eigenvalues_a.map((v) => (typeof v === 'number' ? v.toFixed(4) : v)).join(', ')}</div>}
            <div>singular values: {mr.singular_values_a.map((v) => v.toFixed(4)).join(', ')}</div>
            {mr.inverse_a && <div><div className="muted text-xs">A⁻¹</div><Mat m={mr.inverse_a} /></div>}{mr.inverse_note && <div className="muted text-xs">{mr.inverse_note}</div>}
            {mr.matrix_product && <div><div className="muted text-xs">A × B</div><Mat m={mr.matrix_product} /></div>}{mr.matrix_product_note && <div className="muted text-xs">{mr.matrix_product_note}</div>}
            {mr.addition && <div><div className="muted text-xs">A + B</div><Mat m={mr.addition} /></div>}</div>}</Card>
      </div>
      <Card className="p-4">
        <div className="mb-2 flex items-center justify-between font-medium">Embedding matrix statistics (your real chunks)<Button icon={Binary} loading={emb.loading} onClick={() => emb.reload()}>Analyse</Button></div>
        <ErrorNote>{emb.error}</ErrorNote>
        {emb.data && (() => { const s = emb.data.statistics; return (
          <div className="grid gap-4 md:grid-cols-2"><div className="space-y-1 text-sm">
            {[['Shape', s.shape.join(' × ')], ['dtype', s.dtype], ['mean / std', `${s.mean.toFixed(5)} / ${s.std.toFixed(5)}`], ['min / max', `${s.min.toFixed(4)} / ${s.max.toFixed(4)}`], ['norm mean', s.norm_mean.toFixed(5)], ['mean pairwise cosine', s.mean_pairwise_cosine?.toFixed(4) ?? '—'], ['memory', `${(s.memory_bytes / 1024).toFixed(1)} KB`]].map(([k, v]) => <div key={k} className="flex justify-between"><span className="muted">{k}</span><span className="tabular-nums">{v}</span></div>)}</div>
            {emb.data.pca && <div><div className="muted mb-1 text-xs">PCA explained variance (SVD)</div>{emb.data.pca.explained_variance_ratio.map((v, i) => <div key={i} className="flex justify-between text-xs"><span>PC{i + 1}</span><span>{(v * 100).toFixed(2)}% · cum {(emb.data.pca.cumulative[i] * 100).toFixed(1)}%</span></div>)}</div>}</div>) })()}
      </Card>
    </div>
  )
}

function Viz() {
  const { theme } = useApp()
  const v = useAsync(() => api.visualizations(theme), [theme])
  const cp = useAsync(() => api.clusterPlot(theme), [theme])
  return (
    <div className="space-y-4">
      <Note>Figures are rendered by <b>Matplotlib</b> and <b>Seaborn</b> on the backend from the live database.</Note>
      <ErrorNote onRetry={v.reload}>{v.error}</ErrorNote>
      {v.loading && !v.data ? <Skeleton className="h-72" /> : <>
        {v.data && <p className="muted text-sm">{v.data.note}</p>}
        <div className="grid gap-4 md:grid-cols-2">
          {v.data?.figures?.map((f) => <Card key={f.title} className="p-3"><div className="mb-2 text-sm font-medium">{f.title} <span className="muted text-xs">· {f.library}</span></div><Base64Img b64={f.image_base64} alt={f.title} /></Card>)}
          {cp.data && <Card className="p-3"><div className="mb-2 text-sm font-medium">{cp.data.title}</div><Base64Img b64={cp.data.image_base64} alt="clusters" /></Card>}
        </div>
        {!v.data?.figures?.length && <Card><Empty icon={ImageIcon} title="Nothing to plot yet" hint="Upload documents first." /></Card>}
        {cp.error && <div className="muted text-xs">Cluster plot: {cp.error} (run K-Means in the ML Lab)</div>}</>}
    </div>
  )
}

export default function DataLab() {
  const [tab, setTab] = useState('overview')
  return (
    <PageWrap wide>
      <PageHeader title="Data Science & ML Laboratory" subtitle="Pandas, NumPy, NLTK, Matplotlib and Seaborn running on your real document data." />
      <Tabs tabs={TABS} value={tab} onChange={setTab} />
      {tab === 'overview' && <Overview />}{tab === 'dataset' && <DatasetExplorer />}{tab === 'pre' && <Preprocess />}{tab === 'numpy' && <NumpyLab />}{tab === 'viz' && <Viz />}
    </PageWrap>
  )
}
