"""FAISS vector store (IndexFlatIP over L2-normalised vectors == exact cosine search).

Vectors are wrapped in IndexIDMap so each vector id equals the Chunk primary key; deleting a
document therefore removes exactly its vectors. The index is persisted to disk and can always be
rebuilt from the embeddings stored in the database.
"""
import logging
import threading
from functools import lru_cache

import faiss
import numpy as np

from app.core.config import get_settings

logger = logging.getLogger(__name__)


class VectorStore:
    def __init__(self, dim: int | None = None):
        self.lock = threading.RLock()
        self.path = get_settings().index_dir / "chunks.faiss"
        self.index: faiss.Index | None = None
        self.dim = dim
        if self.path.exists():
            try:
                self.index = faiss.read_index(str(self.path))
                self.dim = self.index.d
            except Exception as exc:
                logger.warning("Could not load FAISS index (%s); will rebuild from DB", exc)

    def _ensure(self, dim: int) -> None:
        if self.index is None or self.index.d != dim:
            self.dim = dim
            self.index = faiss.IndexIDMap2(faiss.IndexFlatIP(dim))

    def _save(self) -> None:
        if self.index is not None:
            faiss.write_index(self.index, str(self.path))

    def add(self, ids: list[int], vectors: np.ndarray) -> None:
        if len(ids) == 0:
            return
        with self.lock:
            self._ensure(vectors.shape[1])
            self.index.add_with_ids(np.ascontiguousarray(vectors, dtype="float32"), np.asarray(ids, dtype="int64"))
            self._save()

    def remove(self, ids: list[int]) -> int:
        if not ids or self.index is None:
            return 0
        with self.lock:
            n = self.index.remove_ids(np.asarray(ids, dtype="int64"))
            self._save()
            return int(n)

    def search(self, query: np.ndarray, k: int, allowed_ids: set[int] | None = None) -> list[tuple[int, float]]:
        """Return [(chunk_id, cosine_similarity)] best-first. `allowed_ids` implements metadata filtering."""
        with self.lock:
            if self.index is None or self.index.ntotal == 0:
                return []
            fetch = self.index.ntotal if allowed_ids is not None else min(k, self.index.ntotal)
            scores, ids = self.index.search(np.ascontiguousarray(query.reshape(1, -1), dtype="float32"), fetch)
        out = []
        for i, s in zip(ids[0], scores[0]):
            if i == -1:
                continue
            if allowed_ids is not None and int(i) not in allowed_ids:
                continue
            out.append((int(i), float(s)))
            if len(out) >= k:
                break
        return out

    def rebuild(self, ids: list[int], vectors: np.ndarray) -> None:
        with self.lock:
            self.index = None
            if len(ids):
                self._ensure(vectors.shape[1])
                self.index.add_with_ids(np.ascontiguousarray(vectors, dtype="float32"), np.asarray(ids, dtype="int64"))
            elif self.path.exists():
                self.path.unlink()
            self._save()

    @property
    def count(self) -> int:
        return int(self.index.ntotal) if self.index is not None else 0

    def status(self) -> dict:
        return {
            "backend": "FAISS",
            "index_type": "IndexIDMap2(IndexFlatIP) — exact cosine search",
            "vectors": self.count,
            "dimension": self.dim,
            "persisted": self.path.exists(),
            "path": str(self.path),
            "status": "ready",
        }


@lru_cache
def get_vector_store() -> VectorStore:
    return VectorStore()


def sync_index_with_db() -> dict:
    """On startup: if the index is missing/out of sync with the chunks table, rebuild it from stored embeddings."""
    from app.database.connection import SessionLocal
    from app.database.models import Chunk

    store = get_vector_store()
    db = SessionLocal()
    try:
        rows = db.query(Chunk.id, Chunk.embedding).filter(Chunk.embedding.isnot(None)).all()
        if len(rows) == store.count:
            return {"rebuilt": False, "vectors": store.count}
        if rows:
            ids = [r[0] for r in rows]
            vecs = np.vstack([np.frombuffer(r[1], dtype="float32") for r in rows])
        else:
            ids, vecs = [], np.zeros((0, 1), dtype="float32")
        store.rebuild(ids, vecs)
        return {"rebuilt": True, "vectors": store.count}
    finally:
        db.close()
