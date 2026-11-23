import { describe, expect, it } from "vitest";

import oracleData from "@/data/oracle-tables.json";
import { calculateOperation } from "@/engine/calculator";
import { APP_BRAND_NAME, UI_VISIBILITY, formatProductLabel } from "@/lib/ui-visibility";
import {
  CREDIT_PRODUCTS,
  DEFAULT_SIMULATOR_STATE,
  SEGMENT_OPTIONS,
  SIMULATOR_PRESETS,
  VISIBLE_CREDIT_PRODUCTS,
  VISIBLE_SEGMENT_OPTIONS,
  VISIBLE_SIMULATOR_PRESETS,
  formStateToOperationInput,
  type SimulatorFormState,
} from "@/components/simulator/types";

describe("FEAT-09 — Simulator Input Mapping & Presets Harness", () => {
  it("DEFAULT_SIMULATOR_STATE inicia com Amortização Mensal e sem fees preenchidos (FEAT-13)", () => {
    expect(DEFAULT_SIMULATOR_STATE.amortization).toBe("Mensal");
    expect(DEFAULT_SIMULATOR_STATE.upfrontFee).toBe(0);
    expect(DEFAULT_SIMULATOR_STATE.monthlyFee).toBe(0);

    const opInput = formStateToOperationInput(DEFAULT_SIMULATOR_STATE);
    const result = calculateOperation(opInput);

    expect(result.totals.totalFees).toBe(0);
    expect(result.monthly).toHaveLength(DEFAULT_SIMULATOR_STATE.termMonths);
    expect(Math.abs(result.monthly[result.monthly.length - 1].endingBalance)).toBeLessThan(1e-6);
  });

  it("deve conter exatamente os 5 presets institucionais configurados e executar calculateOperation sem erros", () => {
    expect(SIMULATOR_PRESETS).toHaveLength(5);

    const expectedIds = [
      "corp-bullet-10m",
      "giro-garantia-usd",
      "swap-juros-saccr",
      "sme-fator-pymes",
      "golden-scib-comex",
    ];
    expect(SIMULATOR_PRESETS.map((p) => p.id)).toEqual(expectedIds);

    for (const preset of SIMULATOR_PRESETS) {
      const opInput = formStateToOperationInput(preset.state);
      const result = calculateOperation(opInput);

      expect(result.monthly).toHaveLength(preset.state.termMonths);
      expect(Number.isFinite(result.totals.rorwa)).toBe(true);
      expect(Number.isFinite(result.totals.roae)).toBe(true);
      expect(Number.isFinite(result.totals.bdi)).toBe(true);
      expect(result.totals.averageRwa).toBeGreaterThan(0);

      const lastMonth = result.monthly[result.monthly.length - 1];
      expect(Math.abs(lastMonth.endingBalance)).toBeLessThan(1e-6);
    }
  });

  it("preset giro-garantia-usd: garantia ativa em USD sobre operação BRL ativa descasamento cambial (+11,31%)", () => {
    const preset = SIMULATOR_PRESETS.find((p) => p.id === "giro-garantia-usd");
    expect(preset).toBeDefined();

    const opInputUsd = formStateToOperationInput(preset!.state);
    expect(opInputUsd.currency).toBe("BRL");
    expect(opInputUsd.financialGuarantees).toHaveLength(1);
    expect(opInputUsd.financialGuarantees![0].currency).toBe("USD");
    expect(opInputUsd.financialGuarantees![0].currency).not.toBe(
      opInputUsd.currency
    );

    const resUsd = calculateOperation(opInputUsd);

    // Compara contra a mesma operação com garantia na mesma moeda (BRL)
    const sameCurrencyState: SimulatorFormState = {
      ...preset!.state,
      financialGuarantees: [
        { ...preset!.state.financialGuarantees[0], currency: "BRL" },
        { ...preset!.state.financialGuarantees[1] },
        { ...preset!.state.financialGuarantees[2] },
      ],
    };
    const resBrl = calculateOperation(
      formStateToOperationInput(sameCurrencyState)
    );

    // Em USD, o haircut adicional de +11,31% reduz a garantia efetiva e eleva a LGD mitigada
    const firstUsd = resUsd.monthly[0];
    const firstBrl = resBrl.monthly[0];
    const mismatchHaircut = oracleData.constants.currency_mismatch_haircut;
    const nominalGuarantee = preset!.state.financialGuarantees[0].value;

    expect(firstUsd.financialCollateralEffective).toBeLessThan(
      firstBrl.financialCollateralEffective
    );
    expect(
      firstBrl.financialCollateralEffective -
        firstUsd.financialCollateralEffective
    ).toBeCloseTo(nominalGuarantee * mismatchHaircut, 2);
    expect(firstUsd.lgdMitigated).toBeGreaterThan(firstBrl.lgdMitigated);
  });

  it("preset swap-juros-saccr: isPureDerivative === true e rwaOperational === 0 em todos os meses", () => {
    const preset = SIMULATOR_PRESETS.find((p) => p.id === "swap-juros-saccr");
    expect(preset).toBeDefined();

    const opInput = formStateToOperationInput(preset!.state);
    expect(opInput.derivative).toBeDefined();
    expect(opInput.derivative?.isPureDerivative).toBe(true);
    expect(opInput.derivative?.assetClass).toBe("Juros");

    const result = calculateOperation(opInput);
    expect(result.resolvedParams.isPureDerivative).toBe(true);
    expect(result.monthly.length).toBe(preset!.state.termMonths);

    for (const row of result.monthly) {
      expect(row.rwaOperational).toBe(0);
      expect(row.eadDerivative).toBeGreaterThan(0);
    }
  });

  it("preset sme-fator-pymes: aplica smeFactor === 0.7619 quando faturamento <= 2.5MM BRL e 0.85 acima", () => {
    const preset = SIMULATOR_PRESETS.find((p) => p.id === "sme-fator-pymes");
    expect(preset).toBeDefined();

    const opInputLow = formStateToOperationInput(preset!.state);
    const resLow = calculateOperation(opInputLow);

    expect(resLow.resolvedParams.smeFactor).toBe(0.7619);
    for (const row of resLow.monthly) {
      expect(row.smeFactor).toBe(0.7619);
    }

    // Faturamento acima de 2.5MM BRL -> fator 0.85
    const highTurnoverState: SimulatorFormState = {
      ...preset!.state,
      turnoverBrl: 10_000_000,
    };
    const resHigh = calculateOperation(
      formStateToOperationInput(highTurnoverState)
    );
    expect(resHigh.resolvedParams.smeFactor).toBe(0.85);
  });

  it("amortização Irregular: respeita mapa válido somando ao principal e usa fallback seguro durante edição", () => {
    const principal = 6_000_000;
    const validIrregularState: SimulatorFormState = {
      ...DEFAULT_SIMULATOR_STATE,
      principal,
      totalLimit: principal,
      termMonths: 12,
      graceMonths: 0,
      amortization: "Irregular",
      customAmortizations: {
        3: 1_000_000,
        6: 2_000_000,
        12: 3_000_000,
      },
    };

    const validInput = formStateToOperationInput(validIrregularState);
    expect(validInput.customAmortizations).toEqual({
      3: 1_000_000,
      6: 2_000_000,
      12: 3_000_000,
    });

    const validResult = calculateOperation(validInput);
    expect(validResult.monthly[2].amortization).toBeCloseTo(1_000_000, 6);
    expect(validResult.monthly[5].amortization).toBeCloseTo(2_000_000, 6);
    expect(validResult.monthly[11].amortization).toBeCloseTo(3_000_000, 6);
    expect(Math.abs(validResult.monthly[11].endingBalance)).toBeLessThan(1e-6);

    // Estado intermediário/incompleto (soma != principal) -> fallback seguro no último mês
    const incompleteIrregularState: SimulatorFormState = {
      ...validIrregularState,
      customAmortizations: {
        3: 1_000_000,
      },
    };

    const fallbackInput = formStateToOperationInput(incompleteIrregularState);
    expect(fallbackInput.customAmortizations).toEqual({ 12: principal });

    const fallbackResult = calculateOperation(fallbackInput);
    expect(fallbackResult.monthly[11].amortization).toBeCloseTo(principal, 6);
    expect(Math.abs(fallbackResult.monthly[11].endingBalance)).toBeLessThan(
      1e-6
    );
  });

  it("modo Corporate-only e visibilidade do sidebar (FEAT-18): expõe apenas Corporate na UI mantendo todos os presets e segmentos no domínio", () => {
    expect(APP_BRAND_NAME).toBe("Rentabilidade Corporate");
    expect(UI_VISIBILITY.showPortfolio).toBe(false);
    expect(UI_VISIBILITY.showAudit).toBe(false);
    expect(UI_VISIBILITY.corporateOnly).toBe(true);

    expect(SEGMENT_OPTIONS).toHaveLength(6);
    expect(VISIBLE_SEGMENT_OPTIONS).toEqual(["Corporate"]);

    expect(SIMULATOR_PRESETS).toHaveLength(5);
    expect(VISIBLE_SIMULATOR_PRESETS.length).toBeGreaterThan(0);
    expect(
      VISIBLE_SIMULATOR_PRESETS.every((p) => p.state.segment === "Corporate")
    ).toBe(true);

    // Produtos: UI expõe só Capital de Giro e NCE; Oracle mantém todos
    expect(VISIBLE_CREDIT_PRODUCTS).toEqual([
      "Capital de Giro / Resolução 63 / FGI",
      "NCE",
    ]);
    expect(CREDIT_PRODUCTS.length).toBeGreaterThan(VISIBLE_CREDIT_PRODUCTS.length);
    expect(CREDIT_PRODUCTS).toContain("Comex");

    // Rótulo de exibição simplificado; chave técnica do Oracle preservada
    expect(formatProductLabel("Capital de Giro / Resolução 63 / FGI")).toBe("Capital de Giro");
    expect(formatProductLabel("NCE")).toBe("NCE");
    expect(CREDIT_PRODUCTS).toContain("Capital de Giro / Resolução 63 / FGI");
  });
});
