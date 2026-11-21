import { describe, it, expect } from "vitest";
import {
  AUDIT_TOLERANCE,
  runGoldenMasterAudit,
} from "@/components/audit/golden-runner";

describe("FEAT-12: Auditoria & Oracle Golden Master Runner (< 1e-6)", () => {
  const report = runGoldenMasterAudit();

  it("aprova 100% dos checks ao vivo com passedCount === totalCount e totalCount >= 8", () => {
    expect(report.allPassed).toBe(true);
    expect(report.totalCount).toBeGreaterThanOrEqual(8);
    expect(report.passedCount).toBe(report.totalCount);
    expect(report.tolerance).toBe(AUDIT_TOLERANCE);
    expect(report.tolerance).toBe(1e-6);
  });

  it("todos os checks individuais possuem passed === true e desvio < 1e-6", () => {
    for (const check of report.checks) {
      expect(check.passed, `Check falhou: ${check.id} (${check.name})`).toBe(
        true
      );
      expect(check.deviation).toBeGreaterThanOrEqual(0);
      expect(check.deviation).toBeLessThan(1e-6);
    }
    expect(report.maxDeviation).toBeLessThan(1e-6);
  });

  it("inclui todos os 3 casos Golden Master do Oracle com desvios de identidade < 1e-6", () => {
    expect(report.goldenCases).toHaveLength(3);

    const ids = report.goldenCases.map((gc) => gc.id);
    expect(ids).toContain("CASE-01-SCIB");
    expect(ids).toContain("CASE-02-CORP");
    expect(ids).toContain("CASE-03-PORTFOLIO-AGGREGATE");

    for (const gc of report.goldenCases) {
      expect(gc.passed, `Caso Golden falhou: ${gc.id}`).toBe(true);
      expect(gc.identityDeviation).toBeLessThan(1e-6);
      expect(gc.oracleRwaMean).toBeGreaterThan(0);
      expect(gc.engineRwaMean).toBeGreaterThan(0);
      expect(gc.reconciledRelDiff).toBeLessThan(0.01);
    }

    const scib = report.goldenCases.find((g) => g.id === "CASE-01-SCIB")!;
    const corp = report.goldenCases.find((g) => g.id === "CASE-02-CORP")!;
    expect(scib.engineRwaMean).toBeLessThan(corp.engineRwaMean);
    expect(scib.engineRorwa).toBeGreaterThan(corp.engineRorwa);
  });

  it("é 100% determinístico em execuções repetidas", () => {
    const secondRun = runGoldenMasterAudit();
    expect(secondRun).toEqual(report);
  });
});
