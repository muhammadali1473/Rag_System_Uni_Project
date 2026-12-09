"""Thin client for the IntelliRAG FastAPI backend."""
import json
import os

import httpx

API_BASE = os.environ.get("INTELLIRAG_API", "http://127.0.0.1:8000").rstrip("/")
API_KEY = os.environ.get("APP_API_KEY", "")
_http = httpx.Client(base_url=f"{API_BASE}/api", timeout=300, headers={"X-API-Key": API_KEY} if API_KEY else {})


class ApiError(Exception):
    pass


def _detail(r):
    try:
        detail = r.json().get("detail")
    except Exception:
        detail = None
    if isinstance(detail, str):
        return detail
    return json.dumps(detail) if detail else f"Request failed ({r.status_code})"


def _call(method, url, **kw):
    try:
        r = _http.request(method, url, **kw)
    except httpx.TransportError:
        raise ApiError(f"Cannot reach the backend at {API_BASE}. Is it running?") from None
    if r.status_code >= 400:
        raise ApiError(_detail(r))
    return r.json() if r.content else None


def get(url, **params):
    return _call("GET", url, params={k: v for k, v in params.items() if v})


def post(url, body=None, **kw):
    return _call("POST", url, json=body, **kw)


def delete(url):
    return _call("DELETE", url)


def patch(url, body):
    return _call("PATCH", url, json=body)


def upload(files, category):
    payload = [("files", (f.name, f.getvalue())) for f in files]
    return _call("POST", "/documents/upload", params={"category": category or "Uncategorized"}, files=payload)


def fetch_file(doc_id):
    """Return (filename, bytes) for the original upload; the API key is sent server-side."""
    try:
        r = _http.get(f"/documents/{doc_id}/file")
    except httpx.TransportError:
        raise ApiError(f"Cannot reach the backend at {API_BASE}. Is it running?") from None
    if r.status_code >= 400:
        raise ApiError(_detail(r))
    cd = r.headers.get("content-disposition", "")
    name = cd.split("filename=")[-1].strip('" ') if "filename=" in cd else f"document-{doc_id}"
    return name, r.content


def stream_chat(body):
    """Yield ('meta'|'token'|'error'|'done', payload) from the SSE chat endpoint."""
    try:
        with _http.stream("POST", "/chat/stream", json=body) as r:
            if r.status_code >= 400:
                r.read()
                yield "error", _detail(r)
                return
            for line in r.iter_lines():
                if not line.startswith("data:"):
                    continue
                try:
                    ev = json.loads(line[5:].strip())
                except ValueError:
                    continue
                kind = ev.get("type")
                if kind == "token":
                    yield "token", ev.get("text", "")
                elif kind == "error":
                    yield "error", ev.get("message", "Error")
                elif kind in ("meta", "done"):
                    yield kind, ev
    except httpx.TransportError:
        yield "error", f"Cannot reach the backend at {API_BASE}. Is it running?"
