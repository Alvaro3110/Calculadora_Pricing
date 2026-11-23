export const APP_BRAND_NAME = "Rentabilidade Corporate";

/**
 * Flags de visibilidade da interface.
 * Os módulos ocultos (`/portfolio`, `/auditoria` e segmentos adicionais)
 * permanecem intactos no código e podem ser reativados alterando estes flags.
 */
export const UI_VISIBILITY = {
  showPortfolio: false,
  showAudit: false,
  corporateOnly: true,
  /** Card "Parâmetros da Operação" com selo de abordagem, Reset e Cenários Rápidos. */
  showQuickScenarios: false,
  /** Linhas avançadas do Cadastro: Large Corporate, Pymes (SME), Porte, Classificação, é MRG? e Faturamento em EUR. */
  showAdvancedRegistration: false,
  /** Card "Base Regulatória" (CoE, Cap. Reg., versão) no rodapé do sidebar. */
  showRegulatoryBaseCard: false,
} as const;
