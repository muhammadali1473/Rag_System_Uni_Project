"""IntelliRAG - Streamlit front end. Run: streamlit run streamlit_app/app.py"""
import html
from pathlib import Path

import pandas as pd
import streamlit as st

import api

st.set_page_config(page_title="IntelliRAG", page_icon="📚", layout="wide")

MODES = {"document": "Documents", "web": "Web", "combined": "Both"}
STATUS = {"processed": "✅ Ready", "processing": "⏳ Processing", "queued": "🕓 Queued", "failed": "❌ Failed"}
SUMMARY_FORMATS = {"paragraph": "Paragraph", "bullets": "Bullet points", "key_points": "Key points", "concepts": "Concepts",
                   "definitions": "Definitions", "topics": "Topics", "research_explanation": "Paper explained", "exam_notes": "Exam notes"}
QUESTION_KINDS = {"mcq": "Multiple choice", "short": "Short answer", "long": "Long answer", "flashcards": "Flashcards", "exam_notes": "Exam notes"}

ASSETS = Path(__file__).parent / "assets"
GUIDE_WIDTH = 560  # every guide image uses the same width so they line up on all pages
GUIDE = {
    "dashboard": ("Dashboard", "Your overview: how many documents you have, what is ready, and recent chats."),
    "chat": ("Chat", "Ask a question and get an answer from your documents, the web, or both."),
    "documents": ("Documents", "Upload files, search them, and open one to read its text and headings."),
    "history": ("History", "Reopen an old chat or run a web search."),
}


def guide_image(key):
    title, text = GUIDE[key]
    if (ASSETS / f"{key}.png").exists():
        st.image(str(ASSETS / f"{key}.png"), caption=f"{title}: {text}", width=GUIDE_WIDTH)


def page_guide(key):
    with st.expander("How this page works", expanded=False):
        guide_image(key)


ss = st.session_state
ss.setdefault("page", "Dashboard")
ss.setdefault("conv_id", None)
ss.setdefault("messages", [])
ss.setdefault("mode", "document")


def guarded(fn, *a, **kw):
    """Run an API call, show the error in the UI and return None on failure."""
    try:
        return fn(*a, **kw)
    except api.ApiError as e:
        st.error(str(e))
        return None


def sources_panel(sources):
    for s in sources or []:
        if s.get("type") == "web":
            st.markdown(f"**[{s['index']}] [{s.get('title') or s.get('url')}]({s.get('url')})** · Web")
        else:
            page = f" · p.{s['page']}" if s.get("page") else ""
            st.markdown(f"**[{s['index']}] {s.get('filename')}{page}** · {s.get('similarity', 0) * 100:.0f}%")
        st.caption(s.get("snippet", ""))


# ---------------------------------------------------------------- dashboard
def page_dashboard():
    st.title("Welcome back")
    with st.expander("Take a quick tour", expanded=False):
        cols = st.columns(2)
        for i, key in enumerate(GUIDE):
            with cols[i % 2]:
                guide_image(key)
    d = guarded(api.get, "/analytics/dashboard")
    if not d:
        return
    c = st.columns(6)
    c[0].metric("Documents", d["total_documents"], f"{d['total_words']:,} words", delta_color="off")
    c[1].metric("Sections", d["total_chunks"])
    c[2].metric("Ready", d["processed_documents"],
                f"{d['processing_documents']} in progress" if d["processing_documents"] else None, delta_color="off")
    c[3].metric("Failed", d["failed_documents"])
    c[4].metric("Search model", (d.get("embedding_model") or "-").split("/")[-1])
    c[5].metric("Search index", (d.get("vector_store") or {}).get("vectors", 0))

    left, right = st.columns([2, 1])
    with left:
        st.subheader("Uploads")
        if d.get("uploads_per_day"):
            st.bar_chart(pd.DataFrame(d["uploads_per_day"]).set_index("date")["count"])
        else:
            st.info("No uploads yet.")
    with right:
        st.subheader("File types")
        if d.get("by_file_type"):
            st.bar_chart(pd.Series(d["by_file_type"], name="files"))
        else:
            st.info("No documents.")

    left, right = st.columns(2)
    with left:
        st.subheader("Recent chats")
        for conv in d.get("recent_conversations") or []:
            if st.button(f"💬 {conv['title']}", key=f"rc{conv['id']}", use_container_width=True):
                open_conversation(conv["id"])
        if not d.get("recent_conversations"):
            st.info("No chats yet.")
    with right:
        st.subheader("Connections")
        i = d.get("integrations") or {}
        st.write(f"AI model: {'✅ ' + str(i.get('grok_model')) if i.get('grok') else '⚪ Not set up'}")
        st.write(f"Web search: {'✅ Ready' if i.get('web_search') else '⚪ Not set up'}")
        st.write(f"Scanned files (OCR): {'✅ Ready' if (i.get('ocr') or {}).get('available') else '⚪ Not set up'}")


# --------------------------------------------------------------------- chat
def open_conversation(conv_id):
    c = guarded(api.get, f"/chat/conversations/{conv_id}")
    if c:
        ss.conv_id = conv_id
        ss.mode = c.get("mode") or "document"
        ss.messages = [{"role": m["role"], "content": m["content"], "sources": m.get("sources"),
                        "notes": (m.get("meta") or {}).get("notes")} for m in c["messages"]]
        ss.page = "Chat"
        st.rerun()


def new_chat():
    ss.conv_id, ss.messages = None, []


def run_chat(text, regenerate=False):
    opts = ss.get("opts", {})
    body = {"message": text, "conversation_id": ss.conv_id, "mode": ss.mode, "regenerate": regenerate,
            "style": opts.get("style") or None, "instructions": opts.get("instructions") or None,
            "top_k": opts.get("top_k", 6), "threshold": opts.get("threshold", 0.2)}
    if regenerate:
        if ss.messages and ss.messages[-1]["role"] == "assistant":
            ss.messages.pop()
    else:
        ss.messages.append({"role": "user", "content": text})
        with st.chat_message("user"):
            st.markdown(text)
    msg = {"role": "assistant", "content": "", "sources": [], "notes": []}
    errors = []

    def tokens():
        for kind, payload in api.stream_chat(body):
            if kind == "meta":
                ss.conv_id = payload.get("conversation_id") or ss.conv_id
                msg["sources"], msg["notes"] = payload.get("sources") or [], payload.get("notes") or []
            elif kind == "token":
                msg["content"] += payload
                yield payload
            elif kind == "error":
                errors.append(payload)

    with st.chat_message("assistant"):
        st.write_stream(tokens())
    if msg["content"]:
        ss.messages.append(msg)
    if errors:
        ss.chat_error = errors[0]
    st.rerun()


def page_chat():
    st.title("Chat")
    page_guide("chat")
    top = st.columns([3, 1])
    ss.mode = top[0].radio("Answer from", list(MODES), format_func=MODES.get, horizontal=True, index=list(MODES).index(ss.mode))
    top[1].button("➕ New chat", on_click=new_chat, use_container_width=True)
    if ss.mode != "document":
        rs = guarded(api.get, "/research/status")
        if rs and not rs.get("web_search_configured"):
            st.warning("Web search is not set up.")

    with st.expander("Options"):
        styles = (guarded(api.get, "/chat/styles") or {}).get("styles", {})
        c = st.columns(4)
        style = c[0].selectbox("Style", [""] + list(styles), format_func=lambda k: styles.get(k, "Default"))
        instructions = c[1].text_input("Instructions", placeholder="e.g. Keep it short", max_chars=1500)
        top_k = c[2].slider("Passages", 1, 20, 6)
        threshold = c[3].slider("Strictness", 0.0, 0.8, 0.2, 0.05)
        ss.opts = {"style": style, "instructions": instructions, "top_k": top_k, "threshold": threshold}

    with st.expander("Add documents"):
        files = st.file_uploader("Upload", accept_multiple_files=True, label_visibility="collapsed", key="chat_up")
        if files and st.button("Upload files", key="chat_up_btn"):
            r = guarded(api.upload, files, "Uncategorized")
            if r:
                st.success(f"{len(r['accepted'])} file(s) uploaded - processing in the background.")
                for x in r["rejected"]:
                    st.error(f"{x['filename']}: {x['reason']}")

    for m in ss.messages:
        with st.chat_message(m["role"]):
            for n in m.get("notes") or []:
                st.warning(n)
            st.markdown(m["content"])
            if m.get("sources"):
                with st.expander(f"{len(m['sources'])} source(s)"):
                    sources_panel(m["sources"])
    if err := ss.pop("chat_error", None):
        st.error(err)

    if ss.messages and ss.messages[-1]["role"] == "assistant" and ss.conv_id and st.button("🔄 Regenerate"):
        run_chat(next(m for m in reversed(ss.messages) if m["role"] == "user")["content"], regenerate=True)

    if not ss.messages:
        st.caption("Answers come from your documents. Try:")
        for col, s in zip(st.columns(4), ["Summarise my documents", "Compare the main topics",
                                          "List the key definitions", "Write 5 exam questions"]):
            if col.button(s, use_container_width=True):
                run_chat(s)
    if prompt := st.chat_input("Ask a question"):
        run_chat(prompt)


# ---------------------------------------------------------------- documents
def study_tools(ids, names):
    st.subheader("Study tools")
    st.caption(", ".join(names))
    kind = st.radio("Tool", ["Summarise", "Questions", "Compare"], horizontal=True)
    if kind == "Summarise":
        fmt = st.selectbox("Format", list(SUMMARY_FORMATS), format_func=SUMMARY_FORMATS.get)
        notes = st.text_input("Notes", placeholder="Optional")
        url, body = "/documents/summarize", {"document_ids": ids, "format": fmt, "instructions": notes or None}
    elif kind == "Questions":
        c = st.columns(3)
        q = c[0].selectbox("Type", list(QUESTION_KINDS), format_func=QUESTION_KINDS.get)
        n = c[1].number_input("How many", 1, 25, 5)
        lvl = c[2].selectbox("Level", ["easy", "medium", "hard"], index=1)
        url, body = "/documents/generate-questions", {"document_ids": ids, "kind": q, "count": int(n), "difficulty": lvl}
    else:
        if len(ids) < 2:
            st.info("Select at least two ready documents to compare.")
            return
        method = st.selectbox("Method", ["both", "tfidf", "semantic"],
                              format_func={"both": "Both", "tfidf": "Keywords", "semantic": "Meaning"}.get)
        url, body = "/documents/compare", {"document_ids": ids, "method": method, "explain": True}
    if st.button("Run", type="primary"):
        with st.spinner("Working..."):
            r = guarded(api.post, url, body)
        if not r:
            return
        if kind != "Compare":
            st.markdown(r["output"])
            return
        for p in r["pairs"]:
            st.markdown(f"**{p['a']}** and **{p['b']}**")
            if p.get("tfidf_cosine") is not None:
                st.progress(min(max(p["tfidf_cosine"], 0), 1), text=f"Keyword match {p['tfidf_cosine']:.2f}")
            if p.get("semantic_cosine") is not None:
                st.progress(min(max(p["semantic_cosine"], 0), 1), text=f"Meaning match {p['semantic_cosine']:.2f}")
            if p.get("shared_terms"):
                st.caption("Shared: " + ", ".join(p["shared_terms"]))
        if r.get("explanation_error"):
            st.warning(r["explanation_error"])
        st.markdown(r.get("explanation") or "")


def document_detail(doc_id):
    d = guarded(api.get, f"/documents/{doc_id}")
    if not d:
        return
    st.subheader(d["filename"])
    st.write(f"{STATUS.get(d['status'], d['status'])} · {d['file_type'].upper()} · "
             f"{d['size_bytes'] / 1024:.0f} KB · {d['word_count']:,} words")
    if d.get("error"):
        st.error(d["error"])
    for w in (d.get("metadata") or {}).get("warnings", []):
        st.warning(w)
    c = st.columns([2, 1, 1])
    cat = c[0].text_input("Category", d["category"], key=f"cat{doc_id}")
    if c[1].button("Save category", key=f"sv{doc_id}") and cat != d["category"]:
        if guarded(api.patch, f"/documents/{doc_id}", {"category": cat}) is not None:
            st.rerun()
    if c[2].button("Reprocess", key=f"rp{doc_id}"):
        guarded(api.post, f"/documents/{doc_id}/reprocess")
        st.rerun()
    original = guarded(api.fetch_file, doc_id)
    if original:
        st.download_button("Download original", original[1], file_name=original[0], key=f"dl{doc_id}")
    t_text, t_chunks, t_head, t_tab, t_meta = st.tabs(
        ["Text", f"Sections ({len(d['chunks'])})", f"Headings ({len(d['headings'])})", f"Tables ({len(d['tables'])})", "Details"])
    t_text.text_area("Extracted text", (d.get("extracted_text") or "(no text)")[:20000], height=300, label_visibility="collapsed")
    with t_chunks:
        for ch in d["chunks"][:60]:
            st.caption(f"#{ch['index'] + 1}" + (f" · page {ch['page']}" if ch.get("page") else ""))
            st.write(ch["text"])
        if len(d["chunks"]) > 60:
            st.caption(f"Showing first 60 of {len(d['chunks'])}.")
    with t_head:
        for h in d["headings"]:
            st.markdown("&nbsp;" * 4 * (h["level"] - 1) + f"{html.escape(str(h['text']))} *(p.{h['page']})*", unsafe_allow_html=True)
        if not d["headings"]:
            st.info("No headings.")
    with t_tab:
        for i, t in enumerate(d["tables"]):
            st.caption(f"Table {i + 1}" + (f" · {t['sheet']}" if t.get("sheet") else ""))
            rows = [[str(x) for x in r] for r in t["rows"][:30]]
            if rows:
                width = max(len(r) for r in rows)
                rows = [r + [""] * (width - len(r)) for r in rows]
                header = [f"{x or 'col'}_{j}" for j, x in enumerate(rows[0])]  # suffix keeps column names unique
                st.dataframe(pd.DataFrame(rows[1:], columns=header), use_container_width=True)
        if not d["tables"]:
            st.info("No tables.")
    t_meta.json(d.get("metadata") or {})


def page_documents():
    st.title("Documents")
    page_guide("documents")
    with st.expander("Upload", expanded=True):
        c = st.columns([3, 1])
        files = c[0].file_uploader("Drop files here", accept_multiple_files=True, key="doc_up")
        category = c[1].text_input("Category", "Uncategorized")
        if files and st.button("Upload", type="primary"):
            r = guarded(api.upload, files, category)
            if r:
                if r["accepted"]:
                    st.success(f"{len(r['accepted'])} file(s) uploaded.")
                for x in r["rejected"]:
                    st.error(f"{x['filename']}: {x['reason']}")

    all_docs = (guarded(api.get, "/documents") or {}).get("documents", [])
    f = st.columns([2, 1, 1, 1])
    q = f[0].text_input("Search files", label_visibility="collapsed", placeholder="Search files")
    status = f[1].selectbox("Status", [""] + list(STATUS), format_func=lambda k: STATUS.get(k, "Any status"),
                            label_visibility="collapsed")
    category = f[2].selectbox("Category filter", [""] + sorted({d["category"] for d in all_docs}),
                              format_func=lambda k: k or "Any category", label_visibility="collapsed")
    ftype = f[3].selectbox("Type", [""] + sorted({d["file_type"] for d in all_docs}),
                           format_func=lambda k: k or "Any type", label_visibility="collapsed")
    docs = [d for d in all_docs if (not q or q.lower() in d["filename"].lower()) and (not status or d["status"] == status)
            and (not category or d["category"] == category) and (not ftype or d["file_type"] == ftype)]
    if any(d["status"] in ("processing", "queued") for d in docs):
        st.caption("Some files are still processing.")
        st.button("Refresh")
    if not docs:
        st.info("No documents.")
        return

    df = pd.DataFrame([{
        "Select": False, "File": d["filename"], "Type": d["file_type"], "Category": d["category"],
        "Status": STATUS.get(d["status"], d["status"]) + (f" {d['progress']}%" if d["status"] in ("processing", "queued") else ""),
        "Pages": d["page_count"], "Words": d["word_count"], "Size (KB)": round(d["size_bytes"] / 1024)} for d in docs])
    edited = st.data_editor(df, hide_index=True, use_container_width=True,
                            disabled=[c for c in df.columns if c != "Select"], key="doc_table")
    chosen = [d for d, sel in zip(docs, edited["Select"]) if sel]
    ready = [d for d in chosen if d["status"] == "processed"]

    c = st.columns(4)
    if c[0].button(f"Study tools ({len(chosen)})", disabled=not ready, type="primary"):
        ss.study = True
    if c[1].button("Delete selected", disabled=not chosen):
        for d in chosen:
            guarded(api.delete, f"/documents/{d['id']}")
        st.rerun()
    if c[2].button("Open details", disabled=len(chosen) != 1):
        ss.open_doc = chosen[0]["id"]
    if ss.get("study") and ready:
        st.divider()
        study_tools([d["id"] for d in ready], [d["filename"] for d in chosen])
    if ss.get("open_doc") and any(d["id"] == ss.open_doc for d in docs):
        st.divider()
        document_detail(ss.open_doc)


# ------------------------------------------------------------------ history
def page_history():
    st.title("History")
    page_guide("history")
    left, right = st.columns([3, 2])
    with left:
        st.subheader("Chats")
        convs = (guarded(api.get, "/chat/conversations") or {}).get("conversations", [])
        if not convs:
            st.info("No chats yet.")
        for c in convs:
            row = st.columns([6, 2, 1])
            if row[0].button(f"💬 {c['title']}  ·  {c['message_count']} messages", key=f"o{c['id']}", use_container_width=True):
                open_conversation(c["id"])
            row[1].caption(MODES.get(c["mode"], c["mode"]))
            if row[2].button("🗑", key=f"d{c['id']}"):
                guarded(api.delete, f"/chat/conversations/{c['id']}")
                if ss.conv_id == c["id"]:
                    new_chat()
                st.rerun()
    with right:
        st.subheader("Web search")
        rs = guarded(api.get, "/research/status") or {}
        st.caption("✅ Ready" if rs.get("web_search_configured") else "⚪ Not set up")
        with st.form("web"):
            query = st.text_input("Search the web")
            synth = st.checkbox("Write a summary", True)
            submitted = st.form_submit_button("Search")
        if submitted and len(query.strip()) >= 2:
            with st.spinner("Searching..."):
                res = guarded(api.post, "/research/search", {"query": query, "max_results": 6, "synthesize": synth})
            if res:
                if not res.get("performed"):
                    st.warning("No search was run.")
                if res.get("synthesis"):
                    st.markdown(res["synthesis"])
                if res.get("synthesis_error"):
                    st.warning(res["synthesis_error"])
                for i, r in enumerate(res["results"], 1):
                    st.markdown(f"**{i}. [{r['title']}]({r['url']})**")
                    st.caption(r.get("snippet", ""))


PAGES = {"Dashboard": page_dashboard, "Chat": page_chat, "Documents": page_documents, "History": page_history}

with st.sidebar:
    st.header("📚 IntelliRAG")
    ss.page = st.radio("Go to", list(PAGES), index=list(PAGES).index(ss.page), label_visibility="collapsed")
    st.caption(f"Backend: {api.API_BASE}")
PAGES[ss.page]()
