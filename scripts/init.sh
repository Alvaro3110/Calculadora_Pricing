#!/usr/bin/env bash
set -euo pipefail

echo "=== [HARNESS INIT] Verificando ambiente CalcRent Corporate ==="
pwd
node -v
npm -v

if [ ! -f "reference/CalcRent_Corporate_V20250507_1600.xlsx" ] && [ ! -f "reference/CalcRent_Corporate_V20250507_1600.xlsb" ]; then
  echo "AVISO: Planilha de apoio não encontrada em reference/. Usando fallback paramétrico documentado até o arquivo ser adicionado."
else
  echo "OK: Planilha Excel de apoio detectada em reference/."
fi

if [ -f "package.json" ]; then
  npm run harness
fi
