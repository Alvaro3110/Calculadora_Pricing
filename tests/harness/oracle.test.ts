import { describe, it, expect } from 'vitest';
import oracleData from '@/data/oracle-tables.json';
import fs from 'node:fs';
import path from 'node:path';

describe('FEAT-01: Oracle Parametric Extraction and Integrity', () => {
  it('validates oracle tables file exists on disk', () => {
    const filePath = path.resolve('src/data/oracle-tables.json');
    expect(fs.existsSync(filePath)).toBe(true);
  });

  it('exports valid segments with COI and tax rates', () => {
    expect(oracleData.segments).toBeDefined();
    expect(oracleData.segments.Corporate).toEqual({
      coi: 0.1274,
      tax_rate: 0.3382,
      default_model: 'IRB',
    });
    expect(oracleData.segments.SCIB).toEqual({
      coi: 0.2533,
      tax_rate: 0.3347,
      default_model: 'IRB',
    });
    expect(oracleData.segments.GIU.default_model).toBe('STD');
  });

  it('exports all 101 ratings with PD curves', () => {
    expect(oracleData.ratings.length).toBe(101);
    const rating0 = oracleData.ratings.find((r) => r.rating === 0);
    const rating6 = oracleData.ratings.find((r) => r.rating === 6.0);
    const rating93 = oracleData.ratings.find((r) => r.rating === 9.3);

    expect(rating0).toBeDefined();
    expect(rating6).toBeDefined();
    expect(rating93).toBeDefined();

    expect(rating0?.pd_ifrs9).toBe(1.0);
    expect(rating6?.pd_rwa_corporate).toBeGreaterThan(0);
    expect(rating93?.pd_ifrs9).toBeGreaterThan(0);
  });

  it('exports products with CCF (k2) and LGD curves', () => {
    expect(oracleData.products.length).toBeGreaterThanOrEqual(60);
    const comex = oracleData.products.find((p) => p.name === 'Comex');
    expect(comex).toBeDefined();
    expect(comex?.k2).toBeDefined();
    expect(comex?.lgd_irb).toBeDefined();
  });

  it('exports SA-CCR supervisory factors for derivatives', () => {
    expect(oracleData.saccr_factors).toBeDefined();
    expect(oracleData.saccr_factors.Juros.sf).toBe(0.005);
    expect(oracleData.saccr_factors['Câmbio'].sf).toBe(0.04);
    expect(oracleData.saccr_factors['Ações'].sf).toBe(0.32);
    expect(oracleData.saccr_factors.Commodities.sf).toBe(0.18);
  });

  it('exports global and regulatory constants', () => {
    expect(oracleData.constants.capital_reg_pct).toBe(0.15);
    expect(oracleData.constants.remk_pct).toBe(0.129);
    expect(oracleData.constants.coe_annual).toBe(0.147);
    expect(oracleData.constants.currency_mismatch_haircut).toBe(0.1131);
    expect(oracleData.constants.sme_factor_low).toBe(0.7619);
    expect(oracleData.constants.sme_factor_high).toBe(0.85);
  });

  it('exports golden master test cases for verification', () => {
    expect(oracleData.portfolio_golden_cases.length).toBe(3);
    const case1 = oracleData.portfolio_golden_cases[0];
    expect(case1.id).toBe('CASE-01-SCIB');
    expect(case1.expected_outputs.rwa_total_mean).toBeCloseTo(293695.43, 1);
  });
});
