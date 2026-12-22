@echo off
rem Starts the app and opens it in your browser (Windows)
cd /d "%~dp0"
where node >nul 2>nul || (echo Install Node.js first: https://nodejs.org & pause & exit /b 1)
start "" http://127.0.0.1:8790
node src\server.mjs
pause
