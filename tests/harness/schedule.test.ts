import { describe, it, expect } from 'vitest';
import {
  generateSchedule,
  type AmortizationSystem,
} from '@/engine/schedule';

const EPSILON = 1e-6;

describe('FEAT-03: Motor de Cronograma Financeiro Mensal (1 a 180 meses)', () => {
  describe('Sistemas de amortização e conservação de principal', () => {
    const periodicSystems: AmortizationSystem[] = [
      'Bullet',
      'Mensal',
      'Bimestral',
      'Trimestral',
      'Semestral',
      'Anual',
    ];

    for (const system of periodicSystems) {
      it(`garante conservação de principal e SaldoFim_N = 0 para sistema ${system} (36m, carência 0)`, () => {
        const principal = 10_000_000;
        const result = generateSchedule({
          principal,
          termMonths: 36,
          annualRate: 0.025,
          amortization: system,
          graceMonths: 0,
        });

        expect(result.months.length).toBe(36);
        expect(Math.abs(result.totals.totalAmortization - principal)).toBeLessThan(EPSILON);
        expect(result.totals.finalBalance).toBe(0);
        expect(result.months[35].endingBalance).toBe(0);
        expect(result.months[0].beginningBalance).toBe(principal);

        // Continuidade de saldo mês a mês
        for (let i = 1; i < result.months.length; i++) {
          expect(
            Math.abs(result.months[i].beginningBalance - result.months[i - 1].endingBalance)
          ).toBeLessThan(EPSILON);
        }
      });
    }

    it('suporta Bullet 12 meses (Golden Case 1 e 2) com juros mensais exatos', () => {
      const principal = 1_000_000;
      const annualRate = 0.015;
      const result = generateSchedule({
        principal,
        termMonths: 12,
        annualRate,
        amortization: 'Bullet',
        interestFrequency: 'Bullet',
      });

      const expectedMonthlyRate = Math.pow(1 + annualRate, 1 / 12) - 1;
      expect(result.monthlyRate).toBeCloseTo(expectedMonthlyRate, 12);

      for (let t = 1; t <= 11; t++) {
        const m = result.months[t - 1];
        expect(m.amortization).toBe(0);
        expect(m.beginningBalance).toBe(principal);
        expect(m.endingBalance).toBe(principal);
        expect(m.interestPaid).toBe(0);
        expect(m.interest).toBeCloseTo(principal * expectedMonthlyRate, 8);
      }

      const last = result.months[11];
      expect(last.amortization).toBe(principal);
      expect(last.endingBalance).toBe(0);
      expect(last.interestPaid).toBeCloseTo(result.totals.totalInterest, 8);
    });

    it('respeita período de carência (graceMonths) nos sistemas periódicos', () => {
      const principal = 6_000_000;
      const result = generateSchedule({
        principal,
        termMonths: 24,
        annualRate: 0.03,
        amortization: 'Trimestral',
        graceMonths: 6,
      });

      // Meses 1 a 6: carência, amortização = 0
      for (let t = 1; t <= 6; t++) {
        expect(result.months[t - 1].isGracePeriod).toBe(true);
        expect(result.months[t - 1].amortization).toBe(0);
        expect(result.months[t - 1].endingBalance).toBe(principal);
      }

      // Meses após carência: 18 meses / 3 = 6 parcelas iguais de 1.000.000 nos meses 9, 12, 15, 18, 21, 24
      const expectedPaymentMonths = [9, 12, 15, 18, 21, 24];
      for (let t = 7; t <= 24; t++) {
        expect(result.months[t - 1].isGracePeriod).toBe(false);
        if (expectedPaymentMonths.includes(t)) {
          expect(result.months[t - 1].amortization).toBeCloseTo(1_000_000, 6);
        } else {
          expect(result.months[t - 1].amortization).toBe(0);
        }
      }

      expect(Math.abs(result.totals.totalAmortization - principal)).toBeLessThan(EPSILON);
      expect(result.totals.finalBalance).toBe(0);
    });

    it('conserva principal mesmo quando (N - C) não é múltiplo exato do período', () => {
      const principal = 5_000_000;
      const result = generateSchedule({
        principal,
        termMonths: 14,
        annualRate: 0.02,
        amortization: 'Trimestral',
        graceMonths: 1,
      });

      expect(Math.abs(result.totals.totalAmortization - principal)).toBeLessThan(EPSILON);
      expect(result.totals.finalBalance).toBe(0);
      expect(result.months[13].endingBalance).toBe(0);
    });
  });

  describe('Sistema Irregular (mapa e array)', () => {
    it('suporta amortização irregular via mapa 1-indexed', () => {
      const principal = 1_000_000;
      const result = generateSchedule({
        principal,
        termMonths: 12,
        annualRate: 0.02,
        amortization: 'Irregular',
        customAmortizations: {
          3: 200_000,
          6: 300_000,
          12: 500_000,
        },
      });

      expect(result.months[2].amortization).toBe(200_000);
      expect(result.months[2].endingBalance).toBe(800_000);
      expect(result.months[5].amortization).toBe(300_000);
      expect(result.months[5].endingBalance).toBe(500_000);
      expect(result.months[11].amortization).toBe(500_000);
      expect(result.months[11].endingBalance).toBe(0);
      expect(Math.abs(result.totals.totalAmortization - principal)).toBeLessThan(EPSILON);
    });

    it('suporta amortização irregular via array de tamanho N', () => {
      const principal = 1_000_000;
      const custom = [0, 0, 250_000, 0, 0, 750_000];
      const result = generateSchedule({
        principal,
        termMonths: 6,
        annualRate: 0.018,
        amortization: 'Irregular',
        customAmortizations: custom,
      });

      expect(result.months[2].amortization).toBe(250_000);
      expect(result.months[5].amortization).toBe(750_000);
      expect(result.totals.finalBalance).toBe(0);
    });

    it('rejeita amortização irregular cuja soma difere do principal', () => {
      expect(() =>
        generateSchedule({
          principal: 1_000_000,
          termMonths: 6,
          annualRate: 0.02,
          amortization: 'Irregular',
          customAmortizations: { 3: 200_000, 6: 500_000 },
        })
      ).toThrow();
    });
  });

  describe('Extremos de prazo (1 a 180 meses), fees e limite não utilizado', () => {
    it('suporta prazo mínimo de 1 mês', () => {
      const result = generateSchedule({
        principal: 500_000,
        termMonths: 1,
        annualRate: 0.02,
        amortization: 'Mensal',
      });

      expect(result.months.length).toBe(1);
      expect(result.months[0].amortization).toBe(500_000);
      expect(result.months[0].endingBalance).toBe(0);
      expect(result.totals.finalBalance).toBe(0);
    });

    it('suporta prazo máximo de 180 meses (15 anos) sem acúmulo de erro numérico', () => {
      const principal = 100_000_000;
      const result = generateSchedule({
        principal,
        termMonths: 180,
        annualRate: 0.035,
        amortization: 'Mensal',
        graceMonths: 12,
      });

      expect(result.months.length).toBe(180);
      expect(result.months[179].year).toBe(15);
      expect(Math.abs(result.totals.totalAmortization - principal)).toBeLessThan(1e-9);
      expect(result.totals.finalBalance).toBe(0);
    });

    it('calcula corretamente fees upfront/mensais e undrawnLimit', () => {
      const result = generateSchedule({
        principal: 1_000_000,
        totalLimit: 1_500_000,
        termMonths: 4,
        annualRate: 0.02,
        amortization: 'Mensal',
        upfrontFee: 10_000,
        monthlyFee: 1_000,
      });

      expect(result.months[0].fee).toBe(11_000);
      expect(result.months[1].fee).toBe(1_000);
      expect(result.totals.totalFees).toBe(14_000);

      // Mês 1: saldo 1.000.000, limite 1.500.000 => undrawn = 500.000
      expect(result.months[0].undrawnLimit).toBe(500_000);
      // Mês 2: saldo 750.000 => undrawn = 750.000
      expect(result.months[1].undrawnLimit).toBe(750_000);
    });

    it('conserva soma de juros pagos igual à soma de juros de competência para todas as frequências', () => {
      const freqs = ['Bullet', 'Mensal', 'Bimestral', 'Trimestral', 'Semestral', 'Anual'] as const;
      for (const freq of freqs) {
        const result = generateSchedule({
          principal: 2_000_000,
          termMonths: 18,
          annualRate: 0.024,
          amortization: 'Semestral',
          interestFrequency: freq,
        });

        const sumPaid = result.months.reduce((acc, m) => acc + m.interestPaid, 0);
        expect(Math.abs(sumPaid - result.totals.totalInterest)).toBeLessThan(EPSILON);
      }
    });
  });

  describe('Validações de entrada inválida', () => {
    it('lança erro para prazo fora de [1, 180]', () => {
      expect(() =>
        generateSchedule({
          principal: 1_000_000,
          termMonths: 0,
          annualRate: 0.02,
          amortization: 'Bullet',
        })
      ).toThrow();

      expect(() =>
        generateSchedule({
          principal: 1_000_000,
          termMonths: 181,
          annualRate: 0.02,
          amortization: 'Bullet',
        })
      ).toThrow();
    });

    it('lança erro para carência >= prazo ou negativa', () => {
      expect(() =>
        generateSchedule({
          principal: 1_000_000,
          termMonths: 12,
          annualRate: 0.02,
          amortization: 'Mensal',
          graceMonths: 12,
        })
      ).toThrow();

      expect(() =>
        generateSchedule({
          principal: 1_000_000,
          termMonths: 12,
          annualRate: 0.02,
          amortization: 'Mensal',
          graceMonths: -1,
        })
      ).toThrow();
    });

    it('lança erro para principal <= 0', () => {
      expect(() =>
        generateSchedule({
          principal: 0,
          termMonths: 12,
          annualRate: 0.02,
          amortization: 'Bullet',
        })
      ).toThrow();
    });
  });
});
