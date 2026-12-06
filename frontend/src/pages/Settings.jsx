import { Moon, Server, Sun } from 'lucide-react'
import { PageWrap } from '../layouts/AppLayout'
import { Badge, Button, Card, ErrorNote, Note, PageHeader, Skeleton } from '../components/ui'
import { useApp } from '../context/AppContext'
import { useAsync } from '../hooks/useAsync'
import { API_BASE, api } from '../services/api'

function Row({ label, ok, children }) {
  return (
    <div className="flex items-start justify-between gap-3 border-b py-3 text-sm last:border-0" style={{ borderColor: 'var(--line)' }}>
      <div><div className="font-medium">{label}</div><div className="muted break-all text-xs">{children}</div></div>
      {ok !== undefined && <Badge className={ok ? '!bg-emerald-500/15 !text-emerald-500' : '!bg-amber-500/15 !text-amber-500'}>{ok ? 'OK' : 'not set up'}</Badge>}
    </div>
  )
}

export default function Settings() {
  const { theme, setTheme } = useApp()
  const h = useAsync(api.health)
  const d = h.data
  return (
    <PageWrap>
      <PageHeader title="Settings" subtitle="Appearance and live backend configuration status." actions={<Button icon={Server} onClick={h.reload} loading={h.loading}>Re-check</Button>} />
      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-5">
          <div className="mb-3 font-medium">Appearance</div>
          <div className="flex gap-2">
            {[['dark', Moon, 'Dark'], ['light', Sun, 'Light']].map(([k, I, l]) => <Button key={k} variant={theme === k ? 'primary' : 'ghost'} icon={I} onClick={() => setTheme(k)}>{l}</Button>)}
          </div>
          <div className="mt-6 mb-1 font-medium">API connection</div>
          <div className="muted text-sm">Base URL: <code>{API_BASE || '(same origin — Vite dev proxy → http://127.0.0.1:8000)'}</code></div>
          <p className="muted mt-2 text-xs">Set <code>VITE_API_BASE_URL</code> at build time (e.g. on Vercel) to point at the Render backend.</p>
        </Card>

        <Card className="p-5">
          <div className="mb-1 font-medium">Backend status</div>
          <ErrorNote onRetry={h.reload}>{h.error}</ErrorNote>
          {h.loading && !d ? <Skeleton className="h-40" /> : d && (<>
            <Row label="API" ok={d.status === 'ok'}>{d.app} · {d.environment}</Row>
            <Row label="Grok (xAI)" ok={d.grok_configured}>model: {d.grok_model}{!d.grok_configured && ' — XAI_API_KEY missing'}</Row>
            <Row label="Web search (Tavily)" ok={d.web_search_configured}>{d.web_search_configured ? 'configured' : 'TAVILY_API_KEY missing — live research disabled'}</Row>
            <Row label="OCR (Tesseract)" ok={d.ocr?.available}>{d.ocr?.available ? `${d.ocr.path} (v${d.ocr.version})` : 'binary not found — scanned PDFs/images cannot be OCR-ed'}</Row>
            <Row label="Embedding model">{d.embedding_model}</Row>
            <Row label="Vector store" ok={d.vector_store?.status === 'ready'}>{d.vector_store?.index_type} · {d.vector_store?.vectors} vectors · dim {d.vector_store?.dimension ?? '—'}</Row>
            <Row label="Database">{d.database}</Row>
          </>)}
        </Card>
      </div>
      <div className="mt-4"><Note>API keys live only in <code>backend/.env</code> (see <code>.env.example</code>) and are never entered, stored or sent from this UI. Restart the backend after editing it.</Note></div>
    </PageWrap>
  )
}
