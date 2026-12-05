@echo off
setlocal enabledelayedexpansion
cd /d "%~dp0"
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

rem Pastikan Windows Firewall mengizinkan akses masuk dari HP Wi-Fi ke Port %PORT%
netsh advfirewall firewall show rule name="CBT Madrasah Port %PORT%" >nul 2>nul
if !errorlevel! neq 0 (
  echo [INFO] Membuka Windows Firewall Port TCP %PORT% untuk akses siswa LAN / Wi-Fi...
  netsh advfirewall firewall add rule name="CBT Madrasah Port %PORT%" dir=in action=allow protocol=TCP localport=%PORT% profile=any >nul 2>nul
  if !errorlevel! neq 0 (
    echo [PERINGATAN] Gagal menambah aturan Firewall otomatis ^(butuh hak Administrator^).
    echo              Jika HP siswa di Wi-Fi tidak bisa mengakses server via Kabel LAN,
    echo              klik kanan start-server.bat -^> "Run as administrator",
    echo              atau buka Port TCP %PORT% di Windows Defender Firewall.
    echo.
  ) else (
    echo [OK] Aturan Windows Firewall Port TCP %PORT% ^(semua profil jaringan^) aktif.
    echo.
  )
)

echo [SIAP] Menjalankan Server CBT Madrasah di Port %PORT%...
echo        Database tersimpan mandiri di .\data\cbt-madrasah.sqlite
echo        Tekan CTRL+C untuk menghentikan server.
echo.

node server.ts
if !errorlevel! neq 0 (
  if exist "node_modules\.bin\tsx.cmd" (
    echo [INFO] Menjalankan melalui runtime fallback tsx...
    call node_modules\.bin\tsx.cmd server.ts
  )
)
pause
