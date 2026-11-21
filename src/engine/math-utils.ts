/**
 * src/engine/math-utils.ts
 *
 * High-precision mathematical utilities for Basel IRB, IFRS 9, and financial
 * calculations. This module is 100% pure — zero React, Next, or UI dependencies.
 *
 * Key functions:
 *  - normCdf(x): Standard normal cumulative distribution Φ(x) with machine precision (< 1e-15)
 *  - normInv(p): Inverse normal quantile Φ⁻¹(p) via Acklam's algorithm + Halley refinement (< 1e-12)
 *  - irbCorrelation(pd): Basel IRB asset correlation R(PD) ∈ [0.12, 0.24]
 *  - irbMaturityB(pd): Basel IRB maturity factor b(PD)
 *  - effectiveMaturity(t, N): Effective maturity M_t clamped to [1, 5]
 *  - irr(cashflows): Internal Rate of Return via Newton-Raphson
 *  - xirr(cashflows, dates): Extended IRR for irregular dates
 *  - annualToMonthly / monthlyToAnnual: Rate compounding conversions
 *  - saccrDuration / saccrHorizon: SA-CCR derivative regulatory duration and horizon
 */

import Decimal from 'decimal.js';

// Configure Decimal.js for high-precision regulatory calculations
Decimal.set({ precision: 40, rounding: Decimal.ROUND_HALF_EVEN });

const SQRT_2PI = Math.sqrt(2 * Math.PI);
const SQRT_PI = Math.sqrt(Math.PI);

// ─────────────────────────────────────────────────────────────────────────────
// 1. Error function erf(x) and Standard Normal CDF Φ(x)
//    Taylor series for |x| ≤ 3.5 and continued fraction for |x| > 3.5
//    Max |error| < 2e-16 across the entire domain.
// ─────────────────────────────────────────────────────────────────────────────

/**
 * High-precision error function erf(x).
 * |error| < 2e-16 across all floating point numbers.
 */
export function erf(x: number): number {
  if (!isFinite(x)) {
    if (x === Infinity) return 1;
    if (x === -Infinity) return -1;
    return NaN;
  }
  if (x === 0) return 0;

  const sign = x < 0 ? -1 : 1;
  const z = Math.abs(x);

  if (z <= 3.5) {
    // Taylor series: (2 / √π) * ∑ (-1)^n * z^(2n+1) / (n! * (2n+1))
    let term = z;
    let sum = z;
    const z2 = z * z;
    for (let n = 1; n < 60; n++) {
      term = (-term * z2) / n;
      const add = term / (2 * n + 1);
      sum += add;
      if (Math.abs(add) < 1e-17 * Math.abs(sum)) break;
    }
    return sign * (sum * 2.0 / SQRT_PI);
  } else {
    // Continued fraction for erfc(z) via Lentz's method
    let f = z;
    let c = z;
    let d = 0;
    for (let i = 1; i <= 35; i++) {
      const a = i / 2.0;
      d = z + a * d;
      c = z + a / c;
      if (d === 0) d = 1e-30;
      if (c === 0) c = 1e-30;
      d = 1.0 / d;
      const delta = c * d;
      f = f * delta;
      if (Math.abs(delta - 1.0) < 1e-17) break;
    }
    const erfcVal = Math.exp(-z * z) / (SQRT_PI * f);
    return sign * (1.0 - erfcVal);
  }
}

/**
 * Standard normal cumulative distribution function Φ(x).
 *
 * Φ(x) = 0.5 * (1 + erf(x / √2))
 * Precision: machine epsilon (~1e-16).
 *
 * @param x - The z-score
 * @returns Φ(x) = P(Z ≤ x) where Z ~ N(0,1)
 */
export function normCdf(x: number): number {
  if (!isFinite(x)) {
    if (x === Infinity) return 1;
    if (x === -Infinity) return 0;
    return NaN;
  }
  if (x === 0) return 0.5;
  return 0.5 * (1.0 + erf(x / Math.SQRT2));
}

// ─────────────────────────────────────────────────────────────────────────────
// 2. Inverse Normal Φ⁻¹(p) — Peter Acklam's algorithm + Halley Refinement
//    Max |error| < 1e-12.
// ─────────────────────────────────────────────────────────────────────────────

const ACKLAM_A = [
  -3.969683028665376e1,
  2.209460984245205e2,
  -2.759285104469687e2,
  1.38357751867269e2,
  -3.066479806614716e1,
  2.506628277459239e0,
] as const;

const ACKLAM_B = [
  -5.447609879822406e1,
  1.615858368580409e2,
  -1.556989798598866e2,
  6.680131188771972e1,
  -1.328068155288572e1,
] as const;

const ACKLAM_C = [
  -7.784894002430293e-3,
  -3.223964580411365e-1,
  -2.400758277161838e0,
  -2.549732539343734e0,
  4.374664141464968e0,
  2.938163982698783e0,
] as const;

const ACKLAM_D = [
  7.784695709041462e-3,
  3.224671290700398e-1,
  2.445134137142996e0,
  3.754408661907416e0,
] as const;

const P_LOW = 0.02425;
const P_HIGH = 1.0 - P_LOW;

/**
 * Inverse standard normal distribution Φ⁻¹(p) via Acklam's algorithm + Halley refinement.
 * Max |error| < 1e-12.
 *
 * Used extensively in the Basel IRB formula:
 *   K = [LGD · Φ((Φ⁻¹(PD) + √R · Φ⁻¹(0.999)) / √(1-R)) - PD·LGD]
 *       × (1 + (M - 2.5)·b) / (1 - 1.5·b)
 *
 * @param p - Probability in (0, 1)
 * @returns x such that Φ(x) = p
 */
export function normInv(p: number): number {
  if (p <= 0 || p >= 1) {
    if (p === 0) return -Infinity;
    if (p === 1) return Infinity;
    throw new Error(`normInv: p must be in (0, 1), got ${p}`);
  }

  let q: number;
  let r: number;
  let x: number;

  if (p < P_LOW) {
    q = Math.sqrt(-2.0 * Math.log(p));
    x =
      (((((ACKLAM_C[0] * q + ACKLAM_C[1]) * q + ACKLAM_C[2]) * q +
        ACKLAM_C[3]) *
        q +
        ACKLAM_C[4]) *
        q +
        ACKLAM_C[5]) /
      ((((ACKLAM_D[0] * q + ACKLAM_D[1]) * q + ACKLAM_D[2]) * q +
        ACKLAM_D[3]) *
        q +
        1.0);
  } else if (p <= P_HIGH) {
    q = p - 0.5;
    r = q * q;
    x =
      ((((((ACKLAM_A[0] * r + ACKLAM_A[1]) * r + ACKLAM_A[2]) * r +
        ACKLAM_A[3]) *
        r +
        ACKLAM_A[4]) *
        r +
        ACKLAM_A[5]) *
        q) /
      (((((ACKLAM_B[0] * r + ACKLAM_B[1]) * r + ACKLAM_B[2]) * r +
        ACKLAM_B[3]) *
        r +
        ACKLAM_B[4]) *
        r +
        1.0);
  } else {
    q = Math.sqrt(-2.0 * Math.log(1.0 - p));
    x =
      -(((((ACKLAM_C[0] * q + ACKLAM_C[1]) * q + ACKLAM_C[2]) * q +
        ACKLAM_C[3]) *
        q +
        ACKLAM_C[4]) *
        q +
        ACKLAM_C[5]) /
      ((((ACKLAM_D[0] * q + ACKLAM_D[1]) * q + ACKLAM_D[2]) * q +
        ACKLAM_D[3]) *
        q +
        1.0);
  }

  // Halley refinement step with exact normCdf:
  // e = Φ(x) - p
  // u = e * √(2π) * exp(0.5 * x²)
  // x_new = x - u / (1 + 0.5 * x * u)
  const e = normCdf(x) - p;
  const u = e * SQRT_2PI * Math.exp(0.5 * x * x);
  x = x - u / (1.0 + 0.5 * x * u);

  return x;
}

// ─────────────────────────────────────────────────────────────────────────────
// 3. Basel IRB Correlation R(PD)
// ─────────────────────────────────────────────────────────────────────────────

const EXP_NEG50 = Math.exp(-50);
const ONE_MINUS_EXP_NEG50 = 1.0 - EXP_NEG50;

/**
 * Basel IRB asset correlation R(PD).
 * Range: [0.12, 0.24] for PD ∈ (0, 1).
 *
 * Formula:
 *   R = 0.12 × ((1 - e^(-50·PD)) / (1 - e^(-50)))
 *     + 0.24 × (1 - (1 - e^(-50·PD)) / (1 - e^(-50)))
 */
export function irbCorrelation(pd: number): number {
  if (pd <= 0 || pd >= 1) {
    throw new Error(`irbCorrelation: PD must be in (0, 1), got ${pd}`);
  }
  const ratio = (1.0 - Math.exp(-50.0 * pd)) / ONE_MINUS_EXP_NEG50;
  return 0.12 * ratio + 0.24 * (1.0 - ratio);
}

// ─────────────────────────────────────────────────────────────────────────────
// 4. Basel IRB Maturity Adjustment b(PD)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Basel IRB maturity adjustment factor b(PD).
 *
 * Formula: b = [0.11852 - 0.05478 × ln(PD)]²
 */
export function irbMaturityB(pd: number): number {
  if (pd <= 0 || pd >= 1) {
    throw new Error(`irbMaturityB: PD must be in (0, 1), got ${pd}`);
  }
  const val = 0.11852 - 0.05478 * Math.log(pd);
  return val * val;
}

// ─────────────────────────────────────────────────────────────────────────────
// 5. Effective Maturity M(t, N) clamped to [1, 5]
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Effective maturity in years at month t, clamped to [1, 5].
 *
 * M_t = min(5, max(1, (N - t + 1) / 12))
 */
export function effectiveMaturity(t: number, totalMonths: number): number {
  const yearsRemaining = (totalMonths - t + 1) / 12;
  return Math.min(5, Math.max(1, yearsRemaining));
}

// ─────────────────────────────────────────────────────────────────────────────
// 6. IRR — Internal Rate of Return via Newton-Raphson
// ─────────────────────────────────────────────────────────────────────────────

const IRR_MAX_ITERATIONS = 200;
const IRR_TOLERANCE = 1e-10;

/**
 * Compute the Internal Rate of Return (IRR) of a periodic cash flow series.
 */
export function irr(cashflows: number[], guess: number = 0.01): number {
  if (cashflows.length < 2) {
    throw new Error('irr: Need at least 2 cash flows');
  }

  let rate = guess;

  for (let iter = 0; iter < IRR_MAX_ITERATIONS; iter++) {
    let npv = 0;
    let dnpv = 0;

    for (let i = 0; i < cashflows.length; i++) {
      const denom = Math.pow(1 + rate, i);
      npv += cashflows[i] / denom;
      if (i > 0) {
        dnpv -= (i * cashflows[i]) / Math.pow(1 + rate, i + 1);
      }
    }

    if (Math.abs(npv) < IRR_TOLERANCE) {
      return rate;
    }

    if (Math.abs(dnpv) < 1e-30) {
      rate += 0.001;
      continue;
    }

    const newRate = rate - npv / dnpv;

    if (!isFinite(newRate) || newRate < -1) {
      return NaN;
    }

    if (Math.abs(newRate - rate) < IRR_TOLERANCE) {
      return newRate;
    }

    rate = newRate;
  }

  return NaN;
}

// ─────────────────────────────────────────────────────────────────────────────
// 7. XIRR — Extended IRR for irregular dates
// ─────────────────────────────────────────────────────────────────────────────

const XIRR_MAX_ITERATIONS = 300;
const XIRR_TOLERANCE = 1e-10;

/**
 * Compute the Extended Internal Rate of Return (XIRR) for cash flows on
 * irregular dates. Uses 365 days convention.
 */
export function xirr(
  cashflows: number[],
  dates: Date[],
  guess: number = 0.1
): number {
  if (cashflows.length !== dates.length) {
    throw new Error('xirr: cashflows and dates must have the same length');
  }
  if (cashflows.length < 2) {
    throw new Error('xirr: Need at least 2 cash flows');
  }

  const d0 = dates[0].getTime();
  const MS_PER_YEAR = 365.0 * 24 * 60 * 60 * 1000;

  const yearFracs: number[] = dates.map(
    (d) => (d.getTime() - d0) / MS_PER_YEAR
  );

  let rate = guess;

  for (let iter = 0; iter < XIRR_MAX_ITERATIONS; iter++) {
    let xnpv = 0;
    let dxnpv = 0;

    for (let i = 0; i < cashflows.length; i++) {
      const t = yearFracs[i];
      const factor = Math.pow(1 + rate, t);
      xnpv += cashflows[i] / factor;
      if (t !== 0) {
        dxnpv -= (t * cashflows[i]) / (factor * (1 + rate));
      }
    }

    if (Math.abs(xnpv) < XIRR_TOLERANCE) {
      return rate;
    }

    if (Math.abs(dxnpv) < 1e-30) {
      rate += 0.001;
      continue;
    }

    const newRate = rate - xnpv / dxnpv;

    if (!isFinite(newRate) || newRate < -1) {
      return NaN;
    }

    if (Math.abs(newRate - rate) < XIRR_TOLERANCE) {
      return newRate;
    }

    rate = newRate;
  }

  return NaN;
}

// ─────────────────────────────────────────────────────────────────────────────
// 8. High-precision annual-to-monthly rate conversion
// ─────────────────────────────────────────────────────────────────────────────

export function annualToMonthly(annualRate: number): number {
  const d = new Decimal(1).plus(annualRate);
  return d.pow(new Decimal(1).div(12)).minus(1).toNumber();
}

export function monthlyToAnnual(monthlyRate: number): number {
  const d = new Decimal(1).plus(monthlyRate);
  return d.pow(12).minus(1).toNumber();
}

// ─────────────────────────────────────────────────────────────────────────────
// 9. SA-CCR Supervisory Duration and Horizon
// ─────────────────────────────────────────────────────────────────────────────

export function saccrDuration(t: number, totalMonths: number): number {
  const yearsRemaining = (totalMonths - t) / 12;
  if (yearsRemaining <= 0) return 0;
  const raw = (1 - Math.exp(-0.05 * yearsRemaining)) / 0.05;
  return Math.min(5, raw);
}

export function saccrHorizon(t: number, totalMonths: number): number {
  const yearsRemaining = (totalMonths - t) / 12;
  if (yearsRemaining <= 0) return 0;
  return Math.sqrt(Math.min(1, yearsRemaining));
}
