# Deployment Guide

## Local

```powershell
# Backend (Python 3.11+)
cd backend
python -m venv venv
venv\Scripts\python -m pip install -r requirements.txt
venv\Scripts\python -m spacy download en_core_web_sm      # optional: named-entity recognition
copy .env.example .env                                     # then fill XAI_API_KEY (and TAVILY_API_KEY)
venv\Scripts\python -m uvicorn app.main:app --reload       # http://127.0.0.1:8000/docs

# Frontend
cd ..\frontend
npm install
npm run dev                                                # http://localhost:5173 (proxies /api → :8000)
```

From the repo root you can also run `npm run dev:backend` and `npm run dev:frontend` in two terminals.

**Tesseract OCR (optional):** install from https://github.com/UB-Mannheim/tesseract/wiki; if it is not on `PATH`, set `TESSERACT_CMD`.
The first start downloads the `all-MiniLM-L6-v2` model (~90 MB) and NLTK corpora.

## Backend on Render

1. Push the repo to GitHub.
2. Render → **New → Blueprint** → select the repo (`render.yaml` is at the root). It creates the web service, a PostgreSQL database and a persistent disk mounted at `/var/data`.
3. In the service **Environment** tab set `XAI_API_KEY`, optionally `TAVILY_API_KEY`, and `CORS_ORIGINS=https://<your-vercel-app>.vercel.app`.
4. Use at least the **Starter** plan (PyTorch + embeddings exceed 512 MB RAM).
5. Verify `https://<service>.onrender.com/api/health`.

`DATABASE_URL` from Render (`postgres://…`) is converted automatically to the SQLAlchemy+psycopg URL.
Because `DATA_DIR=/var/data` is on the persistent disk, uploads, the FAISS index and trained models survive redeploys.
For object storage in production, replace the `upload_dir` writes in `api/routes/documents.py` with an S3-compatible client.

## Frontend on Vercel

1. Vercel → **Add New Project** → import the repo → **Root Directory: `frontend`**. Framework preset: Vite (build `npm run build`, output `dist`).
2. Environment variable: `VITE_API_BASE_URL=https://<service>.onrender.com` (this is a public URL, not a secret).
3. `frontend/vercel.json` already rewrites all routes to `index.html` for SPA routing.
4. **Never** add `XAI_API_KEY` to Vercel – the Grok key stays on Render.

## Checklist

- [ ] `/api/health` shows `grok_configured: true`
- [ ] CORS origin equals the exact Vercel URL
- [ ] Persistent disk attached, `DATA_DIR=/var/data`
- [ ] Upload a document → status becomes `processed`
