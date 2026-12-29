@echo off
chcp 65001 >nul
title BA CHA CON - Game 3D Offline
cd /d "%~dp0"

where node >nul 2>nul
if %errorlevel% neq 0 (
  echo [LOI] Khong tim thay Node.js tren may.
  echo Thu khoi dong bang Python...
  python -m http.server 4173
  pause
  exit /b
)

node tools/server.mjs --open
pause
