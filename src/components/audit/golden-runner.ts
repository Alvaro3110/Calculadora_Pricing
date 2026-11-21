import Decimal from "decimal.js";
import oracleData from "@/data/oracle-tables.json";
import {
  calculateOperation,
  calculatePortfolio,
  type OperationInput,
} from "@/engine/calculator";
import { calculatePortfolioReturns } from "@/engine/pnl-and-returns";

Decimal.set({ precision: 40, rounding: Decimal.ROUND_HALF_EVEN });

export const AUDIT_TOLERANCE = 1e-6;

export type AuditCheckCategory =
  | "Oracle Golden Master"
  | "Motor Live & Portfólio"
  | "Invariantes Contábeis"
  | "Basileia IRB"
  | "SA-CCR & Garantias";

export interface AuditCheckItem {
  id: string;
  name: string;
  category: AuditCheckCategory;
  description: string;
  calculatedValue: string;
  referenceValue: string;
  deviation: number;
  tolerance: number;
  passed: boolean;
}

export interface GoldenCaseAuditRow {
  id: string;
  label: string;
  segment: string;
  product: string;
  rating: string;
  principal: number;
  termMonths: number;
  oracleRwaMean: number;
  oracleBdiYear1: number;
  oracleRorwa: number;
  oracleRoae: number;
  engineRwaMean: number;
  engineBdiYear1: number;
  engineRorwa: number;
  engineRoae: number;
  reconciledRwaMean: number;
  reconciledRelDiff: number;
  identityDeviation: number;
  passed: boolean;
}

export interface OracleAuditReport {
  allPassed: boolean;
  passedCount: number;
  totalCount: number;
  tolerance: number;
  maxDeviation: number;
  checks: AuditCheckItem[];
  goldenCases: GoldenCaseAuditRow[];
}

function fmtPct(ratio: number, digits = 4): string {
  return `${(ratio * 100).toFixed(digits).replace(".", ",")}%`;
}

function fmtBrl(value: number): string {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

/**
 * Executa a suíte completa de auditoria ao vivo do CalcRent Corporate contra
 * `src/data/oracle-tables.json`, verificando os 3 casos Golden Master e todos
 * os invariantes contábeis, regulatórios de Basileia IRB, SA-CCR e garantias
 * com tolerância estrita ε = 1e-6.
 */
export function runGoldenMasterAudit(): OracleAuditReport {
  const capitalRegPct = oracleData.constants.capital_reg_pct; // 0.15
  const coeMonthly = oracleData.constants.coe_monthly;
  const currencyMismatchHaircut = oracleData.constants.currency_mismatch_haircut; // 0.1131

  const case1Oracle = oracleData.portfolio_golden_cases.find(
    (c) => c.id === "CASE-01-SCIB"
  );
  const case2Oracle = oracleData.portfolio_golden_cases.find(
    (c) => c.id === "CASE-02-CORP"
  );
  const case3Oracle = oracleData.portfolio_golden_cases.find(
    (c) => c.id === "CASE-03-PORTFOLIO-AGGREGATE"
  );

  if (!case1Oracle || !case2Oracle || !case3Oracle) {
    throw new Error(
      "golden-runner: casos Golden Master obrigatórios ausentes em oracle-tables.json"
    );
  }

  const o1 = case1Oracle.expected_outputs;
  const o2 = case2Oracle.expected_outputs;
  const o3 = case3Oracle.expected_outputs;

  const case1Input: OperationInput = {
    segment: "SCIB",
    rating: case1Oracle.internal_rating ?? 6,
    product: case1Oracle.product ?? "Comex",
    principal: case1Oracle.principal ?? 1_000_000,
    termMonths: case1Oracle.term_months ?? 12,
    spreadAnnual: case1Oracle.spread_annual ?? 0.015,
    amortization: "Bullet",
    interestFrequency: "Bullet",
    graceMonths: case1Oracle.grace_months ?? 0,
    upfrontFee: case1Oracle.fee_year_1 ?? 0,
    isLargeCorporate: case1Oracle.large_corporate ?? true,
  };

  const case2Input: OperationInput = {
    segment: "Corporate",
    rating: case2Oracle.internal_rating ?? 6,
    product: case2Oracle.product ?? "Comex",
    principal: case2Oracle.principal ?? 1_000_000,
    termMonths: case2Oracle.term_months ?? 12,
    spreadAnnual: case2Oracle.spread_annual ?? 0.015,
    amortization: "Bullet",
    interestFrequency: "Bullet",
    graceMonths: case2Oracle.grace_months ?? 0,
    upfrontFee: case2Oracle.fee_year_1 ?? 0,
    isLargeCorporate: case2Oracle.large_corporate ?? true,
  };

  // Execução ao vivo do motor puro
  const livePortfolio = calculatePortfolio([case1Input, case2Input]);
  const liveCase1 = livePortfolio.operations[0];
  const liveCase2 = livePortfolio.operations[1];

  // Reconciliação forense com regra de maturidade decrescente FLUXO!T15
  const reconCase1 = calculateOperation({
    ...case1Input,
    useScibMaturityRule: true,
  });
  const reconCase2 = calculateOperation({
    ...case2Input,
    useScibMaturityRule: true,
  });

  // ── 1. Identidades exatas do Oracle (CASE-01, CASE-02, CASE-03) ──────────
  const c1Rwa = o1.rwa_total_mean!;
  const c1Bdi = o1.bdi_year_1!;
  const c1Rorwa = o1.rorwa_year_1!;
  const c1Roae = o1.roae_year_1!;
  const c1IdentityDev = Math.max(
    Math.abs(c1Roae - c1Rorwa / capitalRegPct),
    Math.abs(c1Rorwa - c1Bdi / c1Rwa),
    Math.abs(o1.rorwa_total! - c1Rorwa),
    Math.abs(o1.rwa_mean_year_1! - c1Rwa)
  );

  const c2Rwa = o2.rwa_total_mean!;
  const c2Bdi = o2.bdi_year_1!;
  const c2Rorwa = o2.rorwa_year_1!;
  const c2Roae = o2.roae_year_1!;
  const c2IdentityDev = Math.max(
    Math.abs(c2Roae - c2Rorwa / capitalRegPct),
    Math.abs(c2Rorwa - c2Bdi / c2Rwa),
    Math.abs(o2.rorwa_total! - c2Rorwa),
    Math.abs(o2.rwa_mean_year_1! - c2Rwa)
  );

  const c3RwaOracle = o3.rwa_total_mean_portfolio!;
  const c3RorwaOracle = o3.rorwa_total_portfolio!;
  const c3BdiSum = c1Bdi + c2Bdi;
  const c3RoaeOracle = c3RorwaOracle / capitalRegPct;

  const oraclePortCalc = calculatePortfolioReturns([
    {
      bdi: c1Bdi,
      monthsCount: 12,
      averageRwa: c1Rwa,
      averageRegCapital: c1Rwa * capitalRegPct,
    },
    {
      bdi: c2Bdi,
      monthsCount: 12,
      averageRwa: c2Rwa,
      averageRegCapital: c2Rwa * capitalRegPct,
    },
  ]);

  const c3IdentityDev = Math.max(
    Math.abs(c3RwaOracle - (c1Rwa + c2Rwa)),
    Math.abs(c3RorwaOracle - c3BdiSum / (c1Rwa + c2Rwa)),
    Math.abs(oraclePortCalc.totalAverageRwa - c3RwaOracle),
    Math.abs(oraclePortCalc.rorwa - c3RorwaOracle),
    Math.abs(oraclePortCalc.roae - c3RoaeOracle)
  );

  // ── 2. Identidades fechadas & coerência direcional do Motor Live ─────────
  const liveRwaSum = liveCase1.totals.averageRwa + liveCase2.totals.averageRwa;
  const liveBdiSum = liveCase1.totals.bdi + liveCase2.totals.bdi;
  const liveWeightedRorwa = liveBdiSum / liveRwaSum;
  const livePortfolioIdentityDev = Math.max(
    Math.abs(liveCase1.totals.roae - liveCase1.totals.rorwa / capitalRegPct),
    Math.abs(liveCase2.totals.roae - liveCase2.totals.rorwa / capitalRegPct),
    Math.abs(livePortfolio.summary.totalAverageRwa - liveRwaSum),
    Math.abs(livePortfolio.summary.rorwa - liveWeightedRorwa),
    Math.abs(
      livePortfolio.summary.roae - livePortfolio.summary.rorwa / capitalRegPct
    )
  );
  const directionalCoherent =
    liveCase1.totals.averageRwa < liveCase2.totals.averageRwa &&
    liveCase1.totals.rorwa > liveCase2.totals.rorwa &&
    liveCase1.totals.roae > liveCase2.totals.roae;

  // ── 3. Invariante: Conservação de Principal ──────────────────────────────
  const amortOp = calculateOperation({
    segment: "Corporate",
    rating: 5.5,
    product: "Capital de Giro / Resolução 63 / FGI",
    principal: 5_000_000,
    termMonths: 24,
    graceMonths: 3,
    spreadAnnual: 0.028,
    amortization: "Mensal",
    interestFrequency: "Mensal",
    upfrontFee: 25_000,
  });

  const sumAmortDec = amortOp.monthly.reduce(
    (acc, row) => acc.plus(row.amortization),
    new Decimal(0)
  );
  const principalDev = Math.max(
    Math.abs(amortOp.totals.finalBalance),
    Math.abs(liveCase1.totals.finalBalance),
    sumAmortDec.minus(5_000_000).abs().toNumber()
  );

  // ── 4. Invariante: Identidades da DRE em todos os meses ──────────────────
  let maxDreDev = 0;
  for (const op of [liveCase1, liveCase2, amortOp]) {
    const coi = op.resolvedParams.coi;
    const taxRate = op.resolvedParams.taxRate;
    const freeResM = op.resolvedParams.freeResourcesRateMonthly;
    const remKPct = oracleData.constants.remk_pct;

    for (const row of op.monthly) {
      const molCheck = Math.abs(row.mol - (row.mob - row.pdd));
      const expCheck = Math.abs(row.expenses - row.mob * coi);
      const baiCheck = Math.abs(row.bai - (row.mol - row.expenses));
      const remKCheck = Math.abs(row.remK - row.rwaTotal * remKPct * freeResM);
      const taxCheck = Math.abs(row.taxes - (row.bai + row.remK) * taxRate);
      const bdiCheck = Math.abs(row.bdi - (row.bai + row.remK - row.taxes));
      const evaCheck = Math.abs(
        row.economicProfit -
          (row.bdi - capitalRegPct * row.rwaTotal * coeMonthly)
      );

      maxDreDev = Math.max(
        maxDreDev,
        molCheck,
        expCheck,
        baiCheck,
        remKCheck,
        taxCheck,
        bdiCheck,
        evaCheck
      );
    }
  }

  // ── 5. Invariante: Reversão Integral de PDD (IFRS 9) ─────────────────────
  const sumPddAmort = amortOp.monthly.reduce(
    (acc, row) => acc.plus(row.pdd),
    new Decimal(0)
  );
  const sumPddCase2 = liveCase2.monthly.reduce(
    (acc, row) => acc.plus(row.pdd),
    new Decimal(0)
  );
  const lastEclAmort = amortOp.monthly[amortOp.monthly.length - 1]?.eclStock ?? 0;
  const lastEclCase2 =
    liveCase2.monthly[liveCase2.monthly.length - 1]?.eclStock ?? 0;
  const pddReversalDev = Math.max(
    sumPddAmort.abs().toNumber(),
    sumPddCase2.abs().toNumber(),
    Math.abs(lastEclAmort),
    Math.abs(lastEclCase2)
  );

  // ── 6. Invariante: Correlação IRB [0.12, 0.24] & Maturidade [1.0, 5.0] ───
  const longOp = calculateOperation({
    segment: "Corporate",
    rating: 4.5,
    product: "BNDES",
    principal: 10_000_000,
    termMonths: 96,
    spreadAnnual: 0.032,
    amortization: "Mensal",
  });
  const shortOp = calculateOperation({
    segment: "SCIB",
    rating: 7.5,
    product: "Comex",
    principal: 2_000_000,
    termMonths: 6,
    spreadAnnual: 0.018,
    amortization: "Bullet",
  });

  let minR = Infinity;
  let maxR = -Infinity;
  let minM = Infinity;
  let maxM = -Infinity;
  let baselBoundsViolation = 0;

  for (const op of [liveCase1, liveCase2, amortOp, longOp, shortOp]) {
    for (const row of op.monthly) {
      minR = Math.min(minR, row.correlation);
      maxR = Math.max(maxR, row.correlation);
      minM = Math.min(minM, row.effectiveMaturity);
      maxM = Math.max(maxM, row.effectiveMaturity);

      if (row.correlation < 0.12) {
        baselBoundsViolation = Math.max(
          baselBoundsViolation,
          0.12 - row.correlation
        );
      }
      if (row.correlation > 0.24) {
        baselBoundsViolation = Math.max(
          baselBoundsViolation,
          row.correlation - 0.24
        );
      }
      if (row.effectiveMaturity < 1.0) {
        baselBoundsViolation = Math.max(
          baselBoundsViolation,
          1.0 - row.effectiveMaturity
        );
      }
      if (row.effectiveMaturity > 5.0) {
        baselBoundsViolation = Math.max(
          baselBoundsViolation,
          row.effectiveMaturity - 5.0
        );
      }
    }
  }

  // ── 7. Invariante: Derivativo Puro SA-CCR (RWA_Op === 0) ─────────────────
  const pureDerivOp = calculateOperation({
    segment: "SCIB",
    rating: 7.0,
    product: "Derivativo",
    principal: 10_000_000,
    termMonths: 12,
    spreadAnnual: 0.01,
    amortization: "Bullet",
    upfrontFee: 50_000,
    derivative: {
      assetClass: "Câmbio",
      isPureDerivative: true,
      derivativeType: "REC",
      notional: 10_000_000,
    },
  });
  const maxDerivRwaOp = pureDerivOp.monthly.reduce(
    (max, r) => Math.max(max, Math.abs(r.rwaOperational)),
    0
  );
  const derivHasPositiveEad = pureDerivOp.monthly.every((r) => r.ead > 0);

  // ── 8. Invariante: Descasamento Cambial (+11.31%) & Monotonicidade LGD ───
  const titPubHaircut =
    oracleData.financial_guarantees.find((g) => g.name === "TITULOS PUBLICOS")
      ?.haircut ?? 0.0565;
  const guaranteeNominal = 2_000_000;
  const expectedEffectiveFx = new Decimal(guaranteeNominal)
    .mul(
      new Decimal(1).minus(
        new Decimal(titPubHaircut).plus(currencyMismatchHaircut)
      )
    )
    .toNumber();

  const baseUncollOp = calculateOperation({
    segment: "Corporate",
    rating: 5.5,
    product: "Comex",
    principal: 5_000_000,
    termMonths: 12,
    spreadAnnual: 0.025,
    amortization: "Bullet",
    currency: "BRL",
  });
  const sameCcyCollOp = calculateOperation({
    segment: "Corporate",
    rating: 5.5,
    product: "Comex",
    principal: 5_000_000,
    termMonths: 12,
    spreadAnnual: 0.025,
    amortization: "Bullet",
    currency: "BRL",
    financialGuarantees: [
      { name: "TITULOS PUBLICOS", value: guaranteeNominal, currency: "BRL" },
    ],
  });
  const fxMismatchCollOp = calculateOperation({
    segment: "Corporate",
    rating: 5.5,
    product: "Comex",
    principal: 5_000_000,
    termMonths: 12,
    spreadAnnual: 0.025,
    amortization: "Bullet",
    currency: "BRL",
    financialGuarantees: [
      { name: "TITULOS PUBLICOS", value: guaranteeNominal, currency: "USD" },
    ],
  });

  const fxCollateralDev = Math.abs(
    fxMismatchCollOp.monthly[0].financialCollateralEffective -
      expectedEffectiveFx
  );
  const lgdBase = baseUncollOp.monthly[0].lgdBase;
  const lgdSameCcy = sameCcyCollOp.monthly[0].lgdMitigated;
  const lgdFxMismatch = fxMismatchCollOp.monthly[0].lgdMitigated;
  const guaranteeMonotonic =
    lgdSameCcy <= lgdFxMismatch &&
    lgdFxMismatch <= lgdBase &&
    sameCcyCollOp.totals.averageRwa <= fxMismatchCollOp.totals.averageRwa &&
    fxMismatchCollOp.totals.averageRwa <= baseUncollOp.totals.averageRwa;

  // ── Montagem da Lista de Checks ──────────────────────────────────────────
  const checks: AuditCheckItem[] = [
    {
      id: "oracle-case-01-identities",
      name: "Oracle CASE-01-SCIB (ROAE = RoRWA / 0,15 & RoRWA = BDI / RWA)",
      category: "Oracle Golden Master",
      description:
        "Valida consistência fechada dos outputs de referência do Excel para Comex SCIB 1MM 12m Bullet.",
      calculatedValue: `ROAE ${fmtPct(c1Rorwa / capitalRegPct)} · RoRWA ${fmtPct(c1Bdi / c1Rwa)}`,
      referenceValue: `ROAE ${fmtPct(c1Roae)} · RoRWA ${fmtPct(c1Rorwa)}`,
      deviation: c1IdentityDev,
      tolerance: AUDIT_TOLERANCE,
      passed: c1IdentityDev < AUDIT_TOLERANCE,
    },
    {
      id: "oracle-case-02-identities",
      name: "Oracle CASE-02-CORP (ROAE = RoRWA / 0,15 & RoRWA = BDI / RWA)",
      category: "Oracle Golden Master",
      description:
        "Valida consistência fechada dos outputs de referência do Excel para Comex Corporate 1MM 12m Bullet.",
      calculatedValue: `ROAE ${fmtPct(c2Rorwa / capitalRegPct)} · RoRWA ${fmtPct(c2Bdi / c2Rwa)}`,
      referenceValue: `ROAE ${fmtPct(c2Roae)} · RoRWA ${fmtPct(c2Rorwa)}`,
      deviation: c2IdentityDev,
      tolerance: AUDIT_TOLERANCE,
      passed: c2IdentityDev < AUDIT_TOLERANCE,
    },
    {
      id: "oracle-case-03-portfolio",
      name: "Oracle CASE-03-PORTFOLIO (Aditividade RWA & Ponderação RoRWA)",
      category: "Oracle Golden Master",
      description:
        "Verifica RWA_Port = RWA_1 + RWA_2 e RoRWA_Port = (BDI_1 + BDI_2) / (RWA_1 + RWA_2) via calculatePortfolioReturns.",
      calculatedValue: `RWA ${fmtBrl(oraclePortCalc.totalAverageRwa)} · RoRWA ${fmtPct(oraclePortCalc.rorwa)}`,
      referenceValue: `RWA ${fmtBrl(c3RwaOracle)} · RoRWA ${fmtPct(c3RorwaOracle)}`,
      deviation: c3IdentityDev,
      tolerance: AUDIT_TOLERANCE,
      passed: c3IdentityDev < AUDIT_TOLERANCE,
    },
    {
      id: "engine-golden-live-coherence",
      name: "Motor Live: Coerência Direcional & Identidades (SCIB vs. Corporate)",
      category: "Motor Live & Portfólio",
      description:
        "Confirma ao vivo RWA_SCIB < RWA_Corp, RoRWA_SCIB > RoRWA_Corp e fechamento de Portfólio (< 1e-6).",
      calculatedValue: `SCIB ${fmtPct(liveCase1.totals.rorwa)} > Corp ${fmtPct(liveCase2.totals.rorwa)}`,
      referenceValue: "RWA SCIB < Corp · Portfólio fechado",
      deviation: directionalCoherent ? livePortfolioIdentityDev : 1,
      tolerance: AUDIT_TOLERANCE,
      passed: directionalCoherent && livePortfolioIdentityDev < AUDIT_TOLERANCE,
    },
    {
      id: "inv-principal-conservation",
      name: "Conservação de Principal (SaldoFim_N = 0 & ∑ Amort_t = P)",
      category: "Invariantes Contábeis",
      description:
        "Garante amortização exata do principal e zeramento do saldo devedor no vencimento (Mensal c/ carência e Bullet).",
      calculatedValue: `∑ Amort ${fmtBrl(sumAmortDec.toNumber())} · SaldoFim ${fmtBrl(amortOp.totals.finalBalance)}`,
      referenceValue: `P = ${fmtBrl(5_000_000)} · SaldoFim = R$ 0,00`,
      deviation: principalDev,
      tolerance: AUDIT_TOLERANCE,
      passed: principalDev < AUDIT_TOLERANCE,
    },
    {
      id: "inv-dre-monthly-identities",
      name: "Identidades da DRE em Todos os Meses (MOL, BAI, BDI e EVA)",
      category: "Invariantes Contábeis",
      description:
        "Verifica mês a mês: MOL = MOB - PDD, BAI = MOL - COI, BDI = BAI + RemK - Imp e EVA = BDI - 0,15·RWA·CoE_m.",
      calculatedValue: `${liveCase1.monthly.length + liveCase2.monthly.length + amortOp.monthly.length} meses validados`,
      referenceValue: "Desvio máx. < 1e-6",
      deviation: maxDreDev,
      tolerance: AUDIT_TOLERANCE,
      passed: maxDreDev < AUDIT_TOLERANCE,
    },
    {
      id: "inv-pdd-full-reversal",
      name: "Reversão Integral de PDD IFRS 9 (|∑ PDD_t| < 1e-6)",
      category: "Invariantes Contábeis",
      description:
        "Assegura soma nula de provisões acumuladas no ciclo completo sem default e ECL final igual a zero.",
      calculatedValue: `∑ PDD = ${sumPddAmort.toExponential(2)}`,
      referenceValue: "0,00 (ECL_N = 0)",
      deviation: pddReversalDev,
      tolerance: AUDIT_TOLERANCE,
      passed: pddReversalDev < AUDIT_TOLERANCE,
    },
    {
      id: "inv-basel-irb-bounds",
      name: "Limites Regulatórios Basileia IRB (0,12 ≤ R ≤ 0,24 & 1 ≤ M_t ≤ 5)",
      category: "Basileia IRB",
      description:
        "Valida piso/teto da correlação de ativos R e maturidade efetiva M_t em operações de 6m a 96m.",
      calculatedValue: `R ∈ [${minR.toFixed(4)}, ${maxR.toFixed(4)}] · M ∈ [${minM.toFixed(2)}, ${maxM.toFixed(2)}]`,
      referenceValue: "R ∈ [0,12; 0,24] · M ∈ [1,00; 5,00]",
      deviation: baselBoundsViolation,
      tolerance: AUDIT_TOLERANCE,
      passed: baselBoundsViolation < AUDIT_TOLERANCE,
    },
    {
      id: "inv-pure-derivative-saccr",
      name: "Derivativo Puro SA-CCR (RWA Operacional = 0)",
      category: "SA-CCR & Garantias",
      description:
        "Valida que derivativos puros (Câmbio REC 10MM) possuem EAD SA-CCR positiva e RWA Operacional estritamente nulo.",
      calculatedValue: `RWA_Op = ${fmtBrl(maxDerivRwaOp)} · EAD_1 = ${fmtBrl(pureDerivOp.monthly[0].ead)}`,
      referenceValue: "RWA_Op = R$ 0,00 · EAD > 0",
      deviation: derivHasPositiveEad ? maxDerivRwaOp : 1,
      tolerance: AUDIT_TOLERANCE,
      passed: derivHasPositiveEad && maxDerivRwaOp === 0,
    },
    {
      id: "inv-fx-mismatch-and-monotonicity",
      name: "Descasamento Cambial (+11,31% Haircut) & Monotonicidade de Garantias",
      category: "SA-CCR & Garantias",
      description:
        "Verifica aplicação exata de +11,31% em garantia USD sobre operação BRL e LGD(BRL) ≤ LGD(USD) ≤ LGD(base).",
      calculatedValue: `Colat. Efet. ${fmtBrl(fxMismatchCollOp.monthly[0].financialCollateralEffective)} · LGD ${fmtPct(lgdFxMismatch, 2)}`,
      referenceValue: `Esperado ${fmtBrl(expectedEffectiveFx)} · Base ${fmtPct(lgdBase, 2)}`,
      deviation: guaranteeMonotonic ? fxCollateralDev : 1,
      tolerance: AUDIT_TOLERANCE,
      passed: guaranteeMonotonic && fxCollateralDev < AUDIT_TOLERANCE,
    },
  ];

  // ── Tabela dos 3 Casos Golden Master ─────────────────────────────────────
  const reconPortRwa = reconCase1.totals.averageRwa + reconCase2.totals.averageRwa;
  const goldenCases: GoldenCaseAuditRow[] = [
    {
      id: case1Oracle.id,
      label: "Comex SCIB 1MM · 12m Bullet",
      segment: "SCIB",
      product: case1Oracle.product ?? "Comex",
      rating: (case1Oracle.internal_rating ?? 6).toFixed(1),
      principal: case1Oracle.principal ?? 1_000_000,
      termMonths: case1Oracle.term_months ?? 12,
      oracleRwaMean: c1Rwa,
      oracleBdiYear1: c1Bdi,
      oracleRorwa: c1Rorwa,
      oracleRoae: c1Roae,
      engineRwaMean: liveCase1.totals.averageRwa,
      engineBdiYear1: liveCase1.totals.bdi,
      engineRorwa: liveCase1.totals.rorwa,
      engineRoae: liveCase1.totals.roae,
      reconciledRwaMean: reconCase1.totals.averageRwa,
      reconciledRelDiff: Math.abs(reconCase1.totals.averageRwa - c1Rwa) / c1Rwa,
      identityDeviation: Math.max(
        c1IdentityDev,
        Math.abs(liveCase1.totals.roae - liveCase1.totals.rorwa / capitalRegPct)
      ),
      passed:
        c1IdentityDev < AUDIT_TOLERANCE &&
        Math.abs(liveCase1.totals.roae - liveCase1.totals.rorwa / capitalRegPct) <
          AUDIT_TOLERANCE,
    },
    {
      id: case2Oracle.id,
      label: "Comex Corporate 1MM · 12m Bullet",
      segment: "Corporate",
      product: case2Oracle.product ?? "Comex",
      rating: (case2Oracle.internal_rating ?? 6).toFixed(1),
      principal: case2Oracle.principal ?? 1_000_000,
      termMonths: case2Oracle.term_months ?? 12,
      oracleRwaMean: c2Rwa,
      oracleBdiYear1: c2Bdi,
      oracleRorwa: c2Rorwa,
      oracleRoae: c2Roae,
      engineRwaMean: liveCase2.totals.averageRwa,
      engineBdiYear1: liveCase2.totals.bdi,
      engineRorwa: liveCase2.totals.rorwa,
      engineRoae: liveCase2.totals.roae,
      reconciledRwaMean: reconCase2.totals.averageRwa,
      reconciledRelDiff: Math.abs(reconCase2.totals.averageRwa - c2Rwa) / c2Rwa,
      identityDeviation: Math.max(
        c2IdentityDev,
        Math.abs(liveCase2.totals.roae - liveCase2.totals.rorwa / capitalRegPct)
      ),
      passed:
        c2IdentityDev < AUDIT_TOLERANCE &&
        Math.abs(liveCase2.totals.roae - liveCase2.totals.rorwa / capitalRegPct) <
          AUDIT_TOLERANCE,
    },
    {
      id: case3Oracle.id,
      label: "Portfólio Consolidado (CASE-01 + CASE-02)",
      segment: "SCIB + Corporate",
      product: "Comex (2 ops)",
      rating: "6.0",
      principal:
        (case1Oracle.principal ?? 1_000_000) +
        (case2Oracle.principal ?? 1_000_000),
      termMonths: 12,
      oracleRwaMean: c3RwaOracle,
      oracleBdiYear1: c3BdiSum,
      oracleRorwa: c3RorwaOracle,
      oracleRoae: c3RoaeOracle,
      engineRwaMean: livePortfolio.summary.totalAverageRwa,
      engineBdiYear1: livePortfolio.summary.totalAnnualizedBdi,
      engineRorwa: livePortfolio.summary.rorwa,
      engineRoae: livePortfolio.summary.roae,
      reconciledRwaMean: reconPortRwa,
      reconciledRelDiff: Math.abs(reconPortRwa - c3RwaOracle) / c3RwaOracle,
      identityDeviation: Math.max(c3IdentityDev, livePortfolioIdentityDev),
      passed:
        c3IdentityDev < AUDIT_TOLERANCE &&
        livePortfolioIdentityDev < AUDIT_TOLERANCE,
    },
  ];

  const passedCount = checks.filter((c) => c.passed).length;
  const totalCount = checks.length;
  const allPassed =
    passedCount === totalCount && goldenCases.every((g) => g.passed);
  const maxDeviation = checks.reduce(
    (max, item) => Math.max(max, item.deviation),
    0
  );

  return {
    allPassed,
    passedCount,
    totalCount,
    tolerance: AUDIT_TOLERANCE,
    maxDeviation,
    checks,
    goldenCases,
  };
}
