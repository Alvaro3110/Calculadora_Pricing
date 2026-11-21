import { describe, it, expect } from 'vitest';
import oracleData from '@/data/oracle-tables.json';

describe('Harness Smoke Check & Oracle Integrity', () => {
  it('loads oracle parameters correctly', () => {
    expect(oracleData).toBeDefined();
    expect(oracleData.ratings.length).toBe(101);
    expect(oracleData.products.length).toBeGreaterThanOrEqual(60);
    expect(oracleData.constants.capital_reg_pct).toBe(0.15);
    expect(oracleData.constants.remk_pct).toBe(0.129);
    expect(oracleData.constants.coe_annual).toBe(0.147);
  });
});
