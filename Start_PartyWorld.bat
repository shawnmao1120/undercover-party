@echo off
cd /d "%~dp0"
where node >nul 2>&1 || (echo Install Node.js first. & pause & exit /b 1)
set PORT=8765
echo Open http://127.0.0.1:8765 in your browser
where py >nul 2>&1
if errorlevel 1 (python server.py) else (py -3 server.py)
pause
