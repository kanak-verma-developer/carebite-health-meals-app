@echo off
title CareBite Platform - Demo
cd /d "%~dp0backend"
where node >nul 2>nul || (echo Node.js is not installed. Download the LTS version from https://nodejs.org and run this file again. & pause & exit /b 1)
if not exist node_modules (echo Installing dependencies, please wait... & call npm install --no-audit --no-fund || (echo npm install failed & pause & exit /b 1))
echo.
echo CareBite is starting. Open http://localhost:3000 in your browser.
echo Press Ctrl+C to stop.
start "" http://localhost:3000
node server.js
pause
