@echo off
cd /d "%~dp0"
where node >nul 2>&1
if errorlevel 1 (
 echo Please install Node.js 20 or later from https://nodejs.org/
 pause
 exit /b 1
)
start "" http://localhost:3090
node server.js
pause
