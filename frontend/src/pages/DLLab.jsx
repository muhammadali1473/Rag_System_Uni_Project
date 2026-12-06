import { useState } from 'react'
import { Cpu, Search, Type as TypeIcon, Waypoints } from 'lucide-react'
import { PageWrap } from '../layouts/AppLayout'
import { Badge, Button, Card, Empty, ErrorNote, Note, PageHeader, Skeleton, Tabs } from '../components/ui'
import { useApp } from '../context/AppContext'
import { useAsync } from '../hooks/useAsync'
import { api, errMsg } from '../services/api'
import { fmtNum } from '../utils/format'

const TABS = [
  { id: 'model', label: 'Transformer model', icon: Cpu }, { id: 'embed', label: 'Embeddings', icon: Waypoints },
  { id: 'tok', label: 'Tokenizer', icon: TypeIcon }, { id: 'search', label: 'Semantic retrieval', icon: Search },
]

function Model() {
  const { data: m, loading, error, reload } = useAsync(api.dlModels)
  if (loading && !m) return <Skeleton className="h-72" />
  if (error) return <ErrorNote onRetry={reload}>{error}</ErrorNote>
  const a = m.architecture
  return (
    <div className="space-y-4">
      <Note tone="warn"><b>{m.training_status}.</b> {m.explanation.pretrained_vs_scratch}</Note>
      <div className="grid gap-4 md:grid-cols-2">
        <Card className="p-4"><div className="mb-3 font-medium">Model information</div>
          {[['Model', m.model_name], ['Framework', m.framework], ['Device', `${m.device}${m.cuda_available ? ' (CUDA)' : ''}`], ['Embedding dimension', m.embedding_dimension], ['Max sequence length', `${m.max_sequence_length} tokens`], ['Load time', `${m.load_seconds}s`],
            ['Processed chunks (embedded)', fmtNum(m.processed_chunks)], ['Texts encoded this session', fmtNum(m.texts_encoded_this_session)], ['Last batch time', m.last_batch_seconds != null ? `${m.last_batch_seconds}s` : '—'], ['Vector store', `${m.vector_store.index_type} · ${m.vector_store.vectors} vectors`]].map(([k, v]) => (
            <div key={k} className="flex justify-between gap-3 border-b py-1.5 text-sm last:border-0" style={{ borderColor: 'var(--line)' }}><span className="muted">{k}</span><span className="text-right">{v}</span></div>))}</Card>
        <Card className="p-4"><div className="mb-3 font-medium">Architecture (introspected from the loaded model)</div>
          {[['Backbone', a.backbone], ['Model type', a.model_type], ['Layers', a.num_hidden_layers], ['Attention heads', a.num_attention_heads], ['Hidden size', a.hidden_size], ['Feed-forward size', a.intermediate_size], ['Vocabulary', fmtNum(a.vocab_size)], ['Parameters', fmtNum(a.parameters)], ['Pooling', a.pooling]].filter(([, v]) => v != null).map(([k, v]) => (
            <div key={k} className="flex justify-between gap-3 border-b py-1.5 text-sm last:border-0" style={{ borderColor: 'var(--line)' }}><span className="muted">{k}</span><span>{v}</span></div>))}
          <div className="mt-2 flex flex-wrap gap-1">{a.modules?.map((x) => <Badge key={x}>{x}</Badge>)}</div></Card>
      </div>
      <Card className="p-4"><div className="mb-2 font-medium">How the transformer works</div><ol className="list-decimal space-y-1.5 pl-5 text-sm">{m.explanation.how_it_works.map((s, i) => <li key={i}>{s}</li>)}</ol></Card>
    </div>
  )
}

function Embeddings() {
  const { toast } = useApp()
  const [texts, setTexts] = useState(['Supervised learning uses labelled data.', 'Training with labelled examples is called supervised learning.', 'The stock market closed higher today.'])
  const [r, setR] = useState(null)
  const [loading, setLoading] = useState(false)
  const run = async () => { setLoading(true); try { setR(await api.dlEmbeddings(texts.filter((t) => t.trim()))) } catch (e) { toast(errMsg(e), 'error') } finally { setLoading(false) } }
  const heat = (v) => `rgba(99,102,241,${0.1 + 0.85 * Math.max(0, v)})`
  return (
    <div className="space-y-4">
      <Card className="p-4">
        <div className="space-y-2">{texts.map((t, i) => <div key={i} className="flex gap-2"><input className="input" value={t} onChange={(e) => setTexts(texts.map((x, j) => (j === i ? e.target.value : x)))} />
          {texts.length > 1 && <Button onClick={() => setTexts(texts.filter((_, j) => j !== i))}>✕</Button>}</div>)}</div>
        <div className="mt-3 flex gap-2">{texts.length < 10 && <Button onClick={() => setTexts([...texts, ''])}>Add text</Button>}<Button variant="primary" loading={loading} onClick={run}>Generate embeddings</Button></div>
      </Card>
      {r && <>
        <div className="muted text-sm">{r.model} · {r.dimension} dimensions · {r.seconds}s</div>
        <div className="grid gap-3 md:grid-cols-2">{r.items.map((it, i) => <Card key={i} className="p-3 text-sm"><div className="mb-1 truncate font-medium">{it.text}</div>
          <div className="muted text-xs">‖v‖ = {it.norm} · min {it.min} · max {it.max} · mean {it.mean}</div><div className="mt-1 break-all font-mono text-xs">[{it.first_8_dims.join(', ')}, …]</div></Card>)}</div>
        {r.pairwise_cosine && <Card className="p-4"><div className="mb-2 font-medium">Pairwise cosine similarity (semantic)</div>
          <table className="text-xs"><tbody>{r.pairwise_cosine.map((row, i) => <tr key={i}><td className="max-w-[160px] truncate pr-2" title={r.items[i].text}>{i + 1}. {r.items[i].text}</td>{row.map((v, j) => <td key={j} className="px-3 py-2 text-center tabular-nums" style={{ background: heat(v) }}>{v.toFixed(3)}</td>)}</tr>)}</tbody></table></Card>}</>}
    </div>
  )
}

function Tokenizer() {
  const { toast } = useApp()
  const [t, setT] = useState('Transformers use self-attention to model context.')
  const [r, setR] = useState(null)
  const run = async () => { try { setR(await api.dlTokenize(t)) } catch (e) { toast(errMsg(e), 'error') } }
  return (
    <Card className="p-4">
      <div className="flex gap-2"><input className="input" value={t} onChange={(e) => setT(e.target.value)} /><Button variant="primary" onClick={run} disabled={!t.trim()}>Tokenize</Button></div>
      {r && <div className="mt-4"><div className="muted mb-2 text-xs">{r.token_count} tokens (max {r.max_length}) — WordPiece sub-words; “##” marks a continuation piece</div>
        <div className="flex flex-wrap gap-1.5">{r.tokens.map((tok, i) => <div key={i} className="rounded-lg border px-2 py-1 text-center text-xs" style={{ borderColor: 'var(--line)' }}><div className="font-medium">{tok}</div><div className="muted text-[10px]">{r.token_ids[i]}</div></div>)}</div></div>}
    </Card>
  )
}

function SemanticSearch() {
  const { toast } = useApp()
  const [q, setQ] = useState('')
  const [k, setK] = useState(5)
  const [thr, setThr] = useState(0)
  const [r, setR] = useState(null)
  const [loading, setLoading] = useState(false)
  const run = async () => { setLoading(true); try { setR(await api.dlSearch({ query: q, top_k: Number(k), threshold: Number(thr) })) } catch (e) { toast(errMsg(e), 'error') } finally { setLoading(false) } }
  return (
    <div className="space-y-4">
      <Card className="p-4"><div className="flex flex-wrap gap-2"><input className="input min-w-[240px] flex-1" placeholder="Ask in natural language — no keyword match needed" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && q.trim() && run()} />
        <input type="number" min="1" max="20" className="input !w-20" value={k} onChange={(e) => setK(e.target.value)} title="Top-K" />
        <input type="number" min="0" max="1" step="0.05" className="input !w-24" value={thr} onChange={(e) => setThr(e.target.value)} title="Threshold" />
        <Button variant="primary" icon={Search} loading={loading} disabled={!q.trim()} onClick={run}>Search</Button></div></Card>
      {r && <>
        <div className="muted text-xs">{r.model} · dim {r.dimension} · {r.index_vectors} vectors indexed · embed query {r.timings_ms.embed_query} ms · FAISS search {r.timings_ms.faiss_search} ms · query vector [{r.query_embedding_first_8.join(', ')}, …]</div>
        {r.results.length === 0 ? <Card><Empty icon={Search} title="No matches" hint="Nothing above the threshold, or no documents are indexed yet." /></Card> :
          <div className="space-y-2">{r.results.map((h, i) => <Card key={h.chunk_id} className="p-3 text-sm"><div className="mb-1 flex items-center gap-2"><span className="cite !mx-0">{i + 1}</span><span className="flex-1 truncate font-medium">{h.filename}{h.page ? ` · p.${h.page}` : ''}</span><Badge>cosine {h.score}</Badge></div><p className="muted text-xs leading-5">{h.text.slice(0, 500)}</p></Card>)}</div>}</>}
    </div>
  )
}

export default function DLLab() {
  const [tab, setTab] = useState('model')
  return (
    <PageWrap wide>
      <PageHeader title="Deep Learning Laboratory" subtitle="Pretrained transformer (PyTorch + Sentence-Transformers) used for inference: embeddings, similarity and dense retrieval." />
      <Tabs tabs={TABS} value={tab} onChange={setTab} />
      {tab === 'model' && <Model />}{tab === 'embed' && <Embeddings />}{tab === 'tok' && <Tokenizer />}{tab === 'search' && <SemanticSearch />}
    </PageWrap>
  )
}
