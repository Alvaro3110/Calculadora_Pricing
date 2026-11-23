import oracleData from '@/data/oracle-tables.json';
import { UI_VISIBILITY, VISIBLE_PRODUCT_NAMES } from '@/lib/ui-visibility';
import { lookupRating, type OperationInput, type OperationResult } from '@/engine/calculator';
import type { DerivativeAssetClass, FinancialGuaranteeInput } from '@/engine/risk-and-capital';
import type { AmortizationSystem, InterestFrequency } from '@/engine/schedule';
import type { SegmentName } from '@/engine/types';

export type { OperationInput, OperationResult };

export interface FinancialGuaranteeFormSlot {
  enabled: boolean;
  name: string;
  value: number;
  currency: string;
}

export interface PersonalGuaranteeFormState {
  enabled: boolean;
  guaranteedValue: number;
  guarantorRating: number;
  guarantorLgd?: number;
}

export interface DerivativeFormState {
  enabled: boolean;
  assetClass: DerivativeAssetClass;
  isPureDerivative: boolean;
  derivativeType: 'REC' | 'FULL' | 'ZERO';
  replacementCostOverride: string;
  notionalOverride: string;
}

export interface SimulatorFormState {
  presetId: string;
  operationName: string;
  segment: SegmentName;
  rating: number;
  product: string;
  currency: string;
  principal: number;
  totalLimit: number;
  spreadAnnualPct: number; // Em % a.a. (ex: 2.50 => 0.025)
  upfrontFee: number;
  monthlyFee: number;
  isLargeCorporate: boolean;
  applySmeFactor: boolean;
  turnoverBrl: number;
  turnoverEur: number;
  termMonths: number;
  graceMonths: number;
  amortization: AmortizationSystem;
  interestFrequency: InterestFrequency;
  customAmortizations: Record<number, number>;
  financialGuarantees: [
    FinancialGuaranteeFormSlot,
    FinancialGuaranteeFormSlot,
    FinancialGuaranteeFormSlot,
  ];
  personalGuarantee: PersonalGuaranteeFormState;
  derivative: DerivativeFormState;
}

export interface SimulatorPreset {
  id: string;
  label: string;
  description: string;
  badge: string;
  state: SimulatorFormState;
}

export const SEGMENT_OPTIONS: SegmentName[] = [
  'Corporate',
  'SCIB',
  'GIU',
  'Universidades',
  'E3',
  'Private',
];

export const VISIBLE_SEGMENT_OPTIONS: SegmentName[] = UI_VISIBILITY.corporateOnly
  ? ['Corporate']
  : SEGMENT_OPTIONS;

export const AMORTIZATION_OPTIONS: AmortizationSystem[] = [
  'Bullet',
  'Mensal',
  'Bimestral',
  'Trimestral',
  'Semestral',
  'Anual',
  'Irregular',
];

export const INTEREST_FREQUENCY_OPTIONS: InterestFrequency[] = [
  'Mensal',
  'Bimestral',
  'Trimestral',
  'Semestral',
  'Anual',
  'Bullet',
];

export const CURRENCY_OPTIONS = ['BRL', 'USD', 'EUR', 'GBP', 'CHF', 'JPY'] as const;

export const DERIVATIVE_ASSET_CLASSES: DerivativeAssetClass[] = [
  'Juros',
  'Câmbio',
  'Commodities',
  'Outros',
  'Ações',
];

const garantiaMarkerIdx = oracleData.products.findIndex((p) => p.name === 'GARANTIA');
export const CREDIT_PRODUCTS = (
  garantiaMarkerIdx > 0
    ? oracleData.products.slice(0, garantiaMarkerIdx)
    : oracleData.products
).map((p) => p.name);

/** Produtos exibidos na UI (os demais permanecem no Oracle/domínio, apenas ocultos). */
export const VISIBLE_CREDIT_PRODUCTS: string[] = UI_VISIBILITY.restrictProducts
  ? CREDIT_PRODUCTS.filter((name) =>
      (VISIBLE_PRODUCT_NAMES as readonly string[]).includes(name)
    )
  : CREDIT_PRODUCTS;

export const FINANCIAL_GUARANTEE_OPTIONS = oracleData.financial_guarantees.map((g) => ({
  name: g.name,
  haircut: g.haircut,
  mitigation: g.mitigation,
}));

export const RATING_OPTIONS = oracleData.ratings
  .map((r) => r.rating)
  .filter((r) => r > 0);

function emptyGuaranteeSlot(): FinancialGuaranteeFormSlot {
  return {
    enabled: false,
    name: 'CDI',
    value: 0,
    currency: 'BRL',
  };
}

export const DEFAULT_SIMULATOR_STATE: SimulatorFormState = {
  presetId: '',
  operationName: 'Operação Corporate 10MM',
  segment: 'Corporate',
  rating: 6.0,
  product: 'Capital de Giro / Resolução 63 / FGI',
  currency: 'BRL',
  principal: 10_000_000,
  totalLimit: 10_000_000,
  spreadAnnualPct: 3.25,
  upfrontFee: 0,
  monthlyFee: 0,
  isLargeCorporate: false,
  applySmeFactor: false,
  turnoverBrl: 350_000_000,
  turnoverEur: 60,
  termMonths: 36,
  graceMonths: 0,
  amortization: 'Mensal',
  interestFrequency: 'Mensal',
  customAmortizations: {},
  financialGuarantees: [emptyGuaranteeSlot(), emptyGuaranteeSlot(), emptyGuaranteeSlot()],
  personalGuarantee: {
    enabled: false,
    guaranteedValue: 0,
    guarantorRating: 7.5,
  },
  derivative: {
    enabled: false,
    assetClass: 'Juros',
    isPureDerivative: false,
    derivativeType: 'REC',
    replacementCostOverride: '',
    notionalOverride: '',
  },
};

export const SIMULATOR_PRESETS: SimulatorPreset[] = [
  {
    id: 'corp-bullet-10m',
    label: 'Corporate Bullet 10MM',
    description: 'Capital de Giro 36m Bullet, Rating 6.0, Spread 3,25% a.a.',
    badge: 'IRB',
    state: {
      ...DEFAULT_SIMULATOR_STATE,
      presetId: 'corp-bullet-10m',
      operationName: 'Corporate Bullet 10MM',
      upfrontFee: 50_000,
      amortization: 'Bullet',
    },
  },
  {
    id: 'giro-garantia-usd',
    label: 'Giro com Garantia USD',
    description: 'Operação BRL com garantia Títulos Públicos em USD (+11,31% haircut cambial).',
    badge: 'FX Mismatch',
    state: {
      ...DEFAULT_SIMULATOR_STATE,
      presetId: 'giro-garantia-usd',
      operationName: 'Giro com Garantia USD',
      segment: 'Corporate',
      rating: 5.5,
      product: 'Capital de Giro / Resolução 63 / FGI',
      currency: 'BRL',
      principal: 8_000_000,
      totalLimit: 8_000_000,
      spreadAnnualPct: 2.8,
      upfrontFee: 40_000,
      termMonths: 24,
      graceMonths: 6,
      amortization: 'Trimestral',
      interestFrequency: 'Mensal',
      financialGuarantees: [
        {
          enabled: true,
          name: 'TITULOS PUBLICOS',
          value: 4_000_000,
          currency: 'USD',
        },
        emptyGuaranteeSlot(),
        emptyGuaranteeSlot(),
      ],
    },
  },
  {
    id: 'swap-juros-saccr',
    label: 'Swap Juros SA-CCR',
    description: 'Derivativo puro de Juros (SF 0,50%, RWA Operacional zerado).',
    badge: 'SA-CCR',
    state: {
      ...DEFAULT_SIMULATOR_STATE,
      presetId: 'swap-juros-saccr',
      operationName: 'Swap Juros SA-CCR',
      segment: 'SCIB',
      rating: 6.5,
      product: 'Derivativo',
      currency: 'BRL',
      principal: 25_000_000,
      totalLimit: 25_000_000,
      spreadAnnualPct: 0.95,
      upfrontFee: 75_000,
      isLargeCorporate: true,
      termMonths: 36,
      graceMonths: 0,
      amortization: 'Bullet',
      interestFrequency: 'Semestral',
      derivative: {
        enabled: true,
        assetClass: 'Juros',
        isPureDerivative: true,
        derivativeType: 'REC',
        replacementCostOverride: '',
        notionalOverride: '25000000',
      },
    },
  },
  {
    id: 'sme-fator-pymes',
    label: 'SME Fator Pymes',
    description: 'Empresa elegível Pymes (faturamento ≤ 2,5MM BRL -> fator 76,19%).',
    badge: 'Pymes',
    state: {
      ...DEFAULT_SIMULATOR_STATE,
      presetId: 'sme-fator-pymes',
      operationName: 'SME Fator Pymes',
      segment: 'Corporate',
      rating: 5.0,
      product: 'Capital de Giro / Resolução 63 / FGI',
      currency: 'BRL',
      principal: 1_500_000,
      totalLimit: 1_500_000,
      spreadAnnualPct: 4.1,
      upfrontFee: 15_000,
      isLargeCorporate: false,
      applySmeFactor: true,
      turnoverBrl: 2_000_000,
      turnoverEur: 5,
      termMonths: 24,
      graceMonths: 3,
      amortization: 'Mensal',
      interestFrequency: 'Mensal',
    },
  },
  {
    id: 'golden-scib-comex',
    label: 'SCIB Comex 1MM (Oracle)',
    description: 'Caso Golden Master 1 da aba Portfolio (SCIB, Rating 6.0, 12m Bullet).',
    badge: 'Golden',
    state: {
      ...DEFAULT_SIMULATOR_STATE,
      presetId: 'golden-scib-comex',
      operationName: 'SCIB Comex 1MM (Oracle)',
      segment: 'SCIB',
      rating: 6.0,
      product: 'Comex',
      currency: 'BRL',
      principal: 1_000_000,
      totalLimit: 1_000_000,
      spreadAnnualPct: 1.5,
      upfrontFee: 0,
      monthlyFee: 0,
      isLargeCorporate: true,
      applySmeFactor: false,
      turnoverBrl: 5_000_000_000,
      turnoverEur: 900,
      termMonths: 12,
      graceMonths: 0,
      amortization: 'Bullet',
      interestFrequency: 'Bullet',
    },
  },
];

export const VISIBLE_SIMULATOR_PRESETS: SimulatorPreset[] =
  UI_VISIBILITY.corporateOnly
    ? SIMULATOR_PRESETS.filter((preset) => preset.state.segment === 'Corporate')
    : SIMULATOR_PRESETS;

/**
 * Converte o estado de formulário do Simulador para `OperationInput` puro do motor.
 * Não duplica nenhuma fórmula financeira — apenas mapeia entradas validadas.
 */
export function formStateToOperationInput(state: SimulatorFormState): OperationInput {
  const safePrincipal = Math.max(1, Number.isFinite(state.principal) ? state.principal : 1);
  const safeTerm = Math.min(180, Math.max(1, Math.round(state.termMonths || 12)));
  const safeGrace = Math.min(
    safeTerm - 1,
    Math.max(0, Math.round(state.graceMonths || 0))
  );
  const safeSpread = Math.max(0, (state.spreadAnnualPct || 0) / 100);

  const financialGuarantees: FinancialGuaranteeInput[] = state.financialGuarantees
    .filter((g) => g.enabled && g.value > 0)
    .map((g) => ({
      name: g.name,
      value: g.value,
      currency: g.currency,
    }));

  let personalGuarantee: OperationInput['personalGuarantee'];
  if (state.personalGuarantee.enabled && state.personalGuarantee.guaranteedValue > 0) {
    const gRow = lookupRating(state.personalGuarantee.guarantorRating);
    const guarantorPd =
      state.segment === 'SCIB' ? gRow.pd_rwa_scib : gRow.pd_rwa_corporate;
    personalGuarantee = {
      guaranteedValue: state.personalGuarantee.guaranteedValue,
      guarantorPd: Math.max(1e-6, guarantorPd),
      guarantorLgd: state.personalGuarantee.guarantorLgd,
    };
  }

  const isDerivProduct =
    state.product === 'Derivativo' ||
    state.product.includes('+ Derivativo') ||
    state.derivative.enabled;

  let derivative: OperationInput['derivative'];
  if (isDerivProduct) {
    const rcParsed =
      state.derivative.replacementCostOverride.trim() !== ''
        ? Number(state.derivative.replacementCostOverride)
        : undefined;
    const notionalParsed =
      state.derivative.notionalOverride.trim() !== ''
        ? Number(state.derivative.notionalOverride)
        : undefined;

    derivative = {
      assetClass: state.derivative.assetClass,
      isPureDerivative:
        state.product === 'Derivativo' ? true : state.derivative.isPureDerivative,
      derivativeType: state.derivative.derivativeType,
      replacementCost:
        rcParsed !== undefined && Number.isFinite(rcParsed) ? rcParsed : undefined,
      notional:
        notionalParsed !== undefined && Number.isFinite(notionalParsed) && notionalParsed >= 0
          ? notionalParsed
          : undefined,
    };
  }

  // Para amortização Irregular, garante mapa válido somando ao principal (fallback seguro)
  let customAmortizations: Record<number, number> | undefined;
  if (state.amortization === 'Irregular') {
    const entries = Object.entries(state.customAmortizations)
      .map(([m, v]) => [Number(m), Number(v)] as const)
      .filter(([m, v]) => Number.isInteger(m) && m >= 1 && m <= safeTerm && v > 0);
    const sum = entries.reduce((acc, [, v]) => acc + v, 0);
    if (entries.length > 0 && Math.abs(sum - safePrincipal) < 1e-4) {
      customAmortizations = Object.fromEntries(entries);
    } else {
      // Fallback provisório enquanto o usuário edita o modal irregular
      customAmortizations = { [safeTerm]: safePrincipal };
    }
  }

  return {
    segment: state.segment,
    rating: state.rating,
    product: state.product,
    currency: state.currency,
    principal: safePrincipal,
    totalLimit: Math.max(safePrincipal, state.totalLimit || safePrincipal),
    termMonths: safeTerm,
    graceMonths: safeGrace,
    spreadAnnual: safeSpread,
    amortization: state.amortization,
    interestFrequency: state.interestFrequency,
    customAmortizations,
    upfrontFee: Math.max(0, state.upfrontFee || 0),
    monthlyFee: Math.max(0, state.monthlyFee || 0),
    isLargeCorporate: state.isLargeCorporate,
    applySmeFactor: state.applySmeFactor,
    turnoverBrl: state.turnoverBrl > 0 ? state.turnoverBrl : undefined,
    turnoverEur: state.turnoverEur > 0 ? state.turnoverEur : undefined,
    financialGuarantees: financialGuarantees.length > 0 ? financialGuarantees : undefined,
    personalGuarantee,
    derivative,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Formatadores Institucionais e Semáforos
// ─────────────────────────────────────────────────────────────────────────────

export function formatCurrency(value: number, currency = 'BRL'): string {
  if (!Number.isFinite(value)) return '—';
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: currency === 'BRL' ? 'BRL' : 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

export function formatCompactCurrency(value: number): string {
  if (!Number.isFinite(value)) return '—';
  const abs = Math.abs(value);
  const sign = value < 0 ? '-' : '';
  if (abs >= 1_000_000_000) {
    return `${sign}R$ ${(abs / 1_000_000_000).toLocaleString('pt-BR', { maximumFractionDigits: 2 })}B`;
  }
  if (abs >= 1_000_000) {
    return `${sign}R$ ${(abs / 1_000_000).toLocaleString('pt-BR', { maximumFractionDigits: 2 })}M`;
  }
  if (abs >= 1_000) {
    return `${sign}R$ ${(abs / 1_000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}k`;
  }
  return formatCurrency(value);
}

export function formatPercent(ratio: number, digits = 2): string {
  if (!Number.isFinite(ratio)) return '—';
  return `${(ratio * 100).toLocaleString('pt-BR', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })}%`;
}

export type SemaphoreStatus = 'positive' | 'warning' | 'negative';

/**
 * Semáforo institucional do RoRWA:
 *  - Verde (positive): >= 2.20%
 *  - Âmbar (warning): 1.50% a 2.19%
 *  - Vermelho (negative): < 1.50%
 */
export function getRorwaSemaphore(rorwa: number): {
  status: SemaphoreStatus;
  label: string;
} {
  if (rorwa >= 0.022) return { status: 'positive', label: 'Acima da Meta' };
  if (rorwa >= 0.015) return { status: 'warning', label: 'Atenção' };
  return { status: 'negative', label: 'Abaixo do Mínimo' };
}
