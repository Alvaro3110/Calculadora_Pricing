/**
 * tests/harness/portfolio-relationship.test.ts
 *
 * Suíte de harness da FEAT-11 (Módulo de Portfólio Multi-Operação e Visão Relacionamento):
 *  1. Agregação ponderada pelo RWA via `calculatePortfolio` para múltiplas
 *     operações homogêneas (casos Oracle) e heterogêneas (prazos, segmentos e
 *     sistemas de amortização distintos), validando:
 *       RoRWA_Portfolio === ∑(BDI_anual_i) / ∑(RWA_medio_i)   (< 1e-6)
 *       ROAE_Portfolio  === ∑(BDI_anual_i) / ∑(CapReg_medio_i) (< 1e-6)
 *       RORAC_Portfolio === ∑(BDI_anual_i) / ∑(CER_medio_i)    (< 1e-6)
 *  2. Consolidação de Relacionamento via `calculatePortfolioReturns([carteiraAtual, operacaoNova])`:
 *       - Operação acretiva (RoRWA_Nova > RoRWA_Atual) => Δ RoRWA > 0
 *       - Operação dilutiva (RoRWA_Nova < RoRWA_Atual) => Δ RoRWA < 0
 *       - Operação neutra   (RoRWA_Nova = RoRWA_Atual) => |Δ RoRWA| < 1e-6
 *       - Identidade ponderada exata (< 1e-6) e monotonicidade por principal.
 */

import { describe, expect, it } from 'vitest';
import Decimal from 'decimal.js';

import oracleData from '@/data/oracle-tables.json';
import {
  calculateOperation,
  calculatePortfolio,
  type OperationInput,
} from '@/engine/calculator';
import {
  calculatePortfolioReturns,
  type PortfolioOperationSummaryInput,
} from '@/engine/pnl-and-returns';

Decimal.set({ precision: 40, rounding: Decimal.ROUND_HALF_EVEN });

const EPSILON = 1e-6;
const CAPITAL_REG_PCT = oracleData.constants.capital_reg_pct; // 0.15
const COE_MONTHLY = oracleData.constants.coe_monthly;

const ORACLE_SCIB_COMEX: OperationInput = {
  segment: 'SCIB',
  rating: 6.0,
  product: 'Comex',
  currency: 'BRL',
  principal: 1_000_000,
  totalLimit: 1_000_000,
  termMonths: 12,
  graceMonths: 0,
  spreadAnnual: 0.015,
  amortization: 'Bullet',
  interestFrequency: 'Bullet',
  upfrontFee: 0,
  monthlyFee: 0,
  isLargeCorporate: true,
  applySmeFactor: false,
};

const ORACLE_CORP_COMEX: OperationInput = {
  segment: 'Corporate',
  rating: 6.0,
  product: 'Comex',
  currency: 'BRL',
  principal: 1_000_000,
  totalLimit: 1_000_000,
  termMonths: 12,
  graceMonths: 0,
  spreadAnnual: 0.015,
  amortization: 'Bullet',
  interestFrequency: 'Bullet',
  upfrontFee: 0,
  monthlyFee: 0,
  isLargeCorporate: true,
  applySmeFactor: false,
};

describe('FEAT-11 — Portfólio Multi-Operação (calculatePortfolio)', () => {
  it('consolida o portfólio Oracle (SCIB Comex 1MM + Corporate Comex 1MM) ponderado pelo RWA com precisão < 1e-6', () => {
    const portfolio = calculatePortfolio([ORACLE_SCIB_COMEX, ORACLE_CORP_COMEX]);
    expect(portfolio.operations).toHaveLength(2);
    expect(portfolio.summary.operationsCount).toBe(2);

    const [opScib, opCorp] = portfolio.operations;

    const sumAnnualizedBdi = new Decimal(opScib.totals.bdi)
      .times(12)
      .div(opScib.monthly.length)
      .plus(new Decimal(opCorp.totals.bdi).times(12).div(opCorp.monthly.length));

    const sumAvgRwa = new Decimal(opScib.totals.averageRwa).plus(
      opCorp.totals.averageRwa
    );
    const sumAvgRegCap = new Decimal(opScib.totals.averageRegCapital).plus(
      opCorp.totals.averageRegCapital
    );
    const sumAvgCer = new Decimal(opScib.totals.averageCer).plus(
      opCorp.totals.averageCer
    );
    const sumEva = new Decimal(opScib.totals.economicProfit).plus(
      opCorp.totals.economicProfit
    );

    const expectedRorwa = sumAnnualizedBdi.div(sumAvgRwa).toNumber();
    const expectedRoae = sumAnnualizedBdi.div(sumAvgRegCap).toNumber();
    const expectedRorac = sumAnnualizedBdi.div(sumAvgCer).toNumber();

    expect(
      Math.abs(portfolio.summary.totalAnnualizedBdi - sumAnnualizedBdi.toNumber())
    ).toBeLessThan(EPSILON);
    expect(
      Math.abs(portfolio.summary.totalAverageRwa - sumAvgRwa.toNumber())
    ).toBeLessThan(EPSILON);
    expect(
      Math.abs(portfolio.summary.totalEconomicProfit - sumEva.toNumber())
    ).toBeLessThan(EPSILON);

    expect(Math.abs(portfolio.summary.rorwa - expectedRorwa)).toBeLessThan(
      EPSILON
    );
    expect(Math.abs(portfolio.summary.roae - expectedRoae)).toBeLessThan(
      EPSILON
    );
    expect(Math.abs(portfolio.summary.rorac - expectedRorac)).toBeLessThan(
      EPSILON
    );

    // Propriedade de ponderação: RoRWA consolidado está estritamente entre min e max
    const minRorwa = Math.min(opScib.totals.rorwa, opCorp.totals.rorwa);
    const maxRorwa = Math.max(opScib.totals.rorwa, opCorp.totals.rorwa);
    expect(portfolio.summary.rorwa).toBeGreaterThan(minRorwa);
    expect(portfolio.summary.rorwa).toBeLessThan(maxRorwa);

    // Como os RWAs diferem significativamente, a média ponderada difere da média aritmética simples
    const simpleAvgRorwa = (opScib.totals.rorwa + opCorp.totals.rorwa) / 2;
    expect(Math.abs(portfolio.summary.rorwa - simpleAvgRorwa)).toBeGreaterThan(
      1e-4
    );
  });

  it('consolida portfólio heterogêneo (prazos 12m, 24m, 36m, segmentos IRB e STD) respeitando anualização e identidade < 1e-6', () => {
    const inputs: OperationInput[] = [
      ORACLE_SCIB_COMEX,
      {
        segment: 'Corporate',
        rating: 5.5,
        product: 'Capital de Giro / Resolução 63 / FGI',
        currency: 'BRL',
        principal: 8_000_000,
        totalLimit: 8_000_000,
        termMonths: 24,
        graceMonths: 6,
        spreadAnnual: 0.032,
        amortization: 'Trimestral',
        interestFrequency: 'Mensal',
        upfrontFee: 40_000,
        monthlyFee: 0,
        isLargeCorporate: false,
        financialGuarantees: [
          { name: 'CDI', value: 2_500_000, currency: 'BRL' },
        ],
      },
      {
        segment: 'Universidades',
        rating: 6.5,
        product: 'Capital de Giro / Resolução 63 / FGI',
        currency: 'BRL',
        principal: 4_500_000,
        totalLimit: 4_500_000,
        termMonths: 36,
        graceMonths: 0,
        spreadAnnual: 0.038,
        amortization: 'Mensal',
        interestFrequency: 'Mensal',
        upfrontFee: 15_000,
        monthlyFee: 0,
        isLargeCorporate: false,
      },
    ];

    const portfolio = calculatePortfolio(inputs);
    expect(portfolio.operations).toHaveLength(3);

    let sumAnnualizedBdi = new Decimal(0);
    let sumAvgRwa = new Decimal(0);
    let sumAvgRegCap = new Decimal(0);
    let sumAvgCer = new Decimal(0);

    for (const op of portfolio.operations) {
      const annualizedBdi = new Decimal(op.totals.bdi)
        .times(12)
        .div(op.monthly.length);
      sumAnnualizedBdi = sumAnnualizedBdi.plus(annualizedBdi);
      sumAvgRwa = sumAvgRwa.plus(op.totals.averageRwa);
      sumAvgRegCap = sumAvgRegCap.plus(op.totals.averageRegCapital);
      sumAvgCer = sumAvgCer.plus(op.totals.averageCer);
    }

    const expectedRorwa = sumAnnualizedBdi.div(sumAvgRwa).toNumber();
    const expectedRoae = sumAnnualizedBdi.div(sumAvgRegCap).toNumber();
    const expectedRorac = sumAnnualizedBdi.div(sumAvgCer).toNumber();

    expect(Math.abs(portfolio.summary.rorwa - expectedRorwa)).toBeLessThan(
      EPSILON
    );
    expect(Math.abs(portfolio.summary.roae - expectedRoae)).toBeLessThan(
      EPSILON
    );
    expect(Math.abs(portfolio.summary.rorac - expectedRorac)).toBeLessThan(
      EPSILON
    );

    // Soma das participações de RWA === 1.0
    const sumShares = portfolio.operations.reduce(
      (acc, op) => acc + op.totals.averageRwa / portfolio.summary.totalAverageRwa,
      0
    );
    expect(Math.abs(sumShares - 1)).toBeLessThan(EPSILON);
  });

  it('trata corretamente portfólio vazio e portfólio unitário', () => {
    const empty = calculatePortfolio([]);
    expect(empty.operations).toHaveLength(0);
    expect(empty.summary.operationsCount).toBe(0);
    expect(empty.summary.rorwa).toBe(0);
    expect(empty.summary.roae).toBe(0);
    expect(empty.summary.totalAverageRwa).toBe(0);

    const single = calculatePortfolio([ORACLE_CORP_COMEX]);
    const standalone = calculateOperation(ORACLE_CORP_COMEX);
    expect(
      Math.abs(single.summary.rorwa - standalone.totals.rorwa)
    ).toBeLessThan(EPSILON);
    expect(
      Math.abs(single.summary.roae - standalone.totals.roae)
    ).toBeLessThan(EPSILON);
    expect(
      Math.abs(single.summary.totalAverageRwa - standalone.totals.averageRwa)
    ).toBeLessThan(EPSILON);
  });
});

describe('FEAT-11 — Visão Relacionamento (calculatePortfolioReturns)', () => {
  function buildCurrentPortfolio(
    averageRwa12m: number,
    bdi12m: number,
    averageCer12m: number
  ): PortfolioOperationSummaryInput {
    const avgRegCap = averageRwa12m * CAPITAL_REG_PCT;
    const eva12m = bdi12m - avgRegCap * COE_MONTHLY * 12;
    return {
      bdi: bdi12m,
      monthsCount: 12,
      averageRwa: averageRwa12m,
      averageRegCapital: avgRegCap,
      averageCer: averageCer12m,
      economicProfit: eva12m,
    };
  }

  it('eleva RoRWA e ROAE combinados (Δ > 0) quando Operação Nova tem RoRWA > RoRWA Atual, com identidade exata < 1e-6', () => {
    // Carteira Atual com RoRWA baseline = 1.50% (300k / 20MM)
    const carteiraAtual = buildCurrentPortfolio(20_000_000, 300_000, 1_600_000);
    const before = calculatePortfolioReturns([carteiraAtual]);
    expect(Math.abs(before.rorwa - 0.015)).toBeLessThan(EPSILON);

    // Operação Nova com spread alto (4.50% a.a.) -> RoRWA standalone muito acima de 1.50%
    const novaOp = calculateOperation({
      segment: 'Corporate',
      rating: 6.5,
      product: 'Capital de Giro / Resolução 63 / FGI',
      currency: 'BRL',
      principal: 8_000_000,
      totalLimit: 8_000_000,
      termMonths: 24,
      graceMonths: 0,
      spreadAnnual: 0.045,
      amortization: 'Trimestral',
      interestFrequency: 'Mensal',
      isLargeCorporate: false,
    });

    expect(novaOp.totals.rorwa).toBeGreaterThan(before.rorwa);

    const combined = calculatePortfolioReturns([carteiraAtual, novaOp.returns]);

    const deltaRorwa = combined.rorwa - before.rorwa;
    const deltaRoae = combined.roae - before.roae;

    expect(deltaRorwa).toBeGreaterThan(0);
    expect(deltaRoae).toBeGreaterThan(0);
    expect(combined.rorwa).toBeLessThan(novaOp.totals.rorwa);

    // Identidade ponderada exata (< 1e-6)
    const bdiNovaAnual = new Decimal(novaOp.totals.bdi)
      .times(12)
      .div(novaOp.monthly.length);
    const expectedRorwa = new Decimal(carteiraAtual.bdi)
      .plus(bdiNovaAnual)
      .div(new Decimal(carteiraAtual.averageRwa).plus(novaOp.totals.averageRwa))
      .toNumber();
    const expectedRoae = new Decimal(carteiraAtual.bdi)
      .plus(bdiNovaAnual)
      .div(
        new Decimal(carteiraAtual.averageRegCapital).plus(
          novaOp.totals.averageRegCapital
        )
      )
      .toNumber();

    expect(Math.abs(combined.rorwa - expectedRorwa)).toBeLessThan(EPSILON);
    expect(Math.abs(combined.roae - expectedRoae)).toBeLessThan(EPSILON);
  });

  it('reduz RoRWA e ROAE combinados (Δ < 0) quando Operação Nova tem RoRWA < RoRWA Atual, com identidade exata < 1e-6', () => {
    // Carteira Atual com RoRWA baseline = 3.20% (640k / 20MM)
    const carteiraAtual = buildCurrentPortfolio(20_000_000, 640_000, 1_600_000);
    const before = calculatePortfolioReturns([carteiraAtual]);
    expect(Math.abs(before.rorwa - 0.032)).toBeLessThan(EPSILON);

    // Operação Nova com spread comprimido (0.80% a.a.) -> RoRWA standalone abaixo de 3.20%
    const novaOp = calculateOperation({
      segment: 'Corporate',
      rating: 5.0,
      product: 'Capital de Giro / Resolução 63 / FGI',
      currency: 'BRL',
      principal: 10_000_000,
      totalLimit: 10_000_000,
      termMonths: 24,
      graceMonths: 0,
      spreadAnnual: 0.008,
      amortization: 'Bullet',
      interestFrequency: 'Bullet',
      isLargeCorporate: false,
    });

    expect(novaOp.totals.rorwa).toBeLessThan(before.rorwa);

    const combined = calculatePortfolioReturns([carteiraAtual, novaOp.returns]);

    const deltaRorwa = combined.rorwa - before.rorwa;
    const deltaRoae = combined.roae - before.roae;

    expect(deltaRorwa).toBeLessThan(0);
    expect(deltaRoae).toBeLessThan(0);
    expect(combined.rorwa).toBeGreaterThan(novaOp.totals.rorwa);

    // Identidade ponderada exata (< 1e-6)
    const bdiNovaAnual = new Decimal(novaOp.totals.bdi)
      .times(12)
      .div(novaOp.monthly.length);
    const expectedRorwa = new Decimal(carteiraAtual.bdi)
      .plus(bdiNovaAnual)
      .div(new Decimal(carteiraAtual.averageRwa).plus(novaOp.totals.averageRwa))
      .toNumber();

    expect(Math.abs(combined.rorwa - expectedRorwa)).toBeLessThan(EPSILON);
  });

  it('mantém RoRWA inalterado (|Δ RoRWA| < 1e-6) quando Operação Nova iguala o RoRWA Atual e aumenta Δ RoRWA monotonicamente com o principal', () => {
    const baseOp = calculateOperation({
      segment: 'Corporate',
      rating: 6.0,
      product: 'Comex',
      currency: 'BRL',
      principal: 5_000_000,
      totalLimit: 5_000_000,
      termMonths: 12,
      graceMonths: 0,
      spreadAnnual: 0.025,
      amortization: 'Bullet',
      interestFrequency: 'Bullet',
      isLargeCorporate: false,
    });

    // Carteira atual construída exatamente com o mesmo RoRWA da operação
    const matchingRwa = 15_000_000;
    const matchingBdi = matchingRwa * baseOp.totals.rorwa;
    const carteiraNeutra = buildCurrentPortfolio(
      matchingRwa,
      matchingBdi,
      matchingRwa * 0.08
    );

    const beforeNeutral = calculatePortfolioReturns([carteiraNeutra]);
    const combinedNeutral = calculatePortfolioReturns([
      carteiraNeutra,
      baseOp.returns,
    ]);

    expect(Math.abs(combinedNeutral.rorwa - beforeNeutral.rorwa)).toBeLessThan(
      EPSILON
    );
    expect(
      Math.abs(
        combinedNeutral.totalAverageRwa -
          (carteiraNeutra.averageRwa + baseOp.totals.averageRwa)
      )
    ).toBeLessThan(EPSILON);

    // Monotonicidade: dobrar o principal de uma operação acretiva eleva ainda mais Δ RoRWA
    const carteiraBase = buildCurrentPortfolio(20_000_000, 300_000, 1_600_000);
    const opPequena = calculateOperation({
      segment: 'Corporate',
      rating: 6.5,
      product: 'Comex',
      currency: 'BRL',
      principal: 4_000_000,
      termMonths: 12,
      spreadAnnual: 0.04,
      amortization: 'Bullet',
    });
    const opGrande = calculateOperation({
      segment: 'Corporate',
      rating: 6.5,
      product: 'Comex',
      currency: 'BRL',
      principal: 12_000_000,
      termMonths: 12,
      spreadAnnual: 0.04,
      amortization: 'Bullet',
    });

    const combPequena = calculatePortfolioReturns([
      carteiraBase,
      opPequena.returns,
    ]);
    const combGrande = calculatePortfolioReturns([
      carteiraBase,
      opGrande.returns,
    ]);

    expect(combGrande.rorwa).toBeGreaterThan(combPequena.rorwa);
    expect(combPequena.rorwa).toBeGreaterThan(0.015);
  });
});
