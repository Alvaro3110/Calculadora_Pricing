#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

const ROOT_DIR = process.cwd();
const ORACLE_JSON_PATH = path.join(ROOT_DIR, 'src', 'data', 'oracle-tables.json');
const PYTHON_SCRIPT = path.join(ROOT_DIR, 'scripts', 'extract_excel_oracle.py');
const EXCEL_PATH = path.join(ROOT_DIR, 'reference', 'CalcRent_Corporate_V20250507_1600.xlsx');

console.log('=== [ORACLE EXTRACTOR] Verificando e extraindo tabelas de referência ===');

if (fs.existsSync(EXCEL_PATH) && fs.existsSync(PYTHON_SCRIPT)) {
  try {
    console.log('Executando extração determinística com script Python de apoio...');
    execSync(`python3 "${PYTHON_SCRIPT}"`, { stdio: 'inherit' });
  } catch (err) {
    console.warn('Aviso: Erro ao executar extrator Python, verificando fallback existente...', err.message);
  }
}

if (!fs.existsSync(ORACLE_JSON_PATH)) {
  console.error(`ERRO: Arquivo ${ORACLE_JSON_PATH} não foi encontrado.`);
  process.exit(1);
}

const data = JSON.parse(fs.readFileSync(ORACLE_JSON_PATH, 'utf-8'));
const requiredKeys = ['constants', 'segments', 'ratings', 'products', 'financial_guarantees', 'currencies', 'portfolio_golden_cases'];
for (const key of requiredKeys) {
  if (!data[key]) {
    console.error(`ERRO: Chave obrigatória '${key}' ausente em ${ORACLE_JSON_PATH}`);
    process.exit(1);
  }
}

console.log(`✔ [ORACLE OK] Tabelas carregadas: ${data.ratings.length} ratings, ${data.products.length} produtos, ${data.portfolio_golden_cases.length} casos Golden Master.`);
process.exit(0);
