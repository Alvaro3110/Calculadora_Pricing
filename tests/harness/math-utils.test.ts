import { describe, it, expect } from 'vitest';
import {
  normCdf,
  normInv,
  irbCorrelation,
  irbMaturityB,
  effectiveMaturity,
  irr,
  xirr,
  annualToMonthly,
  monthlyToAnnual,
  saccrDuration,
  saccrHorizon,
} from '@/engine/math-utils';

// ─────────────────────────────────────────────────────────────────────────────
// normCdf — Standard Normal CDF Φ(x)
// ─────────────────────────────────────────────────────────────────────────────

describe('normCdf — Standard Normal CDF Φ(x)', () => {
  // Reference values from standard normal tables / Excel NORM.S.DIST
  const referenceValues: Array<[number, number]> = [
    [0.0, 0.5],
    [1.0, 0.8413447460685429],
    [-1.0, 0.15865525393145702],
    [2.0, 0.9772498680518208],
    [-2.0, 0.022750131948179195],
    [3.0, 0.9986501019683699],
    [-3.0, 0.0013498980316300946],
    [3.09023, 0.999], // Φ⁻¹(0.999) ≈ 3.09023 — used in Basel IRB
    [0.5, 0.6914624612740131],
    [-0.5, 0.3085375387259869],
  ];

  for (const [x, expected] of referenceValues) {
    it(`Φ(${x}) ≈ ${expected}`, () => {
      expect(normCdf(x)).toBeCloseTo(expected, 6);
    });
  }

  it('handles extreme values', () => {
    expect(normCdf(10)).toBeCloseTo(1, 10);
    expect(normCdf(-10)).toBeCloseTo(0, 10);
  });

  it('satisfies symmetry: Φ(x) + Φ(-x) = 1', () => {
    for (const x of [0.1, 0.5, 1.0, 2.0, 3.0]) {
      expect(normCdf(x) + normCdf(-x)).toBeCloseTo(1.0, 12);
    }
  });

  it('handles Infinity', () => {
    expect(normCdf(Infinity)).toBe(1);
    expect(normCdf(-Infinity)).toBe(0);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// normInv — Inverse Normal Φ⁻¹(p) via Acklam's algorithm
// ─────────────────────────────────────────────────────────────────────────────

describe('normInv — Inverse Normal Φ⁻¹(p) (Acklam)', () => {
  // Reference: Φ⁻¹(p) values from standard tables / Excel NORM.S.INV
  const referenceValues: Array<[number, number]> = [
    [0.5, 0.0],
    [0.8413447460685429, 1.0],
    [0.15865525393145702, -1.0],
    [0.9772498680518208, 2.0],
    [0.022750131948179195, -2.0],
    [0.9986501019683699, 3.0],
    [0.0013498980316300946, -3.0],
    [0.999, 3.090232306167813], // Key Basel IRB quantile
    [0.975, 1.959963984540054],
    [0.025, -1.959963984540054],
    [0.9, 1.2815515655446004],
    [0.1, -1.2815515655446004],
    [0.01, -2.3263478740408408],
  ];

  for (const [p, expected] of referenceValues) {
    it(`Φ⁻¹(${p}) ≈ ${expected} with |error| < 1e-9`, () => {
      const result = normInv(p);
      expect(Math.abs(result - expected)).toBeLessThan(1e-9);
    });
  }

  it('roundtrips with normCdf: Φ(Φ⁻¹(p)) ≈ p', () => {
    for (const p of [0.001, 0.01, 0.1, 0.25, 0.5, 0.75, 0.9, 0.99, 0.999]) {
      expect(normCdf(normInv(p))).toBeCloseTo(p, 9);
    }
  });

  it('handles boundary values', () => {
    expect(normInv(0)).toBe(-Infinity);
    expect(normInv(1)).toBe(Infinity);
    expect(() => normInv(-0.1)).toThrow();
    expect(() => normInv(1.1)).toThrow();
  });

  it('Basel IRB specific: Φ⁻¹(0.999) roundtrip', () => {
    const q = normInv(0.999);
    expect(q).toBeCloseTo(3.090232306167813, 9);
    expect(normCdf(q)).toBeCloseTo(0.999, 10);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// irbCorrelation — Basel IRB asset correlation R(PD)
// ─────────────────────────────────────────────────────────────────────────────

describe('irbCorrelation — Basel IRB R(PD)', () => {
  it('range is [0.12, 0.24] for PD ∈ (0, 1)', () => {
    for (const pd of [0.0001, 0.001, 0.01, 0.05, 0.1, 0.5, 0.99]) {
      const R = irbCorrelation(pd);
      expect(R).toBeGreaterThanOrEqual(0.12);
      expect(R).toBeLessThanOrEqual(0.24);
    }
  });

  it('is monotonically decreasing in PD', () => {
    const pds = [0.0001, 0.001, 0.01, 0.05, 0.1, 0.3, 0.5, 0.99];
    for (let i = 1; i < pds.length; i++) {
      expect(irbCorrelation(pds[i])).toBeLessThanOrEqual(
        irbCorrelation(pds[i - 1]) + 1e-12
      );
    }
  });

  it('low PD → R near 0.24', () => {
    expect(irbCorrelation(0.0001)).toBeCloseTo(0.24, 2);
  });

  it('high PD → R near 0.12', () => {
    expect(irbCorrelation(0.99)).toBeCloseTo(0.12, 2);
  });

  it('throws for PD out of (0, 1)', () => {
    expect(() => irbCorrelation(0)).toThrow();
    expect(() => irbCorrelation(1)).toThrow();
    expect(() => irbCorrelation(-0.1)).toThrow();
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// irbMaturityB — Maturity adjustment factor b(PD)
// ─────────────────────────────────────────────────────────────────────────────

describe('irbMaturityB — b(PD) = [0.11852 - 0.05478 × ln(PD)]²', () => {
  it('computes correct values for known PDs', () => {
    // For PD = 0.01: b = [0.11852 - 0.05478 * ln(0.01)]² = [0.11852 + 0.252377]² = [0.370897]² ≈ 0.13756
    const b = irbMaturityB(0.01);
    const expected = Math.pow(0.11852 - 0.05478 * Math.log(0.01), 2);
    expect(b).toBeCloseTo(expected, 10);
  });

  it('is positive for all valid PDs', () => {
    for (const pd of [0.0001, 0.001, 0.01, 0.1, 0.5, 0.99]) {
      expect(irbMaturityB(pd)).toBeGreaterThan(0);
    }
  });

  it('throws for PD out of (0, 1)', () => {
    expect(() => irbMaturityB(0)).toThrow();
    expect(() => irbMaturityB(1)).toThrow();
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// effectiveMaturity — M_t clamped to [1, 5]
// ─────────────────────────────────────────────────────────────────────────────

describe('effectiveMaturity — M(t, N) clamped to [1, 5]', () => {
  it('clamps to minimum 1 year', () => {
    expect(effectiveMaturity(12, 12)).toBe(1); // 1/12 year → clamp to 1
    expect(effectiveMaturity(11, 12)).toBe(1); // 2/12 → clamp to 1
  });

  it('clamps to maximum 5 years', () => {
    expect(effectiveMaturity(1, 180)).toBe(5); // 180/12 = 15 → clamp to 5
    expect(effectiveMaturity(1, 120)).toBe(5); // 120/12 = 10 → clamp to 5
  });

  it('computes correctly in mid-range', () => {
    // t=1, N=36 → (36-1+1)/12 = 3.0
    expect(effectiveMaturity(1, 36)).toBeCloseTo(3.0, 10);
    // t=13, N=36 → (36-13+1)/12 = 2.0
    expect(effectiveMaturity(13, 36)).toBeCloseTo(2.0, 10);
  });

  it('always stays in [1, 5]', () => {
    for (let N = 1; N <= 180; N++) {
      for (let t = 1; t <= N; t++) {
        const M = effectiveMaturity(t, N);
        expect(M).toBeGreaterThanOrEqual(1);
        expect(M).toBeLessThanOrEqual(5);
      }
    }
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// IRR — Internal Rate of Return
// ─────────────────────────────────────────────────────────────────────────────

describe('IRR — Internal Rate of Return', () => {
  it('computes a simple investment/return correctly', () => {
    // Invest 100, receive 110 after 1 period → IRR = 10%
    const rate = irr([-100, 110]);
    expect(rate).toBeCloseTo(0.1, 8);
  });

  it('computes a standard project cash flow', () => {
    // Invest 1000, receive 300 for 4 periods → IRR ≈ 7.71%
    const rate = irr([-1000, 300, 300, 300, 300]);
    expect(rate).toBeCloseTo(0.07714, 4);
  });

  it('handles zero NPV cash flows', () => {
    // Invest 100, receive 50, 50 → IRR = 0
    const rate = irr([-100, 50, 50]);
    expect(rate).toBeCloseTo(0, 6);
  });

  it('throws with fewer than 2 cash flows', () => {
    expect(() => irr([-100])).toThrow();
    expect(() => irr([])).toThrow();
  });

  it('computes bullet bond IRR correctly', () => {
    // 1MM principal, 12 monthly interest payments at 1.5% a.m., bullet
    const principal = 1_000_000;
    const monthlyRate = 0.015;
    const interest = principal * monthlyRate;
    const cfs = [-principal];
    for (let i = 1; i < 12; i++) cfs.push(interest);
    cfs.push(interest + principal);
    const rate = irr(cfs);
    expect(rate).toBeCloseTo(monthlyRate, 6);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// XIRR — Extended IRR for irregular dates
// ─────────────────────────────────────────────────────────────────────────────

describe('XIRR — Extended IRR for irregular dates', () => {
  it('computes a simple 1-year investment', () => {
    const cfs = [-100, 110];
    const dates = [new Date('2025-01-01'), new Date('2026-01-01')];
    const rate = xirr(cfs, dates);
    expect(rate).toBeCloseTo(0.1, 3);
  });

  it('computes quarterly cash flows', () => {
    const cfs = [-1000, 300, 300, 300, 300];
    const dates = [
      new Date('2025-01-01'),
      new Date('2025-04-01'),
      new Date('2025-07-01'),
      new Date('2025-10-01'),
      new Date('2026-01-01'),
    ];
    const rate = xirr(cfs, dates);
    // Should be a positive annual rate around ~25-35%
    expect(rate).toBeGreaterThan(0.1);
    expect(rate).toBeLessThan(0.5);
  });

  it('throws with mismatched arrays', () => {
    expect(() =>
      xirr([-100, 110], [new Date('2025-01-01')])
    ).toThrow();
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// annualToMonthly / monthlyToAnnual — Rate conversion
// ─────────────────────────────────────────────────────────────────────────────

describe('annualToMonthly / monthlyToAnnual — rate conversion', () => {
  it('converts CoE 14.70% a.a. to monthly correctly', () => {
    const monthly = annualToMonthly(0.147);
    // Expected: (1.147)^(1/12) - 1 ≈ 0.011494715...
    expect(monthly).toBeCloseTo(0.011494715485939944, 12);
  });

  it('roundtrips: monthlyToAnnual(annualToMonthly(r)) ≈ r', () => {
    for (const r of [0.01, 0.05, 0.1, 0.147, 0.2, 0.5]) {
      const monthly = annualToMonthly(r);
      expect(monthlyToAnnual(monthly)).toBeCloseTo(r, 10);
    }
  });

  it('handles zero rate', () => {
    expect(annualToMonthly(0)).toBeCloseTo(0, 15);
    expect(monthlyToAnnual(0)).toBeCloseTo(0, 15);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// SA-CCR Duration and Horizon
// ─────────────────────────────────────────────────────────────────────────────

describe('SA-CCR supervisory duration and horizon', () => {
  it('duration is capped at 5', () => {
    // Very long remaining maturity → capped
    expect(saccrDuration(1, 180)).toBeLessThanOrEqual(5);
  });

  it('duration = 0 at maturity', () => {
    expect(saccrDuration(12, 12)).toBe(0);
  });

  it('horizon = 0 at maturity', () => {
    expect(saccrHorizon(12, 12)).toBe(0);
  });

  it('horizon ≤ 1 always', () => {
    for (let t = 1; t <= 60; t++) {
      expect(saccrHorizon(t, 60)).toBeLessThanOrEqual(1 + 1e-12);
    }
  });

  it('horizon = 1 when remaining > 1 year', () => {
    // t=1, N=60 → (60-1)/12 = 4.916 > 1 → horizon = √1 = 1
    expect(saccrHorizon(1, 60)).toBeCloseTo(1.0, 10);
  });

  it('computes duration for Rates class correctly', () => {
    // t=1, N=12 → remaining = 11/12 ≈ 0.9167 years
    // duration = (1 - e^(-0.05 × 0.9167)) / 0.05
    const remaining = 11 / 12;
    const expected = (1 - Math.exp(-0.05 * remaining)) / 0.05;
    expect(saccrDuration(1, 12)).toBeCloseTo(expected, 10);
  });
});
