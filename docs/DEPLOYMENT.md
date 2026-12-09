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

# Streamlit app (second terminal, from the repo root)
cd ..
backend\venv\Scripts\python -m streamlit run streamlit_app\app.py     # http://localhost:8501
```

Or run `start-dev.bat` to launch both. The app reads the backend address from `INTELLIRAG_API` (default `http://127.0.0.1:8000`).

**Tesseract OCR (optional):** install from https://github.com/UB-Mannheim/tesseract/wiki; if it is not on `PATH`, set `TESSERACT_CMD`.
The first start downloads the `all-MiniLM-L6-v2` model (~90 MB) and NLTK corpora.

## Backend on Render

1. Push the repo to GitHub.
2. Render → **New → Blueprint** → select the repo (`render.yaml` is at the root). It creates the web service, a PostgreSQL database and a persistent disk mounted at `/var/data`.
3. In the service **Environment** tab set `XAI_API_KEY` and optionally `TAVILY_API_KEY`.
4. Use at least the **Starter** plan (PyTorch + embeddings exceed 512 MB RAM).
5. Verify `https://<service>.onrender.com/api/health`.

`DATABASE_URL` from Render (`postgres://…`) is converted automatically to the SQLAlchemy+psycopg URL.
Because `DATA_DIR=/var/data` is on the persistent disk, uploads, the FAISS index and trained models survive redeploys.
For object storage in production, replace the `upload_dir` writes in `api/routes/documents.py` with an S3-compatible client.

## Streamlit app (Streamlit Community Cloud)

1. share.streamlit.io → **New app** → select the repo, main file `streamlit_app/app.py`.
2. Add a `streamlit_app/requirements.txt` with `streamlit`, `httpx`, `pandas` (the app only needs these; the heavy ML stack stays on the backend).
3. In **Secrets / Environment** set `INTELLIRAG_API=https://<service>.onrender.com`.
4. **Never** add `XAI_API_KEY` to the Streamlit app – the Grok key stays on Render.

## Checklist

- [ ] `/api/health` shows `grok_configured: true`
- [ ] Streamlit app's `INTELLIRAG_API` points at the backend URL
- [ ] Persistent disk attached, `DATA_DIR=/var/data`
- [ ] Upload a document → status becomes `processed`
