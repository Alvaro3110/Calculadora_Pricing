import { describe, it, expect } from 'vitest';
import oracleData from '@/data/oracle-tables.json';
import { normCdf, normInv, irbCorrelation, irbMaturityB } from '@/engine/math-utils';
import {
  SME_FACTOR_THRESHOLD_BRL,
  SME_FACTOR_LOW,
  SME_FACTOR_HIGH,
  SCIB_SEGMENT_MULTIPLIER,
  calculateSmeFactor,
  calculateIrbCorrelation,
  calculateEffectiveMaturity,
  calculateIrbRwa,
  calculateStdRwa,
  calculateLeasingEAD,
  calculateLeasingRwa,
  calculateOperationalRwa,
  calculateMonthlyRwa,
} from '@/engine/rwa';

const EPSILON = 1e-6;

describe('FEAT-05: Motor de RWA Regulatório (IRB, STD, Leasing) e RWA Operacional', () => {
  describe('1. Fator Pymes / SME', () => {
    it('lê constantes exatamente do Oracle', () => {
      expect(SME_FACTOR_THRESHOLD_BRL).toBe(oracleData.constants.sme_factor_threshold_brl);
      expect(SME_FACTOR_LOW).toBe(0.7619);
      expect(SME_FACTOR_HIGH).toBe(0.85);
    });

    it('retorna 0.7619 para exposição/faturamento <= 2.500.000 BRL', () => {
      expect(calculateSmeFactor({ exposureOrRevenueBrl: 0 })).toBe(0.7619);
      expect(calculateSmeFactor({ exposureOrRevenueBrl: 1_000_000 })).toBe(0.7619);
      expect(calculateSmeFactor({ exposureOrRevenueBrl: 2_500_000 })).toBe(0.7619);
    });

    it('retorna 0.85 para exposição/faturamento > 2.500.000 BRL', () => {
      expect(calculateSmeFactor({ exposureOrRevenueBrl: 2_500_000.01 })).toBe(0.85);
      expect(calculateSmeFactor({ exposureOrRevenueBrl: 50_000_000 })).toBe(0.85);
    });

    it('retorna 1.0 quando applySmeFactor=false ou isLargeCorporate=true', () => {
      expect(
        calculateSmeFactor({ exposureOrRevenueBrl: 1_000_000, applySmeFactor: false })
      ).toBe(1.0);
      expect(
        calculateSmeFactor({ exposureOrRevenueBrl: 1_000_000, isLargeCorporate: true })
      ).toBe(1.0);
    });

    it('rejeita exposição negativa ou não finita', () => {
      expect(() => calculateSmeFactor({ exposureOrRevenueBrl: -100 })).toThrow();
      expect(() => calculateSmeFactor({ exposureOrRevenueBrl: Number.NaN })).toThrow();
    });
  });

  describe('2. Correlação IRB R(PD) e Ajuste de Porte', () => {
    it('mantém 0.12 <= R <= 0.24 sem ajuste de porte para todos os ratings do Oracle', () => {
      for (const row of oracleData.ratings) {
        const pd = row.pd_rwa_corporate;
        if (pd > 0 && pd < 1) {
          const r = calculateIrbCorrelation(pd);
          expect(r).toBeGreaterThanOrEqual(0.12 - 1e-12);
          expect(r).toBeLessThanOrEqual(0.24 + 1e-12);
          expect(Math.abs(r - irbCorrelation(pd))).toBeLessThan(1e-12);
        }
      }
    });

    it('aplica redução máxima de 0.04 para faturamento <= 5 MM EUR', () => {
      const pd = 0.01;
      const rBase = irbCorrelation(pd);
      const rAt5 = calculateIrbCorrelation(pd, 5);
      const rAt2 = calculateIrbCorrelation(pd, 2);

      expect(Math.abs(rAt5 - (rBase - 0.04))).toBeLessThan(EPSILON);
      expect(Math.abs(rAt2 - (rBase - 0.04))).toBeLessThan(EPSILON);
    });

    it('aplica redução linear para 5 < turnoverEur <= 50 e zero acima de 50 MM EUR', () => {
      const pd = 0.01;
      const rBase = irbCorrelation(pd);

      // Ponto médio: turnoverEur = 27.5 => (27.5 - 5) / 45 = 0.5 => redução = 0.02
      const rMid = calculateIrbCorrelation(pd, 27.5);
      expect(Math.abs(rMid - (rBase - 0.02))).toBeLessThan(EPSILON);

      // No limite 50 MM EUR => redução = 0
      const r50 = calculateIrbCorrelation(pd, 50);
      expect(Math.abs(r50 - rBase)).toBeLessThan(EPSILON);

      // Acima de 50 MM EUR => sem redução
      const r100 = calculateIrbCorrelation(pd, 100);
      expect(Math.abs(r100 - rBase)).toBeLessThan(EPSILON);
    });
  });

  describe('3. Maturidade Efetiva M_t', () => {
    it('garante 1.0 <= M_t <= 5.0 no padrão Corporate/Basileia', () => {
      // Curto prazo (6 meses): t=1 => 6/12 = 0.5 -> piso 1.0
      expect(calculateEffectiveMaturity({ month: 1, termMonths: 6 })).toBe(1.0);
      // Médio prazo (36 meses): t=1 => 36/12 = 3.0; t=13 => 24/12 = 2.0
      expect(calculateEffectiveMaturity({ month: 1, termMonths: 36 })).toBe(3.0);
      expect(calculateEffectiveMaturity({ month: 13, termMonths: 36 })).toBe(2.0);
      // Último mês de qualquer prazo: t=N => 1/12 -> piso 1.0
      expect(calculateEffectiveMaturity({ month: 36, termMonths: 36 })).toBe(1.0);
      // Longo prazo (120 meses): t=1 => 120/12 = 10 -> teto 5.0
      expect(calculateEffectiveMaturity({ month: 1, termMonths: 120 })).toBe(5.0);
    });

    it('suporta regra SCIB do Oracle com e sem piso/teto regulatório', () => {
      // Prazo restante > 12m => 2.5
      expect(
        calculateEffectiveMaturity({
          month: 1,
          termMonths: 24,
          useScibMaturityRule: true,
        })
      ).toBe(2.5);

      // Prazo restante <= 12m => (N - t + 1) / 12
      expect(
        calculateEffectiveMaturity({
          month: 7,
          termMonths: 12,
          useScibMaturityRule: true,
        })
      ).toBeCloseTo(6 / 12, 12);

      // Com enforceRegulatoryBounds=true, respeita piso 1.0
      expect(
        calculateEffectiveMaturity({
          month: 7,
          termMonths: 12,
          useScibMaturityRule: true,
          enforceRegulatoryBounds: true,
        })
      ).toBe(1.0);
    });
  });

  describe('4. RWA de Crédito IRB (Basileia)', () => {
    it('calcula K_t e RWA_IRB exatamente conforme a equação fechada de Basileia', () => {
      const pd = 0.00801427; // Rating 6.0 Corporate
      const lgd = 0.4;
      const ead = 1_000_000;
      const month = 1;
      const termMonths = 36;
      const smeFactor = 0.85;

      const result = calculateIrbRwa({
        ead,
        pd,
        lgd,
        month,
        termMonths,
        smeFactor,
      });

      // Cálculo de referência direto
      const R = irbCorrelation(pd);
      const b = irbMaturityB(pd);
      const M = 3.0;
      const condPd = normCdf((normInv(pd) + Math.sqrt(R) * normInv(0.999)) / Math.sqrt(1 - R));
      const expectedK =
        (lgd * condPd - pd * lgd) * ((1 + (M - 2.5) * b) / (1 - 1.5 * b));
      const expectedRwa = expectedK * 12.5 * ead * smeFactor;

      expect(Math.abs(result.correlation - R)).toBeLessThan(EPSILON);
      expect(Math.abs(result.maturityB - b)).toBeLessThan(EPSILON);
      expect(result.effectiveMaturity).toBe(3.0);
      expect(Math.abs(result.capitalRequirementK - expectedK)).toBeLessThan(EPSILON);
      expect(Math.abs(result.rwaCredit - expectedRwa)).toBeLessThan(EPSILON);
    });

    it('aplica multiplicador 1.10 automaticamente para segmento SCIB e respeita scalingFactor', () => {
      const base = calculateIrbRwa({
        ead: 1_000_000,
        pd: 0.005,
        lgd: 0.45,
        month: 1,
        termMonths: 24,
      });

      const scib = calculateIrbRwa({
        ead: 1_000_000,
        pd: 0.005,
        lgd: 0.45,
        month: 1,
        termMonths: 24,
        segment: 'SCIB',
      });

      expect(scib.segmentMultiplier).toBe(SCIB_SEGMENT_MULTIPLIER);
      expect(Math.abs(scib.rwaCredit - base.rwaCredit * 1.1)).toBeLessThan(EPSILON);

      const pre2025 = calculateIrbRwa({
        ead: 1_000_000,
        pd: 0.005,
        lgd: 0.45,
        month: 1,
        termMonths: 24,
        scalingFactor: 1.06,
      });

      expect(Math.abs(pre2025.rwaCredit - base.rwaCredit * 1.06)).toBeLessThan(EPSILON);
    });

    it('retorna 0 quando EAD === 0 ou LGD === 0', () => {
      const zeroEad = calculateIrbRwa({
        ead: 0,
        pd: 0.01,
        lgd: 0.45,
        month: 1,
        termMonths: 12,
      });
      expect(zeroEad.capitalRequirementK).toBe(0);
      expect(zeroEad.rwaCredit).toBe(0);

      const zeroLgd = calculateIrbRwa({
        ead: 1_000_000,
        pd: 0.01,
        lgd: 0,
        month: 1,
        termMonths: 12,
      });
      expect(zeroLgd.capitalRequirementK).toBe(0);
      expect(zeroLgd.rwaCredit).toBe(0);
    });

    it('invariante de monotonicidade: menor LGD (mitigação de garantia) nunca aumenta rwaCredit', () => {
      const lgds = [0.6, 0.45, 0.4, 0.25, 0.1, 0.0];
      const rwas = lgds.map(
        (lgd) =>
          calculateIrbRwa({
            ead: 5_000_000,
            pd: 0.015,
            lgd,
            month: 1,
            termMonths: 36,
          }).rwaCredit
      );

      for (let i = 1; i < rwas.length; i++) {
        expect(rwas[i]).toBeLessThanOrEqual(rwas[i - 1]);
      }
      // Como K_t é linear em LGD, reduzir LGD pela metade reduz RWA exatamente pela metade
      expect(Math.abs(rwas[0] / 2 - calculateIrbRwa({
        ead: 5_000_000,
        pd: 0.015,
        lgd: 0.3,
        month: 1,
        termMonths: 36,
      }).rwaCredit)).toBeLessThan(EPSILON);
    });

    it('invariante de monotonicidade: maior maturidade efetiva aumenta rwaCredit', () => {
      const rwa1y = calculateIrbRwa({
        ead: 1_000_000,
        pd: 0.01,
        lgd: 0.45,
        month: 1,
        termMonths: 12,
      }).rwaCredit;
      const rwa3y = calculateIrbRwa({
        ead: 1_000_000,
        pd: 0.01,
        lgd: 0.45,
        month: 1,
        termMonths: 36,
      }).rwaCredit;
      const rwa5y = calculateIrbRwa({
        ead: 1_000_000,
        pd: 0.01,
        lgd: 0.45,
        month: 1,
        termMonths: 60,
      }).rwaCredit;

      expect(rwa1y).toBeLessThan(rwa3y);
      expect(rwa3y).toBeLessThan(rwa5y);
    });
  });

  describe('5. RWA de Crédito STD', () => {
    it('calcula RWA_STD = EAD * riskWeight * smeFactor', () => {
      const rwa = calculateStdRwa({
        ead: 2_000_000,
        riskWeight: 1.0,
        smeFactor: 0.7619,
      });
      expect(Math.abs(rwa - 1_523_800)).toBeLessThan(EPSILON);

      const rwaHalf = calculateStdRwa({
        ead: 2_000_000,
        riskWeight: 0.5,
      });
      expect(Math.abs(rwaHalf - 1_000_000)).toBeLessThan(EPSILON);
    });
  });

  describe('6. EAD e RWA de Leasing', () => {
    it('calcula EAD_Leasing = VP(Contraprestações) + VP(VRG)', () => {
      const monthlyRate = 0.01; // 1% a.m.
      const remainingInstallments = [100_000, 100_000, 100_000];
      const vrg = 200_000;

      const ead = calculateLeasingEAD({
        remainingInstallments,
        vrg,
        monthlyRate,
      });

      const expectedVpInstallments =
        100_000 / 1.01 + 100_000 / 1.01 ** 2 + 100_000 / 1.01 ** 3;
      const expectedVpVrg = 200_000 / 1.01 ** 3;
      const expectedEad = expectedVpInstallments + expectedVpVrg;

      expect(Math.abs(ead - expectedEad)).toBeLessThan(EPSILON);
    });

    it('calcula RWA de Leasing com sub-abordagem IRB e STD', () => {
      const leasingParams = {
        remainingInstallments: [50_000, 50_000, 50_000, 50_000],
        vrg: 100_000,
        monthlyRate: 0.012,
        smeFactor: 0.85,
      };

      const expectedEad = calculateLeasingEAD(leasingParams);

      const leasingStd = calculateLeasingRwa({
        ...leasingParams,
        subApproach: 'STD',
        riskWeight: 1.0,
      });
      expect(Math.abs(leasingStd.ead - expectedEad)).toBeLessThan(EPSILON);
      expect(Math.abs(leasingStd.rwaCredit - expectedEad * 0.85)).toBeLessThan(EPSILON);
      expect(leasingStd.correlation).toBe(0);
      expect(leasingStd.capitalRequirementK).toBe(0);

      const leasingIrb = calculateLeasingRwa({
        ...leasingParams,
        subApproach: 'IRB',
        pd: 0.01,
        lgd: 0.4,
        month: 1,
        termMonths: 24,
      });
      const directIrb = calculateIrbRwa({
        ead: expectedEad,
        pd: 0.01,
        lgd: 0.4,
        month: 1,
        termMonths: 24,
        smeFactor: 0.85,
      });
      expect(Math.abs(leasingIrb.rwaCredit - directIrb.rwaCredit)).toBeLessThan(EPSILON);
    });
  });

  describe('7. RWA Operacional', () => {
    it('retorna exatamente 0 para derivativos puros', () => {
      const rwaOp = calculateOperationalRwa({
        beginningBalance: 10_000_000,
        isPureDerivative: true,
      });
      expect(rwaOp).toBe(0);
    });

    it('calcula (SaldoIni * 0.15 * 0.035 * 12.5) / 3 para operações de crédito', () => {
      const rwaOp = calculateOperationalRwa({
        beginningBalance: 1_000_000,
      });
      const expected = (1_000_000 * 0.15 * 0.035 * 12.5) / 3; // 21875
      expect(Math.abs(rwaOp - expected)).toBeLessThan(EPSILON);
      expect(rwaOp).toBe(21875);
    });
  });

  describe('8. Função Consolidada Mensal (calculateMonthlyRwa)', () => {
    it('consolida IRB: rwaTotal = rwaCredit + rwaOperational e preenche MonthlyRwaResult', () => {
      const res = calculateMonthlyRwa({
        month: 1,
        termMonths: 12,
        approach: 'IRB',
        beginningBalance: 1_000_000,
        ead: 1_000_000,
        pd: 0.00801427,
        lgd: 0.4,
        smeInput: { exposureOrRevenueBrl: 1_000_000, isLargeCorporate: true },
      });

      expect(res.month).toBe(1);
      expect(res.approach).toBe('IRB');
      expect(res.smeFactor).toBe(1.0);
      expect(res.effectiveMaturity).toBe(1.0);
      expect(res.correlation).toBeGreaterThanOrEqual(0.12);
      expect(res.correlation).toBeLessThanOrEqual(0.24);
      expect(res.rwaOperational).toBe(21875);
      expect(Math.abs(res.rwaTotal - (res.rwaCredit + res.rwaOperational))).toBeLessThan(
        EPSILON
      );
    });

    it('consolida IRB para derivativo puro com rwaOperational === 0', () => {
      const res = calculateMonthlyRwa({
        month: 1,
        termMonths: 24,
        approach: 'IRB',
        beginningBalance: 5_000_000,
        ead: 700_000,
        pd: 0.005,
        lgd: 0.45,
        isPureDerivative: true,
      });

      expect(res.rwaOperational).toBe(0);
      expect(res.rwaTotal).toBe(res.rwaCredit);
    });

    it('consolida STD com correlation=0, maturityB=0, capitalRequirementK=0', () => {
      const res = calculateMonthlyRwa({
        month: 3,
        termMonths: 24,
        approach: 'STD',
        beginningBalance: 1_000_000,
        ead: 1_000_000,
        riskWeight: 1.0,
        smeInput: { exposureOrRevenueBrl: 2_000_000 },
      });

      expect(res.approach).toBe('STD');
      expect(res.correlation).toBe(0);
      expect(res.maturityB).toBe(0);
      expect(res.capitalRequirementK).toBe(0);
      expect(res.smeFactor).toBe(0.7619);
      expect(Math.abs(res.rwaCredit - 761_900)).toBeLessThan(EPSILON);
      expect(res.rwaOperational).toBe(21875);
      expect(Math.abs(res.rwaTotal - (761_900 + 21875))).toBeLessThan(EPSILON);
    });

    it('consolida LEASING com rwaTotal = rwaCredit + rwaOperational', () => {
      const res = calculateMonthlyRwa({
        month: 1,
        termMonths: 12,
        approach: 'LEASING',
        beginningBalance: 500_000,
        leasingSubApproach: 'STD',
        riskWeight: 1.0,
        smeFactor: 0.85,
        leasingInput: {
          remainingInstallments: Array(12).fill(40_000),
          vrg: 50_000,
          monthlyRate: 0.01,
        },
      });

      expect(res.approach).toBe('LEASING');
      expect(res.rwaCredit).toBeGreaterThan(0);
      expect(res.rwaOperational).toBeCloseTo((500_000 * 0.15 * 0.035 * 12.5) / 3, 6);
      expect(Math.abs(res.rwaTotal - (res.rwaCredit + res.rwaOperational))).toBeLessThan(
        EPSILON
      );
    });

    it('rejeita combinações inválidas de parâmetros obrigatórios', () => {
      expect(() =>
        calculateMonthlyRwa({
          month: 1,
          termMonths: 12,
          approach: 'IRB',
          beginningBalance: 100_000,
        })
      ).toThrow();

      expect(() =>
        calculateMonthlyRwa({
          month: 1,
          termMonths: 12,
          approach: 'STD',
          beginningBalance: 100_000,
          ead: 100_000,
        })
      ).toThrow();

      expect(() =>
        calculateMonthlyRwa({
          month: 1,
          termMonths: 12,
          approach: 'LEASING',
          beginningBalance: 100_000,
        })
      ).toThrow();
    });
  });
});
