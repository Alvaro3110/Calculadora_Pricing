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
} as const;
