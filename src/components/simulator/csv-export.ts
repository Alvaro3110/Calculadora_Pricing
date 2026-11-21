import type { OperationMonthlyRow } from '@/engine/calculator';
import type { OperationResult } from './types';

export const MONTHLY_CSV_HEADERS = [
  'Mes',
  'Ano',
  'SaldoIni',
  'Amortizacao',
  'Juros',
  'Fees',
  'SaldoFim',
  'EAD',
  'LGD_Mitigada',
  'RWA_Credito',
  'RWA_Operacional',
  'RWA_Total',
  'MOB',
  'PDD',
  'MOL',
  'Gastos_COI',
  'BAI',
  'RemK',
  'Impostos',
  'BDI',
  'CapReg',
  'CER',
  'Lucro_Economico',
] as const;

const UTF8_BOM = '\uFEFF';
const CSV_SEPARATOR = ';';

function normalizeZero(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.abs(value) < 1e-12 ? 0 : value;
}

function formatCsvDecimal(value: number, decimals = 2): string {
  return normalizeZero(value).toFixed(decimals).replace('.', ',');
}

function serializeMonthlyRow(row: OperationMonthlyRow): string {
  const fields: string[] = [
    String(row.month),
    String(row.year),
    formatCsvDecimal(row.beginningBalance, 2),
    formatCsvDecimal(row.amortization, 2),
    formatCsvDecimal(row.interest, 2),
    formatCsvDecimal(row.fee, 2),
    formatCsvDecimal(row.endingBalance, 2),
    formatCsvDecimal(row.ead, 2),
    formatCsvDecimal(row.lgdMitigated, 6),
    formatCsvDecimal(row.rwaCredit, 2),
    formatCsvDecimal(row.rwaOperational, 2),
    formatCsvDecimal(row.rwaTotal, 2),
    formatCsvDecimal(row.mob, 2),
    formatCsvDecimal(row.pdd, 2),
    formatCsvDecimal(row.mol, 2),
    formatCsvDecimal(row.expenses, 2),
    formatCsvDecimal(row.bai, 2),
    formatCsvDecimal(row.remK, 2),
    formatCsvDecimal(row.taxes, 2),
    formatCsvDecimal(row.bdi, 2),
    formatCsvDecimal(row.regCapital, 2),
    formatCsvDecimal(row.cer, 2),
    formatCsvDecimal(row.economicProfit, 2),
  ];

  return fields.join(CSV_SEPARATOR);
}

/**
 * Constrói o CSV UTF-8 com BOM e separador `;` (padrão Excel pt-BR)
 * contendo o fluxo completo de `1..N` meses da operação.
 */
export function buildMonthlyFlowCsv(result: OperationResult): string {
  const lines: string[] = [MONTHLY_CSV_HEADERS.join(CSV_SEPARATOR)];

  for (const row of result.monthly) {
    lines.push(serializeMonthlyRow(row));
  }

  return `${UTF8_BOM}${lines.join('\n')}`;
}

function sanitizeFilenameSegment(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
}

/**
 * Dispara o download do CSV do fluxo mensal no navegador via Blob + ObjectURL.
 */
export function downloadMonthlyFlowCsv(
  result: OperationResult,
  filename?: string
): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return;
  }

  const csvContent = buildMonthlyFlowCsv(result);
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);

  const defaultBase = [
    'calcrent-fluxo',
    sanitizeFilenameSegment(result.resolvedParams.segment),
    `${result.monthly.length}m`,
  ]
    .filter(Boolean)
    .join('-');

  const rawName = filename?.trim() ? filename.trim() : `${defaultBase}.csv`;
  const finalName = rawName.toLowerCase().endsWith('.csv')
    ? rawName
    : `${rawName}.csv`;

  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = finalName;
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}
