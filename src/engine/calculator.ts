/**
 * src/engine/calculator.ts
 *
 * Orquestrador unificado do motor matemático CalcRent Corporate (FEAT-07).
 * Integra de forma determinística e em alta precisão (Decimal.js):
 *   1. Lookups paramétricos do Excel Oracle (src/data/oracle-tables.json)
 *   2. Cronograma financeiro mensal (src/engine/schedule.ts)
 *   3. EAD (Crédito, SA-CCR Derivativos, Leasing) e mitigação de garantias
 *      financeiras (com descasamento cambial +11.31%) e pessoais por tranches
 *      (src/engine/risk-and-capital.ts)
 *   4. RWA Regulatório (IRB Basileia, STD, Leasing) e Operacional (src/engine/rwa.ts)
 *   5. DRE Gerencial, PDD IFRS 9 com reversão integral, CER, EVA e Rentabilidade
 *      individual e de Portfólio (src/engine/pnl-and-returns.ts)
 *
 * 100% TypeScript puro (`strict: true`) — ZERO imports de React, Next ou UI.
 */

import Decimal from 'decimal.js';
import oracleData from '@/data/oracle-tables.json';
import { annualToMonthly } from './math-utils';
import {
  generateSchedule,
  type AmortizationSystem,
  type InterestFrequency,
  type ScheduleResult,
} from './schedule';
import {
  calculateCreditEAD,
  calculateDerivativeEAD,
  calculateFinancialGuaranteeMitigation,
  applyPersonalGuaranteeSubstitution,
  type DerivativeAssetClass,
  type FinancialGuaranteeInput,
  type PersonalGuaranteeInput,
} from './risk-and-capital';
import {
  calculateSmeFactor,
  calculateLeasingEAD,
  calculateMonthlyRwa,
  SCIB_SEGMENT_MULTIPLIER,
  DEFAULT_SCALING_FACTOR,
} from './rwa';
import {
  calculatePnlAndReturns,
  calculatePortfolioReturns,
  getSegmentPnlParams,
  type PortfolioReturnsSummary,
} from './pnl-and-returns';
import type {
  SegmentName,
  RwaApproach,
  MonthlyPnlInput,
  AnnualPnlSummary,
  OperationReturnsSummary,
} from './types';

Decimal.set({ precision: 40, rounding: Decimal.ROUND_HALF_EVEN });

// ─────────────────────────────────────────────────────────────────────────────
// Tipos do Oracle e de Entrada/Saída
// ─────────────────────────────────────────────────────────────────────────────

export interface OracleRatingRow {
  rating: number;
  pd_ifrs9: number;
  pd_econ: number;
  pd_ifrs9_incorp: number;
  pd_econ_incorp: number;
  pd_rwa_scib: number;
  pd_rwa_corporate: number;
  pd_rwa_incorp: number;
}

export interface OracleProductRow {
  name: string;
  maturity: boolean;
  k2: number;
  lgd_irb: number;
  lgd_cer: number;
  lgd_ifrs9: number;
  lgd_ifrs9_cib: number;
}

export interface DerivativeOperationConfig {
  /** Classe de ativo regulatória SA-CCR */
  assetClass: DerivativeAssetClass;
  /**
   * Indica se é derivativo puro (zera RWA Operacional).
   * Padrão: true se produto === 'Derivativo', false caso contrário.
   */
  isPureDerivative?: boolean;
  /** Replacement Cost explícito (opcional; tem precedência sobre derivativeType) */
  replacementCost?: number;
  /** Regra padrão de RC quando replacementCost não é informado ('REC' | 'FULL' | 'ZERO') */
  derivativeType?: 'REC' | 'FULL' | 'ZERO';
  /** Nocional fixo do derivativo (opcional; padrão: SaldoIni_t do cronograma) */
  notional?: number;
}

export interface LeasingOperationConfig {
  /** Vetor mensal de contraprestações de leasing (tamanho N) */
  installments: number[];
  /** Valor Residual Garantido (VRG >= 0) */
  vrg: number;
  /** Taxa de desconto mensal para VP do Leasing (opcional; padrão: monthlyRate do spread) */
  monthlyDiscountRate?: number;
}

export interface OperationInput {
  /** Segmento do cliente (define COI, alíquota de impostos e modelo RWA padrão) */
  segment: SegmentName;
  /** Rating interno (0 a 9.3) para lookup de PDs em oracle-tables.json */
  rating: number;
  /** Nome do produto conforme oracle-tables.json */
  product: string;
  /** Principal da operação (P > 0) */
  principal: number;
  /** Prazo total em meses (1 <= N <= 180) */
  termMonths: number;
  /** Spread anual da operação (ex: 0.015 para 1.50% a.a.) */
  spreadAnnual: number;
  /** Sistema de amortização de principal */
  amortization: AmortizationSystem;
  /** Meses de carência de principal (0 <= C < N). Padrão: 0 */
  graceMonths?: number;
  /** Frequência de pagamento de juros em caixa. Padrão: 'Mensal' */
  interestFrequency?: InterestFrequency;
  /** Amortizações customizadas quando amortization === 'Irregular' */
  customAmortizations?: Record<number, number> | number[];
  /** Tarifa upfront apropriada no mês 1. Padrão: 0 */
  upfrontFee?: number;
  /** Tarifa recorrente mensal. Padrão: 0 */
  monthlyFee?: number;
  /** Limite total contratado (para cálculo de limite não utilizado). Padrão: principal */
  totalLimit?: number;
  /** Moeda da operação (padrão: 'BRL') */
  currency?: string;
  /** Se true (Large Corporate > 500 MM EUR), aplica LGD F-IRB 40% e zera CCF revolving */
  isLargeCorporate?: boolean;
  /** Faturamento anual em BRL (usado no Fator Pymes / SME) */
  turnoverBrl?: number;
  /** Faturamento anual em MM EUR (<= 50 MM EUR reduz correlação IRB R) */
  turnoverEur?: number;
  /** Ativa explicitamente o Fator Pymes / SME (padrão: true se turnoverBrl informado e não SCIB, senão false) */
  applySmeFactor?: boolean;
  /** Override opcional da PD regulatória IRB */
  pdOverride?: number;
  /** Override opcional da abordagem de RWA ('IRB' | 'STD' | 'LEASING') */
  rwaApproachOverride?: RwaApproach;
  /** Ponderador de risco na abordagem STD (padrão: 1.0 = 100%) */
  stdRiskWeight?: number;
  /** Aplica regra de maturidade SCIB ((N-t+1)/12 se <=12m, senão 2.5). Padrão: false */
  useScibMaturityRule?: boolean;
  /** Aplica piso/teto [1, 5] sobre a regra SCIB quando ativa. Padrão: false */
  enforceRegulatoryBounds?: boolean;
  /** Fator escalar regulatório IRB (padrão: 1.0 pós-2025; 1.06 pré-2025) */
  scalingFactor?: number;
  /** Override opcional do multiplicador de segmento (padrão: 1.10 para SCIB, 1.0 demais) */
  segmentMultiplierOverride?: number;
  /** Override opcional da taxa anual de remuneração de recursos livres (padrão Oracle: 1.90% a.a.) */
  taxaRemRecursosLivresAnnualOverride?: number;
  /** Override opcional do CCF sobre limite não utilizado */
  ccfUndrawn?: number;
  /** Override opcional de COI */
  coiOverride?: number;
  /** Override opcional da alíquota de impostos */
  taxRateOverride?: number;
  /** Override opcional do CoE anual */
  coeAnnualOverride?: number;
  /** Até 3 garantias financeiras elegíveis (descasamento cambial adiciona +11.31% de haircut) */
  financialGuarantees?: FinancialGuaranteeInput[];
  /** Garantia pessoal (Aval / Fiança) com substituição de PD/LGD por tranches */
  personalGuarantee?: PersonalGuaranteeInput;
  /** Configuração SA-CCR para derivativos puros ou combinados */
  derivative?: DerivativeOperationConfig;
  /** Configuração de contraprestações e VRG para operações de Leasing */
  leasing?: LeasingOperationConfig;
}

export interface OperationResolvedParams {
  segment: SegmentName;
  rating: number;
  product: string;
  currency: string;
  approach: RwaApproach;
  isPureDerivative: boolean;
  isLargeCorporate: boolean;
  isRevolvingProduct: boolean;
  pdRwa: number;
  pdIfrs9: number;
  pdEcon: number;
  ccf: number;
  ccfUndrawn: number;
  lgdIrbBase: number;
  lgdIfrs9Base: number;
  lgdCerBase: number;
  productHasMaturity: boolean;
  smeFactor: number;
  scalingFactor: number;
  segmentMultiplier: number;
  stdRiskWeight: number;
  monthlyRate: number;
  coi: number;
  taxRate: number;
  coeAnnual: number;
  coeMonthly: number;
  freeResourcesRateAnnual: number;
  freeResourcesRateMonthly: number;
}

export interface OperationMonthlyRow {
  // Cronograma
  month: number;
  year: number;
  beginningBalance: number;
  interest: number;
  interestPaid: number;
  amortization: number;
  payment: number;
  endingBalance: number;
  fee: number;
  undrawnLimit: number;
  isGracePeriod: boolean;
  // EAD e Mitigação
  eadCredit: number;
  eadDerivative: number;
  eadLeasing: number;
  ead: number;
  lgdBase: number;
  lgdMitigated: number;
  lgdIfrs9Mitigated: number;
  effectivePd: number;
  financialCollateralEffective: number;
  personalGuaranteeCoveredRatio: number;
  // RWA
  approach: RwaApproach;
  correlation: number;
  maturityB: number;
  effectiveMaturity: number;
  capitalRequirementK: number;
  smeFactor: number;
  rwaCredit: number;
  rwaOperational: number;
  rwaTotal: number;
  // DRE, PDD, Capital e EVA
  mob: number;
  eclStock: number;
  pdd: number;
  mol: number;
  expenses: number;
  bai: number;
  remK: number;
  taxes: number;
  bdi: number;
  regCapital: number;
  cer: number;
  costOfCapital: number;
  economicProfit: number;
}

export interface OperationTotals {
  // Cronograma
  totalAmortization: number;
  totalInterest: number;
  totalFees: number;
  totalPayment: number;
  averageBalance: number;
  finalBalance: number;
  // RWA
  averageRwaCredit: number;
  averageRwaOperational: number;
  averageRwa: number;
  // DRE e Retornos
  mob: number;
  pdd: number;
  mol: number;
  expenses: number;
  bai: number;
  remK: number;
  taxes: number;
  bdi: number;
  economicProfit: number;
  averageRegCapital: number;
  averageCer: number;
  rorwa: number;
  roae: number;
  rorac: number;
}

export interface OperationResult {
  input: OperationInput;
  resolvedParams: OperationResolvedParams;
  schedule: ScheduleResult;
  monthly: OperationMonthlyRow[];
  annual: AnnualPnlSummary[];
  totals: OperationTotals;
  /** Resumo compatível diretamente com `calculatePortfolioReturns` */
  returns: OperationReturnsSummary;
}

export interface PortfolioResult {
  operations: OperationResult[];
  summary: PortfolioReturnsSummary;
}

// ─────────────────────────────────────────────────────────────────────────────
// Constantes e Regras de Lookup do Oracle
// ─────────────────────────────────────────────────────────────────────────────

const MAX_FINANCIAL_GUARANTEES = 3;

const REVOLVING_PRODUCT_NAMES = new Set([
  'LINHA DE CRÉDITO (REVOLVING)',
  'CHEQUE EMPRESA',
  'CONTA GARANTIDA',
  'OUTROS ROTATIVOS',
]);

const STD_ONLY_PRODUCTS_CORPORATE = new Set([
  'STAND BY',
  'CICLO ESTENDIDO (NEGÓCIOS IMOBILIÁRIO)',
]);

const STD_ONLY_PRODUCTS_SCIB = new Set([
  'STAND BY',
  'PROJECT FINANCE',
  'PROJECT FINANCE INFRAESTRUTURA',
  'BANCO',
]);

/**
 * Busca a linha de rating (0 a 9.3) na tabela `ratings` do Excel Oracle.
 */
export function lookupRating(rating: number): OracleRatingRow {
  if (!Number.isFinite(rating) || rating < 0 || rating > 10) {
    throw new Error(
      `calculator: rating deve estar no intervalo [0, 9.3], recebido ${rating}`
    );
  }
  const targetTenths = Math.round(rating * 10);
  const match = oracleData.ratings.find(
    (row) => Math.round(row.rating * 10) === targetTenths
  );
  if (!match) {
    throw new Error(
      `calculator: rating ${rating} não encontrado em oracle-tables.json`
    );
  }
  return match;
}

/**
 * Busca os parâmetros do produto na tabela `products` do Excel Oracle.
 */
export function lookupProduct(productName: string): OracleProductRow {
  const normalized = productName.trim().toUpperCase();
  const match = oracleData.products.find(
    (p) => p.name.trim().toUpperCase() === normalized
  );
  if (!match) {
    throw new Error(
      `calculator: produto "${productName}" não encontrado em oracle-tables.json`
    );
  }
  return match;
}

/**
 * Identifica se o produto é uma linha rotativa / revolving.
 */
export function isRevolvingProductName(productName: string): boolean {
  return REVOLVING_PRODUCT_NAMES.has(productName.trim().toUpperCase());
}

/**
 * Resolve a abordagem regulatória de RWA ('IRB' | 'STD' | 'LEASING')
 * seguindo a precedência do Excel Oracle (`FLUXO!AE`).
 */
export function resolveRwaApproach(
  input: OperationInput,
  segmentDefaultModel: string
): RwaApproach {
  if (input.rwaApproachOverride) {
    return input.rwaApproachOverride;
  }

  if (input.leasing !== undefined) {
    return 'LEASING';
  }

  const prodUpper = input.product.trim().toUpperCase();

  if (input.segment === 'Corporate' && STD_ONLY_PRODUCTS_CORPORATE.has(prodUpper)) {
    return 'STD';
  }
  if (input.segment === 'SCIB' && STD_ONLY_PRODUCTS_SCIB.has(prodUpper)) {
    return 'STD';
  }

  return segmentDefaultModel === 'IRB' ? 'IRB' : 'STD';
}

// ─────────────────────────────────────────────────────────────────────────────
// Orquestrador Principal: calculateOperation
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Executa o cálculo ponta a ponta de uma operação no CalcRent Corporate:
 *   Schedule -> EAD (Crédito / SA-CCR / Leasing) -> Mitigação de Garantias
 *   (Financeiras + Pessoais por tranches) -> RWA (IRB / STD / Leasing + Op)
 *   -> DRE Gerencial, PDD IFRS 9, CER, EVA e Indicadores (RoRWA, ROAE, RORAC).
 */
export function calculateOperation(input: OperationInput): OperationResult {
  const financialGuarantees = input.financialGuarantees ?? [];
  if (financialGuarantees.length > MAX_FINANCIAL_GUARANTEES) {
    throw new Error(
      `calculator: máximo de ${MAX_FINANCIAL_GUARANTEES} garantias financeiras permitidas, recebido ${financialGuarantees.length}`
    );
  }

  const currency = (input.currency ?? 'BRL').trim().toUpperCase();
  const isLargeCorporate = Boolean(input.isLargeCorporate);

  // 1. Lookups do Oracle
  const segmentParams = getSegmentPnlParams(input.segment);
  const ratingRow = lookupRating(input.rating);
  const productRow = lookupProduct(input.product);
  const isRevolvingProduct = isRevolvingProductName(productRow.name);

  const approach = resolveRwaApproach(input, segmentParams.defaultModel);

  const isPureDerivative =
    input.derivative?.isPureDerivative ??
    productRow.name.trim().toUpperCase() === 'DERIVATIVO';

  // PD regulatória (SCIB vs Corporate) e PDs IFRS9 / Econômica
  const pdRwa =
    input.pdOverride !== undefined
      ? input.pdOverride
      : input.segment === 'SCIB'
        ? ratingRow.pd_rwa_scib
        : ratingRow.pd_rwa_corporate;

  if (approach === 'IRB' && (!Number.isFinite(pdRwa) || pdRwa <= 0 || pdRwa >= 1)) {
    throw new Error(
      `calculator: PD regulatória IRB deve estar em (0, 1) (rating 0..9.3 ou pdOverride), obtido ${pdRwa} para rating ${input.rating}`
    );
  }

  const pdIfrs9 = ratingRow.pd_ifrs9;
  const pdEcon = ratingRow.pd_econ;

  // LGD regulatória (Large Corporate F-IRB = 40.0%) e LGDs IFRS9 / CER
  const lgdIrbBase = isLargeCorporate
    ? oracleData.constants.lgd_large_corp_firb
    : productRow.lgd_irb;

  const lgdIfrs9Base =
    input.segment === 'SCIB' ? productRow.lgd_ifrs9_cib : productRow.lgd_ifrs9;

  const lgdCerBase = productRow.lgd_cer;

  // CCF do produto e CCF sobre limite não utilizado
  const ccf = productRow.k2;
  const resolvedCcfUndrawn =
    input.ccfUndrawn !== undefined
      ? input.ccfUndrawn
      : input.totalLimit !== undefined && isRevolvingProduct
        ? productRow.k2
        : 0;

  // Fator Pymes / SME
  const shouldApplySme =
    input.applySmeFactor !== undefined
      ? input.applySmeFactor
      : input.turnoverBrl !== undefined && input.segment !== 'SCIB';

  const smeFactor = calculateSmeFactor({
    exposureOrRevenueBrl: input.turnoverBrl ?? input.principal,
    applySmeFactor: shouldApplySme,
    isLargeCorporate,
  });

  const scalingFactor = input.scalingFactor ?? DEFAULT_SCALING_FACTOR;
  const segmentMultiplier =
    input.segmentMultiplierOverride !== undefined
      ? input.segmentMultiplierOverride
      : input.segment === 'SCIB'
        ? SCIB_SEGMENT_MULTIPLIER
        : 1.0;
  const stdRiskWeight = input.stdRiskWeight ?? 1.0;

  // 2. Cronograma Financeiro Mensal (1..N)
  const schedule = generateSchedule({
    principal: input.principal,
    termMonths: input.termMonths,
    annualRate: input.spreadAnnual,
    amortization: input.amortization,
    graceMonths: input.graceMonths,
    interestFrequency: input.interestFrequency,
    customAmortizations: input.customAmortizations,
    upfrontFee: input.upfrontFee,
    monthlyFee: input.monthlyFee,
    totalLimit: input.totalLimit,
  });

  const leasingSubApproach: 'IRB' | 'STD' =
    segmentParams.defaultModel === 'STD' ? 'STD' : 'IRB';

  if (
    approach === 'LEASING' &&
    leasingSubApproach === 'IRB' &&
    (!Number.isFinite(pdRwa) || pdRwa <= 0 || pdRwa >= 1)
  ) {
    throw new Error(
      `calculator: PD regulatória para Leasing (IRB) deve estar em (0, 1), obtido ${pdRwa}`
    );
  }

  // 3. Loop Mensal: EAD -> Garantias -> RWA -> Preparo da DRE
  interface IntermediateMonth {
    eadCredit: number;
    eadDerivative: number;
    eadLeasing: number;
    ead: number;
    lgdBase: number;
    lgdMitigated: number;
    lgdIfrs9Mitigated: number;
    effectivePd: number;
    financialCollateralEffective: number;
    personalGuaranteeCoveredRatio: number;
    approach: RwaApproach;
    correlation: number;
    maturityB: number;
    effectiveMaturity: number;
    capitalRequirementK: number;
    smeFactor: number;
    rwaCredit: number;
    rwaOperational: number;
    rwaTotal: number;
  }

  const intermediates: IntermediateMonth[] = [];
  const pnlInputs: MonthlyPnlInput[] = [];

  let sumRwaCreditDec = new Decimal(0);
  let sumRwaOpDec = new Decimal(0);

  for (let i = 0; i < schedule.months.length; i++) {
    const m = schedule.months[i];
    const t = m.month;

    // 3.1 EAD (Crédito, SA-CCR Derivativo, Leasing)
    let eadCredit = 0;
    let eadDerivative = 0;
    let eadLeasing = 0;
    let eadTotal = 0;
    let leasingMonthlyInput:
      | { remainingInstallments: number[]; vrg: number; monthlyRate: number }
      | undefined;

    if (approach === 'LEASING') {
      const remainingInstallments = input.leasing
        ? input.leasing.installments.slice(t - 1)
        : schedule.months.slice(t - 1).map((row) => row.payment);
      const vrg = input.leasing ? input.leasing.vrg : 0;
      const monthlyRate =
        input.leasing?.monthlyDiscountRate ?? schedule.monthlyRate;

      leasingMonthlyInput = {
        remainingInstallments,
        vrg,
        monthlyRate,
      };

      eadLeasing = calculateLeasingEAD(leasingMonthlyInput);
      eadTotal = eadLeasing;
    } else if (isPureDerivative && input.derivative) {
      const notional = input.derivative.notional ?? m.beginningBalance;
      const derivResult = calculateDerivativeEAD({
        notional,
        assetClass: input.derivative.assetClass,
        month: t,
        termMonths: input.termMonths,
        replacementCost: input.derivative.replacementCost,
        derivativeType: input.derivative.derivativeType,
      });
      eadDerivative = derivResult.ead;
      eadTotal = eadDerivative;
    } else {
      eadCredit = calculateCreditEAD({
        beginningBalance: m.beginningBalance,
        ccf,
        undrawnLimit: m.undrawnLimit,
        ccfUndrawn: resolvedCcfUndrawn,
        isLargeCorporateRevolving: isLargeCorporate && isRevolvingProduct,
      });

      if (input.derivative) {
        const notional = input.derivative.notional ?? m.beginningBalance;
        const derivResult = calculateDerivativeEAD({
          notional,
          assetClass: input.derivative.assetClass,
          month: t,
          termMonths: input.termMonths,
          replacementCost: input.derivative.replacementCost,
          derivativeType: input.derivative.derivativeType,
        });
        eadDerivative = derivResult.ead;
      }

      eadTotal = new Decimal(eadCredit).plus(eadDerivative).toNumber();
    }

    // 3.2 Mitigação por Garantias Financeiras (com +11.31% de descasamento cambial)
    const finMitIrb = calculateFinancialGuaranteeMitigation({
      ead: eadTotal,
      lgdBase: lgdIrbBase,
      operationCurrency: currency,
      guarantees: financialGuarantees,
    });

    const finMitIfrs9 = calculateFinancialGuaranteeMitigation({
      ead: eadTotal,
      lgdBase: lgdIfrs9Base,
      operationCurrency: currency,
      guarantees: financialGuarantees,
    });

    const lgdIrbMitigated = finMitIrb.mitigatedLgd;
    const lgdIfrs9Mitigated = finMitIfrs9.mitigatedLgd;

    // 3.3 Substituição de PD/LGD por Garantia Pessoal (Aval / Fiança) via tranches
    const effectiveBorrowerPd = pdRwa > 0 && pdRwa <= 1 ? pdRwa : 0.0003;
    const personalMit =
      input.personalGuarantee !== undefined
        ? applyPersonalGuaranteeSubstitution({
            ead: eadTotal,
            borrowerPd: effectiveBorrowerPd,
            borrowerLgd: lgdIrbMitigated,
            personalGuarantee: input.personalGuarantee,
          })
        : {
            substitutionApplied: false,
            coveredRatio: 0,
            effectivePd: pdRwa,
            effectiveLgd: lgdIrbMitigated,
            tranches: [
              {
                type: 'uncovered' as const,
                ead: eadTotal,
                weight: 1,
                pd: pdRwa,
                lgd: lgdIrbMitigated,
              },
            ],
          };

    // 3.4 Cálculo de RWA (somando RWA de Crédito de cada tranche quando há garantia pessoal)
    let rwaCreditDec = new Decimal(0);
    let rwaOperational = 0;
    let correlationDec = new Decimal(0);
    let maturityBDec = new Decimal(0);
    let capitalKDec = new Decimal(0);
    let effectiveMaturityVal = 1.0;

    if (approach === 'LEASING' && !personalMit.substitutionApplied) {
      const rwaRes = calculateMonthlyRwa({
        month: t,
        termMonths: input.termMonths,
        approach: 'LEASING',
        beginningBalance: m.beginningBalance,
        isPureDerivative,
        segment: input.segment,
        smeFactor,
        pd: leasingSubApproach === 'IRB' ? pdRwa : undefined,
        lgd: leasingSubApproach === 'IRB' ? lgdIrbMitigated : undefined,
        turnoverEur: input.turnoverEur,
        scalingFactor,
        segmentMultiplier,
        useScibMaturityRule: input.useScibMaturityRule,
        enforceRegulatoryBounds: input.enforceRegulatoryBounds,
        riskWeight: stdRiskWeight,
        leasingInput: leasingMonthlyInput,
        leasingSubApproach,
      });

      rwaCreditDec = new Decimal(rwaRes.rwaCredit);
      rwaOperational = rwaRes.rwaOperational;
      correlationDec = new Decimal(rwaRes.correlation);
      maturityBDec = new Decimal(rwaRes.maturityB);
      capitalKDec = new Decimal(rwaRes.capitalRequirementK);
      effectiveMaturityVal = rwaRes.effectiveMaturity;
    } else {
      const trancheApproach: 'IRB' | 'STD' =
        approach === 'LEASING' ? leasingSubApproach : approach;

      for (let trIdx = 0; trIdx < personalMit.tranches.length; trIdx++) {
        const tranche = personalMit.tranches[trIdx];
        const trRes = calculateMonthlyRwa({
          month: t,
          termMonths: input.termMonths,
          approach: trancheApproach,
          beginningBalance: m.beginningBalance,
          ead: tranche.ead,
          isPureDerivative,
          segment: input.segment,
          smeFactor,
          pd: trancheApproach === 'IRB' ? tranche.pd : undefined,
          lgd: trancheApproach === 'IRB' ? tranche.lgd : undefined,
          turnoverEur: input.turnoverEur,
          scalingFactor,
          segmentMultiplier,
          useScibMaturityRule: input.useScibMaturityRule,
          enforceRegulatoryBounds: input.enforceRegulatoryBounds,
          riskWeight: stdRiskWeight,
        });

        rwaCreditDec = rwaCreditDec.plus(trRes.rwaCredit);

        if (trIdx === 0) {
          // RWA Operacional é apurado uma única vez sobre o saldo inicial da operação
          rwaOperational = trRes.rwaOperational;
          effectiveMaturityVal = trRes.effectiveMaturity;
        }

        const w = new Decimal(tranche.weight);
        correlationDec = correlationDec.plus(w.mul(trRes.correlation));
        maturityBDec = maturityBDec.plus(w.mul(trRes.maturityB));
        capitalKDec = capitalKDec.plus(w.mul(trRes.capitalRequirementK));
      }
    }

    const rwaCredit = rwaCreditDec.toNumber();
    const rwaTotal = rwaCreditDec.plus(rwaOperational).toNumber();

    sumRwaCreditDec = sumRwaCreditDec.plus(rwaCreditDec);
    sumRwaOpDec = sumRwaOpDec.plus(rwaOperational);

    intermediates.push({
      eadCredit,
      eadDerivative,
      eadLeasing,
      ead: eadTotal,
      lgdBase: lgdIrbBase,
      lgdMitigated: personalMit.effectiveLgd,
      lgdIfrs9Mitigated,
      effectivePd: personalMit.effectivePd,
      financialCollateralEffective: finMitIrb.totalEffectiveCollateral,
      personalGuaranteeCoveredRatio: personalMit.coveredRatio,
      approach,
      correlation: correlationDec.toNumber(),
      maturityB: maturityBDec.toNumber(),
      effectiveMaturity: effectiveMaturityVal,
      capitalRequirementK: capitalKDec.toNumber(),
      smeFactor,
      rwaCredit,
      rwaOperational,
      rwaTotal,
    });

    pnlInputs.push({
      month: t,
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
    });
  }

  // 4. DRE Gerencial, PDD IFRS 9, CER, EVA e Rentabilidade
  const returns = calculatePnlAndReturns(pnlInputs, {
    segment: input.segment,
    coiOverride: input.coiOverride,
    taxRateOverride: input.taxRateOverride,
    coeAnnualOverride: input.coeAnnualOverride,
    freeResourcesRateAnnualOverride: input.taxaRemRecursosLivresAnnualOverride,
  });

  // 5. Consolidação das linhas mensais unificadas
  const monthly: OperationMonthlyRow[] = schedule.months.map((m, idx) => {
    const inter = intermediates[idx];
    const pnl = returns.monthly[idx];

    return {
      month: m.month,
      year: m.year,
      beginningBalance: m.beginningBalance,
      interest: m.interest,
      interestPaid: m.interestPaid,
      amortization: m.amortization,
      payment: m.payment,
      endingBalance: m.endingBalance,
      fee: m.fee,
      undrawnLimit: m.undrawnLimit,
      isGracePeriod: m.isGracePeriod,
      eadCredit: inter.eadCredit,
      eadDerivative: inter.eadDerivative,
      eadLeasing: inter.eadLeasing,
      ead: inter.ead,
      lgdBase: inter.lgdBase,
      lgdMitigated: inter.lgdMitigated,
      lgdIfrs9Mitigated: inter.lgdIfrs9Mitigated,
      effectivePd: inter.effectivePd,
      financialCollateralEffective: inter.financialCollateralEffective,
      personalGuaranteeCoveredRatio: inter.personalGuaranteeCoveredRatio,
      approach: inter.approach,
      correlation: inter.correlation,
      maturityB: inter.maturityB,
      effectiveMaturity: inter.effectiveMaturity,
      capitalRequirementK: inter.capitalRequirementK,
      smeFactor: inter.smeFactor,
      rwaCredit: inter.rwaCredit,
      rwaOperational: inter.rwaOperational,
      rwaTotal: inter.rwaTotal,
      mob: pnl.mob,
      eclStock: pnl.eclStock,
      pdd: pnl.pdd,
      mol: pnl.mol,
      expenses: pnl.expenses,
      bai: pnl.bai,
      remK: pnl.remK,
      taxes: pnl.taxes,
      bdi: pnl.bdi,
      regCapital: pnl.regCapital,
      cer: pnl.cer,
      costOfCapital: pnl.costOfCapital,
      economicProfit: pnl.economicProfit,
    };
  });

  const nMonthsDec = new Decimal(schedule.months.length);
  const coiResolved = input.coiOverride ?? segmentParams.coi;
  const taxRateResolved = input.taxRateOverride ?? segmentParams.taxRate;
  const coeAnnualResolved = input.coeAnnualOverride ?? oracleData.constants.coe_annual;
  const freeResourcesAnnualResolved =
    input.taxaRemRecursosLivresAnnualOverride ??
    oracleData.constants.taxa_rem_recursos_livres_annual;

  return {
    input,
    resolvedParams: {
      segment: input.segment,
      rating: ratingRow.rating,
      product: productRow.name,
      currency,
      approach,
      isPureDerivative,
      isLargeCorporate,
      isRevolvingProduct,
      pdRwa,
      pdIfrs9,
      pdEcon,
      ccf,
      ccfUndrawn: resolvedCcfUndrawn,
      lgdIrbBase,
      lgdIfrs9Base,
      lgdCerBase,
      productHasMaturity: productRow.maturity,
      smeFactor,
      scalingFactor,
      segmentMultiplier,
      stdRiskWeight,
      monthlyRate: schedule.monthlyRate,
      coi: coiResolved,
      taxRate: taxRateResolved,
      coeAnnual: coeAnnualResolved,
      coeMonthly: annualToMonthly(coeAnnualResolved),
      freeResourcesRateAnnual: freeResourcesAnnualResolved,
      freeResourcesRateMonthly: annualToMonthly(freeResourcesAnnualResolved),
    },
    schedule,
    monthly,
    annual: returns.annual,
    totals: {
      totalAmortization: schedule.totals.totalAmortization,
      totalInterest: schedule.totals.totalInterest,
      totalFees: schedule.totals.totalFees,
      totalPayment: schedule.totals.totalPayment,
      averageBalance: schedule.totals.averageBalance,
      finalBalance: schedule.totals.finalBalance,
      averageRwaCredit: sumRwaCreditDec.div(nMonthsDec).toNumber(),
      averageRwaOperational: sumRwaOpDec.div(nMonthsDec).toNumber(),
      averageRwa: returns.totals.averageRwa,
      mob: returns.totals.mob,
      pdd: returns.totals.pdd,
      mol: returns.totals.mol,
      expenses: returns.totals.expenses,
      bai: returns.totals.bai,
      remK: returns.totals.remK,
      taxes: returns.totals.taxes,
      bdi: returns.totals.bdi,
      economicProfit: returns.totals.economicProfit,
      averageRegCapital: returns.totals.averageRegCapital,
      averageCer: returns.totals.averageCer,
      rorwa: returns.totals.rorwa,
      roae: returns.totals.roae,
      rorac: returns.totals.rorac,
    },
    returns,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Agregação de Portfólio: calculatePortfolio
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Calcula todas as operações de um portfólio e consolida os indicadores
 * ponderados pelo RWA (RoRWA, ROAE, RORAC, BDI anualizado e EVA).
 */
export function calculatePortfolio(
  operations: ReadonlyArray<OperationInput>
): PortfolioResult {
  const results = operations.map((op) => calculateOperation(op));
  const summary = calculatePortfolioReturns(results.map((r) => r.returns));

  return {
    operations: results,
    summary,
  };
}
