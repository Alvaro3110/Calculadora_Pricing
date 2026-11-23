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
  /** Restringe a lista de Produtos da UI a `VISIBLE_PRODUCT_NAMES`. */
  restrictProducts: true,
} as const;

/** Produtos disponíveis na UI enquanto `restrictProducts` estiver ativo (nomes exatos do Oracle). */
export const VISIBLE_PRODUCT_NAMES = [
  "Capital de Giro / Resolução 63 / FGI",
  "NCE",
] as const;

/**
 * Rótulos de exibição de produtos. O valor técnico (chave do Oracle) NÃO muda;
 * apenas o texto mostrado ao usuário é simplificado.
 */
const PRODUCT_DISPLAY_LABELS: Record<string, string> = {
  "Capital de Giro / Resolução 63 / FGI": "Capital de Giro",
};

export function formatProductLabel(productName: string): string {
  return PRODUCT_DISPLAY_LABELS[productName] ?? productName;
}
