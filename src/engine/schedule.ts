/**
 * src/engine/schedule.ts
 *
 * Motor de cronograma financeiro mensal (1 a 180 meses) para operações
 * corporativas. 100% puro em TypeScript com Decimal.js — zero dependências de UI.
 *
 * Suporta:
 *  - Sistemas de amortização: Bullet, Mensal, Bimestral, Trimestral, Semestral, Anual e Irregular
 *  - Período de carência de principal (0 <= C < N)
 *  - Frequência de pagamento de juros (competência mensal preservada para DRE)
 *  - Conservação estrita de principal: |∑ Amort_t - P| < 1e-12 e SaldoFim_N = 0
 */

import Decimal from 'decimal.js';
import { annualToMonthly } from './math-utils';

Decimal.set({ precision: 40, rounding: Decimal.ROUND_HALF_EVEN });

export type AmortizationSystem =
  | 'Bullet'
  | 'Mensal'
  | 'Bimestral'
  | 'Trimestral'
  | 'Semestral'
  | 'Anual'
  | 'Irregular';

export type InterestFrequency =
  | 'Bullet'
  | 'Mensal'
  | 'Bimestral'
  | 'Trimestral'
  | 'Semestral'
  | 'Anual';

export interface ScheduleInput {
  /** Valor principal da operação (P > 0) */
  principal: number;
  /** Prazo total em meses (1 <= N <= 180) */
  termMonths: number;
  /** Spread / taxa de juros anual (ex: 0.015 para 1.5% a.a.) */
  annualRate: number;
  /** Sistema de amortização de principal */
  amortization: AmortizationSystem;
  /** Meses de carência de principal (0 <= C < N). Padrão: 0 */
  graceMonths?: number;
  /** Frequência de pagamento de juros em caixa. Padrão: 'Mensal' */
  interestFrequency?: InterestFrequency;
  /**
   * Amortizações customizadas para sistema 'Irregular'.
   * Pode ser um mapa 1-indexed { [mes]: valor } ou um array de tamanho termMonths.
   */
  customAmortizations?: Record<number, number> | number[];
  /** Tarifa upfront / Ano 1 alocada no mês 1 (opcional). Padrão: 0 */
  upfrontFee?: number;
  /** Tarifas mensais recorrentes (opcional). Padrão: 0 */
  monthlyFee?: number;
  /** Limite total contratado (para cálculo de parcela não utilizada). Padrão: principal */
  totalLimit?: number;
}

export interface ScheduleMonth {
  /** Índice do mês (1 a N) */
  month: number;
  /** Ano contratual (1 a 15) */
  year: number;
  /** Saldo devedor no início do mês (SaldoIni_t) */
  beginningBalance: number;
  /** Juros apurados por competência no mês (Juros_t = SaldoIni_t * r_m) */
  interest: number;
  /** Juros efetivamente pagos em caixa no mês */
  interestPaid: number;
  /** Amortização de principal no mês (Amort_t) */
  amortization: number;
  /** Fluxo total pago no mês (Amort_t + interestPaid) */
  payment: number;
  /** Saldo devedor no fim do mês (SaldoFim_t = max(0, SaldoIni_t - Amort_t)) */
  endingBalance: number;
  /** Tarifas/fees apropriadas no mês */
  fee: number;
  /** Limite não utilizado no mês (max(0, totalLimit - SaldoIni_t)) */
  undrawnLimit: number;
  /** Indica se o mês está em período de carência de principal */
  isGracePeriod: boolean;
}

export interface ScheduleTotals {
  totalAmortization: number;
  totalInterest: number;
  totalFees: number;
  totalPayment: number;
  averageBalance: number;
  finalBalance: number;
}

export interface ScheduleResult {
  monthlyRate: number;
  months: ScheduleMonth[];
  totals: ScheduleTotals;
}

const PERIOD_MAP: Record<Exclude<AmortizationSystem, 'Bullet' | 'Irregular'>, number> = {
  Mensal: 1,
  Bimestral: 2,
  Trimestral: 3,
  Semestral: 6,
  Anual: 12,
};

const INTEREST_PERIOD_MAP: Record<Exclude<InterestFrequency, 'Bullet'>, number> = {
  Mensal: 1,
  Bimestral: 2,
  Trimestral: 3,
  Semestral: 6,
  Anual: 12,
};

const PRINCIPAL_CONSERVATION_TOLERANCE = 1e-6;

/**
 * Valida os parâmetros de entrada do cronograma financeiro.
 */
function validateScheduleInput(input: ScheduleInput): void {
  if (!Number.isFinite(input.principal) || input.principal <= 0) {
    throw new Error(`schedule: principal deve ser > 0, recebido ${input.principal}`);
  }
  if (
    !Number.isInteger(input.termMonths) ||
    input.termMonths < 1 ||
    input.termMonths > 180
  ) {
    throw new Error(
      `schedule: termMonths deve ser um inteiro entre 1 e 180, recebido ${input.termMonths}`
    );
  }
  if (!Number.isFinite(input.annualRate) || input.annualRate < 0) {
    throw new Error(`schedule: annualRate deve ser >= 0, recebido ${input.annualRate}`);
  }

  const grace = input.graceMonths ?? 0;
  if (!Number.isInteger(grace) || grace < 0 || grace >= input.termMonths) {
    throw new Error(
      `schedule: graceMonths deve ser um inteiro em [0, termMonths - 1], recebido ${grace} para prazo ${input.termMonths}`
    );
  }

  if (input.amortization === 'Irregular' && !input.customAmortizations) {
    throw new Error(
      'schedule: customAmortizations é obrigatório quando amortization === "Irregular"'
    );
  }
}

/**
 * Constrói o vetor de amortizações mensais (1-indexed em array de tamanho N)
 * usando Decimal.js para garantir conservação absoluta do principal.
 */
function buildAmortizationVector(
  principalDec: Decimal,
  termMonths: number,
  graceMonths: number,
  system: AmortizationSystem,
  customAmortizations?: Record<number, number> | number[]
): Decimal[] {
  const amorts: Decimal[] = Array.from({ length: termMonths }, () => new Decimal(0));

  if (system === 'Bullet') {
    amorts[termMonths - 1] = principalDec;
    return amorts;
  }

  if (system === 'Irregular') {
    let sum = new Decimal(0);

    if (Array.isArray(customAmortizations)) {
      if (customAmortizations.length !== termMonths) {
        throw new Error(
          `schedule: customAmortizations array deve ter tamanho ${termMonths}, recebido ${customAmortizations.length}`
        );
      }
      for (let i = 0; i < termMonths; i++) {
        const val = customAmortizations[i];
        if (!Number.isFinite(val) || val < 0) {
          throw new Error(`schedule: amortização irregular inválida no mês ${i + 1}: ${val}`);
        }
        const d = new Decimal(val);
        amorts[i] = d;
        sum = sum.plus(d);
      }
    } else if (customAmortizations) {
      for (const [monthStr, val] of Object.entries(customAmortizations)) {
        const m = Number(monthStr);
        if (!Number.isInteger(m) || m < 1 || m > termMonths) {
          throw new Error(
            `schedule: mês ${monthStr} fora do intervalo [1, ${termMonths}] em customAmortizations`
          );
        }
        if (!Number.isFinite(val) || val < 0) {
          throw new Error(`schedule: amortização irregular inválida no mês ${m}: ${val}`);
        }
        const d = new Decimal(val);
        amorts[m - 1] = d;
        sum = sum.plus(d);
      }
    }

    const diff = sum.minus(principalDec).abs();
    if (diff.greaterThan(PRINCIPAL_CONSERVATION_TOLERANCE)) {
      throw new Error(
        `schedule: soma das amortizações irregulares (${sum.toFixed(6)}) difere do principal (${principalDec.toFixed(6)})`
      );
    }

    // Ajusta eventual diferença sub-epsilon (< 1e-6) no último mês com amortização > 0
    if (!diff.isZero()) {
      let lastNonZeroIdx = termMonths - 1;
      for (let i = termMonths - 1; i >= 0; i--) {
        if (amorts[i].greaterThan(0)) {
          lastNonZeroIdx = i;
          break;
        }
      }
      amorts[lastNonZeroIdx] = amorts[lastNonZeroIdx].plus(principalDec.minus(sum));
    }

    return amorts;
  }

  // Sistemas periódicos: Mensal (1), Bimestral (2), Trimestral (3), Semestral (6), Anual (12)
  const period = PERIOD_MAP[system];
  const paymentMonths: number[] = [];

  for (let t = graceMonths + 1; t <= termMonths; t++) {
    if ((t - graceMonths) % period === 0) {
      paymentMonths.push(t);
    }
  }

  // Garante que o mês final N sempre liquide o saldo remanescente
  if (paymentMonths.length === 0 || paymentMonths[paymentMonths.length - 1] !== termMonths) {
    paymentMonths.push(termMonths);
  }

  const installmentCount = paymentMonths.length;
  const regularInstallment = principalDec.div(installmentCount);
  let accumulated = new Decimal(0);

  for (let i = 0; i < installmentCount; i++) {
    const m = paymentMonths[i];
    if (i === installmentCount - 1) {
      // Última parcela absorve exatamente o saldo restante para conservação exata
      amorts[m - 1] = principalDec.minus(accumulated);
    } else {
      amorts[m - 1] = regularInstallment;
      accumulated = accumulated.plus(regularInstallment);
    }
  }

  return amorts;
}

/**
 * Gera o cronograma financeiro mensal completo de 1 a N meses (máximo 180).
 */
export function generateSchedule(input: ScheduleInput): ScheduleResult {
  validateScheduleInput(input);

  const principalDec = new Decimal(input.principal);
  const termMonths = input.termMonths;
  const graceMonths = input.graceMonths ?? 0;
  const interestFrequency: InterestFrequency = input.interestFrequency ?? 'Mensal';
  const totalLimitDec = new Decimal(
    input.totalLimit !== undefined ? input.totalLimit : input.principal
  );
  const upfrontFeeDec = new Decimal(input.upfrontFee ?? 0);
  const monthlyFeeDec = new Decimal(input.monthlyFee ?? 0);

  const monthlyRateNum = annualToMonthly(input.annualRate);
  const monthlyRateDec = new Decimal(monthlyRateNum);

  const amorts = buildAmortizationVector(
    principalDec,
    termMonths,
    graceMonths,
    input.amortization,
    input.customAmortizations
  );

  const months: ScheduleMonth[] = [];
  let balanceDec = principalDec;
  let accruedInterestUnpaidDec = new Decimal(0);

  let totalAmortDec = new Decimal(0);
  let totalInterestDec = new Decimal(0);
  let totalFeesDec = new Decimal(0);
  let totalPaymentDec = new Decimal(0);
  let sumBalancesDec = new Decimal(0);

  for (let t = 1; t <= termMonths; t++) {
    const beginningBalanceDec = balanceDec;
    const interestDec = beginningBalanceDec.mul(monthlyRateDec);
    const amortDec = amorts[t - 1];

    // Controle de caixa de pagamento de juros conforme frequência configurada
    accruedInterestUnpaidDec = accruedInterestUnpaidDec.plus(interestDec);
    let interestPaidDec = new Decimal(0);

    if (interestFrequency === 'Bullet') {
      if (t === termMonths) {
        interestPaidDec = accruedInterestUnpaidDec;
        accruedInterestUnpaidDec = new Decimal(0);
      }
    } else {
      const intPeriod = INTEREST_PERIOD_MAP[interestFrequency];
      if (t % intPeriod === 0 || t === termMonths) {
        interestPaidDec = accruedInterestUnpaidDec;
        accruedInterestUnpaidDec = new Decimal(0);
      }
    }

    const rawEnding = beginningBalanceDec.minus(amortDec);
    const endingBalanceDec = rawEnding.lessThan(0) || t === termMonths
      ? new Decimal(0)
      : rawEnding;

    const feeDec = t === 1 ? upfrontFeeDec.plus(monthlyFeeDec) : monthlyFeeDec;
    const paymentDec = amortDec.plus(interestPaidDec);
    const undrawnDec = Decimal.max(0, totalLimitDec.minus(beginningBalanceDec));

    months.push({
      month: t,
      year: Math.ceil(t / 12),
      beginningBalance: beginningBalanceDec.toNumber(),
      interest: interestDec.toNumber(),
      interestPaid: interestPaidDec.toNumber(),
      amortization: amortDec.toNumber(),
      payment: paymentDec.toNumber(),
      endingBalance: endingBalanceDec.toNumber(),
      fee: feeDec.toNumber(),
      undrawnLimit: undrawnDec.toNumber(),
      isGracePeriod: t <= graceMonths,
    });

    totalAmortDec = totalAmortDec.plus(amortDec);
    totalInterestDec = totalInterestDec.plus(interestDec);
    totalFeesDec = totalFeesDec.plus(feeDec);
    totalPaymentDec = totalPaymentDec.plus(paymentDec);
    sumBalancesDec = sumBalancesDec.plus(beginningBalanceDec);

    balanceDec = endingBalanceDec;
  }

  return {
    monthlyRate: monthlyRateNum,
    months,
    totals: {
      totalAmortization: totalAmortDec.toNumber(),
      totalInterest: totalInterestDec.toNumber(),
      totalFees: totalFeesDec.toNumber(),
      totalPayment: totalPaymentDec.toNumber(),
      averageBalance: sumBalancesDec.div(termMonths).toNumber(),
      finalBalance: balanceDec.toNumber(),
    },
  };
}
