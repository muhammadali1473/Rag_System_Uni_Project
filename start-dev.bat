@echo off
REM Starts the IntelliRAG backend (port 8000) and frontend (port 5173) in two windows.
REM Keep both windows open while using the app - closing the backend window causes "request failed" errors.
cd /d "%~dp0"
start "IntelliRAG backend" cmd /k "cd backend && venv\Scripts\python -m uvicorn app.main:app --port 8000"
start "IntelliRAG frontend" cmd /k "cd frontend && npm run dev"
echo Backend:  http://127.0.0.1:8000/docs
echo Frontend: http://localhost:5173  (wait ~30s for the backend to finish loading the model)
