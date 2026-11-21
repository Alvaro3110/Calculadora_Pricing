import { describe, it, expect } from 'vitest';
import {
  calculatePnlAndReturns,
  calculatePortfolioReturns,
  getSegmentPnlParams,
} from '@/engine/pnl-and-returns';
import { generateSchedule } from '@/engine/schedule';
import { annualToMonthly } from '@/engine/math-utils';
import oracleData from '@/data/oracle-tables.json';
import type { MonthlyPnlInput, SegmentName } from '@/engine/types';

const EPSILON = 1e-6;

/**
 * Helper: constrói um vetor de MonthlyPnlInput a partir de um cronograma real
 * gerado por generateSchedule, com RWA proporcional ao saldo inicial.
 */
function buildMonthlyInputsFromSchedule(params: {
  principal: number;
  termMonths: number;
  annualRate: number;
  amortization: 'Bullet' | 'Mensal' | 'Semestral' | 'Trimestral';
  graceMonths?: number;
  upfrontFee?: number;
  monthlyFee?: number;
  rwaWeight?: number;
  pdIfrs9?: number;
  lgdIfrs9Mitigated?: number;
  useExplicitCer?: boolean;
}): MonthlyPnlInput[] {
  const {
    principal,
    termMonths,
    annualRate,
    amortization,
    graceMonths = 0,
    upfrontFee = 0,
    monthlyFee = 0,
    rwaWeight = 0.75,
    pdIfrs9 = 0.02,
    lgdIfrs9Mitigated = 0.45,
    useExplicitCer = false,
  } = params;

  const schedule = generateSchedule({
    principal,
    termMonths,
    annualRate,
    amortization,
    graceMonths,
    upfrontFee,
    monthlyFee,
  });

  return schedule.months.map((m) => {
    const rwaCredit = m.beginningBalance * rwaWeight;
    const rwaOperational = (m.beginningBalance * 0.15 * 0.035 * 12.5) / 3;
    const rwaTotal = rwaCredit + rwaOperational;

    return {
      month: m.month,
      year: m.year,
      beginningBalance: m.beginningBalance,
      endingBalance: m.endingBalance,
      interest: m.interest,
      fee: m.fee,
      rwaTotal,
      rwaCredit,
      rwaOperational,
      pdIfrs9,
      lgdIfrs9Mitigated,
      ...(useExplicitCer
        ? {
            ulCredit: rwaCredit * 0.065,
            cerOperational: rwaOperational * 0.08,
          }
        : {}),
    };
  });
}

describe('FEAT-06: DRE Gerencial Mensal, PDD (IFRS 9), CER, EVA e Rentabilidade', () => {
  describe('Parâmetros de Segmento do Oracle', () => {
    it('lê COI e alíquota de impostos exatos de oracle-tables.json para todos os 6 segmentos', () => {
      const segments: SegmentName[] = [
        'Corporate',
        'SCIB',
        'GIU',
        'Universidades',
        'E3',
        'Private',
      ];

      for (const seg of segments) {
        const params = getSegmentPnlParams(seg);
        expect(params.coi).toBe(oracleData.segments[seg].coi);
        expect(params.taxRate).toBe(oracleData.segments[seg].tax_rate);
      }

      expect(getSegmentPnlParams('Corporate')).toMatchObject({
        coi: 0.1274,
        taxRate: 0.3382,
      });
      expect(getSegmentPnlParams('Private')).toMatchObject({
        coi: 0.4446,
        taxRate: 0.3547,
      });
    });
  });

  describe('Identidades Contábeis da Cascata DRE (Todos os Meses)', () => {
    const coeMonthly = annualToMonthly(oracleData.constants.coe_annual);
    const freeResMonthly = annualToMonthly(
      oracleData.constants.taxa_rem_recursos_livres_annual
    );

    it('satisfaz todas as identidades da DRE em cada mês t para operação amortizada Corporate (36m)', () => {
      const inputs = buildMonthlyInputsFromSchedule({
        principal: 10_000_000,
        termMonths: 36,
        annualRate: 0.035,
        amortization: 'Mensal',
        upfrontFee: 100_000,
        monthlyFee: 2_500,
      });

      const result = calculatePnlAndReturns(inputs, { segment: 'Corporate' });
      const { coi, taxRate } = getSegmentPnlParams('Corporate');

      expect(result.monthly).toHaveLength(36);

      for (let i = 0; i < result.monthly.length; i++) {
        const row = result.monthly[i];
        const inp = inputs[i];

        // MOB_t = Juros_t + Fees_t
        expect(Math.abs(row.mob - (inp.interest + inp.fee))).toBeLessThan(EPSILON);

        // MOL_t = MOB_t - PDD_t
        expect(Math.abs(row.mol - (row.mob - row.pdd))).toBeLessThan(EPSILON);

        // Gastos_t = MOB_t * COI
        expect(Math.abs(row.expenses - row.mob * coi)).toBeLessThan(EPSILON);

        // BAI_t = MOL_t - Gastos_t
        expect(Math.abs(row.bai - (row.mol - row.expenses))).toBeLessThan(EPSILON);

        // RemK_t = RWA_Total_t * 0.129 * r_livre_m
        const expectedRemK = inp.rwaTotal * 0.129 * freeResMonthly;
        expect(Math.abs(row.remK - expectedRemK)).toBeLessThan(EPSILON);

        // Imp_t = (BAI_t + RemK_t) * tax_rate
        const expectedTaxes = (row.bai + row.remK) * taxRate;
        expect(Math.abs(row.taxes - expectedTaxes)).toBeLessThan(EPSILON);

        // BDI_t = BAI_t + RemK_t - Imp_t
        expect(
          Math.abs(row.bdi - (row.bai + row.remK - row.taxes))
        ).toBeLessThan(EPSILON);

        // CapReg_t = 0.15 * RWA_Total_t
        expect(Math.abs(row.regCapital - 0.15 * inp.rwaTotal)).toBeLessThan(EPSILON);

        // LE_t = BDI_t - (0.15 * RWA_Total_t * CoE_m)
        const expectedLe = row.bdi - 0.15 * inp.rwaTotal * coeMonthly;
        expect(Math.abs(row.economicProfit - expectedLe)).toBeLessThan(EPSILON);
      }
    });

    it('respeita overrides opcionais de COI e alíquota de impostos', () => {
      const inputs = buildMonthlyInputsFromSchedule({
        principal: 5_000_000,
        termMonths: 12,
        annualRate: 0.04,
        amortization: 'Mensal',
      });

      const result = calculatePnlAndReturns(inputs, {
        segment: 'Corporate',
        coiOverride: 0.2,
        taxRateOverride: 0.4,
      });

      for (const row of result.monthly) {
        expect(Math.abs(row.expenses - row.mob * 0.2)).toBeLessThan(EPSILON);
        expect(
          Math.abs(row.taxes - (row.bai + row.remK) * 0.4)
        ).toBeLessThan(EPSILON);
        expect(
          Math.abs(row.bdi - (row.bai + row.remK - row.taxes))
        ).toBeLessThan(EPSILON);
      }
    });
  });

  describe('Invariante de Reversão Integral de PDD (IFRS 9) sem Default', () => {
    it('zera a soma de PDD (|∑ PDD_t| < 1e-6) em operação amortizada mensal', () => {
      const inputs = buildMonthlyInputsFromSchedule({
        principal: 20_000_000,
        termMonths: 48,
        annualRate: 0.03,
        amortization: 'Mensal',
        pdIfrs9: 0.035,
        lgdIfrs9Mitigated: 0.45,
      });

      const result = calculatePnlAndReturns(inputs, { segment: 'SCIB' });

      // Mês 1 constitui provisão positiva; meses seguintes revertem gradualmente
      expect(result.monthly[0].pdd).toBeGreaterThan(0);
      expect(result.monthly[result.monthly.length - 1].eclStock).toBe(0);
      expect(result.monthly[result.monthly.length - 1].pdd).toBeLessThan(0);

      // Soma telescópica de PDD = ECL_N - ECL_0 = 0
      const sumPdd = result.monthly.reduce((acc, m) => acc + m.pdd, 0);
      expect(Math.abs(sumPdd)).toBeLessThan(EPSILON);
      expect(Math.abs(result.totals.pdd)).toBeLessThan(EPSILON);
    });

    it('zera a soma de PDD (|∑ PDD_t| < 1e-6) em operação Bullet', () => {
      const inputs = buildMonthlyInputsFromSchedule({
        principal: 15_000_000,
        termMonths: 24,
        annualRate: 0.025,
        amortization: 'Bullet',
        pdIfrs9: 0.025,
        lgdIfrs9Mitigated: 0.4,
      });

      const result = calculatePnlAndReturns(inputs, { segment: 'Corporate' });

      const expectedEcl = 15_000_000 * 0.025 * 0.4; // 150_000
      // Mês 1 constitui integralmente; meses 2..23 variação zero; mês 24 reverte integralmente
      expect(Math.abs(result.monthly[0].pdd - expectedEcl)).toBeLessThan(EPSILON);
      for (let t = 1; t < 23; t++) {
        expect(Math.abs(result.monthly[t].pdd)).toBeLessThan(EPSILON);
        expect(Math.abs(result.monthly[t].eclStock - expectedEcl)).toBeLessThan(
          EPSILON
        );
      }
      expect(Math.abs(result.monthly[23].eclStock)).toBeLessThan(EPSILON);
      expect(Math.abs(result.monthly[23].pdd + expectedEcl)).toBeLessThan(EPSILON);

      expect(Math.abs(result.totals.pdd)).toBeLessThan(EPSILON);
    });

    it('zera a soma de PDD em operação semestral com carência e em operação de 1 mês', () => {
      const semiInputs = buildMonthlyInputsFromSchedule({
        principal: 12_000_000,
        termMonths: 36,
        annualRate: 0.04,
        amortization: 'Semestral',
        graceMonths: 12,
        pdIfrs9: 0.05,
        lgdIfrs9Mitigated: 0.5,
      });
      const semiResult = calculatePnlAndReturns(semiInputs, { segment: 'GIU' });
      expect(Math.abs(semiResult.totals.pdd)).toBeLessThan(EPSILON);

      const oneMonthInputs = buildMonthlyInputsFromSchedule({
        principal: 1_000_000,
        termMonths: 1,
        annualRate: 0.03,
        amortization: 'Bullet',
        pdIfrs9: 0.02,
        lgdIfrs9Mitigated: 0.45,
      });
      const oneMonthResult = calculatePnlAndReturns(oneMonthInputs, {
        segment: 'Corporate',
      });
      expect(oneMonthResult.monthly[0].eclStock).toBe(0);
      expect(oneMonthResult.monthly[0].pdd).toBe(0);
      expect(Math.abs(oneMonthResult.totals.pdd)).toBeLessThan(EPSILON);
    });
  });

  describe('Capital Econômico (CER), Consolidação Anual e Consistência RoRWA / ROAE / RORAC', () => {
    it('calcula CER com fallback (rwaCredit*0.08 + rwaOperational*0.08) e com valores explícitos', () => {
      const inputsFallback = buildMonthlyInputsFromSchedule({
        principal: 10_000_000,
        termMonths: 12,
        annualRate: 0.035,
        amortization: 'Mensal',
        useExplicitCer: false,
      });

      const resFallback = calculatePnlAndReturns(inputsFallback, {
        segment: 'Corporate',
      });
      for (let i = 0; i < inputsFallback.length; i++) {
        const expectedCer =
          (inputsFallback[i].rwaCredit ?? 0) * 0.08 +
          (inputsFallback[i].rwaOperational ?? 0) * 0.08;
        expect(Math.abs(resFallback.monthly[i].cer - expectedCer)).toBeLessThan(
          EPSILON
        );
      }

      const inputsExplicit = buildMonthlyInputsFromSchedule({
        principal: 10_000_000,
        termMonths: 12,
        annualRate: 0.035,
        amortization: 'Mensal',
        useExplicitCer: true,
      });
      const resExplicit = calculatePnlAndReturns(inputsExplicit, {
        segment: 'Corporate',
      });
      for (let i = 0; i < inputsExplicit.length; i++) {
        const expectedCer =
          (inputsExplicit[i].ulCredit ?? 0) +
          (inputsExplicit[i].cerOperational ?? 0);
        expect(Math.abs(resExplicit.monthly[i].cer - expectedCer)).toBeLessThan(
          EPSILON
        );
      }
      // Com UL menor que 8% do RWA de crédito, CER é menor e RORAC é maior
      expect(resExplicit.totals.averageCer).toBeLessThan(
        resFallback.totals.averageCer
      );
      expect(resExplicit.totals.rorac).toBeGreaterThan(resFallback.totals.rorac);
    });

    it('mantém ROAE = RoRWA / 0.15 em todos os anos (inclusive ano parcial) e no total', () => {
      // 18 meses = Ano 1 (12 meses) + Ano 2 (6 meses)
      const inputs = buildMonthlyInputsFromSchedule({
        principal: 8_000_000,
        termMonths: 18,
        annualRate: 0.045,
        amortization: 'Mensal',
        upfrontFee: 40_000,
      });

      const result = calculatePnlAndReturns(inputs, { segment: 'E3' });

      expect(result.annual).toHaveLength(2);
      expect(result.annual[0].year).toBe(1);
      expect(result.annual[0].monthsCount).toBe(12);
      expect(result.annual[1].year).toBe(2);
      expect(result.annual[1].monthsCount).toBe(6);

      for (const yr of result.annual) {
        // ROAE === RoRWA / 0.15
        expect(Math.abs(yr.roae - yr.rorwa / 0.15)).toBeLessThan(EPSILON);
        // RORAC === (BDI * 12 / monthsCount) / averageCer
        const expectedRorac = (yr.bdi * (12 / yr.monthsCount)) / yr.averageCer;
        expect(Math.abs(yr.rorac - expectedRorac)).toBeLessThan(EPSILON);
      }

      // Total consolidado
      expect(
        Math.abs(result.totals.roae - result.totals.rorwa / 0.15)
      ).toBeLessThan(EPSILON);

      const expectedTotalRorwa =
        (result.totals.bdi * (12 / 18)) / result.totals.averageRwa;
      expect(Math.abs(result.totals.rorwa - expectedTotalRorwa)).toBeLessThan(
        EPSILON
      );

      // Soma dos fluxos anuais bate com totals
      const sumAnnualBdi = result.annual.reduce((acc, a) => acc + a.bdi, 0);
      const sumAnnualEva = result.annual.reduce(
        (acc, a) => acc + a.economicProfit,
        0
      );
      expect(Math.abs(sumAnnualBdi - result.totals.bdi)).toBeLessThan(EPSILON);
      expect(
        Math.abs(sumAnnualEva - result.totals.economicProfit)
      ).toBeLessThan(EPSILON);
    });

    it('suporta operações longas acima de 10 anos (ex: 144 meses = 12 anos)', () => {
      const inputs = buildMonthlyInputsFromSchedule({
        principal: 50_000_000,
        termMonths: 144,
        annualRate: 0.03,
        amortization: 'Mensal',
      });

      const result = calculatePnlAndReturns(inputs, { segment: 'Corporate' });
      expect(result.annual).toHaveLength(12);
      expect(result.annual[0].year).toBe(1);
      expect(result.annual[11].year).toBe(12);
      expect(Math.abs(result.totals.pdd)).toBeLessThan(EPSILON);
      expect(
        Math.abs(result.totals.roae - result.totals.rorwa / 0.15)
      ).toBeLessThan(EPSILON);
    });

    it('retorna RORAC = 0 sem NaN/Infinity quando CER é zero', () => {
      const inputs: MonthlyPnlInput[] = [
        {
          month: 1,
          year: 1,
          beginningBalance: 1_000_000,
          endingBalance: 0,
          interest: 5_000,
          fee: 1_000,
          rwaTotal: 500_000,
          pdIfrs9: 0.01,
          lgdIfrs9Mitigated: 0.45,
          // rwaCredit, rwaOperational, ulCredit e cerOperational omitidos => CER = 0
        },
      ];

      const result = calculatePnlAndReturns(inputs, { segment: 'Corporate' });
      expect(result.totals.averageCer).toBe(0);
      expect(result.totals.rorac).toBe(0);
      expect(Number.isFinite(result.totals.rorac)).toBe(true);
    });
  });

  describe('Agregação Ponderada de Portfólio (calculatePortfolioReturns)', () => {
    it('calcula RoRWA, ROAE e RORAC ponderados a partir de OperationReturnsSummary[]', () => {
      const op1Inputs = buildMonthlyInputsFromSchedule({
        principal: 10_000_000,
        termMonths: 12,
        annualRate: 0.03,
        amortization: 'Bullet',
        rwaWeight: 0.5,
      });
      const op2Inputs = buildMonthlyInputsFromSchedule({
        principal: 30_000_000,
        termMonths: 36,
        annualRate: 0.05,
        amortization: 'Mensal',
        rwaWeight: 0.85,
        upfrontFee: 150_000,
      });

      const op1 = calculatePnlAndReturns(op1Inputs, { segment: 'Corporate' });
      const op2 = calculatePnlAndReturns(op2Inputs, { segment: 'SCIB' });

      const portfolio = calculatePortfolioReturns([op1, op2]);

      const bdiAnual1 = op1.totals.bdi * (12 / 12);
      const bdiAnual2 = op2.totals.bdi * (12 / 36);
      const sumBdiAnual = bdiAnual1 + bdiAnual2;
      const sumRwa = op1.totals.averageRwa + op2.totals.averageRwa;
      const sumCapReg =
        op1.totals.averageRegCapital + op2.totals.averageRegCapital;
      const sumCer = op1.totals.averageCer + op2.totals.averageCer;

      expect(portfolio.operationsCount).toBe(2);
      expect(Math.abs(portfolio.totalAnnualizedBdi - sumBdiAnual)).toBeLessThan(
        EPSILON
      );
      expect(
        Math.abs(portfolio.rorwa - sumBdiAnual / sumRwa)
      ).toBeLessThan(EPSILON);
      expect(
        Math.abs(portfolio.roae - sumBdiAnual / sumCapReg)
      ).toBeLessThan(EPSILON);
      expect(
        Math.abs(portfolio.rorac - sumBdiAnual / sumCer)
      ).toBeLessThan(EPSILON);
      expect(
        Math.abs(portfolio.roae - portfolio.rorwa / 0.15)
      ).toBeLessThan(EPSILON);
    });

    it('calcula corretamente a partir de resumos leves (PortfolioOperationSummaryInput[])', () => {
      const portfolio = calculatePortfolioReturns([
        {
          bdi: 200_000,
          monthsCount: 12,
          averageRwa: 5_000_000,
          averageRegCapital: 750_000,
          averageCer: 400_000,
        },
        {
          bdi: 600_000,
          monthsCount: 24, // anualizado = 300_000
          averageRwa: 15_000_000,
          averageRegCapital: 2_250_000,
          averageCer: 1_200_000,
        },
      ]);

      // BDI anual total = 200_000 + 300_000 = 500_000
      // RWA médio total = 20_000_000 => RoRWA = 2.5%
      // CapReg médio total = 3_000_000 => ROAE = 16.6666667%
      expect(Math.abs(portfolio.totalAnnualizedBdi - 500_000)).toBeLessThan(
        EPSILON
      );
      expect(Math.abs(portfolio.rorwa - 0.025)).toBeLessThan(EPSILON);
      expect(Math.abs(portfolio.roae - 0.025 / 0.15)).toBeLessThan(EPSILON);
      expect(Math.abs(portfolio.rorac - 500_000 / 1_600_000)).toBeLessThan(
        EPSILON
      );
    });

    it('retorna zeros para portfólio vazio', () => {
      const empty = calculatePortfolioReturns([]);
      expect(empty.operationsCount).toBe(0);
      expect(empty.rorwa).toBe(0);
      expect(empty.roae).toBe(0);
      expect(empty.rorac).toBe(0);
    });
  });

  describe('Validação de Entradas e Casos Limite', () => {
    it('retorna resumo vazio e zerado quando months está vazio', () => {
      const res = calculatePnlAndReturns([], { segment: 'Corporate' });
      expect(res.monthly).toHaveLength(0);
      expect(res.annual).toHaveLength(0);
      expect(res.totals.bdi).toBe(0);
      expect(res.totals.rorwa).toBe(0);
    });

    it('rejeita entradas inválidas (saldo negativo, PD/LGD fora de [0,1], COI inválido)', () => {
      const validMonth: MonthlyPnlInput = {
        month: 1,
        year: 1,
        beginningBalance: 1_000_000,
        endingBalance: 0,
        interest: 5_000,
        fee: 0,
        rwaTotal: 500_000,
        pdIfrs9: 0.02,
        lgdIfrs9Mitigated: 0.45,
      };

      expect(() =>
        calculatePnlAndReturns([{ ...validMonth, endingBalance: -1 }], {
          segment: 'Corporate',
        })
      ).toThrow();

      expect(() =>
        calculatePnlAndReturns([{ ...validMonth, pdIfrs9: 1.5 }], {
          segment: 'Corporate',
        })
      ).toThrow();

      expect(() =>
        calculatePnlAndReturns([validMonth], {
          segment: 'Corporate',
          coiOverride: -0.1,
        })
      ).toThrow();
    });
  });
});
