import { useState } from 'react'
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Scatter, ScatterChart, Tooltip, XAxis, YAxis, ZAxis } from 'recharts'
import { Activity, FileUp, FlaskConical, GitCompare, Layers, ListChecks, ScanText, Trash2, Type } from 'lucide-react'
import { PageWrap } from '../layouts/AppLayout'
import { Badge, Bar, Base64Img, Button, Card, Empty, ErrorNote, MultiPick, Note, PageHeader, Select, Skeleton, Tabs } from '../components/ui'
import { useApp } from '../context/AppContext'
import { useAsync } from '../hooks/useAsync'
import { api, errMsg } from '../services/api'
import { CHART_COLORS, pct } from '../utils/format'
import { ChartTooltip } from './Dashboard'

const TABS = [
  { id: 'train', label: 'Labels & Training', icon: ListChecks }, { id: 'classify', label: 'Classify', icon: ScanText },
  { id: 'cluster', label: 'K-Means', icon: Layers }, { id: 'tfidf', label: 'TF-IDF', icon: Type },
  { id: 'sim', label: 'Similarity', icon: GitCompare }, { id: 'eval', label: 'Evaluation', icon: Activity },
]

function MetricGrid({ m }) {
  if (!m || m.available === false) return <Note tone="warn">{m?.reason || 'No metrics available.'}</Note>
  return (
    <div>
      <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
        {[['Accuracy', m.accuracy], ['Precision (w)', m.precision_weighted], ['Recall (w)', m.recall_weighted], ['F1 (weighted)', m.f1_weighted], ['F1 (macro)', m.f1_macro]].map(([l, v]) => (
          <div key={l} className="rounded-xl border p-3" style={{ borderColor: 'var(--line)' }}><div className="muted text-xs">{l}</div><div className="text-xl font-semibold">{pct(v)}</div></div>))}
      </div>
      <div className="muted mt-2 text-xs">{m.protocol} · {m.n_evaluated} predictions evaluated</div>
    </div>
  )
}

function Training() {
  const { toast } = useApp()
  const cats = useAsync(api.mlCategories)
  const labels = useAsync(api.mlLabels)
  const status = useAsync(api.mlStatus)
  const [text, setText] = useState('')
  const [label, setLabel] = useState('Machine Learning')
  const [training, setTraining] = useState(false)
  const [res, setRes] = useState(null)
  const [trainErr, setTrainErr] = useState(null)

  const add = async () => {
    try { await api.addLabel({ label, text }); setText(''); labels.reload(); status.reload(); toast('Example added', 'success') } catch (e) { toast(errMsg(e), 'error') }
  }
  const train = async () => {
    setTraining(true); setTrainErr(null)
    try { setRes(await api.train()); status.reload() } catch (e) { setTrainErr(errMsg(e)) } finally { setTraining(false) }
  }
  const importCsv = async (f) => {
    if (!f) return
    try { const r = await api.importLabels(f); toast(`Imported ${r.added} rows, skipped ${r.skipped}`, 'success'); labels.reload(); status.reload() } catch (e) { toast(errMsg(e), 'error') }
  }
  const L = labels.data
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <div className="space-y-4">
        <Note>The classifier learns <b>only</b> from labelled examples you provide — nothing is synthesised. Label processed documents from <i>My Documents</i>, paste text below, or import a CSV with <code>text,label</code> columns.</Note>
        <Card className="p-4">
          <div className="mb-2 font-medium">Add a labelled example</div>
          <textarea rows={4} className="input mb-2" placeholder="Paste at least 5 words of text…" value={text} onChange={(e) => setText(e.target.value)} />
          <div className="flex flex-wrap gap-2"><Select className="!w-56" value={label} onChange={setLabel} options={cats.data?.categories || ['Machine Learning']} />
            <Button variant="primary" onClick={add} disabled={text.trim().split(/\s+/).length < 5}>Add example</Button>
            <label className="btn-ghost cursor-pointer"><FileUp size={15} />Import CSV<input type="file" accept=".csv" hidden onChange={(e) => { importCsv(e.target.files[0]); e.target.value = '' }} /></label></div>
        </Card>
        <Card className="p-4">
          <div className="mb-2 flex items-center justify-between font-medium">Training data <Badge>{L?.total ?? 0} examples</Badge></div>
          {status.data && <div className="muted mb-2 text-xs">Minimum {status.data.min_required} examples across 2+ classes to train.</div>}
          {L && Object.keys(L.class_counts).length > 0 && <div className="mb-3 space-y-1">{Object.entries(L.class_counts).map(([k, v]) => <Bar key={k} label={k} value={v} max={Math.max(...Object.values(L.class_counts))} right={v} />)}</div>}
          <div className="scroll-thin max-h-60 space-y-1 overflow-y-auto">
            {L?.examples?.length ? L.examples.map((e) => (
              <div key={e.id} className="flex items-center gap-2 rounded-lg border px-2 py-1.5 text-xs" style={{ borderColor: 'var(--line)' }}>
                <Badge>{e.label}</Badge><span className="muted">{e.source}</span><span className="flex-1 truncate">{e.preview}</span>
                <button className="text-rose-500" onClick={async () => { try { await api.deleteLabel(e.id); labels.reload(); status.reload() } catch (x) { toast(errMsg(x), 'error') } }}><Trash2 size={13} /></button></div>)) : <Empty icon={ListChecks} title="No labelled examples" hint="Add some above to enable training." />}
          </div>
        </Card>
      </div>
      <div className="space-y-4">
        <Card className="p-4">
          <div className="mb-2 font-medium">Train models</div>
          <p className="muted mb-3 text-sm">Trains TF-IDF + Logistic Regression and TF-IDF + Multinomial Naive Bayes, evaluating on held-out / cross-validated data.</p>
          <Button variant="primary" icon={FlaskConical} loading={training} onClick={train}>Train both models</Button>
          {trainErr && <div className="mt-3"><Note tone="warn">{trainErr}</Note></div>}
          {res && <div className="mt-4 space-y-4">
            <div className="text-sm">Trained on <b>{res.n_samples}</b> samples · classes: {res.classes.join(', ')} · best by macro-F1: <b>{res.algorithms[res.best_algorithm]?.name}</b></div>
            {Object.entries(res.algorithms).map(([k, a]) => <div key={k}><div className="mb-1 text-sm font-medium">{a.name}</div><MetricGrid m={a.metrics} /></div>)}</div>}
        </Card>
        <Card className="p-4"><div className="mb-2 font-medium">Model status</div>
          {status.loading && !status.data ? <Skeleton className="h-16" /> : Object.entries(status.data?.user_models || {}).map(([k, v]) => (
            <div key={k} className="flex justify-between border-b py-2 text-sm last:border-0" style={{ borderColor: 'var(--line)' }}><span>{k.replace('_', ' ')}</span>
              {v ? <span className="muted">trained on {v.n_samples} · {new Date(v.trained_at).toLocaleString()}</span> : <Badge className="!bg-amber-500/15 !text-amber-500">not trained</Badge>}</div>))}</Card>
      </div>
    </div>
  )
}

function Classify() {
  const { toast } = useApp()
  const docs = useAsync(() => api.documents({ status: 'processed' }))
  const [text, setText] = useState('')
  const [docId, setDocId] = useState('')
  const [algo, setAlgo] = useState('logistic_regression')
  const [loading, setLoading] = useState(false)
  const [r, setR] = useState(null)
  const [err, setErr] = useState(null)
  const run = async () => {
    setLoading(true); setErr(null)
    try { setR(await api.classify({ algorithm: algo, ...(docId ? { document_id: docId } : { text }) })) } catch (e) { setErr(errMsg(e)); setR(null) } finally { setLoading(false) }
  }
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card className="p-4">
        <label className="label">Text</label><textarea rows={5} className="input mb-3" value={text} onChange={(e) => setText(e.target.value)} disabled={!!docId} placeholder="Paste text to classify…" />
        <label className="label">…or a processed document</label><Select value={docId} onChange={setDocId} className="mb-3" options={[{ value: '', label: '— none —' }, ...(docs.data?.documents || []).map((d) => ({ value: d.id, label: d.filename }))]} />
        <label className="label">Algorithm</label><Select value={algo} onChange={setAlgo} className="mb-3" options={[{ value: 'logistic_regression', label: 'TF-IDF + Logistic Regression' }, { value: 'naive_bayes', label: 'TF-IDF + Naive Bayes' }]} />
        <Button variant="primary" icon={ScanText} loading={loading} disabled={!docId && text.trim().length < 5} onClick={run}>Classify</Button>
      </Card>
      <Card className="p-4">
        <ErrorNote>{err}</ErrorNote>
        {err && <div className="muted mt-2 text-xs">Train a model first in “Labels & Training”.</div>}
        {r ? <div><div className="mb-1 text-sm muted">Prediction</div><div className="mb-3 text-2xl font-semibold">{r.label} <span className="muted text-base font-normal">· {pct(r.confidence)}</span></div>
          <div className="space-y-2">{Object.entries(r.probabilities).map(([k, v]) => <Bar key={k} label={k} value={v} />)}</div>
          <div className="muted mt-3 text-xs">{r.algorithm} · trained on {r.trained_on_samples} samples</div></div>
          : !err && <Empty icon={ScanText} title="No prediction yet" hint="Results (with real confidence scores) appear here." />}
      </Card>
    </div>
  )
}

function Cluster() {
  const { toast } = useApp()
  const docs = useAsync(() => api.documents({ status: 'processed' }))
  const last = useAsync(api.clusters)
  const [k, setK] = useState('')
  const [ids, setIds] = useState([])
  const [loading, setLoading] = useState(false)
  const [err, setErr] = useState(null)
  const [sel, setSel] = useState(null)
  const [chunks, setChunks] = useState(null)
  const d = last.data?.available ? last.data : null

  const run = async () => {
    setLoading(true); setErr(null)
    try { await api.cluster({ k: k ? Number(k) : null, document_ids: ids.length ? ids : null }); await last.reload(); setSel(null); setChunks(null) } catch (e) { setErr(errMsg(e)) } finally { setLoading(false) }
  }
  const open = async (id) => {
    setSel(id); setChunks(null)
    try { setChunks((await api.clusterChunks(id)).chunks) } catch (e) { toast(errMsg(e), 'error') }
  }
  const series = d ? d.clusters.map((c) => ({ id: c.cluster_id, data: d.labels.map((l, i) => (l === c.cluster_id ? { x: d.pca_coords[i][0], y: d.pca_coords[i][1] } : null)).filter(Boolean) })) : []

  return (
    <div className="space-y-4">
      <Card className="p-4"><div className="grid gap-3 md:grid-cols-3">
        <div><label className="label">Number of clusters (blank = best silhouette)</label><input type="number" min="2" max="20" className="input" value={k} onChange={(e) => setK(e.target.value)} /></div>
        <div className="md:col-span-2"><label className="label">Documents (none = all)</label><MultiPick items={(docs.data?.documents || []).map((x) => ({ id: x.id, label: x.filename }))} value={ids} onChange={setIds} empty="No processed documents" /></div>
      </div><Button className="mt-3" variant="primary" icon={Layers} loading={loading} onClick={run}>Run K-Means</Button>
        {err && <div className="mt-3"><Note tone="warn">{err}</Note></div>}</Card>
      {!d ? <Card><Empty icon={Layers} title="No clustering yet" hint={last.data?.reason || 'Run K-Means to discover topics across your chunks.'} /></Card> : (<>
        <div className="grid grid-cols-3 gap-3">{[['Clusters (k)', d.k], ['Silhouette', d.silhouette], ['Inertia', d.inertia]].map(([l, v]) => <Card key={l} className="p-3"><div className="muted text-xs">{l}</div><div className="text-xl font-semibold">{v}</div></Card>)}</div>
        <div className="muted text-xs">{d.algorithm}</div>
        <div className="grid gap-4 lg:grid-cols-2">
          <Card className="p-4"><div className="mb-2 font-medium">PCA projection</div>
            <ResponsiveContainer width="100%" height={300}><ScatterChart><CartesianGrid stroke="var(--line)" /><XAxis type="number" dataKey="x" tick={{ fontSize: 11, fill: 'var(--muted)' }} /><YAxis type="number" dataKey="y" tick={{ fontSize: 11, fill: 'var(--muted)' }} /><ZAxis range={[40, 40]} /><Tooltip {...ChartTooltip} /><Legend />
              {series.map((s) => <Scatter key={s.id} name={`Cluster ${s.id}`} data={s.data} fill={CHART_COLORS[s.id % CHART_COLORS.length]} />)}</ScatterChart></ResponsiveContainer></Card>
          {d.k_sweep?.length > 0 && <Card className="p-4"><div className="mb-2 font-medium">Choosing k: silhouette & inertia</div>
            <ResponsiveContainer width="100%" height={300}><LineChart data={d.k_sweep}><CartesianGrid stroke="var(--line)" /><XAxis dataKey="k" tick={{ fontSize: 11, fill: 'var(--muted)' }} /><YAxis yAxisId="l" tick={{ fontSize: 11, fill: 'var(--muted)' }} /><YAxis yAxisId="r" orientation="right" tick={{ fontSize: 11, fill: 'var(--muted)' }} /><Tooltip {...ChartTooltip} /><Legend />
              <Line yAxisId="l" type="monotone" dataKey="silhouette" stroke="#6366f1" strokeWidth={2} /><Line yAxisId="r" type="monotone" dataKey="inertia" stroke="#f472b6" strokeWidth={2} /></LineChart></ResponsiveContainer></Card>}
        </div>
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {d.clusters.map((c) => (
            <Card key={c.cluster_id} className={`cursor-pointer p-4 transition hover:border-brand-500/60 ${sel === c.cluster_id ? 'ring-2 ring-brand-500' : ''}`} onClick={() => open(c.cluster_id)}>
              <div className="mb-2 flex items-center justify-between"><span className="font-medium" style={{ color: CHART_COLORS[c.cluster_id % CHART_COLORS.length] }}>Cluster {c.cluster_id}</span><Badge>{c.size} chunks</Badge></div>
              <div className="mb-2 flex flex-wrap gap-1">{c.keywords.map((w) => <span key={w} className="chip bg-slate-500/15">{w}</span>)}</div>
              <div className="muted text-xs">{Object.entries(c.documents || {}).map(([n, v]) => `${n} (${v})`).join(' · ')}</div>
            </Card>))}
        </div>
        {sel != null && <Card className="p-4"><div className="mb-2 font-medium">Cluster {sel}: related sections</div>
          {!chunks ? <Skeleton className="h-24" /> : <div className="space-y-2">{chunks.map((c) => <div key={c.chunk_id} className="rounded-xl border p-3 text-xs" style={{ borderColor: 'var(--line)' }}><div className="muted mb-1">{c.filename}{c.page ? ` · p.${c.page}` : ''}</div>{c.text}</div>)}</div>}</Card>}
      </>)}
    </div>
  )
}

function Tfidf() {
  const docs = useAsync(() => api.documents({ status: 'processed' }))
  const [id, setId] = useState('')
  const [r, setR] = useState(null)
  const [err, setErr] = useState(null)
  const [loading, setLoading] = useState(false)
  const run = async (v) => { setId(v); if (!v) return; setLoading(true); setErr(null); try { setR(await api.tfidf(v, 20)) } catch (e) { setErr(errMsg(e)) } finally { setLoading(false) } }
  const max = r?.terms?.[0]?.tfidf || 1
  return (
    <Card className="p-4">
      <Note>TF-IDF weighs a term by how often it appears in this document (TF) and how rare it is across the corpus (IDF). Vocabulary and weights below are computed live.</Note>
      <div className="my-3 max-w-md"><Select value={id} onChange={run} options={[{ value: '', label: 'Choose a document…' }, ...(docs.data?.documents || []).map((d) => ({ value: d.id, label: d.filename }))]} /></div>
      <ErrorNote>{err}</ErrorNote>{loading && <Skeleton className="h-40" />}
      {r && <><div className="muted mb-3 text-xs">{r.corpus_documents} documents · vocabulary {r.vocabulary_size} terms</div><div className="grid gap-2 md:grid-cols-2">{r.terms.map((t) => <Bar key={t.term} label={t.term} value={t.tfidf} max={max} right={t.tfidf} />)}</div></>}
      {!r && !loading && <Empty icon={Type} title="Pick a document" />}
    </Card>
  )
}

function heat(v) { return `rgba(99,102,241,${0.08 + 0.85 * Math.max(0, Math.min(1, v))})` }
function Similarity() {
  const docs = useAsync(() => api.documents({ status: 'processed' }))
  const [ids, setIds] = useState([])
  const [method, setMethod] = useState('both')
  const [loading, setLoading] = useState(false)
  const [r, setR] = useState(null)
  const [err, setErr] = useState(null)
  const run = async () => { setLoading(true); setErr(null); try { setR(await api.similarity({ document_ids: ids, method })) } catch (e) { setErr(errMsg(e)); setR(null) } finally { setLoading(false) } }
  return (
    <div className="space-y-4">
      <Card className="p-4"><div className="grid gap-3 md:grid-cols-3"><div className="md:col-span-2"><label className="label">Choose 2+ documents</label><MultiPick items={(docs.data?.documents || []).map((d) => ({ id: d.id, label: d.filename }))} value={ids} onChange={setIds} empty="No processed documents" /></div>
        <div><label className="label">Method</label><Select value={method} onChange={setMethod} options={['both', 'tfidf', 'semantic']} />
          <Button className="mt-3 w-full" variant="primary" loading={loading} disabled={ids.length < 2} onClick={run}>Compare</Button></div></div></Card>
      <ErrorNote>{err}</ErrorNote>
      {r && ['tfidf', 'semantic'].filter((k) => r[k]).map((k) => (
        <Card key={k} className="p-4"><div className="mb-1 font-medium">{k === 'tfidf' ? 'TF-IDF cosine similarity' : 'Semantic cosine similarity'}</div><div className="muted mb-3 text-xs">{r[k].method}</div>
          <div className="grid gap-4 lg:grid-cols-2"><div className="overflow-x-auto"><table className="text-xs"><thead><tr><th />{r.names.map((n) => <th key={n} className="max-w-[90px] truncate px-1 py-1" title={n}>{n}</th>)}</tr></thead>
            <tbody>{r[k].matrix.map((row, i) => <tr key={i}><td className="max-w-[120px] truncate pr-2" title={r.names[i]}>{r.names[i]}</td>{row.map((v, j) => <td key={j} className="px-2 py-2 text-center tabular-nums" style={{ background: heat(v) }}>{v.toFixed(3)}</td>)}</tr>)}</tbody></table></div>
            <Base64Img b64={r[k].heatmap_png_base64} alt={`${k} heatmap`} /></div></Card>))}
      {r?.pairs?.length > 0 && <Card className="p-4"><div className="mb-2 font-medium">Pairs</div>{r.pairs.map((p, i) => <div key={i} className="border-t py-2 text-sm first:border-0" style={{ borderColor: 'var(--line)' }}><b>{p.a}</b> ↔ <b>{p.b}</b>
        <div className="muted text-xs">{p.tfidf_cosine != null && `TF-IDF ${p.tfidf_cosine} `}{p.semantic_cosine != null && `· Semantic ${p.semantic_cosine}`}</div>{p.shared_terms?.length > 0 && <div className="mt-1 flex flex-wrap gap-1">{p.shared_terms.map((t) => <Badge key={t}>{t}</Badge>)}</div>}</div>)}</Card>}
    </div>
  )
}

function ModelEval({ name, e }) {
  if (!e) return <div className="rounded-xl border p-4 text-sm" style={{ borderColor: 'var(--line)' }}><b>{name}</b><div className="muted">Not trained.</div></div>
  return (
    <Card className="p-4"><div className="mb-3 font-medium">{name} <span className="muted text-xs font-normal">· {e.n_samples} samples · {e.classes.length} classes</span></div>
      <MetricGrid m={e.metrics} />
      <div className="mt-4 grid gap-4 lg:grid-cols-2"><Base64Img b64={e.confusion_matrix_png_base64} alt="confusion matrix" /><Base64Img b64={e.per_class_png_base64} alt="per-class metrics" /></div></Card>
  )
}
const NAMES = { logistic_regression: 'TF-IDF + Logistic Regression', naive_bayes: 'TF-IDF + Naive Bayes' }

function Evaluation() {
  const { toast } = useApp()
  const ev = useAsync(api.evaluation)
  const [bm, setBm] = useState(false)
  const bench = async () => {
    setBm(true)
    try { await api.benchmark(); toast('Benchmark trained', 'success'); ev.reload() } catch (e) { toast(errMsg(e), 'error') } finally { setBm(false) }
  }
  const [scope, setScope] = useState('user')
  return (
    <div className="space-y-4">
      <ErrorNote onRetry={ev.reload}>{ev.error}</ErrorNote>
      <div className="flex flex-wrap items-center gap-2">
        <Select className="!w-64" value={scope} onChange={setScope} options={[{ value: 'user', label: 'My labelled documents' }, { value: 'benchmark', label: 'Public benchmark (20 Newsgroups)' }]} />
        <Button loading={bm} onClick={bench} icon={FlaskConical}>Train / refresh benchmark</Button>
        <span className="muted text-xs">The benchmark downloads a public dataset (internet required) and is not your data.</span>
      </div>
      {ev.data?.note && <Note>{ev.data.note}</Note>}
      {ev.loading && !ev.data ? <Skeleton className="h-64" /> : ev.data && Object.keys(NAMES).map((k) => <ModelEval key={k} name={NAMES[k]} e={ev.data[scope]?.[k]} />)}
    </div>
  )
}

export default function MLLab() {
  const [tab, setTab] = useState('train')
  return (
    <PageWrap wide>
      <PageHeader title="Machine Learning Laboratory" subtitle="Scikit-learn classification, K-Means clustering, TF-IDF and similarity — trained and evaluated on your real data." />
      <Tabs tabs={TABS} value={tab} onChange={setTab} />
      {tab === 'train' && <Training />}{tab === 'classify' && <Classify />}{tab === 'cluster' && <Cluster />}{tab === 'tfidf' && <Tfidf />}{tab === 'sim' && <Similarity />}{tab === 'eval' && <Evaluation />}
    </PageWrap>
  )
}
