#!/usr/bin/env bash
set -euo pipefail

echo "========================================================"
echo "  CBT MADRASAH - SERVER LAN PORTABLE (SQLite + Express)"
echo "========================================================"
echo ""

if ! command -v node >/dev/null 2>&1; then
  echo "[ERROR] Node.js tidak ditemukan. Pasang Node.js v22 LTS terlebih dahulu."
  exit 1
fi

if [ ! -d "node_modules" ]; then
  echo "[INFO] Memasang dependensi server untuk pertama kali..."
  npm install
fi

if [ ! -f "dist/index.html" ]; then
  echo "[INFO] Membangun antarmuka aplikasi CBT (npm run build)..."
  npm run build
fi

mkdir -p data

export NODE_ENV=production
export PORT="${PORT:-3000}"

echo ""
echo "[SIAP] Menjalankan Server CBT Madrasah di Port ${PORT}..."
echo "       Database tersimpan mandiri di ./data/cbt-madrasah.sqlite"
echo "       Tekan CTRL+C untuk menghentikan server."
echo ""

exec node server.ts
