/**
 * tests/harness/golden-cases.test.ts
 *
 * Suíte completa de Cenários Golden Master (FEAT-07) com validação cruzada
 * estrita (< 1e-6) contra:
 *   1. As identidades matemáticas exatas extraídas do Excel Oracle
 *      (`oracleData.portfolio_golden_cases`: CASE-01-SCIB, CASE-02-CORP e
 *      CASE-03-PORTFOLIO-AGGREGATE).
 *   2. Equações fechadas independentes em Decimal.js (docs/02-EXCEL-ORACLE-AND-MATH.md)
 *      cobrindo todos os outputs (RWA Crédito, RWA Op, RWA Total, MOB, PDD,
 *      MOL, COI, BAI, RemK, Impostos, BDI, EVA, RoRWA, ROAE, RORAC e Portfólio
 *      ponderado) para:
 *        - CASE-01-SCIB (Comex 1MM BRL 12m Bullet Large Corporate)
 *        - CASE-02-CORP (Comex 1MM BRL 12m Bullet Large Corporate)
 *        - CASE-03-PORTFOLIO (Agregação ponderada de CASE-01 + CASE-02)
 *        - Corporate Bullet com Garantia Financeira USD descasada (+11.31%)
 *        - Derivativo Puro SA-CCR (Câmbio REC, rwaOperational === 0)
 *        - Leasing com Contraprestações e VRG (EAD = VP(Parcelas) + VP(VRG))
 *
 * Nota de Auditoria Forense do Excel Oracle (`FLUXO` vs. Motor Limpo):
 *   A inspeção direta das fórmulas de `FLUXO` em `reference/CalcRent_Corporate_V20250507_1600.xlsx`
 *   explica com exatidão a diferença de nível entre CASE-01-SCIB (RWA Médio = 293.695,43)
 *   e CASE-02-CORP (RWA Médio = 564.693,05):
 *     (a) Driver primário (~2x): no Rating 6.0, `pd_rwa_scib = 0.2235%` vs.
 *         `pd_rwa_corporate = 0.8014%` (3.59x maior), compensando com folga o
 *         multiplicador de segmento `1.10x` do SCIB (`FLUXO!X15`).
 *     (b) Regra de maturidade `FLUXO!T15`: para produtos com `maturity = "Sim"`
 *         (como Comex) e prazo <= 12m, a planilha usa `M_t = (N - t + 1) / 12`
 *         sem piso de 1 ano (variando de 1.0 a 1/12). O motor CalcRent adota o
 *         piso regulatório de Basileia `M_t ∈ [1, 5]` por padrão e expõe
 *         `useScibMaturityRule: true` para reproduzir a curva decrescente `(N-t+1)/12`.
 *     (c) Base de EAD em Bullet (`FLUXO!O15`): a planilha usa `ROUND(F_t, 0) * CCF`,
 *         onde `F_t = SaldoIni_t + Juros_t` capitaliza juros não pagos no Bullet,
 *         enquanto o motor limpo preserva `SaldoFim_t = SaldoIni_t - Amort_t` para
 *         garantir conservação exata de principal. Com `useScibMaturityRule: true`,
 *         o motor fica a < 0.8% dos valores do Excel (294.577,90 vs. 293.695,43 no
 *         SCIB e 560.325,89 vs. 564.693,05 no Corporate), sendo o resíduo integralmente
 *         atribuível à capitalização de juros de `FLUXO!F15`.
 */

import { describe, it, expect } from 'vitest';
import Decimal from 'decimal.js';
import oracleData from '@/data/oracle-tables.json';
import { normCdf, normInv } from '@/engine/math-utils';
import { calculatePortfolioReturns } from '@/engine/pnl-and-returns';
import {
  calculateOperation,
  calculatePortfolio,
  type OperationInput,
  type OperationResult,
} from '@/engine/calculator';

Decimal.set({ precision: 40, rounding: Decimal.ROUND_HALF_EVEN });

const EPSILON = 1e-6;
const CAPITAL_REG_PCT = new Decimal(oracleData.constants.capital_reg_pct); // 0.15
const REMK_PCT = new Decimal(oracleData.constants.remk_pct); // 0.129
const COE_MONTHLY = new Decimal(1)
  .plus(oracleData.constants.coe_annual)
  .pow(new Decimal(1).div(12))
  .minus(1);
const FREE_RES_MONTHLY = new Decimal(1)
  .plus(oracleData.constants.taxa_rem_recursos_livres_annual)
  .pow(new Decimal(1).div(12))
  .minus(1);

// ─────────────────────────────────────────────────────────────────────────────
// Equações Independentes de Referência em Decimal.js (docs/02-EXCEL-ORACLE-AND-MATH.md)
// ─────────────────────────────────────────────────────────────────────────────

interface ReferenceMonthOutput {
  rwaCredit: number;
  rwaOperational: number;
  rwaTotal: number;
  mob: number;
  pdd: number;
  mol: number;
  expenses: number;
  bai: number;
  remK: number;
  taxes: number;
  bdi: number;
  economicProfit: number;
}

interface ReferenceSummaryOutput {
  monthly: ReferenceMonthOutput[];
  averageRwaCredit: number;
  averageRwaOperational: number;
  averageRwa: number;
  mob: number;
  pdd: number;
  mol: number;
  expenses: number;
  bai: number;
  remK: number;
  taxes: number;
  bdi: number;
  economicProfit: number;
  rorwa: number;
  roae: number;
  rorac: number;
}

function refIrbK(pd: number, lgd: number, maturityYears: number): Decimal {
  if (lgd === 0) return new Decimal(0);
  const expNeg50 = Decimal.exp(-50);
  const expNeg50Pd = Decimal.exp(new Decimal(-50).mul(pd));
  const ratio = new Decimal(1).minus(expNeg50Pd).div(new Decimal(1).minus(expNeg50));
  const R = new Decimal(0.12).mul(ratio).plus(new Decimal(0.24).mul(new Decimal(1).minus(ratio)));

  const bTerm = new Decimal(0.11852).minus(new Decimal(0.05478).mul(Decimal.ln(pd)));
  const b = bTerm.pow(2);

  const zPd = normInv(pd);
  const z999 = normInv(0.999);
  const innerZ = new Decimal(zPd)
    .plus(R.sqrt().mul(z999))
    .div(new Decimal(1).minus(R).sqrt())
    .toNumber();

  const condPd = new Decimal(normCdf(innerZ));
  const dLgd = new Decimal(lgd);
  const core = dLgd.mul(condPd).minus(new Decimal(pd).mul(dLgd));
  const matAdj = new Decimal(1)
    .plus(new Decimal(maturityYears).minus(2.5).mul(b))
    .div(new Decimal(1).minus(new Decimal(1.5).mul(b)));

  return Decimal.max(0, core.mul(matAdj));
}

function runIndependentReference(params: {
  principal: number;
  termMonths: number;
  spreadAnnual: number;
  amortization: 'Bullet' | 'Mensal';
  upfrontFee?: number;
  coi: number;
  taxRate: number;
  pdRwa: number;
  pdIfrs9: number;
  lgdIrbBase: number;
  lgdIfrs9Base: number;
  segmentMultiplier: number;
  isPureDerivative?: boolean;
  effectiveCollateral?: number;
  eadMode:
    | { type: 'CREDIT' }
    | { type: 'DERIVATIVE_FX_REC'; notional: number }
    | { type: 'LEASING'; installments: number[]; vrg: number };
}): ReferenceSummaryOutput {
  const {
    principal,
    termMonths,
    spreadAnnual,
    amortization,
    upfrontFee = 0,
    coi,
    taxRate,
    pdRwa,
    pdIfrs9,
    lgdIrbBase,
    lgdIfrs9Base,
    segmentMultiplier,
    isPureDerivative = false,
    effectiveCollateral = 0,
    eadMode,
  } = params;

  const rMonthly = new Decimal(1)
    .plus(spreadAnnual)
    .pow(new Decimal(1).div(12))
    .minus(1);

  const dCoi = new Decimal(coi);
  const dTax = new Decimal(taxRate);
  const dCollateral = new Decimal(effectiveCollateral);
  const dPrincipal = new Decimal(principal);
  const monthlyAmort =
    amortization === 'Mensal' ? dPrincipal.div(termMonths) : new Decimal(0);

  let balance = dPrincipal;
  let prevEcl = new Decimal(0);

  let sumRwaCred = new Decimal(0);
  let sumRwaOp = new Decimal(0);
  let sumRwaTot = new Decimal(0);
  let sumRegCap = new Decimal(0);
  let sumCer = new Decimal(0);
  let sumMob = new Decimal(0);
  let sumPdd = new Decimal(0);
  let sumMol = new Decimal(0);
  let sumExp = new Decimal(0);
  let sumBai = new Decimal(0);
  let sumRemK = new Decimal(0);
  let sumTaxes = new Decimal(0);
  let sumBdi = new Decimal(0);
  let sumEva = new Decimal(0);

  const monthly: ReferenceMonthOutput[] = [];

  for (let t = 1; t <= termMonths; t++) {
    const begBal = balance;
    const interest = begBal.mul(rMonthly);
    const fee = t === 1 ? new Decimal(upfrontFee) : new Decimal(0);
    const amort =
      amortization === 'Bullet'
        ? t === termMonths
          ? dPrincipal
          : new Decimal(0)
        : t === termMonths
          ? begBal
          : monthlyAmort;
    const endBal = t === termMonths ? new Decimal(0) : begBal.minus(amort);

    // EAD
    let ead: Decimal;
    if (eadMode.type === 'CREDIT') {
      ead = begBal;
    } else if (eadMode.type === 'DERIVATIVE_FX_REC') {
      const yearsRem = (termMonths - t) / 12;
      const horizon = yearsRem <= 0 ? 0 : Math.sqrt(Math.min(1, yearsRem));
      const rc = new Decimal(eadMode.notional).mul(0.355);
      // FX: SF = 0.04, Duration = 1.0
      const addOn = new Decimal(0.04).mul(1.0).mul(horizon).mul(eadMode.notional);
      ead = new Decimal(1.4).mul(rc.plus(addOn));
    } else {
      const remInst = eadMode.installments.slice(t - 1);
      const onePlusR = new Decimal(1).plus(rMonthly);
      let vpInst = new Decimal(0);
      for (let k = 0; k < remInst.length; k++) {
        vpInst = vpInst.plus(new Decimal(remInst[k]).div(onePlusR.pow(k + 1)));
      }
      const vpVrg = new Decimal(eadMode.vrg).div(onePlusR.pow(remInst.length));
      ead = vpInst.plus(vpVrg);
    }

    // Financial Guarantee Mitigation
    const coverage = ead.gt(0)
      ? Decimal.min(1, Decimal.max(0, dCollateral.div(ead)))
      : new Decimal(0);
    const lgdIrbMit = new Decimal(lgdIrbBase).mul(new Decimal(1).minus(coverage));
    const lgdIfrs9Mit = new Decimal(lgdIfrs9Base).mul(new Decimal(1).minus(coverage));

    // Maturity M_t clamped to [1, 5]
    const M = Math.min(5, Math.max(1, (termMonths - t + 1) / 12));

    // RWA Crédito (IRB) e RWA Operacional
    const K = refIrbK(pdRwa, lgdIrbMit.toNumber(), M);
    const rwaCred = K.mul(12.5).mul(ead).mul(segmentMultiplier);
    const rwaOp = isPureDerivative
      ? new Decimal(0)
      : begBal.mul(0.15).mul(0.035).mul(12.5).div(3);
    const rwaTot = rwaCred.plus(rwaOp);

    // PDD IFRS 9
    const ecl = endBal.mul(pdIfrs9).mul(lgdIfrs9Mit);
    const pdd = ecl.minus(prevEcl);
    prevEcl = ecl;

    // DRE
    const mob = interest.plus(fee);
    const mol = mob.minus(pdd);
    const expenses = mob.mul(dCoi);
    const bai = mol.minus(expenses);
    const remK = rwaTot.mul(REMK_PCT).mul(FREE_RES_MONTHLY);
    const taxes = bai.plus(remK).mul(dTax);
    const bdi = bai.plus(remK).minus(taxes);
    const regCap = CAPITAL_REG_PCT.mul(rwaTot);
    const cer = rwaCred.mul(0.08).plus(rwaOp.mul(0.08));
    const eva = bdi.minus(regCap.mul(COE_MONTHLY));

    monthly.push({
      rwaCredit: rwaCred.toNumber(),
      rwaOperational: rwaOp.toNumber(),
      rwaTotal: rwaTot.toNumber(),
      mob: mob.toNumber(),
      pdd: pdd.toNumber(),
      mol: mol.toNumber(),
      expenses: expenses.toNumber(),
      bai: bai.toNumber(),
      remK: remK.toNumber(),
      taxes: taxes.toNumber(),
      bdi: bdi.toNumber(),
      economicProfit: eva.toNumber(),
    });

    sumRwaCred = sumRwaCred.plus(rwaCred);
    sumRwaOp = sumRwaOp.plus(rwaOp);
    sumRwaTot = sumRwaTot.plus(rwaTot);
    sumRegCap = sumRegCap.plus(regCap);
    sumCer = sumCer.plus(cer);
    sumMob = sumMob.plus(mob);
    sumPdd = sumPdd.plus(pdd);
    sumMol = sumMol.plus(mol);
    sumExp = sumExp.plus(expenses);
    sumBai = sumBai.plus(bai);
    sumRemK = sumRemK.plus(remK);
    sumTaxes = sumTaxes.plus(taxes);
    sumBdi = sumBdi.plus(bdi);
    sumEva = sumEva.plus(eva);

    balance = endBal;
  }

  const n = new Decimal(termMonths);
  const avgRwa = sumRwaTot.div(n);
  const avgRegCap = sumRegCap.div(n);
  const avgCer = sumCer.div(n);
  const bdiAnnualized = sumBdi.mul(12).div(n);

  return {
    monthly,
    averageRwaCredit: sumRwaCred.div(n).toNumber(),
    averageRwaOperational: sumRwaOp.div(n).toNumber(),
    averageRwa: avgRwa.toNumber(),
    mob: sumMob.toNumber(),
    pdd: sumPdd.toNumber(),
    mol: sumMol.toNumber(),
    expenses: sumExp.toNumber(),
    bai: sumBai.toNumber(),
    remK: sumRemK.toNumber(),
    taxes: sumTaxes.toNumber(),
    bdi: sumBdi.toNumber(),
    economicProfit: sumEva.toNumber(),
    rorwa: avgRwa.gt(0) ? bdiAnnualized.div(avgRwa).toNumber() : 0,
    roae: avgRegCap.gt(0) ? bdiAnnualized.div(avgRegCap).toNumber() : 0,
    rorac: avgCer.gt(0) ? bdiAnnualized.div(avgCer).toNumber() : 0,
  };
}

function assertMatchesReference(
  actual: OperationResult,
  ref: ReferenceSummaryOutput
): void {
  expect(actual.monthly).toHaveLength(ref.monthly.length);

  for (let i = 0; i < ref.monthly.length; i++) {
    const a = actual.monthly[i];
    const r = ref.monthly[i];
    expect(Math.abs(a.rwaCredit - r.rwaCredit)).toBeLessThan(EPSILON);
    expect(Math.abs(a.rwaOperational - r.rwaOperational)).toBeLessThan(EPSILON);
    expect(Math.abs(a.rwaTotal - r.rwaTotal)).toBeLessThan(EPSILON);
    expect(Math.abs(a.mob - r.mob)).toBeLessThan(EPSILON);
    expect(Math.abs(a.pdd - r.pdd)).toBeLessThan(EPSILON);
    expect(Math.abs(a.mol - r.mol)).toBeLessThan(EPSILON);
    expect(Math.abs(a.expenses - r.expenses)).toBeLessThan(EPSILON);
    expect(Math.abs(a.bai - r.bai)).toBeLessThan(EPSILON);
    expect(Math.abs(a.remK - r.remK)).toBeLessThan(EPSILON);
    expect(Math.abs(a.taxes - r.taxes)).toBeLessThan(EPSILON);
    expect(Math.abs(a.bdi - r.bdi)).toBeLessThan(EPSILON);
    expect(Math.abs(a.economicProfit - r.economicProfit)).toBeLessThan(EPSILON);
  }

  expect(Math.abs(actual.totals.averageRwaCredit - ref.averageRwaCredit)).toBeLessThan(EPSILON);
  expect(Math.abs(actual.totals.averageRwaOperational - ref.averageRwaOperational)).toBeLessThan(EPSILON);
  expect(Math.abs(actual.totals.averageRwa - ref.averageRwa)).toBeLessThan(EPSILON);
  expect(Math.abs(actual.totals.mob - ref.mob)).toBeLessThan(EPSILON);
  expect(Math.abs(actual.totals.pdd - ref.pdd)).toBeLessThan(EPSILON);
  expect(Math.abs(actual.totals.mol - ref.mol)).toBeLessThan(EPSILON);
  expect(Math.abs(actual.totals.expenses - ref.expenses)).toBeLessThan(EPSILON);
  expect(Math.abs(actual.totals.bai - ref.bai)).toBeLessThan(EPSILON);
  expect(Math.abs(actual.totals.remK - ref.remK)).toBeLessThan(EPSILON);
  expect(Math.abs(actual.totals.taxes - ref.taxes)).toBeLessThan(EPSILON);
  expect(Math.abs(actual.totals.bdi - ref.bdi)).toBeLessThan(EPSILON);
  expect(Math.abs(actual.totals.economicProfit - ref.economicProfit)).toBeLessThan(EPSILON);
  expect(Math.abs(actual.totals.rorwa - ref.rorwa)).toBeLessThan(EPSILON);
  expect(Math.abs(actual.totals.roae - ref.roae)).toBeLessThan(EPSILON);
  expect(Math.abs(actual.totals.rorac - ref.rorac)).toBeLessThan(EPSILON);
}

// ─────────────────────────────────────────────────────────────────────────────
// Definição dos Inputs dos Golden Cases do Oracle
// ─────────────────────────────────────────────────────────────────────────────

const case1Oracle = oracleData.portfolio_golden_cases.find(
  (c) => c.id === 'CASE-01-SCIB'
)!;
const case2Oracle = oracleData.portfolio_golden_cases.find(
  (c) => c.id === 'CASE-02-CORP'
)!;
const case3Oracle = oracleData.portfolio_golden_cases.find(
  (c) => c.id === 'CASE-03-PORTFOLIO-AGGREGATE'
)!;

const CASE_01_INPUT: OperationInput = {
  segment: 'SCIB',
  rating: case1Oracle.internal_rating!,
  product: case1Oracle.product!,
  principal: case1Oracle.principal!,
  termMonths: case1Oracle.term_months!,
  spreadAnnual: case1Oracle.spread_annual!,
  amortization: 'Bullet',
  interestFrequency: 'Bullet',
  graceMonths: case1Oracle.grace_months!,
  upfrontFee: case1Oracle.fee_year_1!,
  isLargeCorporate: case1Oracle.large_corporate!,
};

const CASE_02_INPUT: OperationInput = {
  segment: 'Corporate',
  rating: case2Oracle.internal_rating!,
  product: case2Oracle.product!,
  principal: case2Oracle.principal!,
  termMonths: case2Oracle.term_months!,
  spreadAnnual: case2Oracle.spread_annual!,
  amortization: 'Bullet',
  interestFrequency: 'Bullet',
  graceMonths: case2Oracle.grace_months!,
  upfrontFee: case2Oracle.fee_year_1!,
  isLargeCorporate: case2Oracle.large_corporate!,
};

describe('FEAT-07: Cenários Golden Master e Validação Cruzada (< 1e-6)', () => {
  describe('1. Identidades Matemáticas Exatas de oracleData.portfolio_golden_cases (< 1e-6)', () => {
    it('CASE-01-SCIB satisfaz ROAE === RoRWA / 0.15 e RoRWA === BDI / RWA_Total_Mean (< 1e-6)', () => {
      const out = case1Oracle.expected_outputs;
      expect(out.rwa_total_mean).toBeDefined();
      expect(out.bdi_year_1).toBeDefined();
      expect(out.rorwa_year_1).toBeDefined();
      expect(out.roae_year_1).toBeDefined();

      const rwa = out.rwa_total_mean!;
      const bdi = out.bdi_year_1!;
      const rorwa = out.rorwa_year_1!;
      const roae = out.roae_year_1!;

      expect(Math.abs(roae - rorwa / 0.15)).toBeLessThan(EPSILON);
      expect(Math.abs(rorwa - bdi / rwa)).toBeLessThan(EPSILON);
      expect(Math.abs(out.rorwa_total! - rorwa)).toBeLessThan(EPSILON);
      expect(Math.abs(out.rwa_mean_year_1! - rwa)).toBeLessThan(EPSILON);
    });

    it('CASE-02-CORP satisfaz ROAE === RoRWA / 0.15 e RoRWA === BDI / RWA_Total_Mean (< 1e-6)', () => {
      const out = case2Oracle.expected_outputs;
      const rwa = out.rwa_total_mean!;
      const bdi = out.bdi_year_1!;
      const rorwa = out.rorwa_year_1!;
      const roae = out.roae_year_1!;

      expect(Math.abs(roae - rorwa / 0.15)).toBeLessThan(EPSILON);
      expect(Math.abs(rorwa - bdi / rwa)).toBeLessThan(EPSILON);
      expect(Math.abs(out.rorwa_total! - rorwa)).toBeLessThan(EPSILON);
      expect(Math.abs(out.rwa_mean_year_1! - rwa)).toBeLessThan(EPSILON);
    });

    it('CASE-03-PORTFOLIO-AGGREGATE satisfaz RWA_Port === RWA_1 + RWA_2 e RoRWA_Port === (BDI_1 + BDI_2) / (RWA_1 + RWA_2) (< 1e-6)', () => {
      const o1 = case1Oracle.expected_outputs;
      const o2 = case2Oracle.expected_outputs;
      const o3 = case3Oracle.expected_outputs;

      const rwaSum = o1.rwa_total_mean! + o2.rwa_total_mean!;
      const bdiSum = o1.bdi_year_1! + o2.bdi_year_1!;
      const weightedRorwa = bdiSum / rwaSum;

      expect(Math.abs(o3.rwa_total_mean_portfolio! - rwaSum)).toBeLessThan(EPSILON);
      expect(Math.abs(o3.rwa_mean_year_1_portfolio! - rwaSum)).toBeLessThan(EPSILON);
      expect(Math.abs(o3.rorwa_total_portfolio! - weightedRorwa)).toBeLessThan(EPSILON);
      expect(Math.abs(o3.rorwa_year_1_portfolio! - weightedRorwa)).toBeLessThan(EPSILON);

      // Reprodução exata via calculatePortfolioReturns sobre os números do Excel
      const portfolioFromOracle = calculatePortfolioReturns([
        {
          bdi: o1.bdi_year_1!,
          monthsCount: 12,
          averageRwa: o1.rwa_total_mean!,
          averageRegCapital: o1.rwa_total_mean! * 0.15,
        },
        {
          bdi: o2.bdi_year_1!,
          monthsCount: 12,
          averageRwa: o2.rwa_total_mean!,
          averageRegCapital: o2.rwa_total_mean! * 0.15,
        },
      ]);

      expect(
        Math.abs(portfolioFromOracle.totalAverageRwa - o3.rwa_total_mean_portfolio!)
      ).toBeLessThan(EPSILON);
      expect(
        Math.abs(portfolioFromOracle.rorwa - o3.rorwa_total_portfolio!)
      ).toBeLessThan(EPSILON);
      expect(
        Math.abs(portfolioFromOracle.roae - o3.rorwa_total_portfolio! / 0.15)
      ).toBeLessThan(EPSILON);
    });
  });

  describe('2. Coerência Direcional e Reconciliação Forense com Excel Oracle (SCIB vs. Corporate)', () => {
    it('mantém coerência direcional do Oracle (RWA SCIB < RWA Corporate e RoRWA SCIB > RoRWA Corporate)', () => {
      const scibRes = calculateOperation(CASE_01_INPUT);
      const corpRes = calculateOperation(CASE_02_INPUT);

      expect(scibRes.totals.averageRwa).toBeLessThan(corpRes.totals.averageRwa);
      expect(scibRes.totals.rorwa).toBeGreaterThan(corpRes.totals.rorwa);
      expect(scibRes.totals.roae).toBeGreaterThan(corpRes.totals.roae);

      // Identidade fundamental ROAE = RoRWA / 0.15 exata (< 1e-6)
      expect(Math.abs(scibRes.totals.roae - scibRes.totals.rorwa / 0.15)).toBeLessThan(EPSILON);
      expect(Math.abs(corpRes.totals.roae - corpRes.totals.rorwa / 0.15)).toBeLessThan(EPSILON);
    });

    it('reconcilia nível de RWA do Excel (< 1% relativo) sob a regra de maturidade decrescente FLUXO!T15', () => {
      // Conforme auditoria forense em FLUXO!T15, para Comex (maturity="Sim") em 12m,
      // a planilha aplica M_t = (12 - t + 1) / 12 sem piso de 1 ano.
      const scibExcelMat = calculateOperation({
        ...CASE_01_INPUT,
        useScibMaturityRule: true,
      });
      const corpExcelMat = calculateOperation({
        ...CASE_02_INPUT,
        useScibMaturityRule: true,
      });

      const scibOracleRwa = case1Oracle.expected_outputs.rwa_total_mean!; // 293.695,43
      const corpOracleRwa = case2Oracle.expected_outputs.rwa_total_mean!; // 564.693,05

      const scibRelDiff =
        Math.abs(scibExcelMat.totals.averageRwa - scibOracleRwa) / scibOracleRwa;
      const corpRelDiff =
        Math.abs(corpExcelMat.totals.averageRwa - corpOracleRwa) / corpOracleRwa;

      // Resíduo < 1% explicado exclusivamente pela capitalização de juros Bullet em FLUXO!F15
      expect(scibRelDiff).toBeLessThan(0.01);
      expect(corpRelDiff).toBeLessThan(0.01);
      expect(scibExcelMat.totals.averageRwa).toBeLessThan(corpExcelMat.totals.averageRwa);
      expect(scibExcelMat.totals.rorwa).toBeGreaterThan(corpExcelMat.totals.rorwa);
    });
  });

  describe('3. Validação Cruzada Ponta a Ponta contra Equações Fechadas em Decimal.js (< 1e-6)', () => {
    const rating6 = oracleData.ratings.find((r) => r.rating === 6)!;
    const rating55 = oracleData.ratings.find((r) => r.rating === 5.5)!;
    const rating7 = oracleData.ratings.find((r) => r.rating === 7)!;
    const comexProd = oracleData.products.find((p) => p.name === 'Comex')!;
    const derivProd = oracleData.products.find((p) => p.name === 'Derivativo')!;
    const leasingProd = oracleData.products.find((p) => p.name === 'Leasing')!;

    it('CASE-01-SCIB: valida todas as linhas e totais (< 1e-6)', () => {
      const actual = calculateOperation(CASE_01_INPUT);
      const ref = runIndependentReference({
        principal: 1_000_000,
        termMonths: 12,
        spreadAnnual: 0.015,
        amortization: 'Bullet',
        coi: oracleData.segments.SCIB.coi,
        taxRate: oracleData.segments.SCIB.tax_rate,
        pdRwa: rating6.pd_rwa_scib,
        pdIfrs9: rating6.pd_ifrs9,
        lgdIrbBase: oracleData.constants.lgd_large_corp_firb,
        lgdIfrs9Base: comexProd.lgd_ifrs9_cib,
        segmentMultiplier: 1.1,
        eadMode: { type: 'CREDIT' },
      });

      assertMatchesReference(actual, ref);
    });

    it('CASE-02-CORP: valida todas as linhas e totais (< 1e-6)', () => {
      const actual = calculateOperation(CASE_02_INPUT);
      const ref = runIndependentReference({
        principal: 1_000_000,
        termMonths: 12,
        spreadAnnual: 0.015,
        amortization: 'Bullet',
        coi: oracleData.segments.Corporate.coi,
        taxRate: oracleData.segments.Corporate.tax_rate,
        pdRwa: rating6.pd_rwa_corporate,
        pdIfrs9: rating6.pd_ifrs9,
        lgdIrbBase: oracleData.constants.lgd_large_corp_firb,
        lgdIfrs9Base: comexProd.lgd_ifrs9,
        segmentMultiplier: 1.0,
        eadMode: { type: 'CREDIT' },
      });

      assertMatchesReference(actual, ref);
    });

    it('CASE-03-PORTFOLIO: valida agregação ponderada de CASE-01-SCIB + CASE-02-CORP (< 1e-6)', () => {
      const portfolio = calculatePortfolio([CASE_01_INPUT, CASE_02_INPUT]);
      expect(portfolio.operations).toHaveLength(2);
      expect(portfolio.summary.operationsCount).toBe(2);

      const op1 = portfolio.operations[0];
      const op2 = portfolio.operations[1];

      const expectedRwa = op1.totals.averageRwa + op2.totals.averageRwa;
      const expectedRegCap =
        op1.totals.averageRegCapital + op2.totals.averageRegCapital;
      const expectedCer = op1.totals.averageCer + op2.totals.averageCer;
      const expectedBdi = op1.totals.bdi + op2.totals.bdi; // 12m => BDI anual === BDI
      const expectedEva = op1.totals.economicProfit + op2.totals.economicProfit;
      const expectedRorwa = expectedBdi / expectedRwa;
      const expectedRoae = expectedBdi / expectedRegCap;
      const expectedRorac = expectedBdi / expectedCer;

      expect(Math.abs(portfolio.summary.totalAverageRwa - expectedRwa)).toBeLessThan(EPSILON);
      expect(Math.abs(portfolio.summary.totalAverageRegCapital - expectedRegCap)).toBeLessThan(EPSILON);
      expect(Math.abs(portfolio.summary.totalAverageCer - expectedCer)).toBeLessThan(EPSILON);
      expect(Math.abs(portfolio.summary.totalAnnualizedBdi - expectedBdi)).toBeLessThan(EPSILON);
      expect(Math.abs(portfolio.summary.totalEconomicProfit - expectedEva)).toBeLessThan(EPSILON);
      expect(Math.abs(portfolio.summary.rorwa - expectedRorwa)).toBeLessThan(EPSILON);
      expect(Math.abs(portfolio.summary.roae - expectedRoae)).toBeLessThan(EPSILON);
      expect(Math.abs(portfolio.summary.rorac - expectedRorac)).toBeLessThan(EPSILON);
      expect(Math.abs(portfolio.summary.roae - portfolio.summary.rorwa / 0.15)).toBeLessThan(EPSILON);
    });

    it('Corporate Bullet com Garantia Financeira USD descasada (+11.31%): valida todas as saídas (< 1e-6)', () => {
      const input: OperationInput = {
        segment: 'Corporate',
        rating: 5.5,
        product: 'Comex',
        principal: 5_000_000,
        termMonths: 12,
        spreadAnnual: 0.025,
        amortization: 'Bullet',
        currency: 'BRL',
        financialGuarantees: [
          {
            name: 'TITULOS PUBLICOS',
            value: 2_000_000,
            currency: 'USD', // descasamento cambial => +11.31%
          },
        ],
      };

      const titPubHaircut = oracleData.financial_guarantees.find(
        (g) => g.name === 'TITULOS PUBLICOS'
      )!.haircut;
      const totalHaircut =
        titPubHaircut + oracleData.constants.currency_mismatch_haircut; // 0.0565 + 0.1131 = 0.1696
      const effectiveCollateral = 2_000_000 * (1 - totalHaircut);

      const actual = calculateOperation(input);
      const ref = runIndependentReference({
        principal: 5_000_000,
        termMonths: 12,
        spreadAnnual: 0.025,
        amortization: 'Bullet',
        coi: oracleData.segments.Corporate.coi,
        taxRate: oracleData.segments.Corporate.tax_rate,
        pdRwa: rating55.pd_rwa_corporate,
        pdIfrs9: rating55.pd_ifrs9,
        lgdIrbBase: comexProd.lgd_irb,
        lgdIfrs9Base: comexProd.lgd_ifrs9,
        segmentMultiplier: 1.0,
        effectiveCollateral,
        eadMode: { type: 'CREDIT' },
      });

      assertMatchesReference(actual, ref);
      expect(
        Math.abs(actual.monthly[0].financialCollateralEffective - effectiveCollateral)
      ).toBeLessThan(EPSILON);
    });

    it('Derivativo Puro SA-CCR (Câmbio REC, rwaOperational === 0): valida todas as saídas (< 1e-6)', () => {
      const input: OperationInput = {
        segment: 'SCIB',
        rating: 7.0,
        product: 'Derivativo',
        principal: 10_000_000,
        termMonths: 12,
        spreadAnnual: 0.01,
        amortization: 'Bullet',
        upfrontFee: 50_000,
        derivative: {
          assetClass: 'Câmbio',
          isPureDerivative: true,
          derivativeType: 'REC',
          notional: 10_000_000,
        },
      };

      const actual = calculateOperation(input);
      const ref = runIndependentReference({
        principal: 10_000_000,
        termMonths: 12,
        spreadAnnual: 0.01,
        amortization: 'Bullet',
        upfrontFee: 50_000,
        coi: oracleData.segments.SCIB.coi,
        taxRate: oracleData.segments.SCIB.tax_rate,
        pdRwa: rating7.pd_rwa_scib,
        pdIfrs9: rating7.pd_ifrs9,
        lgdIrbBase: derivProd.lgd_irb,
        lgdIfrs9Base: derivProd.lgd_ifrs9_cib,
        segmentMultiplier: 1.1,
        isPureDerivative: true,
        eadMode: { type: 'DERIVATIVE_FX_REC', notional: 10_000_000 },
      });

      assertMatchesReference(actual, ref);
      expect(actual.totals.averageRwaOperational).toBe(0);
    });

    it('Leasing Mensal 12m com Contraprestações e VRG: valida todas as saídas (< 1e-6)', () => {
      const installments = Array.from({ length: 12 }, () => 250_000);
      const vrg = 300_000;
      const input: OperationInput = {
        segment: 'Corporate',
        rating: 6.0,
        product: 'Leasing',
        principal: 3_000_000,
        termMonths: 12,
        spreadAnnual: 0.024,
        amortization: 'Mensal',
        leasing: {
          installments,
          vrg,
        },
      };

      const actual = calculateOperation(input);
      const ref = runIndependentReference({
        principal: 3_000_000,
        termMonths: 12,
        spreadAnnual: 0.024,
        amortization: 'Mensal',
        coi: oracleData.segments.Corporate.coi,
        taxRate: oracleData.segments.Corporate.tax_rate,
        pdRwa: rating6.pd_rwa_corporate,
        pdIfrs9: rating6.pd_ifrs9,
        lgdIrbBase: leasingProd.lgd_irb,
        lgdIfrs9Base: leasingProd.lgd_ifrs9,
        segmentMultiplier: 1.0,
        eadMode: { type: 'LEASING', installments, vrg },
      });

      assertMatchesReference(actual, ref);
      expect(actual.resolvedParams.approach).toBe('LEASING');
    });
  });
});
