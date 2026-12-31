@echo off
cd /d "%~dp0"
where node >nul 2>nul || (echo Node.js is not installed. Get it from https://nodejs.org & pause & exit /b)
start "" /min cmd /c "timeout /t 2 >nul & start http://localhost:5200/"
node server.mjs
pause
