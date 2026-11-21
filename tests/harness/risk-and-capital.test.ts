import { describe, it, expect } from 'vitest';
import {
  calculateCreditEAD,
  calculateDerivativeEAD,
  calculateFinancialGuaranteeMitigation,
  applyPersonalGuaranteeSubstitution,
  lookupFinancialGuaranteeHaircut,
  lookupSaccrSF,
  type DerivativeAssetClass,
} from '@/engine/risk-and-capital';

const EPSILON = 1e-6;

describe('FEAT-04: EAD (Crédito e SA-CCR Derivativos) e Mitigação de Garantias', () => {
  describe('EAD de Crédito', () => {
    it('calcula EAD = SaldoIni * CCF + LimiteNaoUtilizado * CCF_limite', () => {
      const ead = calculateCreditEAD({
        beginningBalance: 1_000_000,
        ccf: 1.0,
        undrawnLimit: 500_000,
        ccfUndrawn: 0.4,
      });
      expect(ead).toBeCloseTo(1_200_000, 6);
    });

    it('zera CCF do limite não utilizado para Large Corporate Revolving', () => {
      const ead = calculateCreditEAD({
        beginningBalance: 1_000_000,
        ccf: 1.0,
        undrawnLimit: 500_000,
        ccfUndrawn: 0.5,
        isLargeCorporateRevolving: true,
      });
      expect(ead).toBeCloseTo(1_000_000, 6);
    });

    it('rejeita entradas inválidas', () => {
      expect(() => calculateCreditEAD({ beginningBalance: -1 })).toThrow();
      expect(() => calculateCreditEAD({ beginningBalance: 100, ccf: 1.2 })).toThrow();
    });
  });

  describe('EAD de Derivativos (SA-CCR Simplificado)', () => {
    const expectedSFs: Record<DerivativeAssetClass, number> = {
      Juros: 0.005,
      'Câmbio': 0.04,
      'Ações': 0.32,
      Commodities: 0.18,
      Outros: 0.2,
    };

    for (const [assetClass, expectedSf] of Object.entries(expectedSFs) as Array<
      [DerivativeAssetClass, number]
    >) {
      it(`implementa EAD = 1.4 * (RC + AddOn) para classe ${assetClass} (SF = ${expectedSf})`, () => {
        expect(lookupSaccrSF(assetClass)).toBeCloseTo(expectedSf, 10);

        const notional = 10_000_000;
        const rc = 250_000;
        const res = calculateDerivativeEAD({
          notional,
          assetClass,
          month: 1,
          termMonths: 24,
          replacementCost: rc,
        });

        const expectedHorizon = Math.sqrt(Math.min(1, (24 - 1) / 12)); // 1.0
        const expectedDuration =
          assetClass === 'Juros'
            ? Math.min(5, (1 - Math.exp(-0.05 * ((24 - 1) / 12))) / 0.05)
            : 1.0;
        const expectedAddOn = expectedSf * expectedDuration * expectedHorizon * notional;
        const expectedEad = 1.4 * (rc + expectedAddOn);

        expect(res.sf).toBeCloseTo(expectedSf, 10);
        expect(res.duration).toBeCloseTo(expectedDuration, 10);
        expect(res.horizon).toBeCloseTo(expectedHorizon, 10);
        expect(res.addOn).toBeCloseTo(expectedAddOn, 6);
        expect(res.ead).toBeCloseTo(expectedEad, 6);
      });
    }

    it('aplica RC = 35.5% do Notional para tipo REC e 100% para FULL', () => {
      const notional = 1_000_000;
      const recRes = calculateDerivativeEAD({
        notional,
        assetClass: 'Câmbio',
        month: 12,
        termMonths: 12,
        derivativeType: 'REC',
      });
      // No vencimento (t = N), horizon = 0 -> AddOn = 0 -> EAD = 1.4 * 355_000 = 497_000
      expect(recRes.rc).toBeCloseTo(355_000, 6);
      expect(recRes.addOn).toBe(0);
      expect(recRes.ead).toBeCloseTo(1.4 * 355_000, 6);

      const fullRes = calculateDerivativeEAD({
        notional,
        assetClass: 'Câmbio',
        month: 12,
        termMonths: 12,
        derivativeType: 'FULL',
      });
      expect(fullRes.rc).toBeCloseTo(1_000_000, 6);
      expect(fullRes.ead).toBeCloseTo(1.4 * 1_000_000, 6);
    });
  });

  describe('Mitigação de Garantias Financeiras e Descasamento Cambial (+11.31%)', () => {
    it('aplica haircut base sem descasamento quando moedas coincidem', () => {
      expect(lookupFinancialGuaranteeHaircut('CDI')).toBe(0);
      expect(lookupFinancialGuaranteeHaircut('TITULOS PUBLICOS')).toBeCloseTo(0.0565, 6);

      const result = calculateFinancialGuaranteeMitigation({
        ead: 1_000_000,
        lgdBase: 0.45,
        operationCurrency: 'BRL',
        guarantees: [
          { name: 'TITULOS PUBLICOS', value: 500_000, currency: 'BRL' },
        ],
      });

      const expectedEffective = 500_000 * (1 - 0.0565);
      const expectedMitigatedLgd = 0.45 * (1 - expectedEffective / 1_000_000);

      expect(result.details[0].currencyMismatch).toBe(false);
      expect(result.details[0].mismatchHaircut).toBe(0);
      expect(result.totalEffectiveCollateral).toBeCloseTo(expectedEffective, 6);
      expect(result.mitigatedLgd).toBeCloseTo(expectedMitigatedLgd, 6);
    });

    it('adiciona exatamente +11.31% de haircut quando moeda da garantia difere da operação', () => {
      const result = calculateFinancialGuaranteeMitigation({
        ead: 1_000_000,
        lgdBase: 0.45,
        operationCurrency: 'BRL',
        guarantees: [
          { name: 'TITULOS PUBLICOS', value: 500_000, currency: 'USD' },
        ],
      });

      const expectedTotalHaircut = 0.0565 + 0.1131; // 0.1696
      const expectedEffective = 500_000 * (1 - expectedTotalHaircut);
      const expectedMitigatedLgd = 0.45 * (1 - expectedEffective / 1_000_000);

      expect(result.details[0].currencyMismatch).toBe(true);
      expect(result.details[0].mismatchHaircut).toBeCloseTo(0.1131, 6);
      expect(result.details[0].totalHaircut).toBeCloseTo(expectedTotalHaircut, 6);
      expect(result.totalEffectiveCollateral).toBeCloseTo(expectedEffective, 6);
      expect(result.mitigatedLgd).toBeCloseTo(expectedMitigatedLgd, 6);
    });

    it('combina até 3 garantias financeiras e respeita piso de LGD = 0 e monotonicidade', () => {
      const noGuarantee = calculateFinancialGuaranteeMitigation({
        ead: 1_000_000,
        lgdBase: 0.4,
        operationCurrency: 'BRL',
        guarantees: [],
      });

      const oneGuarantee = calculateFinancialGuaranteeMitigation({
        ead: 1_000_000,
        lgdBase: 0.4,
        operationCurrency: 'BRL',
        guarantees: [{ name: 'CDI', value: 400_000, currency: 'BRL' }],
      });

      const threeGuaranteesOvercollateralized = calculateFinancialGuaranteeMitigation({
        ead: 1_000_000,
        lgdBase: 0.4,
        operationCurrency: 'BRL',
        guarantees: [
          { name: 'CDI', value: 400_000, currency: 'BRL' },
          { name: 'ACOES LISTADAS EM BOLSA', value: 500_000, currency: 'BRL' },
          { name: 'LCA', value: 600_000, currency: 'USD' },
        ],
      });

      // Monotonicidade: adicionar garantias nunca aumenta LGD mitigada
      expect(oneGuarantee.mitigatedLgd).toBeLessThanOrEqual(noGuarantee.mitigatedLgd);
      expect(threeGuaranteesOvercollateralized.mitigatedLgd).toBeLessThanOrEqual(
        oneGuarantee.mitigatedLgd
      );

      // Sobrecolateralização zera LGD mitigada (nunca fica negativa)
      expect(threeGuaranteesOvercollateralized.coverageRatio).toBe(1);
      expect(threeGuaranteesOvercollateralized.mitigatedLgd).toBe(0);
    });
  });

  describe('Substituição de PD/LGD por Garantia Pessoal (Aval / Fiança)', () => {
    it('substitui PD e LGD da parcela garantida quando PD_garantidor < PD_tomador', () => {
      const res = applyPersonalGuaranteeSubstitution({
        ead: 1_000_000,
        borrowerPd: 0.02,
        borrowerLgd: 0.45,
        personalGuarantee: {
          guaranteedValue: 600_000,
          guarantorPd: 0.002,
          guarantorLgd: 0.35,
        },
      });

      expect(res.substitutionApplied).toBe(true);
      expect(res.coveredRatio).toBeCloseTo(0.6, 10);
      expect(res.tranches.length).toBe(2);

      const covered = res.tranches.find((t) => t.type === 'covered')!;
      const uncovered = res.tranches.find((t) => t.type === 'uncovered')!;

      expect(covered.ead).toBeCloseTo(600_000, 6);
      expect(covered.pd).toBe(0.002);
      expect(covered.lgd).toBe(0.35);

      expect(uncovered.ead).toBeCloseTo(400_000, 6);
      expect(uncovered.pd).toBe(0.02);
      expect(uncovered.lgd).toBe(0.45);

      // Conservação do EAD nos tranches
      expect(Math.abs(covered.ead + uncovered.ead - 1_000_000)).toBeLessThan(EPSILON);

      // PD e LGD efetivas ponderadas
      expect(res.effectivePd).toBeCloseTo(0.6 * 0.002 + 0.4 * 0.02, 10);
      expect(res.effectiveLgd).toBeCloseTo(0.6 * 0.35 + 0.4 * 0.45, 10);
    });

    it('não aplica substituição quando PD_garantidor >= PD_tomador', () => {
      const res = applyPersonalGuaranteeSubstitution({
        ead: 1_000_000,
        borrowerPd: 0.005,
        borrowerLgd: 0.4,
        personalGuarantee: {
          guaranteedValue: 1_000_000,
          guarantorPd: 0.015,
          guarantorLgd: 0.3,
        },
      });

      expect(res.substitutionApplied).toBe(false);
      expect(res.coveredRatio).toBe(0);
      expect(res.effectivePd).toBe(0.005);
      expect(res.effectiveLgd).toBe(0.4);
      expect(res.tranches.length).toBe(1);
      expect(res.tranches[0].type).toBe('uncovered');
    });

    it('gera apenas 1 tranche coberto quando garantia pessoal cobre 100% ou mais do EAD', () => {
      const res = applyPersonalGuaranteeSubstitution({
        ead: 1_000_000,
        borrowerPd: 0.03,
        borrowerLgd: 0.45,
        personalGuarantee: {
          guaranteedValue: 1_500_000,
          guarantorPd: 0.001,
          guarantorLgd: 0.4,
        },
      });

      expect(res.substitutionApplied).toBe(true);
      expect(res.coveredRatio).toBe(1);
      expect(res.tranches.length).toBe(1);
      expect(res.tranches[0].type).toBe('covered');
      expect(res.tranches[0].ead).toBe(1_000_000);
      expect(res.effectivePd).toBe(0.001);
      expect(res.effectiveLgd).toBe(0.4);
    });
  });
});
