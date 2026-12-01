@echo off
setlocal enabledelayedexpansion
title CBT Madrasah - Server LAN Portable

echo ========================================================
echo   CBT MADRASAH - SERVER LAN PORTABLE (SQLite + Express)
echo ========================================================
echo.

where node >nul 2>nul
if %errorlevel% neq 0 (
  echo [ERROR] Node.js tidak ditemukan di komputer ini.
  echo Silakan unduh dan pasang Node.js v22 LTS dari https://nodejs.org
  pause
  exit /b 1
)

if not exist "node_modules" (
  echo [INFO] Memasang dependensi server untuk pertama kali...
  call npm install
  if !errorlevel! neq 0 (
    echo [ERROR] Gagal memasang dependensi.
    pause
    exit /b 1
  )
)

if not exist "dist\index.html" (
  echo [INFO] Membangun antarmuka aplikasi CBT ^(npm run build^)...
  call npm run build
  if !errorlevel! neq 0 (
    echo [ERROR] Gagal membangun aplikasi.
    pause
    exit /b 1
  )
)

if not exist "data" mkdir data

set NODE_ENV=production
if "%PORT%"=="" set PORT=3000

echo.
echo [SIAP] Menjalankan Server CBT Madrasah di Port %PORT%...
echo        Database tersimpan mandiri di .\data\cbt-madrasah.sqlite
echo        Tekan CTRL+C untuk menghentikan server.
echo.

node server.ts
pause
