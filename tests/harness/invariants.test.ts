/**
 * tests/harness/invariants.test.ts
 *
 * Suíte completa de Invariantes Matemáticos, Contábeis e Regulatórios de Basileia
 * (FEAT-07 — docs/01-HARNESS-ENGINEERING.md Seção 4).
 *
 * Valida com tolerância estrita ε = 1e-6 sobre uma matriz diversificada de operações:
 *   1. Conservação de Principal: |∑ Amort_t - P| < ε e SaldoFim_N === 0
 *   2. Identidades da DRE Gerencial em TODOS os meses t ∈ [1, N]:
 *        MOL_t = MOB_t - PDD_t
 *        BAI_t = MOL_t - Gastos_t
 *        BDI_t = BAI_t + RemK_t - Imp_t
 *        LE_t  = BDI_t - (0.15 * RWA_Total_t * CoE_m)
 *   3. Reversão Integral de PDD (IFRS 9) sem Default: |∑ PDD_t| < ε e ECL_N === 0
 *   4. Limites Regulatórios de Basileia:
 *        - Correlação IRB: 0.12 <= R <= 0.24 (e redução SME <= 50 MM EUR documentada)
 *        - Maturidade Efetiva: 1.0 <= M_t <= 5.0 em todos os meses (regime padrão)
 *        - Derivativo Puro: rwaOperational === 0 em todos os meses
 *        - Monotonicidade de Garantia: garantia financeira elegível sem descasamento
 *          cambial nunca aumenta rwaCredit em nenhum mês
 */

import { describe, it, expect } from 'vitest';
import Decimal from 'decimal.js';
import oracleData from '@/data/oracle-tables.json';
import { annualToMonthly, irbCorrelation } from '@/engine/math-utils';
import {
  calculateOperation,
  type OperationInput,
} from '@/engine/calculator';
import type { DerivativeAssetClass } from '@/engine/risk-and-capital';

const EPSILON = 1e-6;
const CAPITAL_REG_PCT = oracleData.constants.capital_reg_pct; // 0.15
const REMK_PCT = oracleData.constants.remk_pct; // 0.129
const COE_MONTHLY = annualToMonthly(oracleData.constants.coe_annual);
const FREE_RES_MONTHLY = annualToMonthly(
  oracleData.constants.taxa_rem_recursos_livres_annual
);

interface MatrixScenario {
  name: string;
  input: OperationInput;
}

const OPERATION_MATRIX: MatrixScenario[] = [
  {
    name: 'Bullet 12m (Corporate Comex Large Corporate)',
    input: {
      segment: 'Corporate',
      rating: 6.0,
      product: 'Comex',
      principal: 1_000_000,
      termMonths: 12,
      spreadAnnual: 0.015,
      amortization: 'Bullet',
      interestFrequency: 'Bullet',
      isLargeCorporate: true,
    },
  },
  {
    name: 'Mensal 24m com fees (Corporate Capital de Giro)',
    input: {
      segment: 'Corporate',
      rating: 5.5,
      product: 'Capital de Giro / Resolução 63 / FGI',
      principal: 5_000_000,
      termMonths: 24,
      spreadAnnual: 0.032,
      amortization: 'Mensal',
      upfrontFee: 25_000,
      monthlyFee: 1_500,
    },
  },
  {
    name: 'Trimestral 36m com carência 6m (Corporate BNDES)',
    input: {
      segment: 'Corporate',
      rating: 6.5,
      product: 'BNDES',
      principal: 12_000_000,
      termMonths: 36,
      spreadAnnual: 0.025,
      amortization: 'Trimestral',
      graceMonths: 6,
      interestFrequency: 'Trimestral',
      upfrontFee: 60_000,
    },
  },
  {
    name: 'Semestral 60m (SCIB Comex Large Corporate)',
    input: {
      segment: 'SCIB',
      rating: 7.0,
      product: 'Comex',
      principal: 25_000_000,
      termMonths: 60,
      spreadAnnual: 0.021,
      amortization: 'Semestral',
      graceMonths: 12,
      interestFrequency: 'Semestral',
      isLargeCorporate: true,
    },
  },
  {
    name: 'Anual 120m longo prazo (Corporate Debentures)',
    input: {
      segment: 'Corporate',
      rating: 6.8,
      product: 'Debentures / Nota Promissória',
      principal: 50_000_000,
      termMonths: 120,
      spreadAnnual: 0.028,
      amortization: 'Anual',
      graceMonths: 24,
      interestFrequency: 'Semestral',
      upfrontFee: 250_000,
    },
  },
  {
    name: 'Irregular 18m customizado (Corporate ACC)',
    input: {
      segment: 'Corporate',
      rating: 5.2,
      product: 'ACC',
      principal: 3_000_000,
      termMonths: 18,
      spreadAnnual: 0.038,
      amortization: 'Irregular',
      customAmortizations: {
        3: 300_000,
        6: 450_000,
        9: 550_000,
        12: 700_000,
        18: 1_000_000,
      },
    },
  },
  {
    name: 'Derivativo Puro SA-CCR Juros 24m (SCIB)',
    input: {
      segment: 'SCIB',
      rating: 7.2,
      product: 'Derivativo',
      principal: 15_000_000,
      termMonths: 24,
      spreadAnnual: 0.008,
      amortization: 'Bullet',
      upfrontFee: 90_000,
      derivative: {
        assetClass: 'Juros',
        isPureDerivative: true,
        derivativeType: 'REC',
      },
    },
  },
  {
    name: 'Abordagem STD (GIU Capital de Giro 18m)',
    input: {
      segment: 'GIU',
      rating: 5.0,
      product: 'Capital de Giro / Resolução 63 / FGI',
      principal: 2_000_000,
      termMonths: 18,
      spreadAnnual: 0.045,
      amortization: 'Mensal',
      turnoverBrl: 2_000_000,
      applySmeFactor: true,
      stdRiskWeight: 1.0,
    },
  },
  {
    name: 'Leasing 36m com VRG (Corporate)',
    input: {
      segment: 'Corporate',
      rating: 6.2,
      product: 'Leasing',
      principal: 4_000_000,
      termMonths: 36,
      spreadAnnual: 0.029,
      amortization: 'Mensal',
      leasing: {
        installments: Array.from({ length: 36 }, () => 110_000),
        vrg: 400_000,
      },
    },
  },
  {
    name: 'Garantia Financeira SEM descasamento cambial (BRL/BRL)',
    input: {
      segment: 'Corporate',
      rating: 5.0,
      product: 'Comex',
      principal: 8_000_000,
      termMonths: 24,
      spreadAnnual: 0.024,
      amortization: 'Trimestral',
      currency: 'BRL',
      financialGuarantees: [
        { name: 'CDB / POUPANCA', value: 2_000_000, currency: 'BRL' },
        { name: 'TITULOS PUBLICOS', value: 2_000_000, currency: 'BRL' },
      ],
    },
  },
  {
    name: 'Garantia Financeira COM descasamento cambial (+11.31% BRL/USD/EUR)',
    input: {
      segment: 'Corporate',
      rating: 5.0,
      product: 'Comex',
      principal: 8_000_000,
      termMonths: 24,
      spreadAnnual: 0.024,
      amortization: 'Trimestral',
      currency: 'BRL',
      financialGuarantees: [
        { name: 'TITULOS PUBLICOS', value: 2_500_000, currency: 'USD' },
        { name: 'ACOES LISTADAS EM BOLSA', value: 1_500_000, currency: 'EUR' },
      ],
    },
  },
  {
    name: 'Garantia Pessoal parcial com substituição de PD/LGD (Avalista rating superior)',
    input: {
      segment: 'Corporate',
      rating: 4.0,
      product: 'Capital de Giro / Resolução 63 / FGI',
      principal: 6_000_000,
      termMonths: 24,
      spreadAnnual: 0.035,
      amortization: 'Semestral',
      personalGuarantee: {
        guaranteedValue: 3_000_000,
        guarantorPd: 0.002,
        guarantorLgd: 0.35,
      },
    },
  },
  {
    name: 'SME Corporate com faturamento <= 50 MM EUR e Fator Pymes',
    input: {
      segment: 'Corporate',
      rating: 5.8,
      product: 'Capital de Giro / Resolução 63 / FGI',
      principal: 1_800_000,
      termMonths: 24,
      spreadAnnual: 0.04,
      amortization: 'Mensal',
      turnoverBrl: 2_200_000,
      turnoverEur: 15,
      applySmeFactor: true,
    },
  },
];

describe('FEAT-07: Invariantes Contábeis, Matemáticos e Limites Regulatórios (ε = 1e-6)', () => {
  describe('1. Conservação de Principal: |∑ Amort_t - P| < 1e-6 e SaldoFim_N === 0', () => {
    for (const scenario of OPERATION_MATRIX) {
      it(`conserva integralmente o principal em "${scenario.name}"`, () => {
        const result = calculateOperation(scenario.input);

        expect(result.monthly).toHaveLength(scenario.input.termMonths);

        const sumAmort = result.monthly.reduce(
          (acc, row) => acc.plus(row.amortization),
          new Decimal(0)
        );
        const principalError = sumAmort.minus(scenario.input.principal).abs().toNumber();

        expect(principalError).toBeLessThan(EPSILON);
        expect(Math.abs(result.totals.totalAmortization - scenario.input.principal)).toBeLessThan(
          EPSILON
        );

        const lastRow = result.monthly[result.monthly.length - 1];
        expect(lastRow.endingBalance).toBe(0);
        expect(result.totals.finalBalance).toBe(0);

        // Continuidade de saldo mês a mês: SaldoIni_t === SaldoFim_{t-1}
        expect(result.monthly[0].beginningBalance).toBe(scenario.input.principal);
        for (let i = 1; i < result.monthly.length; i++) {
          expect(
            Math.abs(
              result.monthly[i].beginningBalance - result.monthly[i - 1].endingBalance
            )
          ).toBeLessThan(EPSILON);
        }
      });
    }
  });

  describe('2. Identidades da DRE Gerencial em TODOS os meses t ∈ [1, N]', () => {
    for (const scenario of OPERATION_MATRIX) {
      it(`satisfaz todas as identidades da DRE mês a mês em "${scenario.name}"`, () => {
        const result = calculateOperation(scenario.input);
        const { coi, taxRate } = result.resolvedParams;

        for (const row of result.monthly) {
          // MOB_t = Juros_t + Fee_t
          expect(Math.abs(row.mob - (row.interest + row.fee))).toBeLessThan(EPSILON);

          // MOL_t = MOB_t - PDD_t
          expect(Math.abs(row.mol - (row.mob - row.pdd))).toBeLessThan(EPSILON);

          // Gastos_t = MOB_t * COI
          expect(Math.abs(row.expenses - row.mob * coi)).toBeLessThan(EPSILON);

          // BAI_t = MOL_t - Gastos_t
          expect(Math.abs(row.bai - (row.mol - row.expenses))).toBeLessThan(EPSILON);

          // RemK_t = RWA_Total_t * 0.129 * r_livre_m
          const expectedRemK = row.rwaTotal * REMK_PCT * FREE_RES_MONTHLY;
          expect(Math.abs(row.remK - expectedRemK)).toBeLessThan(EPSILON);

          // Imp_t = (BAI_t + RemK_t) * taxRate
          const expectedTax = (row.bai + row.remK) * taxRate;
          expect(Math.abs(row.taxes - expectedTax)).toBeLessThan(EPSILON);

          // BDI_t = BAI_t + RemK_t - Imp_t
          expect(
            Math.abs(row.bdi - (row.bai + row.remK - row.taxes))
          ).toBeLessThan(EPSILON);

          // CapReg_t = 0.15 * RWA_Total_t
          expect(
            Math.abs(row.regCapital - CAPITAL_REG_PCT * row.rwaTotal)
          ).toBeLessThan(EPSILON);

          // LE_t = BDI_t - (0.15 * RWA_Total_t * CoE_m)
          const expectedLe = row.bdi - CAPITAL_REG_PCT * row.rwaTotal * COE_MONTHLY;
          expect(Math.abs(row.economicProfit - expectedLe)).toBeLessThan(EPSILON);

          // RWA_Total_t = RWA_Cred_t + RWA_Op_t
          expect(
            Math.abs(row.rwaTotal - (row.rwaCredit + row.rwaOperational))
          ).toBeLessThan(EPSILON);
        }
      });
    }
  });

  describe('3. Reversão Integral de PDD (IFRS 9) sem Default: |∑ PDD_t| < 1e-6', () => {
    for (const scenario of OPERATION_MATRIX) {
      it(`reverte integralmente a PDD ao fim do contrato em "${scenario.name}"`, () => {
        const result = calculateOperation(scenario.input);

        const sumPdd = result.monthly.reduce(
          (acc, row) => acc.plus(row.pdd),
          new Decimal(0)
        );

        expect(sumPdd.abs().toNumber()).toBeLessThan(EPSILON);
        expect(Math.abs(result.totals.pdd)).toBeLessThan(EPSILON);

        const lastRow = result.monthly[result.monthly.length - 1];
        expect(lastRow.eclStock).toBe(0);
      });
    }
  });

  describe('4. Limites Regulatórios de Basileia', () => {
    describe('4.1 Correlação IRB: 0.12 <= R <= 0.24 (e redução SME <= 50 MM EUR)', () => {
      it('mantém 0.12 <= R <= 0.24 em todas as operações IRB sem ajuste SME', () => {
        const irbStandardScenarios = OPERATION_MATRIX.filter(
          (s) => s.input.turnoverEur === undefined || s.input.turnoverEur > 50
        );

        for (const scenario of irbStandardScenarios) {
          const result = calculateOperation(scenario.input);
          if (result.resolvedParams.approach !== 'IRB') continue;

          for (const row of result.monthly) {
            expect(row.correlation).toBeGreaterThanOrEqual(0.12 - 1e-12);
            expect(row.correlation).toBeLessThanOrEqual(0.24 + 1e-12);
          }
        }
      });

      it('mantém 0.12 <= R <= 0.24 para toda a escala de ratings [0..9.3] do Oracle (Corporate e SCIB)', () => {
        const validRatings = oracleData.ratings.filter(
          (r) => r.rating >= 0 && r.rating <= 9.3
        );
        expect(validRatings.length).toBeGreaterThanOrEqual(90);

        for (const ratingEntry of validRatings) {
          for (const segment of ['Corporate', 'SCIB'] as const) {
            const res = calculateOperation({
              segment,
              rating: ratingEntry.rating,
              product: 'Comex',
              principal: 1_000_000,
              termMonths: 12,
              spreadAnnual: 0.02,
              amortization: 'Bullet',
            });

            const r = res.monthly[0].correlation;
            expect(r).toBeGreaterThanOrEqual(0.12 - 1e-12);
            expect(r).toBeLessThanOrEqual(0.24 + 1e-12);
          }
        }
      });

      it('respeita exatamente a redução de correlação de Basileia para SME (turnoverEur <= 50 MM EUR)', () => {
        const turnovers = [2, 5, 15, 27.5, 45, 50, 75];
        for (const turnoverEur of turnovers) {
          const res = calculateOperation({
            segment: 'Corporate',
            rating: 6.0,
            product: 'Capital de Giro / Resolução 63 / FGI',
            principal: 1_500_000,
            termMonths: 12,
            spreadAnnual: 0.03,
            amortization: 'Mensal',
            turnoverEur,
          });

          const pd = res.resolvedParams.pdRwa;
          const rBase = irbCorrelation(pd);
          const expectedReduction =
            turnoverEur <= 50
              ? 0.04 * (1 - (Math.min(50, Math.max(5, turnoverEur)) - 5) / 45)
              : 0;
          const expectedR = rBase - expectedReduction;

          expect(Math.abs(res.monthly[0].correlation - expectedR)).toBeLessThan(
            EPSILON
          );
          expect(res.monthly[0].correlation).toBeGreaterThanOrEqual(0.08 - 1e-12);
          expect(res.monthly[0].correlation).toBeLessThanOrEqual(0.24 + 1e-12);
        }
      });
    });

    describe('4.2 Maturidade Efetiva: 1.0 <= M_t <= 5.0 em todos os meses (regime padrão)', () => {
      it('garante 1.0 <= M_t <= 5.0 em todos os meses para toda a matriz de operações', () => {
        for (const scenario of OPERATION_MATRIX) {
          const result = calculateOperation(scenario.input);
          for (const row of result.monthly) {
            expect(row.effectiveMaturity).toBeGreaterThanOrEqual(1.0 - 1e-12);
            expect(row.effectiveMaturity).toBeLessThanOrEqual(5.0 + 1e-12);
          }
        }
      });

      it('garante 1.0 <= M_t <= 5.0 nos extremos de prazo (1 mês, 6 meses, 60 meses e 180 meses)', () => {
        for (const termMonths of [1, 6, 12, 36, 60, 120, 180]) {
          const result = calculateOperation({
            segment: 'Corporate',
            rating: 6.0,
            product: 'Comex',
            principal: 2_000_000,
            termMonths,
            spreadAnnual: 0.02,
            amortization: 'Bullet',
          });

          for (const row of result.monthly) {
            expect(row.effectiveMaturity).toBeGreaterThanOrEqual(1.0 - 1e-12);
            expect(row.effectiveMaturity).toBeLessThanOrEqual(5.0 + 1e-12);
          }
          // Piso de 1 ano no mês final e teto de 5 anos no mês 1 quando prazo >= 60m
          expect(result.monthly[termMonths - 1].effectiveMaturity).toBe(1.0);
          if (termMonths >= 60) {
            expect(result.monthly[0].effectiveMaturity).toBe(5.0);
          }
        }
      });
    });

    describe('4.3 Derivativo Puro: rwaOperational === 0 em todos os meses', () => {
      const assetClasses: DerivativeAssetClass[] = [
        'Juros',
        'Câmbio',
        'Ações',
        'Commodities',
        'Outros',
      ];

      for (const assetClass of assetClasses) {
        it(`zera rwaOperational em todos os meses para derivativo puro (${assetClass})`, () => {
          const result = calculateOperation({
            segment: 'SCIB',
            rating: 6.5,
            product: 'Derivativo',
            principal: 10_000_000,
            termMonths: 24,
            spreadAnnual: 0.01,
            amortization: 'Bullet',
            derivative: {
              assetClass,
              isPureDerivative: true,
              derivativeType: 'REC',
            },
          });

          expect(result.resolvedParams.isPureDerivative).toBe(true);
          expect(result.totals.averageRwaOperational).toBe(0);
          for (const row of result.monthly) {
            expect(row.rwaOperational).toBe(0);
            expect(row.rwaTotal).toBe(row.rwaCredit);
          }
        });
      }
    });

    describe('4.4 Monotonicidade de Garantias (Financeiras e Pessoais)', () => {
      it('adicionar garantia financeira elegível sem descasamento cambial nunca aumenta rwaCredit em nenhum mês', () => {
        const baseInput: OperationInput = {
          segment: 'Corporate',
          rating: 5.0,
          product: 'Capital de Giro / Resolução 63 / FGI',
          principal: 10_000_000,
          termMonths: 36,
          spreadAnnual: 0.03,
          amortization: 'Trimestral',
          graceMonths: 6,
          currency: 'BRL',
        };

        const noGuarantee = calculateOperation(baseInput);

        const withOneGuarantee = calculateOperation({
          ...baseInput,
          financialGuarantees: [
            { name: 'TITULOS PUBLICOS', value: 3_000_000, currency: 'BRL' },
          ],
        });

        const withTwoGuarantees = calculateOperation({
          ...baseInput,
          financialGuarantees: [
            { name: 'TITULOS PUBLICOS', value: 3_000_000, currency: 'BRL' },
            { name: 'CDB / POUPANCA', value: 4_000_000, currency: 'BRL' },
          ],
        });

        const withFullCoverage = calculateOperation({
          ...baseInput,
          financialGuarantees: [
            { name: 'CDB / POUPANCA', value: 12_000_000, currency: 'BRL' },
          ],
        });

        for (let i = 0; i < baseInput.termMonths; i++) {
          const r0 = noGuarantee.monthly[i].rwaCredit;
          const r1 = withOneGuarantee.monthly[i].rwaCredit;
          const r2 = withTwoGuarantees.monthly[i].rwaCredit;
          const rFull = withFullCoverage.monthly[i].rwaCredit;

          expect(r1).toBeLessThanOrEqual(r0 + 1e-12);
          expect(r2).toBeLessThanOrEqual(r1 + 1e-12);
          expect(rFull).toBe(0);
          expect(r1).toBeLessThan(r0); // Redução estrita pois há EAD > 0 e cobertura parcial
        }
      });

      it('descasamento cambial (+11.31%) reduz a mitigação frente à mesma moeda, mas mantém rwaCredit <= sem garantia', () => {
        const baseInput: OperationInput = {
          segment: 'Corporate',
          rating: 5.5,
          product: 'Comex',
          principal: 5_000_000,
          termMonths: 12,
          spreadAnnual: 0.02,
          amortization: 'Bullet',
          currency: 'BRL',
        };

        const withoutG = calculateOperation(baseInput);
        const sameCurrency = calculateOperation({
          ...baseInput,
          financialGuarantees: [
            { name: 'TITULOS PUBLICOS', value: 2_500_000, currency: 'BRL' },
          ],
        });
        const mismatchedCurrency = calculateOperation({
          ...baseInput,
          financialGuarantees: [
            { name: 'TITULOS PUBLICOS', value: 2_500_000, currency: 'USD' },
          ],
        });

        for (let i = 0; i < baseInput.termMonths; i++) {
          expect(sameCurrency.monthly[i].rwaCredit).toBeLessThan(
            mismatchedCurrency.monthly[i].rwaCredit
          );
          expect(mismatchedCurrency.monthly[i].rwaCredit).toBeLessThan(
            withoutG.monthly[i].rwaCredit
          );
        }
      });

      it('garantia pessoal com PD do garantidor menor reduz ou mantém rwaCredit em todos os meses', () => {
        const baseInput: OperationInput = {
          segment: 'Corporate',
          rating: 4.0,
          product: 'Comex',
          principal: 4_000_000,
          termMonths: 24,
          spreadAnnual: 0.03,
          amortization: 'Semestral',
        };

        const withoutPg = calculateOperation(baseInput);
        const withPartialPg = calculateOperation({
          ...baseInput,
          personalGuarantee: {
            guaranteedValue: 2_000_000,
            guarantorPd: 0.002,
          },
        });
        const withFullPg = calculateOperation({
          ...baseInput,
          personalGuarantee: {
            guaranteedValue: 5_000_000,
            guarantorPd: 0.002,
          },
        });

        for (let i = 0; i < baseInput.termMonths; i++) {
          expect(withPartialPg.monthly[i].rwaCredit).toBeLessThan(
            withoutPg.monthly[i].rwaCredit
          );
          expect(withFullPg.monthly[i].rwaCredit).toBeLessThanOrEqual(
            withPartialPg.monthly[i].rwaCredit + 1e-12
          );
        }
      });
    });

    describe('4.5 Validações defensivas de fronteira', () => {
      it('rejeita mais de 3 garantias financeiras ou produto/rating desconhecido', () => {
        const base: OperationInput = {
          segment: 'Corporate',
          rating: 6.0,
          product: 'Comex',
          principal: 1_000_000,
          termMonths: 12,
          spreadAnnual: 0.02,
          amortization: 'Bullet',
        };

        expect(() =>
          calculateOperation({
            ...base,
            financialGuarantees: [
              { name: 'CDI', value: 100_000, currency: 'BRL' },
              { name: 'CDI', value: 100_000, currency: 'BRL' },
              { name: 'CDI', value: 100_000, currency: 'BRL' },
              { name: 'CDI', value: 100_000, currency: 'BRL' },
            ],
          })
        ).toThrow();

        expect(() =>
          calculateOperation({ ...base, product: 'PRODUTO_INEXISTENTE' })
        ).toThrow();

        expect(() => calculateOperation({ ...base, rating: 11 })).toThrow();
      });
    });
  });
});
