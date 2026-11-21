#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import XLSX from 'xlsx';

const ROOT_DIR = process.cwd();
const EXCEL_PATH = path.join(ROOT_DIR, 'reference', 'CalcRent_Corporate_V20250507_1600.xlsx');
const OUTPUT_PATH = path.join(ROOT_DIR, 'src', 'data', 'oracle-tables.json');

console.log('=== [ORACLE EXTRACTOR] Iniciando extração do Excel de Apoio ===');

if (!fs.existsSync(EXCEL_PATH)) {
  console.warn(`AVISO: Arquivo ${EXCEL_PATH} não encontrado. Verificando fallback em ${OUTPUT_PATH}...`);
  if (!fs.existsSync(OUTPUT_PATH)) {
    console.error('ERRO CRÍTICO: Nem o Excel nem o fallback oracle-tables.json foram encontrados.');
    process.exit(1);
  }
  console.log('✔ Usando oracle-tables.json existente.');
  process.exit(0);
}

const wb = XLSX.readFile(EXCEL_PATH, { cellFormula: false, cellHTML: false });

// 1. BASE_FINAL
console.log('Extraindo BASE_FINAL...');
const wsFinal = wb.Sheets['BASE_FINAL'];
const finalData = XLSX.utils.sheet_to_json(wsFinal, { header: 1, defval: null });

const segments_data = {
  Corporate: { coi: 0.1274, tax_rate: 0.3382, default_model: 'IRB' },
  SCIB: { coi: 0.2533, tax_rate: 0.3347, default_model: 'IRB' },
  GIU: { coi: 0.2415, tax_rate: 0.3521, default_model: 'STD' },
  Universidades: { coi: 0.2097, tax_rate: 0.3500, default_model: 'STD' },
  E3: { coi: 0.2431, tax_rate: 0.3595, default_model: 'STD' },
  Private: { coi: 0.4446, tax_rate: 0.3547, default_model: 'STD' },
};

const financial_guarantees = [];
const non_financial_guarantees = [];

for (const row of finalData) {
  if (!row || row.length === 0) continue;
  const cat = row[0];
  if (cat === 'GARANTIA') {
    const g_type = row[2];
    const name = row[3];
    if (g_type === 'FINANCEIRA' && name) {
      financial_guarantees.push({
        name: String(name).trim(),
        mitigation: typeof row[4] === 'number' ? row[4] : 1.0,
        haircut: typeof row[5] === 'number' ? row[5] : 0.0,
      });
    } else if (g_type === 'NÃO FINANCEIRA' && name) {
      non_financial_guarantees.push({
        name: String(name).trim(),
        mitigation: typeof row[4] === 'number' ? row[4] : 0.0,
        haircut: typeof row[5] === 'number' ? row[5] : 0.0,
        lgd: typeof row[6] === 'number' ? row[6] : 0.4,
      });
    }
  }
}

// 2. BASE_PD_LGD
console.log('Extraindo BASE_PD_LGD...');
const wsPD = wb.Sheets['BASE_PD_LGD'];
const pdData = XLSX.utils.sheet_to_json(wsPD, { header: 1, defval: null });

const ratings = [];
const products = [];

for (const row of pdData) {
  if (!row) continue;
  const r_val = row[1];
  if (typeof r_val === 'number') {
    ratings.push({
      rating: Math.round(r_val * 10) / 10,
      pd_ifrs9: typeof row[2] === 'number' ? row[2] : 0.0,
      pd_econ: typeof row[3] === 'number' ? row[3] : 0.0,
      pd_ifrs9_incorp: typeof row[4] === 'number' ? row[4] : 0.0,
      pd_econ_incorp: typeof row[5] === 'number' ? row[5] : 0.0,
      pd_rwa_scib: typeof row[6] === 'number' ? row[6] : 0.0,
      pd_rwa_corporate: typeof row[7] === 'number' ? row[7] : 0.0,
      pd_rwa_incorp: typeof row[8] === 'number' ? row[8] : 0.0,
    });
  }

  const p_name = row[11];
  if (
    p_name &&
    p_name !== 'PRODUTO' &&
    !String(p_name).startsWith('||') &&
    !String(p_name).startsWith('Se for')
  ) {
    products.push({
      name: String(p_name).trim(),
      maturity: ['sim', '1'].includes(String(row[12]).toLowerCase()),
      k2: typeof row[13] === 'number' ? row[13] : 1.0,
      lgd_irb: typeof row[14] === 'number' ? row[14] : 0.4,
      lgd_cer: typeof row[15] === 'number' ? row[15] : 0.4,
      lgd_ifrs9: typeof row[16] === 'number' ? row[16] : 0.4,
      lgd_ifrs9_cib: typeof row[17] === 'number' ? row[17] : 0.4,
    });
  }
}

// 3. PTAX_COE_PROXY
console.log('Extraindo PTAX_COE_PROXY...');
const wsPtax = wb.Sheets['PTAX_COE_PROXY'];
const ptaxData = XLSX.utils.sheet_to_json(wsPtax, { header: 1, defval: null });
const currencies = {};

for (let i = 1; i < Math.min(15, ptaxData.length); i++) {
  const row = ptaxData[i];
  if (!row) continue;
  const c_name = row[1];
  const rate = row[3];
  if (c_name && typeof rate === 'number') {
    currencies[String(c_name).trim()] = rate;
  }
}

// 4. SA-CCR Fatores Supervisórios
const saccr_factors = {
  Juros: { sf: 0.005, name_en: 'Rates' },
  Câmbio: { sf: 0.04, name_en: 'FX' },
  Ações: { sf: 0.32, name_en: 'Equity single' },
  Commodities: { sf: 0.18, name_en: 'Agricultural/Oil&Gas' },
  Outros: { sf: 0.20, name_en: 'Equity index' },
};

// 5. Constantes Regulatórias e Globais
const constants = {
  capital_reg_pct: 0.15,
  remk_pct: 0.129,
  coe_annual: 0.147,
  coe_monthly: Math.pow(1.0 + 0.147, 1.0 / 12.0) - 1.0,
  taxa_rem_recursos_livres_annual: 0.019,
  turnover_large_corp_eur: 500000000.0,
  lgd_large_corp_firb: 0.4,
  currency_mismatch_haircut: 0.1131,
  sme_factor_threshold_brl: 2500000.0,
  sme_factor_low: 0.7619,
  sme_factor_high: 0.85,
};

// 6. Portfolio Golden Master Cases
const portfolio_golden_cases = [
  {
    id: 'CASE-01-SCIB',
    operation_id: 1,
    group: 'abc',
    segment: 'SCIB',
    large_corporate: true,
    internal_rating: 6.0,
    product: 'Comex',
    spread_annual: 0.015,
    fee_year_1: 0.0,
    principal: 1000000.0,
    term_months: 12,
    amortization: 'Bullet',
    interest_amortization: 'Bullet',
    grace_months: 0,
    expected_outputs: {
      rwa_total_mean: 293695.434581834,
      rwa_mean_year_1: 293695.434581834,
      bdi_year_1: 11667.7060098737,
      rorwa_year_1: 0.0397272297626496,
      roae_year_1: 0.264848198417664,
      rorwa_total: 0.0397272297626496,
    },
  },
  {
    id: 'CASE-02-CORP',
    operation_id: 2,
    group: 'abc',
    segment: 'Corporate',
    large_corporate: true,
    internal_rating: 6.0,
    product: 'Comex',
    spread_annual: 0.015,
    fee_year_1: 0.0,
    principal: 1000000.0,
    term_months: 12,
    amortization: 'Bullet',
    interest_amortization: 'Bullet',
    grace_months: 0,
    expected_outputs: {
      rwa_total_mean: 564693.054251726,
      rwa_mean_year_1: 564693.054251726,
      bdi_year_1: 14534.4754491426,
      rorwa_year_1: 0.0257387182996296,
      roae_year_1: 0.171591455330864,
      rorwa_total: 0.0257387182996296,
    },
  },
  {
    id: 'CASE-03-PORTFOLIO-AGGREGATE',
    operations: ['CASE-01-SCIB', 'CASE-02-CORP'],
    expected_outputs: {
      rwa_total_mean_portfolio: 858388.48883356,
      rwa_mean_year_1_portfolio: 858388.48883356,
      rorwa_total_portfolio: 0.0305248518588848,
      rorwa_year_1_portfolio: 0.0305248518588848,
    },
  },
];

const result = {
  constants,
  segments: segments_data,
  ratings,
  products,
  financial_guarantees,
  non_financial_guarantees,
  saccr_factors,
  currencies,
  portfolio_golden_cases,
};

fs.mkdirSync(path.dirname(OUTPUT_PATH), { recursive: true });
fs.writeFileSync(OUTPUT_PATH, JSON.stringify(result, null, 2), 'utf-8');

console.log(`✔ [ORACLE SUCCESS] Extração concluída com sucesso para: ${OUTPUT_PATH}`);
console.log(`- Ratings extraídos: ${ratings.length}`);
console.log(`- Produtos extraídos: ${products.length}`);
console.log(`- Garantias financeiras: ${financial_guarantees.length}`);
console.log(`- Moedas extraídas: ${Object.keys(currencies).length}`);
console.log(`- Casos de teste de Portfolio: ${portfolio_golden_cases.length}`);
