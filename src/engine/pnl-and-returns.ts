/**
 * src/engine/pnl-and-returns.ts
 *
 * Motor puro de DRE Gerencial Mensal, Provisão IFRS 9 (PDD com reversão
 * integral no vencimento sem default), Capital Econômico (CER), Lucro Econômico
 * (EVA) e Indicadores de Rentabilidade (RoRWA, ROAE, RORAC) por ano, operação
 * e portfólio.
 *
 * 100% puro em TypeScript com Decimal.js — zero dependências de React, Next ou UI.
 * Todos os parâmetros regulatórios e de segmento são lidos do Oracle
 * (src/data/oracle-tables.json).
 */

import Decimal from 'decimal.js';
import oracleData from '@/data/oracle-tables.json';
import { annualToMonthly } from './math-utils';
import type {
  SegmentName,
  MonthlyPnlInput,
  MonthlyPnlResult,
  AnnualPnlSummary,
  OperationReturnsSummary,
} from './types';

Decimal.set({ precision: 40, rounding: Decimal.ROUND_HALF_EVEN });

// ─────────────────────────────────────────────────────────────────────────────
// Tipos de Configuração e Portfólio
// ─────────────────────────────────────────────────────────────────────────────

export interface SegmentPnlParams {
  /** Cost-to-Income (COI) do segmento */
  coi: number;
  /** Alíquota efetiva de impostos (IR/CSLL) do segmento */
  taxRate: number;
  /** Abordagem regulatória padrão do segmento ('IRB' | 'STD') */
  defaultModel: string;
}

export interface PnlConfig {
  /** Segmento do cliente (define COI e alíquota de impostos padrão do Oracle) */
  segment: SegmentName;
  /** Override opcional do Cost-to-Income (COI) em [0, 1] */
  coiOverride?: number;
  /** Override opcional da alíquota de impostos em [0, 1] */
  taxRateOverride?: number;
  /** Override opcional do CoE anual (padrão Oracle: 0.147 = 14.70% a.a.) */
  coeAnnualOverride?: number;
  /** Override opcional da taxa anual de remuneração de recursos livres (padrão Oracle: 0.019 = 1.90% a.a.) */
  freeResourcesRateAnnualOverride?: number;
  /** Override opcional do percentual de Capital Regulatório sobre RWA (padrão Oracle: 0.15 = 15.0%) */
  capitalRegPctOverride?: number;
  /** Override opcional do percentual de RemK sobre RWA (padrão Oracle: 0.129 = 12.9%) */
  remKPctOverride?: number;
}

export interface PortfolioOperationSummaryInput {
  /** BDI acumulado da operação ao longo de seu prazo */
  bdi: number;
  /** Prazo em meses da operação (usado para anualizar o BDI: BDI * 12 / monthsCount) */
  monthsCount: number;
  /** RWA médio mensal da operação */
  averageRwa: number;
  /** Capital Regulatório médio mensal da operação */
  averageRegCapital: number;
  /** Capital Econômico (CER) médio mensal da operação (opcional; padrão 0) */
  averageCer?: number;
  /** Lucro Econômico (EVA) acumulado da operação (opcional; padrão 0) */
  economicProfit?: number;
  /** MOB acumulada da operação (opcional; padrão 0) */
  mob?: number;
}

export interface PortfolioReturnsSummary {
  /** Quantidade de operações consideradas */
  operationsCount: number;
  /** Soma dos BDIs anualizados das operações: ∑ BDI_anual_i */
  totalAnnualizedBdi: number;
  /** Soma dos BDIs nominais das operações */
  totalBdi: number;
  /** Soma das MOBs das operações */
  totalMob: number;
  /** Soma dos Lucros Econômicos (EVA) das operações */
  totalEconomicProfit: number;
  /** Soma dos RWAs médios das operações: ∑ RWA_medio_i */
  totalAverageRwa: number;
  /** Soma dos Capitais Regulatórios médios das operações: ∑ CapReg_medio_i */
  totalAverageRegCapital: number;
  /** Soma dos Capitais Econômicos (CER) médios das operações: ∑ CER_medio_i */
  totalAverageCer: number;
  /** RoRWA consolidado ponderado = ∑ BDI_anual_i / ∑ RWA_medio_i */
  rorwa: number;
  /** ROAE consolidado ponderado = ∑ BDI_anual_i / ∑ CapReg_medio_i */
  roae: number;
  /** RORAC consolidado ponderado = ∑ BDI_anual_i / ∑ CER_medio_i */
  rorac: number;
}

// ─────────────────────────────────────────────────────────────────────────────
// Constantes e Lookups do Oracle
// ─────────────────────────────────────────────────────────────────────────────

const CER_RWA_FACTOR = new Decimal('0.08');
const MONTHS_PER_YEAR = new Decimal(12);

/**
 * Retorna os parâmetros de COI e alíquota de impostos para um segmento
 * diretamente de `src/data/oracle-tables.json`.
 */
export function getSegmentPnlParams(segment: SegmentName): SegmentPnlParams {
  const entry = oracleData.segments[segment];
  if (!entry) {
    throw new Error(`getSegmentPnlParams: segmento desconhecido "${String(segment)}"`);
  }
  return {
    coi: entry.coi,
    taxRate: entry.tax_rate,
    defaultModel: entry.default_model,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Helpers de Validação
// ─────────────────────────────────────────────────────────────────────────────

function assertFiniteNumber(value: number, name: string): void {
  if (!Number.isFinite(value)) {
    throw new Error(`${name} deve ser um número finito, recebido ${value}`);
  }
}

function assertUnitInterval(value: number, name: string): void {
  assertFiniteNumber(value, name);
  if (value < 0 || value > 1) {
    throw new Error(`${name} deve estar no intervalo [0, 1], recebido ${value}`);
  }
}

function assertNonNegative(value: number, name: string): void {
  assertFiniteNumber(value, name);
  if (value < 0) {
    throw new Error(`${name} deve ser >= 0, recebido ${value}`);
  }
}

function isOperationReturnsSummary(
  op: OperationReturnsSummary | PortfolioOperationSummaryInput
): op is OperationReturnsSummary {
  return 'monthly' in op && 'totals' in op;
}

// ─────────────────────────────────────────────────────────────────────────────
// Motor Principal: DRE Gerencial Mensal, PDD IFRS 9, CER, EVA e Consolidação
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Calcula a cascata completa da DRE gerencial mês a mês, provisão IFRS 9 (PDD)
 * com reversão integral no vencimento sem default, Capital Econômico (CER),
 * Lucro Econômico (EVA) e consolidação anual e total (RoRWA, ROAE, RORAC).
 */
export function calculatePnlAndReturns(
  months: MonthlyPnlInput[],
  config: PnlConfig
): OperationReturnsSummary {
  const segmentParams = getSegmentPnlParams(config.segment);

  const coiVal = config.coiOverride ?? segmentParams.coi;
  const taxRateVal = config.taxRateOverride ?? segmentParams.taxRate;
  const coeAnnualVal = config.coeAnnualOverride ?? oracleData.constants.coe_annual;
  const freeResourcesAnnualVal =
    config.freeResourcesRateAnnualOverride ??
    oracleData.constants.taxa_rem_recursos_livres_annual;
  const capitalRegPctVal =
    config.capitalRegPctOverride ?? oracleData.constants.capital_reg_pct;
  const remKPctVal = config.remKPctOverride ?? oracleData.constants.remk_pct;

  assertUnitInterval(coiVal, 'coi');
  assertUnitInterval(taxRateVal, 'taxRate');
  assertFiniteNumber(coeAnnualVal, 'coeAnnual');
  if (coeAnnualVal <= -1) {
    throw new Error(`coeAnnual deve ser > -1, recebido ${coeAnnualVal}`);
  }
  assertFiniteNumber(freeResourcesAnnualVal, 'freeResourcesRateAnnual');
  if (freeResourcesAnnualVal <= -1) {
    throw new Error(
      `freeResourcesRateAnnual deve ser > -1, recebido ${freeResourcesAnnualVal}`
    );
  }
  assertUnitInterval(capitalRegPctVal, 'capitalRegPct');
  assertUnitInterval(remKPctVal, 'remKPct');

  if (months.length === 0) {
    return {
      monthly: [],
      annual: [],
      totals: {
        mob: 0,
        pdd: 0,
        mol: 0,
        expenses: 0,
        bai: 0,
        remK: 0,
        taxes: 0,
        bdi: 0,
        economicProfit: 0,
        averageRwa: 0,
        averageRegCapital: 0,
        averageCer: 0,
        rorwa: 0,
        roae: 0,
        rorac: 0,
      },
    };
  }

  const coi = new Decimal(coiVal);
  const taxRate = new Decimal(taxRateVal);
  const capitalRegPct = new Decimal(capitalRegPctVal);
  const remKPct = new Decimal(remKPctVal);
  const freeResourcesMonthly = new Decimal(annualToMonthly(freeResourcesAnnualVal));
  const coeMonthly = new Decimal(annualToMonthly(coeAnnualVal));

  // Acumuladores em alta precisão para a operação total
  let prevEcl = new Decimal(0);
  let totalMob = new Decimal(0);
  let totalPdd = new Decimal(0);
  let totalMol = new Decimal(0);
  let totalExpenses = new Decimal(0);
  let totalBai = new Decimal(0);
  let totalRemK = new Decimal(0);
  let totalTaxes = new Decimal(0);
  let totalBdi = new Decimal(0);
  let totalEconomicProfit = new Decimal(0);
  let totalRwaSum = new Decimal(0);
  let totalRegCapitalSum = new Decimal(0);
  let totalCerSum = new Decimal(0);

  // Acumuladores anuais preservando precisão Decimal
  interface YearAccumulator {
    year: number;
    monthsCount: number;
    mob: Decimal;
    pdd: Decimal;
    mol: Decimal;
    expenses: Decimal;
    bai: Decimal;
    remK: Decimal;
    taxes: Decimal;
    bdi: Decimal;
    economicProfit: Decimal;
    rwaSum: Decimal;
    regCapitalSum: Decimal;
    cerSum: Decimal;
  }

  const yearMap = new Map<number, YearAccumulator>();
  const monthly: MonthlyPnlResult[] = [];

  for (let i = 0; i < months.length; i++) {
    const m = months[i];

    assertNonNegative(m.beginningBalance, `months[${i}].beginningBalance`);
    assertNonNegative(m.endingBalance, `months[${i}].endingBalance`);
    assertFiniteNumber(m.interest, `months[${i}].interest`);
    assertFiniteNumber(m.fee, `months[${i}].fee`);
    assertNonNegative(m.rwaTotal, `months[${i}].rwaTotal`);
    assertUnitInterval(m.pdIfrs9, `months[${i}].pdIfrs9`);
    assertUnitInterval(m.lgdIfrs9Mitigated, `months[${i}].lgdIfrs9Mitigated`);

    if (m.rwaCredit !== undefined) {
      assertNonNegative(m.rwaCredit, `months[${i}].rwaCredit`);
    }
    if (m.rwaOperational !== undefined) {
      assertNonNegative(m.rwaOperational, `months[${i}].rwaOperational`);
    }
    if (m.ulCredit !== undefined) {
      assertNonNegative(m.ulCredit, `months[${i}].ulCredit`);
    }
    if (m.cerOperational !== undefined) {
      assertNonNegative(m.cerOperational, `months[${i}].cerOperational`);
    }

    const interest = new Decimal(m.interest);
    const fee = new Decimal(m.fee);
    const endingBalance = new Decimal(m.endingBalance);
    const pdIfrs9 = new Decimal(m.pdIfrs9);
    const lgdIfrs9 = new Decimal(m.lgdIfrs9Mitigated);
    const rwaTotal = new Decimal(m.rwaTotal);

    // 1. PDD (IFRS 9): ECL_t = SaldoFim_t * PD_IFRS9 * LGD_IFRS9_mitigada_t
    //    PDD_1 = ECL_1 (ECL_0 = 0), PDD_t = ECL_t - ECL_{t-1}
    const eclStock = endingBalance.times(pdIfrs9).times(lgdIfrs9);
    const pdd = eclStock.minus(prevEcl);
    prevEcl = eclStock;

    // 2. Capital Econômico: CER_t = UL_Cred_t + CER_Op_t
    const ulCredit =
      m.ulCredit !== undefined
        ? new Decimal(m.ulCredit)
        : new Decimal(m.rwaCredit ?? 0).times(CER_RWA_FACTOR);
    const cerOperational =
      m.cerOperational !== undefined
        ? new Decimal(m.cerOperational)
        : new Decimal(m.rwaOperational ?? 0).times(CER_RWA_FACTOR);
    const cer = ulCredit.plus(cerOperational);

    // 3. Cascata da DRE Gerencial Mensal
    const mob = interest.plus(fee);
    const mol = mob.minus(pdd);
    const expenses = mob.times(coi);
    const bai = mol.minus(expenses);
    const remK = rwaTotal.times(remKPct).times(freeResourcesMonthly);
    const taxes = bai.plus(remK).times(taxRate);
    const bdi = bai.plus(remK).minus(taxes);
    const regCapital = capitalRegPct.times(rwaTotal);
    const costOfCapital = regCapital.times(coeMonthly);
    const economicProfit = bdi.minus(costOfCapital);

    monthly.push({
      month: m.month,
      year: m.year,
      mob: mob.toNumber(),
      eclStock: eclStock.toNumber(),
      pdd: pdd.toNumber(),
      mol: mol.toNumber(),
      expenses: expenses.toNumber(),
      bai: bai.toNumber(),
      remK: remK.toNumber(),
      taxes: taxes.toNumber(),
      bdi: bdi.toNumber(),
      regCapital: regCapital.toNumber(),
      cer: cer.toNumber(),
      costOfCapital: costOfCapital.toNumber(),
      economicProfit: economicProfit.toNumber(),
      rwaTotal: rwaTotal.toNumber(),
    });

    // Acumulação total
    totalMob = totalMob.plus(mob);
    totalPdd = totalPdd.plus(pdd);
    totalMol = totalMol.plus(mol);
    totalExpenses = totalExpenses.plus(expenses);
    totalBai = totalBai.plus(bai);
    totalRemK = totalRemK.plus(remK);
    totalTaxes = totalTaxes.plus(taxes);
    totalBdi = totalBdi.plus(bdi);
    totalEconomicProfit = totalEconomicProfit.plus(economicProfit);
    totalRwaSum = totalRwaSum.plus(rwaTotal);
    totalRegCapitalSum = totalRegCapitalSum.plus(regCapital);
    totalCerSum = totalCerSum.plus(cer);

    // Acumulação por ano
    let acc = yearMap.get(m.year);
    if (!acc) {
      acc = {
        year: m.year,
        monthsCount: 0,
        mob: new Decimal(0),
        pdd: new Decimal(0),
        mol: new Decimal(0),
        expenses: new Decimal(0),
        bai: new Decimal(0),
        remK: new Decimal(0),
        taxes: new Decimal(0),
        bdi: new Decimal(0),
        economicProfit: new Decimal(0),
        rwaSum: new Decimal(0),
        regCapitalSum: new Decimal(0),
        cerSum: new Decimal(0),
      };
      yearMap.set(m.year, acc);
    }

    acc.monthsCount += 1;
    acc.mob = acc.mob.plus(mob);
    acc.pdd = acc.pdd.plus(pdd);
    acc.mol = acc.mol.plus(mol);
    acc.expenses = acc.expenses.plus(expenses);
    acc.bai = acc.bai.plus(bai);
    acc.remK = acc.remK.plus(remK);
    acc.taxes = acc.taxes.plus(taxes);
    acc.bdi = acc.bdi.plus(bdi);
    acc.economicProfit = acc.economicProfit.plus(economicProfit);
    acc.rwaSum = acc.rwaSum.plus(rwaTotal);
    acc.regCapitalSum = acc.regCapitalSum.plus(regCapital);
    acc.cerSum = acc.cerSum.plus(cer);
  }

  // 4. Consolidação Anual (ordenada por ano crescente)
  const sortedYears = Array.from(yearMap.values()).sort((a, b) => a.year - b.year);
  const annual: AnnualPnlSummary[] = sortedYears.map((acc) => {
    const count = new Decimal(acc.monthsCount);
    const averageRwa = acc.rwaSum.div(count);
    const averageRegCapital = acc.regCapitalSum.div(count);
    const averageCer = acc.cerSum.div(count);
    const bdiAnnualized = acc.bdi.times(MONTHS_PER_YEAR).div(count);

    const rorwa = averageRwa.gt(0) ? bdiAnnualized.div(averageRwa).toNumber() : 0;
    const roae = averageRegCapital.gt(0)
      ? bdiAnnualized.div(averageRegCapital).toNumber()
      : 0;
    const rorac = averageCer.gt(0) ? bdiAnnualized.div(averageCer).toNumber() : 0;

    return {
      year: acc.year,
      monthsCount: acc.monthsCount,
      mob: acc.mob.toNumber(),
      pdd: acc.pdd.toNumber(),
      mol: acc.mol.toNumber(),
      expenses: acc.expenses.toNumber(),
      bai: acc.bai.toNumber(),
      remK: acc.remK.toNumber(),
      taxes: acc.taxes.toNumber(),
      bdi: acc.bdi.toNumber(),
      economicProfit: acc.economicProfit.toNumber(),
      averageRwa: averageRwa.toNumber(),
      averageRegCapital: averageRegCapital.toNumber(),
      averageCer: averageCer.toNumber(),
      rorwa,
      roae,
      rorac,
    };
  });

  // 5. Totais e Indicadores Consolidados da Operação
  const totalCount = new Decimal(months.length);
  const totalAverageRwa = totalRwaSum.div(totalCount);
  const totalAverageRegCapital = totalRegCapitalSum.div(totalCount);
  const totalAverageCer = totalCerSum.div(totalCount);
  const totalBdiAnnualized = totalBdi.times(MONTHS_PER_YEAR).div(totalCount);

  const totalRorwa = totalAverageRwa.gt(0)
    ? totalBdiAnnualized.div(totalAverageRwa).toNumber()
    : 0;
  const totalRoae = totalAverageRegCapital.gt(0)
    ? totalBdiAnnualized.div(totalAverageRegCapital).toNumber()
    : 0;
  const totalRorac = totalAverageCer.gt(0)
    ? totalBdiAnnualized.div(totalAverageCer).toNumber()
    : 0;

  return {
    monthly,
    annual,
    totals: {
      mob: totalMob.toNumber(),
      pdd: totalPdd.toNumber(),
      mol: totalMol.toNumber(),
      expenses: totalExpenses.toNumber(),
      bai: totalBai.toNumber(),
      remK: totalRemK.toNumber(),
      taxes: totalTaxes.toNumber(),
      bdi: totalBdi.toNumber(),
      economicProfit: totalEconomicProfit.toNumber(),
      averageRwa: totalAverageRwa.toNumber(),
      averageRegCapital: totalAverageRegCapital.toNumber(),
      averageCer: totalAverageCer.toNumber(),
      rorwa: totalRorwa,
      roae: totalRoae,
      rorac: totalRorac,
    },
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Agregação Ponderada de Portfólio
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Calcula os indicadores consolidados de um portfólio de operações:
 *  - RoRWA_Portfolio = ∑(BDI_anual_i) / ∑(RWA_medio_i)
 *  - ROAE_Portfolio  = ∑(BDI_anual_i) / ∑(CapReg_medio_i)
 *  - RORAC_Portfolio = ∑(BDI_anual_i) / ∑(CER_medio_i)
 *
 * Aceita tanto resultados completos (`OperationReturnsSummary`) quanto resumos
 * leves (`PortfolioOperationSummaryInput`).
 */
export function calculatePortfolioReturns(
  operations: ReadonlyArray<OperationReturnsSummary | PortfolioOperationSummaryInput>
): PortfolioReturnsSummary {
  if (operations.length === 0) {
    return {
      operationsCount: 0,
      totalAnnualizedBdi: 0,
      totalBdi: 0,
      totalMob: 0,
      totalEconomicProfit: 0,
      totalAverageRwa: 0,
      totalAverageRegCapital: 0,
      totalAverageCer: 0,
      rorwa: 0,
      roae: 0,
      rorac: 0,
    };
  }

  let totalAnnualizedBdi = new Decimal(0);
  let totalBdi = new Decimal(0);
  let totalMob = new Decimal(0);
  let totalEconomicProfit = new Decimal(0);
  let totalAverageRwa = new Decimal(0);
  let totalAverageRegCapital = new Decimal(0);
  let totalAverageCer = new Decimal(0);

  for (let i = 0; i < operations.length; i++) {
    const op = operations[i];

    let bdiVal: number;
    let monthsCountVal: number;
    let avgRwaVal: number;
    let avgRegCapVal: number;
    let avgCerVal: number;
    let ecoProfitVal: number;
    let mobVal: number;

    if (isOperationReturnsSummary(op)) {
      bdiVal = op.totals.bdi;
      monthsCountVal = op.monthly.length;
      avgRwaVal = op.totals.averageRwa;
      avgRegCapVal = op.totals.averageRegCapital;
      avgCerVal = op.totals.averageCer;
      ecoProfitVal = op.totals.economicProfit;
      mobVal = op.totals.mob;
    } else {
      bdiVal = op.bdi;
      monthsCountVal = op.monthsCount;
      avgRwaVal = op.averageRwa;
      avgRegCapVal = op.averageRegCapital;
      avgCerVal = op.averageCer ?? 0;
      ecoProfitVal = op.economicProfit ?? 0;
      mobVal = op.mob ?? 0;
    }

    assertFiniteNumber(bdiVal, `operations[${i}].bdi`);
    assertNonNegative(monthsCountVal, `operations[${i}].monthsCount`);
    assertNonNegative(avgRwaVal, `operations[${i}].averageRwa`);
    assertNonNegative(avgRegCapVal, `operations[${i}].averageRegCapital`);
    assertNonNegative(avgCerVal, `operations[${i}].averageCer`);
    assertFiniteNumber(ecoProfitVal, `operations[${i}].economicProfit`);
    assertFiniteNumber(mobVal, `operations[${i}].mob`);

    const bdi = new Decimal(bdiVal);
    const annualizedBdi =
      monthsCountVal > 0
        ? bdi.times(MONTHS_PER_YEAR).div(monthsCountVal)
        : new Decimal(0);

    totalAnnualizedBdi = totalAnnualizedBdi.plus(annualizedBdi);
    totalBdi = totalBdi.plus(bdi);
    totalMob = totalMob.plus(mobVal);
    totalEconomicProfit = totalEconomicProfit.plus(ecoProfitVal);
    totalAverageRwa = totalAverageRwa.plus(avgRwaVal);
    totalAverageRegCapital = totalAverageRegCapital.plus(avgRegCapVal);
    totalAverageCer = totalAverageCer.plus(avgCerVal);
  }

  const rorwa = totalAverageRwa.gt(0)
    ? totalAnnualizedBdi.div(totalAverageRwa).toNumber()
    : 0;
  const roae = totalAverageRegCapital.gt(0)
    ? totalAnnualizedBdi.div(totalAverageRegCapital).toNumber()
    : 0;
  const rorac = totalAverageCer.gt(0)
    ? totalAnnualizedBdi.div(totalAverageCer).toNumber()
    : 0;

  return {
    operationsCount: operations.length,
    totalAnnualizedBdi: totalAnnualizedBdi.toNumber(),
    totalBdi: totalBdi.toNumber(),
    totalMob: totalMob.toNumber(),
    totalEconomicProfit: totalEconomicProfit.toNumber(),
    totalAverageRwa: totalAverageRwa.toNumber(),
    totalAverageRegCapital: totalAverageRegCapital.toNumber(),
    totalAverageCer: totalAverageCer.toNumber(),
    rorwa,
    roae,
    rorac,
  };
}
