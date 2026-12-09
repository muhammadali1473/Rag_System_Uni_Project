@echo off
REM Starts the IntelliRAG backend (port 8000) and the Streamlit app (port 8501) in two windows.
REM Keep both windows open while using the app - closing the backend window causes "Cannot reach the backend" errors.
cd /d "%~dp0"
start "IntelliRAG backend" cmd /k "cd backend && venv\Scripts\python -m uvicorn app.main:app --port 8000"
start "IntelliRAG app" cmd /k "backend\venv\Scripts\python -m streamlit run streamlit_app\app.py --server.port 8501"
echo Backend:  http://127.0.0.1:8000/docs
echo App:      http://localhost:8501  (wait ~30s for the backend to finish loading the model)
