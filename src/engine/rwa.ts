/**
 * src/engine/rwa.ts
 *
 * Motor puro de RWA Regulatório de Crédito (IRB Basileia, STD, Leasing)
 * e RWA Operacional (FEATS-05).
 *
 * 100% puro em TypeScript (`strict: true`) com Decimal.js — zero dependências
 * de React, Next, lucide-react ou componentes de UI.
 * Todos os parâmetros regulatórios são lidos do Oracle (src/data/oracle-tables.json).
 */

import Decimal from 'decimal.js';
import oracleData from '@/data/oracle-tables.json';
import {
  normCdf,
  normInv,
  irbCorrelation,
  irbMaturityB,
  effectiveMaturity as baseEffectiveMaturity,
} from './math-utils';
import type { MonthlyRwaResult, RwaApproach, SegmentName } from './types';

Decimal.set({ precision: 40, rounding: Decimal.ROUND_HALF_EVEN });

// ─────────────────────────────────────────────────────────────────────────────
// Constantes Regulatórias extraídas do Oracle
// ─────────────────────────────────────────────────────────────────────────────

export const SME_FACTOR_THRESHOLD_BRL =
  oracleData.constants.sme_factor_threshold_brl;
export const SME_FACTOR_LOW = oracleData.constants.sme_factor_low;
export const SME_FACTOR_HIGH = oracleData.constants.sme_factor_high;

export const BASEL_CONFIDENCE_LEVEL = 0.999;
export const BASEL_RWA_MULTIPLIER = 12.5;
export const DEFAULT_SCALING_FACTOR = 1.0;
export const PRE_2025_SCALING_FACTOR = 1.06;
export const SCIB_SEGMENT_MULTIPLIER = 1.1;

// Constantes do RWA Operacional: (SaldoIni * 0.15 * 0.035 * 12.5) / 3
const OP_RWA_CAPITAL_PCT = new Decimal(0.15);
const OP_RWA_ALPHA = new Decimal(0.035);
const OP_RWA_MULTIPLIER = new Decimal(12.5);
const OP_RWA_DIVISOR = new Decimal(3);

// ─────────────────────────────────────────────────────────────────────────────
// Interfaces de Entrada e Saída
// ─────────────────────────────────────────────────────────────────────────────

export interface SmeFactorInput {
  /** Faturamento anual ou exposição elegível SME em BRL */
  exposureOrRevenueBrl: number;
  /** Se false, não aplica Fator SME e retorna 1.0 (padrão: true) */
  applySmeFactor?: boolean;
  /** Se true (Large Corporate > 500 MM EUR), não aplica Fator SME e retorna 1.0 (padrão: false) */
  isLargeCorporate?: boolean;
}

export interface EffectiveMaturityInput {
  /** Mês corrente t (1-indexed, t >= 1) */
  month: number;
  /** Prazo total da operação em meses N (N >= 1) */
  termMonths: number;
  /**
   * Quando true, aplica a regra SCIB documentada no Oracle:
   *  - se (N - t + 1) <= 12 -> (N - t + 1) / 12
   *  - se (N - t + 1) > 12  -> 2.5
   * Padrão: false (regra Corporate/Basileia clamp [1, 5]).
   */
  useScibMaturityRule?: boolean;
  /**
   * Quando useScibMaturityRule === true, aplica piso/teto regulatório [1, 5].
   * Padrão: false.
   */
  enforceRegulatoryBounds?: boolean;
}

export interface IrbRwaInput {
  /** Exposição no Default no mês t (EAD_t >= 0) */
  ead: number;
  /** Probabilidade de Default regulatória (PD em (0, 1)) */
  pd: number;
  /** Loss Given Default mitigada (LGD em [0, 1]) */
  lgd: number;
  /** Mês corrente t (1-indexed) */
  month: number;
  /** Prazo total em meses N */
  termMonths: number;
  /** Faturamento anual em MM EUR (<= 50 MM EUR ativa redução de porte na correlação) */
  turnoverEur?: number;
  /** Fator Pymes / SME (padrão: 1.0) */
  smeFactor?: number;
  /** Fator escalar regulatório (padrão: 1.0 pós-2025; pré-2025 era 1.06) */
  scalingFactor?: number;
  /** Multiplicador de segmento (padrão: 1.0; 1.10 para SCIB se segment === 'SCIB') */
  segmentMultiplier?: number;
  /** Segmento opcional (se 'SCIB' e segmentMultiplier não informado, aplica 1.10) */
  segment?: SegmentName;
  /** Ativa regra de maturidade SCIB (padrão: false) */
  useScibMaturityRule?: boolean;
  /** Aplica piso/teto [1, 5] sobre a regra SCIB (padrão: false) */
  enforceRegulatoryBounds?: boolean;
  /** Override explícito da maturidade efetiva M_t */
  effectiveMaturityOverride?: number;
}

export interface IrbRwaBreakdown {
  correlation: number;
  maturityB: number;
  effectiveMaturity: number;
  capitalRequirementK: number;
  smeFactor: number;
  scalingFactor: number;
  segmentMultiplier: number;
  rwaCredit: number;
}

export interface StdRwaInput {
  /** Exposição no Default no mês t (EAD_t >= 0) */
  ead: number;
  /** Ponderador de risco do produto/contraparte (ex: 1.0 para 100%) */
  riskWeight: number;
  /** Fator Pymes / SME (padrão: 1.0) */
  smeFactor?: number;
}

export interface LeasingEADInput {
  /** Fluxo de contraprestações futuras restantes (períodos k = 1, 2, ..., m) */
  remainingInstallments: number[];
  /** Valor Residual Garantido (VRG >= 0) */
  vrg: number;
  /** Taxa de desconto mensal da operação (r_m >= 0) */
  monthlyRate: number;
  /**
   * Período futuro (1-indexed) de pagamento do VRG.
   * Padrão: remainingInstallments.length (0 se não houver parcelas restantes).
   */
  vrgMonthOffset?: number;
}

export interface LeasingRwaInput extends LeasingEADInput {
  /** Sub-abordagem aplicada sobre o EAD do Leasing ('IRB' ou 'STD'; padrão: 'IRB') */
  subApproach?: 'IRB' | 'STD';
  /** Fator Pymes / SME (padrão: 1.0) */
  smeFactor?: number;
  // Parâmetros IRB (obrigatórios se subApproach === 'IRB')
  pd?: number;
  lgd?: number;
  month?: number;
  termMonths?: number;
  turnoverEur?: number;
  scalingFactor?: number;
  segmentMultiplier?: number;
  segment?: SegmentName;
  useScibMaturityRule?: boolean;
  enforceRegulatoryBounds?: boolean;
  effectiveMaturityOverride?: number;
  // Parâmetros STD (obrigatórios se subApproach === 'STD')
  riskWeight?: number;
}

export interface LeasingRwaResult {
  ead: number;
  subApproach: 'IRB' | 'STD';
  correlation: number;
  maturityB: number;
  effectiveMaturity: number;
  capitalRequirementK: number;
  smeFactor: number;
  rwaCredit: number;
}

export interface OperationalRwaInput {
  /** Saldo devedor inicial no mês t (SaldoIni_t >= 0) */
  beginningBalance: number;
  /** Se true (derivativo puro), RWA Operacional é exatamente 0 */
  isPureDerivative?: boolean;
}

export interface MonthlyRwaInput {
  /** Mês (1-indexed) */
  month: number;
  /** Prazo total em meses N */
  termMonths: number;
  /** Abordagem de cálculo de RWA de Crédito */
  approach: RwaApproach;
  /** Saldo devedor inicial no mês t (usado no RWA Operacional) */
  beginningBalance: number;
  /** Exposição no Default no mês t (obrigatório para IRB e STD) */
  ead?: number;
  /** Indica se é um derivativo puro (zera RWA Operacional) */
  isPureDerivative?: boolean;
  /** Segmento opcional */
  segment?: SegmentName;
  /** Fator Pymes / SME explícito */
  smeFactor?: number;
  /** Parâmetros para derivar Fator Pymes / SME automaticamente se smeFactor for omitido */
  smeInput?: SmeFactorInput;
  // Parâmetros IRB
  pd?: number;
  lgd?: number;
  turnoverEur?: number;
  scalingFactor?: number;
  segmentMultiplier?: number;
  useScibMaturityRule?: boolean;
  enforceRegulatoryBounds?: boolean;
  effectiveMaturityOverride?: number;
  // Parâmetros STD
  riskWeight?: number;
  // Parâmetros LEASING
  leasingInput?: LeasingEADInput;
  leasingSubApproach?: 'IRB' | 'STD';
}

// ─────────────────────────────────────────────────────────────────────────────
// Helpers de Validação
// ─────────────────────────────────────────────────────────────────────────────

function assertNonNegativeFinite(value: number, name: string): void {
  if (!Number.isFinite(value) || value < 0) {
    throw new Error(`${name} must be a finite number >= 0, got ${value}`);
  }
}

function assertUnitIntervalOpen(value: number, name: string): void {
  if (!Number.isFinite(value) || value <= 0 || value >= 1) {
    throw new Error(`${name} must be in (0, 1), got ${value}`);
  }
}

function assertUnitIntervalClosed(value: number, name: string): void {
  if (!Number.isFinite(value) || value < 0 || value > 1) {
    throw new Error(`${name} must be in [0, 1], got ${value}`);
  }
}

function assertPositiveInt(value: number, name: string): void {
  if (!Number.isInteger(value) || value < 1) {
    throw new Error(`${name} must be an integer >= 1, got ${value}`);
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// 1. Fator Pymes / SME
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Calcula o Fator Pymes / SME a partir das constantes do Excel Oracle:
 *  - Se `applySmeFactor === false` ou `isLargeCorporate === true`: retorna `1.0`
 *  - Se `exposureOrRevenueBrl <= 2.500.000 BRL`: retorna `0.7619`
 *  - Caso contrário: retorna `0.85`
 */
export function calculateSmeFactor(input: SmeFactorInput): number {
  const {
    exposureOrRevenueBrl,
    applySmeFactor = true,
    isLargeCorporate = false,
  } = input;

  assertNonNegativeFinite(exposureOrRevenueBrl, 'exposureOrRevenueBrl');

  if (!applySmeFactor || isLargeCorporate) {
    return 1.0;
  }

  return exposureOrRevenueBrl <= SME_FACTOR_THRESHOLD_BRL
    ? SME_FACTOR_LOW
    : SME_FACTOR_HIGH;
}

// ─────────────────────────────────────────────────────────────────────────────
// 2. Correlação IRB com Ajuste de Porte (Basileia)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Calcula a correlação de ativos IRB R(PD) com ajuste opcional de porte (SME).
 *
 * - Base: R_base = irbCorrelation(pd) ∈ [0.12, 0.24]
 * - Se turnoverEur <= 50 (MM EUR):
 *     R = R_base - 0.04 * (1 - (min(50, max(5, turnoverEur)) - 5) / 45)
 */
export function calculateIrbCorrelation(
  pd: number,
  turnoverEur?: number
): number {
  assertUnitIntervalOpen(pd, 'pd');

  const baseR = new Decimal(irbCorrelation(pd));

  if (turnoverEur === undefined) {
    return baseR.toNumber();
  }

  assertNonNegativeFinite(turnoverEur, 'turnoverEur');

  if (turnoverEur > 50) {
    return baseR.toNumber();
  }

  const clampedTurnover = new Decimal(Math.min(50, Math.max(5, turnoverEur)));
  const sizeReduction = new Decimal(0.04).mul(
    new Decimal(1).minus(clampedTurnover.minus(5).div(45))
  );

  return baseR.minus(sizeReduction).toNumber();
}

// ─────────────────────────────────────────────────────────────────────────────
// 3. Maturidade Efetiva M_t
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Calcula a maturidade efetiva M_t em anos.
 *
 * - Padrão Corporate/Basileia: M_t = min(5, max(1, (N - t + 1) / 12)) ∈ [1, 5]
 * - Regra SCIB (useScibMaturityRule === true):
 *     se (N - t + 1) <= 12 -> (N - t + 1) / 12
 *     se (N - t + 1) > 12  -> 2.5
 *   (com piso/teto [1, 5] quando enforceRegulatoryBounds === true)
 */
export function calculateEffectiveMaturity(
  input: EffectiveMaturityInput
): number {
  const {
    month,
    termMonths,
    useScibMaturityRule = false,
    enforceRegulatoryBounds = false,
  } = input;

  assertPositiveInt(month, 'month');
  assertPositiveInt(termMonths, 'termMonths');

  if (!useScibMaturityRule) {
    return baseEffectiveMaturity(month, termMonths);
  }

  const remainingMonths = Math.max(0, termMonths - month + 1);
  const raw =
    remainingMonths <= 12
      ? new Decimal(remainingMonths).div(12).toNumber()
      : 2.5;

  if (enforceRegulatoryBounds) {
    return Math.min(5, Math.max(1, raw));
  }

  return raw;
}

// ─────────────────────────────────────────────────────────────────────────────
// 4. RWA de Crédito — IRB (Basileia)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Calcula o RWA de Crédito na abordagem IRB (Basileia):
 *
 *   K_t = [LGD * Φ((Φ⁻¹(PD) + √R * Φ⁻¹(0.999)) / √(1 - R)) - PD * LGD]
 *         * (1 + (M_t - 2.5) * b) / (1 - 1.5 * b)
 *
 *   RWA_IRB = K_t * 12.5 * EAD * smeFactor * scalingFactor * segmentMultiplier
 */
export function calculateIrbRwa(input: IrbRwaInput): IrbRwaBreakdown {
  const {
    ead,
    pd,
    lgd,
    month,
    termMonths,
    turnoverEur,
    smeFactor = 1.0,
    scalingFactor = DEFAULT_SCALING_FACTOR,
    segment,
    segmentMultiplier = segment === 'SCIB' ? SCIB_SEGMENT_MULTIPLIER : 1.0,
    useScibMaturityRule = false,
    enforceRegulatoryBounds = false,
    effectiveMaturityOverride,
  } = input;

  assertNonNegativeFinite(ead, 'ead');
  assertUnitIntervalOpen(pd, 'pd');
  assertUnitIntervalClosed(lgd, 'lgd');
  assertNonNegativeFinite(smeFactor, 'smeFactor');
  assertNonNegativeFinite(scalingFactor, 'scalingFactor');
  assertNonNegativeFinite(segmentMultiplier, 'segmentMultiplier');

  const correlation = calculateIrbCorrelation(pd, turnoverEur);
  const maturityB = irbMaturityB(pd);
  const effectiveMaturity =
    effectiveMaturityOverride !== undefined
      ? effectiveMaturityOverride
      : calculateEffectiveMaturity({
          month,
          termMonths,
          useScibMaturityRule,
          enforceRegulatoryBounds,
        });

  assertNonNegativeFinite(effectiveMaturity, 'effectiveMaturity');

  if (ead === 0 || lgd === 0) {
    return {
      correlation,
      maturityB,
      effectiveMaturity,
      capitalRequirementK: 0,
      smeFactor,
      scalingFactor,
      segmentMultiplier,
      rwaCredit: 0,
    };
  }

  const dR = new Decimal(correlation);
  const dPd = new Decimal(pd);
  const dLgd = new Decimal(lgd);
  const dB = new Decimal(maturityB);
  const dM = new Decimal(effectiveMaturity);

  const zPd = normInv(pd);
  const z999 = normInv(BASEL_CONFIDENCE_LEVEL);

  const innerZ = new Decimal(zPd)
    .plus(dR.sqrt().mul(z999))
    .div(new Decimal(1).minus(dR).sqrt())
    .toNumber();

  const conditionalPd = new Decimal(normCdf(innerZ));

  // Parte central: LGD * Φ(...) - PD * LGD
  const coreCapital = dLgd.mul(conditionalPd).minus(dPd.mul(dLgd));

  // Ajuste de maturidade: (1 + (M_t - 2.5) * b) / (1 - 1.5 * b)
  const maturityAdj = new Decimal(1)
    .plus(dM.minus(2.5).mul(dB))
    .div(new Decimal(1).minus(new Decimal(1.5).mul(dB)));

  const dK = Decimal.max(0, coreCapital.mul(maturityAdj));

  const dRwa = dK
    .mul(BASEL_RWA_MULTIPLIER)
    .mul(ead)
    .mul(smeFactor)
    .mul(scalingFactor)
    .mul(segmentMultiplier);

  return {
    correlation,
    maturityB,
    effectiveMaturity,
    capitalRequirementK: dK.toNumber(),
    smeFactor,
    scalingFactor,
    segmentMultiplier,
    rwaCredit: dRwa.toNumber(),
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// 5. RWA de Crédito — Abordagem Padrão (STD)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Calcula o RWA de Crédito na abordagem Padrão (STD):
 *   RWA_STD = EAD * riskWeight * smeFactor
 */
export function calculateStdRwa(input: StdRwaInput): number {
  const { ead, riskWeight, smeFactor = 1.0 } = input;

  assertNonNegativeFinite(ead, 'ead');
  assertNonNegativeFinite(riskWeight, 'riskWeight');
  assertNonNegativeFinite(smeFactor, 'smeFactor');

  return new Decimal(ead).mul(riskWeight).mul(smeFactor).toNumber();
}

// ─────────────────────────────────────────────────────────────────────────────
// 6. EAD e RWA de Leasing
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Calcula o EAD de operações de Leasing:
 *   EAD_Leasing = VP(Contraprestações) + VP(VRG)
 * descontados pela taxa mensal da operação (`monthlyRate`).
 */
export function calculateLeasingEAD(input: LeasingEADInput): number {
  const { remainingInstallments, vrg, monthlyRate, vrgMonthOffset } = input;

  assertNonNegativeFinite(vrg, 'vrg');
  assertNonNegativeFinite(monthlyRate, 'monthlyRate');

  const onePlusR = new Decimal(1).plus(monthlyRate);
  let vpInstallments = new Decimal(0);

  for (let i = 0; i < remainingInstallments.length; i++) {
    const installment = remainingInstallments[i];
    assertNonNegativeFinite(installment, `remainingInstallments[${i}]`);
    const period = i + 1;
    vpInstallments = vpInstallments.plus(
      new Decimal(installment).div(onePlusR.pow(period))
    );
  }

  const vrgPeriod =
    vrgMonthOffset !== undefined ? vrgMonthOffset : remainingInstallments.length;
  if (!Number.isInteger(vrgPeriod) || vrgPeriod < 0) {
    throw new Error(`vrgMonthOffset must be an integer >= 0, got ${vrgPeriod}`);
  }

  const vpVrg =
    vrgPeriod === 0
      ? new Decimal(vrg)
      : new Decimal(vrg).div(onePlusR.pow(vrgPeriod));

  return vpInstallments.plus(vpVrg).toNumber();
}

/**
 * Calcula o RWA de Leasing aplicando a abordagem IRB ou STD sobre o EAD de Leasing.
 */
export function calculateLeasingRwa(input: LeasingRwaInput): LeasingRwaResult {
  const {
    remainingInstallments,
    vrg,
    monthlyRate,
    vrgMonthOffset,
    subApproach = 'IRB',
    smeFactor = 1.0,
    pd,
    lgd,
    month = 1,
    termMonths = Math.max(1, remainingInstallments.length),
    turnoverEur,
    scalingFactor,
    segmentMultiplier,
    segment,
    useScibMaturityRule,
    enforceRegulatoryBounds,
    effectiveMaturityOverride,
    riskWeight,
  } = input;

  const ead = calculateLeasingEAD({
    remainingInstallments,
    vrg,
    monthlyRate,
    vrgMonthOffset,
  });

  if (subApproach === 'STD') {
    if (riskWeight === undefined) {
      throw new Error(
        'calculateLeasingRwa: riskWeight is required for STD subApproach'
      );
    }
    const rwaCredit = calculateStdRwa({ ead, riskWeight, smeFactor });
    const effMat =
      effectiveMaturityOverride !== undefined
        ? effectiveMaturityOverride
        : calculateEffectiveMaturity({
            month,
            termMonths,
            useScibMaturityRule,
            enforceRegulatoryBounds,
          });
    return {
      ead,
      subApproach: 'STD',
      correlation: 0,
      maturityB: 0,
      effectiveMaturity: effMat,
      capitalRequirementK: 0,
      smeFactor,
      rwaCredit,
    };
  }

  if (pd === undefined || lgd === undefined) {
    throw new Error(
      'calculateLeasingRwa: pd and lgd are required for IRB subApproach'
    );
  }

  const irb = calculateIrbRwa({
    ead,
    pd,
    lgd,
    month,
    termMonths,
    turnoverEur,
    smeFactor,
    scalingFactor,
    segmentMultiplier,
    segment,
    useScibMaturityRule,
    enforceRegulatoryBounds,
    effectiveMaturityOverride,
  });

  return {
    ead,
    subApproach: 'IRB',
    correlation: irb.correlation,
    maturityB: irb.maturityB,
    effectiveMaturity: irb.effectiveMaturity,
    capitalRequirementK: irb.capitalRequirementK,
    smeFactor: irb.smeFactor,
    rwaCredit: irb.rwaCredit,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// 7. RWA Operacional
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Calcula o RWA Operacional mensal:
 *  - Se `isPureDerivative === true`: retorna exatamente `0`.
 *  - Caso contrário: `(beginningBalance * 0.15 * 0.035 * 12.5) / 3`.
 */
export function calculateOperationalRwa(input: OperationalRwaInput): number {
  const { beginningBalance, isPureDerivative = false } = input;

  assertNonNegativeFinite(beginningBalance, 'beginningBalance');

  if (isPureDerivative) {
    return 0;
  }

  return new Decimal(beginningBalance)
    .mul(OP_RWA_CAPITAL_PCT)
    .mul(OP_RWA_ALPHA)
    .mul(OP_RWA_MULTIPLIER)
    .div(OP_RWA_DIVISOR)
    .toNumber();
}

// ─────────────────────────────────────────────────────────────────────────────
// 8. Função Consolidada Mensal
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Calcula o RWA consolidado do mês t (RWA de Crédito + RWA Operacional),
 * retornando o contrato padronizado `MonthlyRwaResult`.
 */
export function calculateMonthlyRwa(input: MonthlyRwaInput): MonthlyRwaResult {
  const {
    month,
    termMonths,
    approach,
    beginningBalance,
    ead,
    isPureDerivative = false,
    segment,
    smeInput,
    pd,
    lgd,
    turnoverEur,
    scalingFactor,
    segmentMultiplier,
    useScibMaturityRule,
    enforceRegulatoryBounds,
    effectiveMaturityOverride,
    riskWeight,
    leasingInput,
    leasingSubApproach = 'IRB',
  } = input;

  assertPositiveInt(month, 'month');
  assertPositiveInt(termMonths, 'termMonths');

  const resolvedSmeFactor =
    input.smeFactor !== undefined
      ? input.smeFactor
      : smeInput !== undefined
        ? calculateSmeFactor(smeInput)
        : 1.0;

  const rwaOperational = calculateOperationalRwa({
    beginningBalance,
    isPureDerivative,
  });

  if (approach === 'IRB') {
    if (ead === undefined || pd === undefined || lgd === undefined) {
      throw new Error(
        'calculateMonthlyRwa (IRB): ead, pd, and lgd are required'
      );
    }

    const irb = calculateIrbRwa({
      ead,
      pd,
      lgd,
      month,
      termMonths,
      turnoverEur,
      smeFactor: resolvedSmeFactor,
      scalingFactor,
      segmentMultiplier,
      segment,
      useScibMaturityRule,
      enforceRegulatoryBounds,
      effectiveMaturityOverride,
    });

    const rwaTotal = new Decimal(irb.rwaCredit)
      .plus(rwaOperational)
      .toNumber();

    return {
      month,
      approach: 'IRB',
      correlation: irb.correlation,
      maturityB: irb.maturityB,
      effectiveMaturity: irb.effectiveMaturity,
      capitalRequirementK: irb.capitalRequirementK,
      smeFactor: resolvedSmeFactor,
      rwaCredit: irb.rwaCredit,
      rwaOperational,
      rwaTotal,
    };
  }

  if (approach === 'STD') {
    if (ead === undefined || riskWeight === undefined) {
      throw new Error(
        'calculateMonthlyRwa (STD): ead and riskWeight are required'
      );
    }

    const rwaCredit = calculateStdRwa({
      ead,
      riskWeight,
      smeFactor: resolvedSmeFactor,
    });

    const effMat =
      effectiveMaturityOverride !== undefined
        ? effectiveMaturityOverride
        : calculateEffectiveMaturity({
            month,
            termMonths,
            useScibMaturityRule,
            enforceRegulatoryBounds,
          });

    const rwaTotal = new Decimal(rwaCredit).plus(rwaOperational).toNumber();

    return {
      month,
      approach: 'STD',
      correlation: 0,
      maturityB: 0,
      effectiveMaturity: effMat,
      capitalRequirementK: 0,
      smeFactor: resolvedSmeFactor,
      rwaCredit,
      rwaOperational,
      rwaTotal,
    };
  }

  // approach === 'LEASING'
  if (!leasingInput) {
    throw new Error(
      'calculateMonthlyRwa (LEASING): leasingInput is required'
    );
  }

  const leasing = calculateLeasingRwa({
    ...leasingInput,
    subApproach: leasingSubApproach,
    smeFactor: resolvedSmeFactor,
    pd,
    lgd,
    month,
    termMonths,
    turnoverEur,
    scalingFactor,
    segmentMultiplier,
    segment,
    useScibMaturityRule,
    enforceRegulatoryBounds,
    effectiveMaturityOverride,
    riskWeight,
  });

  const rwaTotal = new Decimal(leasing.rwaCredit)
    .plus(rwaOperational)
    .toNumber();

  return {
    month,
    approach: 'LEASING',
    correlation: leasing.correlation,
    maturityB: leasing.maturityB,
    effectiveMaturity: leasing.effectiveMaturity,
    capitalRequirementK: leasing.capitalRequirementK,
    smeFactor: resolvedSmeFactor,
    rwaCredit: leasing.rwaCredit,
    rwaOperational,
    rwaTotal,
  };
}
