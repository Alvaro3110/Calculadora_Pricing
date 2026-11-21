/**
 * src/engine/risk-and-capital.ts
 *
 * Motor puro de Exposição no Default (EAD Crédito e SA-CCR Derivativos)
 * e Mitigação de Garantias (Financeiras com descasamento cambial e Pessoais
 * com abordagem de substituição de PD/LGD).
 *
 * 100% puro em TypeScript com Decimal.js — zero dependências de UI.
 * Todos os parâmetros regulatórios são lidos do Oracle (src/data/oracle-tables.json).
 */

import Decimal from 'decimal.js';
import oracleData from '@/data/oracle-tables.json';
import { saccrDuration, saccrHorizon } from './math-utils';

Decimal.set({ precision: 40, rounding: Decimal.ROUND_HALF_EVEN });

// ─────────────────────────────────────────────────────────────────────────────
// Tipos de Entrada e Saída
// ─────────────────────────────────────────────────────────────────────────────

export type DerivativeAssetClass =
  | 'Juros'
  | 'Câmbio'
  | 'Ações'
  | 'Commodities'
  | 'Outros';

export interface CreditEADInput {
  /** Saldo devedor inicial no mês t (SaldoIni_t >= 0) */
  beginningBalance: number;
  /** Fator de Conversão de Crédito da parcela utilizada (padrão: 1.0) */
  ccf?: number;
  /** Limite contratado ainda não utilizado no mês t (padrão: 0) */
  undrawnLimit?: number;
  /** Fator de Conversão de Crédito da parcela não utilizada (padrão: 0) */
  ccfUndrawn?: number;
  /** Indica se é Large Corporate com linha revolving (zera CCF de limite não utilizado) */
  isLargeCorporateRevolving?: boolean;
}

export interface DerivativeEADInput {
  /** Valor nocional do derivativo no mês t (Notional_t >= 0) */
  notional: number;
  /** Classe de ativo regulatória SA-CCR */
  assetClass: DerivativeAssetClass;
  /** Mês corrente t (1-indexed) */
  month: number;
  /** Prazo total da operação em meses N */
  termMonths: number;
  /**
   * Replacement Cost (RC_t) explícito (ex: MtM positivo).
   * Quando informado, tem precedência sobre derivativeType.
   */
  replacementCost?: number;
  /**
   * Regra padrão do Excel Oracle para RC quando replacementCost não é informado:
   *  - 'REC': RC = 35.5% * Notional
   *  - 'FULL': RC = 100% * Notional
   *  - 'ZERO': RC = 0
   * Padrão: 'REC'
   */
  derivativeType?: 'REC' | 'FULL' | 'ZERO';
}

export interface DerivativeEADResult {
  /** Replacement Cost (RC_t) */
  rc: number;
  /** Supervisory Factor (SF) da classe de ativo */
  sf: number;
  /** Duration supervisória (Rates usa fórmula exponencial; demais = 1.0) */
  duration: number;
  /** Horizonte supervisório sqrt(min(1, (N - t) / 12)) */
  horizon: number;
  /** Add-On regulatório (SF * Duration * Horizon * Notional) */
  addOn: number;
  /** EAD final SA-CCR: 1.4 * (RC + AddOn) */
  ead: number;
}

export interface FinancialGuaranteeInput {
  /** Nome da garantia conforme tabela BASE_FINAL do Oracle */
  name: string;
  /** Valor nominal da garantia na moeda da operação (V_garantia >= 0) */
  value: number;
  /** Moeda da garantia (ex: 'BRL', 'USD', 'EUR') */
  currency: string;
  /** Haircut base opcional para sobrescrever o lookup do Oracle */
  baseHaircutOverride?: number;
}

export interface FinancialGuaranteeDetail {
  name: string;
  nominalValue: number;
  baseHaircut: number;
  currencyMismatch: boolean;
  mismatchHaircut: number;
  totalHaircut: number;
  effectiveValue: number;
}

export interface FinancialMitigationResult {
  /** LGD original antes da mitigação */
  lgdBase: number;
  /** Soma dos valores efetivos das garantias após haircuts */
  totalEffectiveCollateral: number;
  /** Razão de cobertura efetiva limitada a [0, 1] */
  coverageRatio: number;
  /** LGD mitigada = LGD_base * max(0, 1 - sum(G_efetiva) / EAD) */
  mitigatedLgd: number;
  /** Detalhamento por garantia */
  details: FinancialGuaranteeDetail[];
}

export interface PersonalGuaranteeInput {
  /** Valor garantido pelo avalista/fiador */
  guaranteedValue: number;
  /** PD do garantidor (0 < pd <= 1) */
  guarantorPd: number;
  /** LGD aplicável ao garantidor (opcional; se omitido usa LGD do tomador) */
  guarantorLgd?: number;
}

export interface RiskTranche {
  /** Identificador da parcela ('covered' | 'uncovered') */
  type: 'covered' | 'uncovered';
  /** Parcela de EAD alocada a este tranche */
  ead: number;
  /** Peso proporcional sobre o EAD total */
  weight: number;
  /** PD aplicável ao tranche */
  pd: number;
  /** LGD aplicável ao tranche */
  lgd: number;
}

export interface PersonalGuaranteeResult {
  /** Indica se a substituição foi aplicada (guarantorPd < borrowerPd e guaranteedValue > 0) */
  substitutionApplied: boolean;
  /** Fração do EAD coberta pela garantia pessoal [0, 1] */
  coveredRatio: number;
  /** PD efetiva ponderada após substituição */
  effectivePd: number;
  /** LGD efetiva ponderada após substituição */
  effectiveLgd: number;
  /** Tranches de risco (coberto e descoberto) para cálculo exato de RWA */
  tranches: RiskTranche[];
}

// ─────────────────────────────────────────────────────────────────────────────
// Constantes do Oracle
// ─────────────────────────────────────────────────────────────────────────────

const SACCR_ALPHA = new Decimal(1.4);
const REC_RC_FACTOR = new Decimal(0.355);
const CURRENCY_MISMATCH_HAIRCUT = new Decimal(
  oracleData.constants.currency_mismatch_haircut
);

// ─────────────────────────────────────────────────────────────────────────────
// 1. Lookup de Parâmetros do Oracle
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Obtém o haircut base de uma garantia financeira a partir do Oracle.
 */
export function lookupFinancialGuaranteeHaircut(name: string): number {
  const normalized = name.trim().toUpperCase();
  const match = oracleData.financial_guarantees.find(
    (g) => g.name.trim().toUpperCase() === normalized
  );
  if (!match) {
    throw new Error(
      `risk-and-capital: garantia financeira "${name}" não encontrada em oracle-tables.json`
    );
  }
  return match.haircut;
}

/**
 * Obtém o Fator Supervisório (SF) SA-CCR de uma classe de ativo a partir do Oracle.
 */
export function lookupSaccrSF(assetClass: DerivativeAssetClass): number {
  const entry = oracleData.saccr_factors[assetClass];
  if (!entry) {
    throw new Error(
      `risk-and-capital: classe de derivativo "${assetClass}" não encontrada em saccr_factors`
    );
  }
  return entry.sf;
}

// ─────────────────────────────────────────────────────────────────────────────
// 2. EAD de Crédito
//    EAD_Cred,t = SaldoIni_t * CCF + LimiteNaoUtilizado_t * CCF_limite
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Calcula o EAD de Crédito no mês t.
 */
export function calculateCreditEAD(input: CreditEADInput): number {
  if (!Number.isFinite(input.beginningBalance) || input.beginningBalance < 0) {
    throw new Error(
      `calculateCreditEAD: beginningBalance deve ser >= 0, recebido ${input.beginningBalance}`
    );
  }

  const ccf = input.ccf ?? 1.0;
  const undrawnLimit = input.undrawnLimit ?? 0;
  const ccfUndrawn = input.isLargeCorporateRevolving ? 0 : (input.ccfUndrawn ?? 0);

  if (!Number.isFinite(ccf) || ccf < 0 || ccf > 1) {
    throw new Error(`calculateCreditEAD: ccf deve estar em [0, 1], recebido ${ccf}`);
  }
  if (!Number.isFinite(undrawnLimit) || undrawnLimit < 0) {
    throw new Error(
      `calculateCreditEAD: undrawnLimit deve ser >= 0, recebido ${undrawnLimit}`
    );
  }
  if (!Number.isFinite(ccfUndrawn) || ccfUndrawn < 0 || ccfUndrawn > 1) {
    throw new Error(
      `calculateCreditEAD: ccfUndrawn deve estar em [0, 1], recebido ${ccfUndrawn}`
    );
  }

  const eadDec = new Decimal(input.beginningBalance)
    .mul(ccf)
    .plus(new Decimal(undrawnLimit).mul(ccfUndrawn));

  return eadDec.toNumber();
}

// ─────────────────────────────────────────────────────────────────────────────
// 3. EAD de Derivativos — SA-CCR Simplificado (Aba EAD DERIVATIVO)
//    EAD_Deriv,t = 1.4 * (RC_t + AddOn_t)
//    AddOn_t = SF * Duration_t * Horizon_t * Notional_t
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Calcula o EAD de Derivativos pelo método SA-CCR simplificado.
 */
export function calculateDerivativeEAD(
  input: DerivativeEADInput
): DerivativeEADResult {
  if (!Number.isFinite(input.notional) || input.notional < 0) {
    throw new Error(
      `calculateDerivativeEAD: notional deve ser >= 0, recebido ${input.notional}`
    );
  }
  if (!Number.isInteger(input.termMonths) || input.termMonths < 1) {
    throw new Error(
      `calculateDerivativeEAD: termMonths deve ser >= 1, recebido ${input.termMonths}`
    );
  }
  if (!Number.isInteger(input.month) || input.month < 1 || input.month > input.termMonths) {
    throw new Error(
      `calculateDerivativeEAD: month deve estar em [1, ${input.termMonths}], recebido ${input.month}`
    );
  }

  const notionalDec = new Decimal(input.notional);
  const sf = lookupSaccrSF(input.assetClass);

  // Duration supervisória: exponencial para Juros, 1.0 para demais classes
  const duration =
    input.assetClass === 'Juros'
      ? saccrDuration(input.month, input.termMonths)
      : 1.0;

  const horizon = saccrHorizon(input.month, input.termMonths);

  // Replacement Cost (RC_t)
  let rcDec: Decimal;
  if (input.replacementCost !== undefined) {
    if (!Number.isFinite(input.replacementCost)) {
      throw new Error(
        `calculateDerivativeEAD: replacementCost inválido: ${input.replacementCost}`
      );
    }
    rcDec = Decimal.max(0, new Decimal(input.replacementCost));
  } else {
    const derivType = input.derivativeType ?? 'REC';
    if (derivType === 'REC') {
      rcDec = notionalDec.mul(REC_RC_FACTOR);
    } else if (derivType === 'FULL') {
      rcDec = notionalDec;
    } else {
      rcDec = new Decimal(0);
    }
  }

  const addOnDec = new Decimal(sf)
    .mul(duration)
    .mul(horizon)
    .mul(notionalDec);

  const eadDec = SACCR_ALPHA.mul(rcDec.plus(addOnDec));

  return {
    rc: rcDec.toNumber(),
    sf,
    duration,
    horizon,
    addOn: addOnDec.toNumber(),
    ead: eadDec.toNumber(),
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// 4. Mitigação de Garantias Financeiras com Descasamento Cambial
//    H_total = min(1, H_base + I(moeda !=) * 0.1131)
//    G_efetiva = V_garantia * (1 - H_total)
//    LGD_mitigada = LGD_base * max(0, 1 - sum(G_efetiva) / EAD)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Calcula a LGD mitigada por garantias financeiras elegíveis, aplicando
 * automaticamente o haircut adicional de +11.31% em caso de descasamento cambial.
 */
export function calculateFinancialGuaranteeMitigation(params: {
  ead: number;
  lgdBase: number;
  operationCurrency: string;
  guarantees: FinancialGuaranteeInput[];
}): FinancialMitigationResult {
  const { ead, lgdBase, operationCurrency, guarantees } = params;

  if (!Number.isFinite(ead) || ead < 0) {
    throw new Error(`calculateFinancialGuaranteeMitigation: ead deve ser >= 0, recebido ${ead}`);
  }
  if (!Number.isFinite(lgdBase) || lgdBase < 0 || lgdBase > 1) {
    throw new Error(
      `calculateFinancialGuaranteeMitigation: lgdBase deve estar em [0, 1], recebido ${lgdBase}`
    );
  }

  const opCurrencyNorm = operationCurrency.trim().toUpperCase();
  const details: FinancialGuaranteeDetail[] = [];
  let totalEffectiveDec = new Decimal(0);

  for (const g of guarantees) {
    if (!Number.isFinite(g.value) || g.value < 0) {
      throw new Error(
        `calculateFinancialGuaranteeMitigation: valor da garantia "${g.name}" deve ser >= 0`
      );
    }

    const baseHaircutNum =
      g.baseHaircutOverride !== undefined
        ? g.baseHaircutOverride
        : lookupFinancialGuaranteeHaircut(g.name);

    const gCurrencyNorm = g.currency.trim().toUpperCase();
    const currencyMismatch = gCurrencyNorm !== opCurrencyNorm;
    const mismatchDec = currencyMismatch ? CURRENCY_MISMATCH_HAIRCUT : new Decimal(0);

    const totalHaircutDec = Decimal.min(
      1,
      Decimal.max(0, new Decimal(baseHaircutNum).plus(mismatchDec))
    );

    const effectiveValueDec = new Decimal(g.value).mul(
      new Decimal(1).minus(totalHaircutDec)
    );

    totalEffectiveDec = totalEffectiveDec.plus(effectiveValueDec);

    details.push({
      name: g.name,
      nominalValue: g.value,
      baseHaircut: baseHaircutNum,
      currencyMismatch,
      mismatchHaircut: mismatchDec.toNumber(),
      totalHaircut: totalHaircutDec.toNumber(),
      effectiveValue: effectiveValueDec.toNumber(),
    });
  }

  if (ead === 0) {
    return {
      lgdBase,
      totalEffectiveCollateral: totalEffectiveDec.toNumber(),
      coverageRatio: 0,
      mitigatedLgd: lgdBase,
      details,
    };
  }

  const eadDec = new Decimal(ead);
  const rawCoverage = totalEffectiveDec.div(eadDec);
  const coverageRatioDec = Decimal.min(1, Decimal.max(0, rawCoverage));
  const mitigatedLgdDec = new Decimal(lgdBase).mul(
    new Decimal(1).minus(coverageRatioDec)
  );

  return {
    lgdBase,
    totalEffectiveCollateral: totalEffectiveDec.toNumber(),
    coverageRatio: coverageRatioDec.toNumber(),
    mitigatedLgd: mitigatedLgdDec.toNumber(),
    details,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// 5. Mitigação por Garantia Pessoal (Aval / Fiança) — Substituição de PD/LGD
//    Substitui PD e LGD da parcela garantida se PD_garantidor < PD_tomador
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Aplica a abordagem de substituição (Substitution Approach) para garantia
 * pessoal (Aval / Fiança). A substituição só ocorre quando o garantidor tem
 * qualidade de crédito melhor que o tomador (guarantorPd < borrowerPd).
 */
export function applyPersonalGuaranteeSubstitution(params: {
  ead: number;
  borrowerPd: number;
  borrowerLgd: number;
  personalGuarantee?: PersonalGuaranteeInput;
}): PersonalGuaranteeResult {
  const { ead, borrowerPd, borrowerLgd, personalGuarantee } = params;

  if (!Number.isFinite(ead) || ead < 0) {
    throw new Error(`applyPersonalGuaranteeSubstitution: ead deve ser >= 0, recebido ${ead}`);
  }
  if (!Number.isFinite(borrowerPd) || borrowerPd <= 0 || borrowerPd > 1) {
    throw new Error(
      `applyPersonalGuaranteeSubstitution: borrowerPd deve estar em (0, 1], recebido ${borrowerPd}`
    );
  }
  if (!Number.isFinite(borrowerLgd) || borrowerLgd < 0 || borrowerLgd > 1) {
    throw new Error(
      `applyPersonalGuaranteeSubstitution: borrowerLgd deve estar em [0, 1], recebido ${borrowerLgd}`
    );
  }

  if (
    !personalGuarantee ||
    personalGuarantee.guaranteedValue <= 0 ||
    ead === 0 ||
    personalGuarantee.guarantorPd >= borrowerPd
  ) {
    return {
      substitutionApplied: false,
      coveredRatio: 0,
      effectivePd: borrowerPd,
      effectiveLgd: borrowerLgd,
      tranches: [
        {
          type: 'uncovered',
          ead,
          weight: 1,
          pd: borrowerPd,
          lgd: borrowerLgd,
        },
      ],
    };
  }

  const gPd = personalGuarantee.guarantorPd;
  const gLgd = personalGuarantee.guarantorLgd ?? borrowerLgd;

  if (!Number.isFinite(gPd) || gPd <= 0 || gPd > 1) {
    throw new Error(
      `applyPersonalGuaranteeSubstitution: guarantorPd deve estar em (0, 1], recebido ${gPd}`
    );
  }
  if (!Number.isFinite(gLgd) || gLgd < 0 || gLgd > 1) {
    throw new Error(
      `applyPersonalGuaranteeSubstitution: guarantorLgd deve estar em [0, 1], recebido ${gLgd}`
    );
  }

  const eadDec = new Decimal(ead);
  const coveredEadDec = Decimal.min(eadDec, new Decimal(personalGuarantee.guaranteedValue));
  const uncoveredEadDec = eadDec.minus(coveredEadDec);

  const coveredWeightDec = coveredEadDec.div(eadDec);
  const uncoveredWeightDec = new Decimal(1).minus(coveredWeightDec);

  const effectivePdDec = coveredWeightDec
    .mul(gPd)
    .plus(uncoveredWeightDec.mul(borrowerPd));

  const effectiveLgdDec = coveredWeightDec
    .mul(gLgd)
    .plus(uncoveredWeightDec.mul(borrowerLgd));

  const tranches: RiskTranche[] = [
    {
      type: 'covered',
      ead: coveredEadDec.toNumber(),
      weight: coveredWeightDec.toNumber(),
      pd: gPd,
      lgd: gLgd,
    },
  ];

  if (uncoveredEadDec.greaterThan(0)) {
    tranches.push({
      type: 'uncovered',
      ead: uncoveredEadDec.toNumber(),
      weight: uncoveredWeightDec.toNumber(),
      pd: borrowerPd,
      lgd: borrowerLgd,
    });
  }

  return {
    substitutionApplied: true,
    coveredRatio: coveredWeightDec.toNumber(),
    effectivePd: effectivePdDec.toNumber(),
    effectiveLgd: effectiveLgdDec.toNumber(),
    tranches,
  };
}
