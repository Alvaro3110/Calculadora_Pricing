import { describe, expect, it } from 'vitest';

import { calculateOperation } from '@/engine/calculator';
import {
  buildMonthlyFlowCsv,
  MONTHLY_CSV_HEADERS,
} from '@/components/simulator/csv-export';
import { getRorwaSemaphore } from '@/components/simulator/types';

function parsePtBrDecimal(raw: string): number {
  return Number(raw.replace(',', '.'));
}

const EXPECTED_HEADER_LINE =
  'Mes;Ano;SaldoIni;Amortizacao;Juros;Fees;SaldoFim;EAD;LGD_Mitigada;RWA_Credito;RWA_Operacional;RWA_Total;MOB;PDD;MOL;Gastos_COI;BAI;RemK;Impostos;BDI;CapReg;CER;Lucro_Economico';

describe('FEAT-10 · Painel de RESULTADO (CSV Export & Semáforos)', () => {
  it('buildMonthlyFlowCsv gera CSV UTF-8 BOM completo e consistente para operação de 12 meses', () => {
    const result = calculateOperation({
      segment: 'SCIB',
      rating: 6.0,
      product: 'Comex',
      principal: 1_000_000,
      termMonths: 12,
      spreadAnnual: 0.015,
      amortization: 'Bullet',
      interestFrequency: 'Bullet',
      isLargeCorporate: true,
      upfrontFee: 10_000,
      monthlyFee: 500,
    });

    const csv = buildMonthlyFlowCsv(result);
    expect(csv.startsWith('\uFEFF')).toBe(true);

    const lines = csv.slice(1).split('\n');
    expect(lines).toHaveLength(12 + 1);
    expect(lines[0]).toBe(EXPECTED_HEADER_LINE);
    expect(lines[0].split(';')).toEqual([...MONTHLY_CSV_HEADERS]);

    for (let i = 0; i < result.monthly.length; i++) {
      const cols = lines[i + 1].split(';');
      expect(cols).toHaveLength(MONTHLY_CSV_HEADERS.length);
      const row = result.monthly[i];

      expect(Number(cols[0])).toBe(row.month);
      expect(Number(cols[1])).toBe(row.year);
      expect(parsePtBrDecimal(cols[2])).toBeCloseTo(row.beginningBalance, 2);
      expect(parsePtBrDecimal(cols[3])).toBeCloseTo(row.amortization, 2);
      expect(parsePtBrDecimal(cols[4])).toBeCloseTo(row.interest, 2);
      expect(parsePtBrDecimal(cols[5])).toBeCloseTo(row.fee, 2);
      expect(parsePtBrDecimal(cols[6])).toBeCloseTo(row.endingBalance, 2);
      expect(parsePtBrDecimal(cols[7])).toBeCloseTo(row.ead, 2);
      expect(parsePtBrDecimal(cols[8])).toBeCloseTo(row.lgdMitigated, 6);
      expect(parsePtBrDecimal(cols[9])).toBeCloseTo(row.rwaCredit, 2);
      expect(parsePtBrDecimal(cols[10])).toBeCloseTo(row.rwaOperational, 2);
      expect(parsePtBrDecimal(cols[11])).toBeCloseTo(row.rwaTotal, 2);
      expect(parsePtBrDecimal(cols[12])).toBeCloseTo(row.mob, 2);
      expect(parsePtBrDecimal(cols[13])).toBeCloseTo(row.pdd, 2);
      expect(parsePtBrDecimal(cols[14])).toBeCloseTo(row.mol, 2);
      expect(parsePtBrDecimal(cols[15])).toBeCloseTo(row.expenses, 2);
      expect(parsePtBrDecimal(cols[16])).toBeCloseTo(row.bai, 2);
      expect(parsePtBrDecimal(cols[17])).toBeCloseTo(row.remK, 2);
      expect(parsePtBrDecimal(cols[18])).toBeCloseTo(row.taxes, 2);
      expect(parsePtBrDecimal(cols[19])).toBeCloseTo(row.bdi, 2);
      expect(parsePtBrDecimal(cols[20])).toBeCloseTo(row.regCapital, 2);
      expect(parsePtBrDecimal(cols[21])).toBeCloseTo(row.cer, 2);
      expect(parsePtBrDecimal(cols[22])).toBeCloseTo(row.economicProfit, 2);
    }
  });

  it('buildMonthlyFlowCsv suporta prazo máximo de 180 meses (181 linhas) com fidelidade aos totais', () => {
    const result = calculateOperation({
      segment: 'Corporate',
      rating: 5.5,
      product: 'Capital de Giro / Resolução 63 / FGI',
      principal: 18_000_000,
      termMonths: 180,
      graceMonths: 12,
      spreadAnnual: 0.032,
      amortization: 'Mensal',
      interestFrequency: 'Mensal',
      upfrontFee: 90_000,
      monthlyFee: 1_000,
    });

    const csv = buildMonthlyFlowCsv(result);
    expect(csv.startsWith('\uFEFF')).toBe(true);

    const lines = csv.slice(1).split('\n');
    expect(lines).toHaveLength(180 + 1);
    expect(lines[0]).toBe(EXPECTED_HEADER_LINE);

    const firstCols = lines[1].split(';');
    const lastCols = lines[180].split(';');

    expect(Number(firstCols[0])).toBe(1);
    expect(Number(firstCols[1])).toBe(1);
    expect(parsePtBrDecimal(firstCols[2])).toBeCloseTo(18_000_000, 2);
    expect(parsePtBrDecimal(firstCols[3])).toBeCloseTo(0, 2);

    expect(Number(lastCols[0])).toBe(180);
    expect(Number(lastCols[1])).toBe(15);
    expect(parsePtBrDecimal(lastCols[6])).toBeCloseTo(0, 2);

    let sumAmort = 0;
    let sumMob = 0;
    let sumPdd = 0;
    let sumBdi = 0;
    let sumEva = 0;

    for (let i = 1; i <= 180; i++) {
      const cols = lines[i].split(';');
      expect(cols).toHaveLength(MONTHLY_CSV_HEADERS.length);
      sumAmort += parsePtBrDecimal(cols[3]);
      sumMob += parsePtBrDecimal(cols[12]);
      sumPdd += parsePtBrDecimal(cols[13]);
      sumBdi += parsePtBrDecimal(cols[19]);
      sumEva += parsePtBrDecimal(cols[22]);
    }

    // Cada linha é formatada em centavos (2 casas decimais), logo soma de 180 linhas tem erro <= 0.90
    expect(Math.abs(sumAmort - result.totals.totalAmortization)).toBeLessThan(1.0);
    expect(Math.abs(sumMob - result.totals.mob)).toBeLessThan(1.0);
    expect(Math.abs(sumPdd - result.totals.pdd)).toBeLessThan(1.0);
    expect(Math.abs(sumBdi - result.totals.bdi)).toBeLessThan(1.0);
    expect(Math.abs(sumEva - result.totals.economicProfit)).toBeLessThan(1.0);
  });

  it('getRorwaSemaphore classifica corretamente os 3 patamares institucionais', () => {
    // Verde: >= 2.20%
    expect(getRorwaSemaphore(0.022)).toEqual({
      status: 'positive',
      label: 'Acima da Meta',
    });
    expect(getRorwaSemaphore(0.0385).status).toBe('positive');

    // Âmbar: 1.50% a 2.19%
    expect(getRorwaSemaphore(0.015)).toEqual({
      status: 'warning',
      label: 'Atenção',
    });
    expect(getRorwaSemaphore(0.0185).status).toBe('warning');
    expect(getRorwaSemaphore(0.021999).status).toBe('warning');

    // Vermelho: < 1.50%
    expect(getRorwaSemaphore(0.014999)).toEqual({
      status: 'negative',
      label: 'Abaixo do Mínimo',
    });
    expect(getRorwaSemaphore(0).status).toBe('negative');
    expect(getRorwaSemaphore(-0.012).status).toBe('negative');
  });
});
