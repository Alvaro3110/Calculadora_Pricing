/**
 * src/engine/types.ts
 *
 * Contratos TypeScript compartilhados do motor matemático (Clean Quant Architecture).
 * 100% puro — zero dependências de React, Next ou componentes de UI.
 */

export type SegmentName =
  | 'Corporate'
  | 'SCIB'
  | 'GIU'
  | 'Universidades'
  | 'E3'
  | 'Private';

export type RwaApproach = 'IRB' | 'STD' | 'LEASING';

export interface MonthlyRwaResult {
  /** Mês (1-indexed) */
  month: number;
  /** Abordagem utilizada */
  approach: RwaApproach;
  /** Correlação IRB R (apenas para IRB; 0 para STD) */
  correlation: number;
  /** Fator de ajuste de maturidade b (apenas para IRB; 0 para STD) */
  maturityB: number;
  /** Maturidade efetiva M_t em [1, 5] */
  effectiveMaturity: number;
  /** Requerimento de capital K_t (apenas para IRB; 0 para STD) */
  capitalRequirementK: number;
  /** Fator Pymes / SME aplicado */
  smeFactor: number;
  /** RWA de Crédito no mês t */
  rwaCredit: number;
  /** RWA Operacional no mês t (0 para derivativos puros) */
  rwaOperational: number;
  /** RWA Total = rwaCredit + rwaOperational */
  rwaTotal: number;
}

export interface MonthlyPnlInput {
  /** Mês (1 a N) */
  month: number;
  /** Ano contratual (1 a 15) */
  year: number;
  /** Saldo devedor inicial no mês t */
  beginningBalance: number;
  /** Saldo devedor final no mês t (SaldoFim_N = 0 no vencimento) */
  endingBalance: number;
  /** Juros apurados no mês t */
  interest: number;
  /** Tarifas/fees apropriadas no mês t */
  fee: number;
  /** RWA Total no mês t (RWA_Cred + RWA_Op) */
  rwaTotal: number;
  /** RWA de Crédito no mês t */
  rwaCredit?: number;
  /** RWA Operacional no mês t */
  rwaOperational?: number;
  /** PD IFRS 9 aplicável no mês t */
  pdIfrs9: number;
  /** LGD IFRS 9 mitigada aplicável no mês t */
  lgdIfrs9Mitigated: number;
  /** Perda Inesperada de Crédito para CER (opcional; se omitido deriva de rwaCredit * 0.08 ou 0) */
  ulCredit?: number;
  /** Capital Econômico Operacional (opcional; se omitido deriva de rwaOperational * 0.08 ou 0) */
  cerOperational?: number;
}

export interface MonthlyPnlResult {
  month: number;
  year: number;
  /** Margem Operacional Bruta = Juros + Fees */
  mob: number;
  /** Estoque de Provisão IFRS 9 ao fim do mês (ECL_t) */
  eclStock: number;
  /** Despesa/Reversão mensal de PDD (PDD_t = ECL_t - ECL_{t-1}) */
  pdd: number;
  /** Margem Operacional Líquida = MOB - PDD */
  mol: number;
  /** Gastos Administrativos = MOB * COI */
  expenses: number;
  /** Benefício Antes de Impostos = MOL - Gastos */
  bai: number;
  /** Remuneração de Capital = RWA_Total * 0.129 * r_livre_m */
  remK: number;
  /** Impostos = (BAI + RemK) * tax_rate */
  taxes: number;
  /** Benefício Depois de Impostos = BAI + RemK - Impostos */
  bdi: number;
  /** Capital Regulatório = 0.15 * RWA_Total */
  regCapital: number;
  /** Capital Econômico = UL_Cred + CER_Op */
  cer: number;
  /** Custo de Capital Próprio no mês = CapReg * CoE_m */
  costOfCapital: number;
  /** Lucro Econômico (EVA) = BDI - (CapReg * CoE_m) */
  economicProfit: number;
  /** RWA Total no mês */
  rwaTotal: number;
}

export interface AnnualPnlSummary {
  year: number;
  monthsCount: number;
  mob: number;
  pdd: number;
  mol: number;
  expenses: number;
  bai: number;
  remK: number;
  taxes: number;
  bdi: number;
  economicProfit: number;
  averageRwa: number;
  averageRegCapital: number;
  averageCer: number;
  /** RoRWA anualizado = BDI_anualizado / RWA_medio */
  rorwa: number;
  /** ROAE anualizado = BDI_anualizado / CapReg_medio */
  roae: number;
  /** RORAC anualizado = BDI_anualizado / CER_medio */
  rorac: number;
}

export interface OperationReturnsSummary {
  /** Fluxo mensal completo de DRE, PDD, CER e EVA */
  monthly: MonthlyPnlResult[];
  /** Consolidação anual (Anos 1 a 10+ conforme prazo) */
  annual: AnnualPnlSummary[];
  /** Totais e indicadores consolidados da operação */
  totals: {
    mob: number;
    pdd: number;
    mol: number;
    expenses: number;
    bai: number;
    remK: number;
    taxes: number;
    bdi: number;
    economicProfit: number;
    averageRwa: number;
    averageRegCapital: number;
    averageCer: number;
    rorwa: number;
    roae: number;
    rorac: number;
  };
}
