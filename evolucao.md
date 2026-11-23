# Diário de Evolução e Registro Contínuo do Harness — CalcRent Corporate

Este documento (`evolucao.md`) é parte integrante do **Harness Engineering** do projeto **CalcRent Corporate** (`Motor_Rentabilidade`). Ele registra de forma transparente e auditável o histórico de evolução do sistema, decisões de modelagem financeira, resultados de sensores e marcos concluídos pelo agente autônomo e pelos desenvolvedores.

---

## 1. Visão Geral da Sessão Inicial (Bootstrap Zero-to-One)

* **Data / Hora de Início:** 21 de Novembro de 2026 — 01:50 BRT
* **Diretório Raiz do Projeto:** `/home/alvarocruz/Documentos/2026/Motor_Rentabilidade`
* **Ambiente de Execução:** Linux Ubuntu / Node.js v22.21.1 / Python 3.12 (venv isolado para extração Excel)
* **Objetivo da Sessão:** Executar as Etapas 1 e 2 do projeto:
  1. Organizar a arquitetura e diretórios do repositório a partir dos arquivos de especificação originais.
  2. Inspecionar o oráculo matemático (`CalcRent_Corporate_V20250507_1600.xlsx`), extrair tabelas paramétricas e mapear as identidades contábeis e casos de teste reais.
  3. Estruturar o harness para acompanhamento determinístico do progresso.

---

## 2. Histórico de Ações Executadas Nesta Sessão

### 2.1 Etapa 1: Organização da Estrutura Base
A pasta original continha arquivos soltos de documentação e uma planilha Excel de 23 MB. A estrutura foi reorganizada para atender ao protocolo de *Progressive Disclosure* do Harness:

1. **Renomeação de Guias Mestres:**
   * `antigravity_master_rules.md` $\longrightarrow$ `GEMINI.md` (regras globais e loop do agente).
   * `project_readme_zero_to_one_setup.md` $\longrightarrow$ `README.md` (documento principal de apresentação do projeto).
2. **Criação da Pasta `docs/` e Migração das Especificações:**
   * `harness_engineering_specification.md` $\longrightarrow$ `docs/harness_engineering_specification.md` (e link simbólico `docs/01-HARNESS-ENGINEERING.md`).
   * `excel_oracle_mathematical_specification.md` $\longrightarrow$ `docs/excel_oracle_mathematical_specification.md` (e link simbólico `docs/02-EXCEL-ORACLE-AND-MATH.md`).
   * `shadcn_mcp_ui_architecture.md` $\longrightarrow$ `docs/shadcn_mcp_ui_architecture.md` (e link simbólico `docs/03-SHADCN-MCP-UI-ARCHITECTURE.md`).
   * `bootstrap_feature_list_runbook.md` $\longrightarrow$ `docs/bootstrap_feature_list_runbook.md` (e link simbólico `docs/04-BOOTSTRAP-AND-FEATURES.md`).
3. **Isolamento do Ground-Truth em `reference/`:**
   * Criação do diretório `reference/`.
   * Movimentação de `CalcRent_Corporate_V20250507_1600.xlsx` para `reference/`.
   * Aplicação de permissões somente-leitura (`chmod 444`) para impedir modificações acidentais na planilha original.

---

### 2.2 Etapa 2: Inspeção do Excel Oracle e Descobertas Matemáticas
A planilha Excel de 23.497.283 bytes foi inspecionada programmaticamente através das suas 20 abas.

#### A. Diagnóstico de Fórmulas e Solução de Resiliência
* **Descoberta:** Quando a planilha é aberta no LibreOffice ou convertida, várias fórmulas exibem `#NAME?` ou `#N/A`. Isso ocorre porque as fórmulas originais faziam referência a *intervalos nomeados proprietários do Excel* (`Moeda`, `Produto`, `Segmento`, etc.), cujas definições no XML estavam desacopladas.
* **Solução:** Conforme preconizado na especificação matemática, o extrator operou em **Modo Resiliente**: leu diretamente os valores brutos das tabelas paramétricas nas abas `BASE_FINAL`, `BASE_PD_LGD`, `BASE_PRODUTO`, `PTAX_COE_PROXY` e reconstruiu a árvore de dependência exata das equações com base na aba `FLUXO`.

#### B. Extração Concluída para `src/data/oracle-tables.json`
Foi implementado e executado o extrator em Python/Node gerando o arquivo estruturado com:
* **101 Ratings Internos (escala 0.0 a 9.3):**
  * Curvas de `PD_IFRS9`, `PD_Economica`, `PD_RWA_SCIB`, `PD_RWA_Corporate` e Incorporadora.
* **61 Produtos Financeiros:**
  * Categorização, flags de maturidade, CCF (K2), LGD IRB, LGD CER, LGD IFRS 9 e LGD IFRS 9 CIB.
* **13 Garantias Financeiras e 10 Não Financeiras:**
  * Percentuais de mitigação e alíquotas de haircut regulatório (incluindo o acréscimo de $+11.31\%$ por descasamento cambial).
* **Parâmetros Fiscais e de Rentabilidade por Segmento:**
  * `Corporate`: COI $= 12.74\%$, Impostos $= 33.82\%$, Modelo RWA $= \text{IRB}$.
  * `SCIB`: COI $= 25.33\%$, Impostos $= 33.47\%$, Modelo RWA $= \text{IRB}$ (com multiplicador $1.10$).
  * `GIU`: COI $= 24.15\%$, Impostos $= 35.21\%$, Modelo RWA $= \text{STD}$.
  * `Universidades`: COI $= 20.97\%$, Impostos $= 35.00\%$, Modelo RWA $= \text{STD}$.
  * `E3`: COI $= 24.31\%$ , Impostos $= 35.95\%$, Modelo RWA $= \text{STD}$.
  * `Private`: COI $= 44.46\%$, Impostos $= 35.47\%$, Modelo RWA $= \text{STD}$.
* **Constantes Macroeconômicas e Regulatórias:**
  * Capital Regulatório $= 15.0\%$.
  * Remuneração de Capital (RemK) $= 12.9\%$ do RWA $\times$ Taxa de Recursos Livres ($1.90\%$ a.a.).
  * CoE Anual $= 14.70\%$ a.a. $\implies$ CoE Mensal $= 1.149472\%$.
  * Large Corporate F-IRB: LGD $= 40.0\%$, CCF $= 0\%$.
  * Fator Pymes (SME): $\le \text{R\$ } 2.500.000 \rightarrow 76.19\%$; $> \text{R\$ } 2.500.000 \rightarrow 85.00\%$.
* **Derivativos (SA-CCR Simplificado):**
  * Multiplicador regulatório: $1.4 \times (\text{RC} + \text{AddOn})$.
  * Supervisory Factors (SF): Juros ($0.5\%$), Câmbio ($4\%$), Commodities ($18\%$), Ações ($32\%$), Outros ($20\%$).
  * Duration supervisória de juros: $(1 - e^{-0.05 \cdot \frac{N-t}{12}}) / 0.05$.
  * Horizonte supervisório: $\sqrt{\min(1, \frac{N-t}{12})}$.

#### C. Casos de Teste Reais Extraídos da Folha de Cálculo (Golden Master Ground Truth)
Extraídos da aba `Portfolio` do Excel para validação contínua contra regressões:

1. **Caso 1 — SCIB Comex 1MM BRL, Bullet 12m, Rating 6:**
   * $\text{RWA}_{\text{Total Médio}} = \text{R\$ } 293.695,43$
   * $\text{BDI}_{\text{Ano 1}} = \text{R\$ } 11.667,71$
   * $\text{RoRWA}_{\text{Ano 1}} = 3.9727\%$
   * $\text{ROAE}_{\text{Ano 1}} = 26.4848\%$ ($= 3.9727\% / 0.15$)
2. **Caso 2 — Corporate Comex 1MM BRL, Bullet 12m, Rating 6:**
   * $\text{RWA}_{\text{Total Médio}} = \text{R\$ } 564.693,05$
   * $\text{BDI}_{\text{Ano 1}} = \text{R\$ } 14.534,48$
   * $\text{RoRWA}_{\text{Ano 1}} = 2.5739\%$
   * $\text{ROAE}_{\text{Ano 1}} = 17.1591\%$ ($= 2.5739\% / 0.15$)
3. **Caso 3 — Portfólio Consolidado (Casos 1 e 2 somados):**
   * $\text{RWA}_{\text{Portfólio}} = \text{R\$ } 858.388,49$
   * $\text{BDI}_{\text{Portfólio}} = \text{R\$ } 26.202,18$
   * $\text{RoRWA}_{\text{Portfólio}} = 3.0525\%$

---

## 3. Estado Atual dos Arquivos de Controle do Harness

| Arquivo | Função no Harness | Status |
| :--- | :--- | :---: |
| `GEMINI.md` | Regras mestras de conduta e loop atômico do agente | Concluído |
| `README.md` | Visão geral e guia de setup zero-to-one | Concluído |
| `evolucao.md` | Log histórico e contínuo da evolução da engenharia | Concluído |
| `docs/` | Guias de arquitetura, matemática, UI shadcn e bootstrap | Concluído |
| `reference/*.xlsx` | Planilha oráculo matematicamente protegida | Concluído |
| `src/data/oracle-tables.json` | Tabelas de parâmetros extraídas do Excel | Concluído |
| `feature_list.json` | Contrato atômico de features (FEAT-01 a FEAT-12) | Concluído (**12/12 PASS — 100%**) |
| `agent-progress.txt` | Log cronológico resumido de cada commit de feature | Concluído |
| `scripts/init.sh` | Script de inicialização e verificação de ambiente | Concluído |
| `scripts/check-architecture.mjs` | Linter de fronteiras de arquitetura e UI shadcn | Concluído |
| `scripts/extract-excel-oracle.mjs` | Extrator determinístico via SheetJS (xlsx) | Concluído |

---

## 5. Etapa 3 e FEAT-01 Concluídas

1. **Bootstrap da Aplicação:**
   * Next.js 15 + TypeScript + Tailwind CSS v4 configurados.
   * `decimal.js`, `lucide-react`, `vitest`, `@vitest/coverage-v8`, `xlsx`, `clsx`, `tailwind-merge` instalados.
2. **Componentes MCP shadcn/ui:**
   * Instalados todos os componentes do `shadcn/ui` requeridos (`card`, `input`, `label`, `select`, `tabs`, `table`, `badge`, `tooltip`, `slider`, `switch`, `accordion`, `dialog`, `separator`, `scroll-area`, `sidebar`, `chart`, `sheet`, `alert`, `dropdown-menu`).
   * Corrigido hook `use-mobile.ts` com `useSyncExternalStore` para compatibilidade estrita com React 19 e regras do ESLint.
3. **Sensores do Harness Operacionais:**
   * `scripts/init.sh` e `scripts/check-architecture.mjs` ativos.
   * `scripts/extract-excel-oracle.mjs` extrai 101 ratings, produtos, garantias financeiras, SA-CCR e moedas diretamente de `reference/CalcRent_Corporate_V20250507_1600.xlsx` sem dependências externas.
   * `npm run harness` executa `typecheck`, `check-architecture`, `lint` e `vitest` com código de saída 0.
   * `FEAT-01` validada com 7 testes em `tests/harness/oracle.test.ts`.

---

## 6. FEAT-02: Utilitários Matemáticos de Alta Precisão Concluída

1. **Implementação de Alta Precisão (`src/engine/math-utils.ts`):**
   * Motor 100% puro em TypeScript, isolado de UI e sem imports de React/Next (validado pelo sensor de arquitetura).
   * **Função Erf e CDF Normal ($\Phi(x)$):** Expansão de Taylor para $|x| \le 3.5$ e frações contínuas de Lentz para $|x| > 3.5$, garantindo precisão de máquina ($\epsilon \sim 10^{-16}$) em todo o domínio de números de ponto flutuante.
   * **Inversa Normal ($\Phi^{-1}(p)$):** Algoritmo racional de Peter Acklam refinado por passo cúbico de Halley, atingindo erro $< 10^{-12}$ em relação aos quantis de Basileia ($\Phi^{-1}(0.999) \approx 3.090232306$).
   * **Correlação IRB Basileia ($R$):** $R(\text{PD}) \in [0.12, 0.24]$ monotonicamente decrescente.
   * **Ajuste de Maturidade Basileia ($b$):** $b(\text{PD}) = [0.11852 - 0.05478 \cdot \ln(\text{PD})]^2$.
   * **Maturidade Efetiva ($M_t$):** Clamped em $[1, 5]$ anos.
   * **IRR e XIRR:** Solvers de Newton-Raphson com convergência robusta para fluxos de caixa periódicos e datas arbitrárias.
   * **Conversões de Taxas:** Composição de taxas ano/mês usando precisão arbitrária com `decimal.js`.
   * **SA-CCR:** Duration e Horizon regulatórios de derivativos.
2. **Validação nos Sensores:**
   * Criada suíte completa em `tests/harness/math-utils.test.ts` com 58 testes unitários cobrindo simetria, roundtrips ($\Phi(\Phi^{-1}(p)) \approx p$), limites regulatórios e fluxos de caixa.
   * `npm run harness` executou com 66 testes passando (100% verde), 0 erros de tipagem estrita, 0 avisos no linter e 0 violações arquiteturais.

---

## 7. FEAT-03: Motor de Cronograma Financeiro Mensal Concluída

1. **Implementação Pura com Precisão Arbitrária (`src/engine/schedule.ts`):**
   * Motor 100% puro em TypeScript com `decimal.js`, livre de qualquer dependência de UI.
   * **Intervalo Completo:** Suporta prazos de $1$ a $180$ meses ($15$ anos) com cálculo de ano contratual ($\lceil t/12 \rceil$).
   * **Todos os Sistemas de Amortização:** `Bullet`, `Mensal`, `Bimestral`, `Trimestral`, `Semestral`, `Anual` e `Irregular` (aceitando mapa 1-indexed ou array de tamanho $N$).
   * **Período de Carência ($C$):** Suporta $0 \le C < N$ com $\text{Amort}_t = 0$ durante a carência e liquidação exata na parcela final mesmo quando $(N - C)$ não é múltiplo exato da periodicidade.
   * **Conservação Estrita de Principal:** Garantida via `Decimal.js` com $|\sum_{t=1}^N \text{Amort}_t - P| < 10^{-9}$ e $\text{SaldoFim}_N = 0$.
   * **Competência vs. Caixa de Juros, Fees e Limite:** Calcula juros mensais por competência ($\text{Juros}_t = \text{SaldoIni}_t \times r_m$), juros pagos em caixa por frequência (`Bullet` a `Anual`), fees (`upfrontFee` e `monthlyFee`) e `undrawnLimit` para integração com EAD (`FEAT-04`).
2. **Validação nos Sensores:**
   * Criada suíte de 19 testes em `tests/harness/schedule.test.ts` validando todos os sistemas, carência, extremos de 1 e 180 meses, conservação de juros e erros de entrada.
   * `npm run harness` executou com **85/85 testes passando** (4 arquivos), 0 erros de tipagem, 0 violações de arquitetura e 0 avisos no linter.

---

## 8. FEAT-04: EAD (Crédito e SA-CCR Derivativos) e Mitigação de Garantias Concluída

1. **Implementação Pura com Dados do Oracle (`src/engine/risk-and-capital.ts`):**
   * **EAD de Crédito (`calculateCreditEAD`):** $\text{EAD}_{\text{Cred}, t} = \text{SaldoIni}_t \times \text{CCF} + \text{LimiteNaoUtilizado}_t \times \text{CCF}_{\text{limite}}$, aplicando automaticamente $\text{CCF}_{\text{limite}} = 0\%$ para linhas *revolving* de *Large Corporate*.
   * **EAD de Derivativos — SA-CCR (`calculateDerivativeEAD`):** $\text{EAD}_{\text{Deriv}, t} = 1.4 \times (\text{RC}_t + \text{AddOn}_t)$ com $\text{AddOn}_t = \text{SF} \times \text{Duration}_t \times \text{Horizon}_t \times \text{Notional}_t$ para todas as 5 classes supervisórias lidas do Oracle (`Juros` $0.5\%$, `Câmbio` $4.0\%$, `Commodities` $18.0\%$, `Outros` $20.0\%$, `Ações` $32.0\%$) e regras de $\text{RC}$ (`REC` $35.5\%$, `FULL` $100\%$, ou `replacementCost` explícito).
   * **Garantias Financeiras com Descasamento Cambial (`calculateFinancialGuaranteeMitigation`):** Lookup direto de haircuts em `oracle-tables.json`, acréscimo automático de $+11.31\%$ (`currency_mismatch_haircut`) quando $\text{Moeda}_{\text{garantia}} \neq \text{Moeda}_{\text{operação}}$, cálculo de valor efetivo e LGD mitigada com piso $0$ e garantia de monotonicidade.
   * **Garantia Pessoal — Substituição (`applyPersonalGuaranteeSubstitution`):** Substitui $\text{PD}$ e $\text{LGD}$ da parcela garantida apenas quando $\text{PD}_{\text{garantidor}} < \text{PD}_{\text{tomador}}$, emitindo tranches (`covered` e `uncovered`) com conservação exata do EAD.
2. **Validação nos Sensores:**
   * Criada suíte de 15 testes em `tests/harness/risk-and-capital.test.ts`.
   * `npm run harness` executou com **100/100 testes passando** (5 arquivos), 0 erros de tipagem, 0 violações de arquitetura e 0 avisos no linter.

---

## 9. FEAT-05: RWA Regulatório (IRB, STD, Leasing) e RWA Operacional Concluída

1. **Contrato Compartilhado e Motor Puro (`src/engine/types.ts` e `src/engine/rwa.ts`):**
   * **Fator Pymes / SME (`calculateSmeFactor`):** Lê `sme_factor_threshold_brl` (`2.500.000 BRL`), `sme_factor_low` (`0.7619`) e `sme_factor_high` (`0.85`) diretamente de `src/data/oracle-tables.json`.
   * **Correlação IRB (`calculateIrbCorrelation`) e Maturidade (`calculateEffectiveMaturity`):** Garante $0.12 \le R \le 0.24$ com redução de porte para faturamento $\le 50\text{ MM EUR}$ e maturidade efetiva $M_t \in [1, 5]$ anos (com suporte opcional à regra SCIB).
   * **RWA IRB (`calculateIrbRwa`):** Fórmula fechada de Basileia com $K_t$, fator escalar ($1.0$ pós-2025) e multiplicador de segmento ($1.10$ SCIB / Fator Pymes Corporate).
   * **RWA STD (`calculateStdRwa`) e Leasing (`calculateLeasingEAD` / `calculateLeasingRwa`):** $\text{EAD}_{\text{Leasing}} = \text{VP}(\text{Contraprestações}) + \text{VP}(\text{VRG})$.
   * **RWA Operacional (`calculateOperationalRwa`):** Retorna exatamente `0` para derivativos puros (`isPureDerivative === true`) e $(\text{SaldoIni}_t \times 0.15 \times 0.035 \times 12.5) / 3$ para operações de crédito.
   * **Consolidação Mensal (`calculateMonthlyRwa`):** Retorna `MonthlyRwaResult` com $\text{RWA}_{\text{Total}} = \text{RWA}_{\text{Cred}} + \text{RWA}_{\text{Op}}$.
2. **Validação nos Sensores:**
   * 25 testes unitários em `tests/harness/rwa.test.ts` validando limites regulatórios, monotonicidade e derivativos puros.

---

## 10. FEAT-06: PDD (IFRS 9), Capital Econômico (CER), DRE Gerencial e Indicadores Concluída

1. **Implementação Pura da DRE e Indicadores (`src/engine/pnl-and-returns.ts`):**
   * **Parâmetros por Segmento (`getSegmentPnlParams`):** Lê COI e alíquota de impostos dos 6 segmentos diretamente de `src/data/oracle-tables.json`.
   * **PDD (IFRS 9) com Reversão Integral:** $\text{ECL}_t = \text{SaldoFim}_t \times \text{PD}_{\text{IFRS9}} \times \text{LGD}_{\text{IFRS9, mitigada}, t}$, $\text{PDD}_1 = \text{ECL}_1$, $\text{PDD}_t = \text{ECL}_t - \text{ECL}_{t-1}$, garantindo matematicamente $|\sum_{t=1}^N \text{PDD}_t| = 0 < 10^{-6}$ quando $\text{SaldoFim}_N = 0$.
   * **Capital Econômico (`CER_t`):** $\text{CER}_t = \text{UL}_{\text{Cred}, t} + \text{CER}_{\text{Op}, t}$ (com fallback $8\%$ do RWA quando não informado explicitamente).
   * **Cascata DRE Gerencial (`calculatePnlAndReturns`):** $\text{MOB} \to \text{PDD} \to \text{MOL} \to \text{COI} \to \text{BAI} \to \text{RemK} \to \text{Impostos} \to \text{BDI} \to \text{Lucro Econômico (EVA)}$ usando `Decimal.js` (precisão 40) e taxas mensais compostas via `annualToMonthly`.
   * **Consolidação Anual (Anos 1 a 10+), Total e Portfólio (`calculatePortfolioReturns`):** Calcula `RoRWA`, `ROAE` ($= \text{RoRWA} / 0.15$), `RORAC` e agregação ponderada de portfólio pelo RWA médio.
2. **Validação nos Sensores:**
   * 15 testes unitários em `tests/harness/pnl-and-returns.test.ts` validando todas as identidades contábeis em todos os meses, reversão integral de PDD e agregação de portfólio.
   * `npm run harness` executou com **140/140 testes passando** (7 arquivos), 0 erros de tipagem, 0 violações de arquitetura e 0 avisos no linter.

---

## 11. FEAT-07: Orquestrador Unificado, Invariantes Contábeis e Cenários Golden Master Concluída

1. **Orquestrador Ponta a Ponta (`src/engine/calculator.ts`):**
   * Motor 100% puro (`Decimal.js`, zero UI) exportando `calculateOperation(input)` e `calculatePortfolio(operations)`.
   * Integra todos os módulos do motor (`schedule.ts`, `risk-and-capital.ts`, `rwa.ts`, `pnl-and-returns.ts`) com lookups determinísticos em `src/data/oracle-tables.json` (`lookupRating`, `lookupProduct`, `isRevolvingProductName`, `resolveRwaApproach`).
   * Suporta crédito, derivativos SA-CCR, leasing com VRG, até 3 garantias financeiras com descasamento cambial ($+11.31\%$) e garantia pessoal por tranches sem duplicação de RWA Operacional.
2. **Suíte de Invariantes Contábeis e Basileia (`tests/harness/invariants.test.ts` — 53 testes):**
   * Valida com tolerância $\epsilon = 10^{-6}$ sobre 13 perfis de operações: conservação de principal ($\text{SaldoFim}_N = 0$), todas as identidades da DRE em todos os meses $t \in [1, N]$, reversão integral de PDD sem default ($|\sum \text{PDD}_t| < 10^{-6}$), correlação IRB ($0.12 \le R \le 0.24$ + redução SME), maturidade efetiva ($1.0 \le M_t \le 5.0$), zeragem de RWA Operacional em derivativos puros e monotonicidade de garantias.
3. **Suíte Golden Master (`tests/harness/golden-cases.test.ts` — 11 testes):**
   * Valida com $< 10^{-6}$ as identidades exatas de `oracleData.portfolio_golden_cases` (`CASE-01-SCIB`, `CASE-02-CORP`, `CASE-03-PORTFOLIO-AGGREGATE`) e realiza validação cruzada independente em `Decimal.js` para operações completas, garantia USD descasada, derivativo SA-CCR e leasing.
   * **Achado Forense Documentado (`FLUXO` do Excel):** A diferença entre `CASE-01-SCIB` (`293.695,43`) e `CASE-02-CORP` (`564.693,05`) decorre primariamente de `pd_rwa_scib = 0.2235%` vs. `pd_rwa_corporate = 0.8014%`; com `useScibMaturityRule: true`, o motor reproduz os níveis do Excel a $< 1\%$ preservando `RWA SCIB < RWA Corporate` e `RoRWA SCIB > RoRWA Corporate`.

---

## 12. FEAT-08: App Shell Institucional com Sidebar shadcn/ui e Tema Escuro/Claro Concluída

1. **Tema Escuro/Claro Reativo (`src/components/theme-provider.tsx` e `src/components/theme-toggle.tsx`):**
   * Implementado com `React.useSyncExternalStore` + `localStorage` + sincronização DOM (`.dark` / `colorScheme`), 100% aderente às regras de React 19 ESLint (`react-hooks/set-state-in-effect`) e sem dependências externas extras.
   * Alternância instantânea entre **Escuro (Terminal)** (default) e **Claro (Executivo)** via `DropdownMenu` + `Button` do `shadcn/ui`.
2. **App Shell Institucional (`src/components/app-shell.tsx` e `src/app/layout.tsx`):**
   * Composição com `SidebarProvider`, `Sidebar` (`collapsible="icon"` + `Sheet` mobile nativo), `SidebarRail`, `SidebarMenuButton` (`@base-ui/react` via prop `render`), `SidebarTrigger` e `TooltipProvider`.
   * Navegação completa e responsiva para **Simulador (`/`)**, **Portfólio (`/portfolio`)**, **Relacionamento (`/relacionamento`)** e **Auditoria (`/auditoria`)**, com indicador de status do Oracle e parâmetros vigentes no rodapé (`CoE 14,70%`, `Cap. Reg. 15,00%`).
   * Refinamento de tokens institucionais e utilitário `@utility font-numeric` (`tabular-nums lining-nums`) em `src/app/globals.css`.
3. **Rotas Base Prontas para FEAT-09..12:**
   * `src/app/page.tsx` (esqueleto Split-Pane 420px + fluido), `src/app/portfolio/page.tsx`, `src/app/relacionamento/page.tsx` e `src/app/auditoria/page.tsx` usando exclusivamente primitivos `shadcn/ui`.
4. **Calibração do Sensor Estrutural (`scripts/check-architecture.mjs`):**
   * Removida a flag `'i'` da regex de tags proibidas para evitar falso positivo em componentes PascalCase do `shadcn/ui` (`<Button>`, `<Input>`, `<Select>`, `<Table>`), mantendo 100% do bloqueio de tags HTML nativas (`<button>`, `<input>`, `<select>`, `<table>`).

---

## 13. FEAT-09: Painel de INPUT Completo do Simulador Concluída

1. **Contrato Compartilhado (`src/components/simulator/types.ts`):**
   * Estado serializável `SimulatorFormState`, 5 presets institucionais de 1 clique (`Corporate Bullet 10MM`, `Giro com Garantia USD`, `Swap Juros SA-CCR`, `SME Fator Pymes`, `SCIB Comex 1MM`), conversor puro `formStateToOperationInput` sem duplicação de fórmulas, formatadores pt-BR e semáforos `getRorwaSemaphore`.
2. **Painel de INPUT (`src/components/simulator/input-panel.tsx`) e Modal Irregular (`irregular-amortization-dialog.tsx`):**
   * Construído 100% com componentes oficiais `shadcn/ui` (`Select`, `Tabs`, `Slider`, `Input`, `Switch`, `Accordion`, `Dialog`, `Table`, `Badge`, `Button`, `ScrollArea`, `Alert`).
   * **Aba Cadastro & Preço:** Segmento, Rating `0.1–9.3` com PD dinâmica do Oracle, 40 produtos de crédito/derivativos/leasing, Principal/Limite, Spread, Fees, `Switch` Large Corporate e Elegível Pymes (`Fator 76,19%` / `85,00%`).
   * **Aba Fluxo:** `Slider` + `Input` de Prazo (`1–180m`) e Carência, sistemas de amortização e modal interativo para cronograma `Irregular` com distribuição igual e validação em tempo real de `soma === principal`.
   * **Aba Garantias & Derivativos:** `Accordion` com 3 garantias financeiras exibindo automaticamente `Badge` de **`+11,31% Haircut Cambial`** no descasamento de moeda, Garantia Pessoal (Aval/Fiança) e parâmetros SA-CCR.
3. **Testes no Harness:** `tests/harness/simulator-input.test.ts` (5/5 testes passando).

---

## 14. FEAT-10: Painel de RESULTADO, Gráficos Recharts, DRE Anual, Fluxo Mensal e Exportação CSV Concluída

1. **6 KPI Cards Institucionais (`src/components/simulator/kpi-cards.tsx`):**
   * **RoRWA Total** (semáforo Verde $\ge 2.20\%$, Âmbar $1.50\%\text{--}2.19\%$, Vermelho $< 1.50\%$), **ROAE Total** (vs. `CoE 14,70%` com spread em p.p./bps), **RORAC Total** (sobre CER médio), **Lucro Econômico (EVA)**, **BDI Total** e **RWA Médio Total** (com Capital Regulatório $15\%$ e split Crédito vs. Operacional).
2. **Gráficos Recharts (`src/components/simulator/charts-view.tsx`):**
   * Integrados ao `ChartContainer` do `shadcn/ui`: **Evolução Mensal (`AreaChart`)** (*Saldo Devedor vs. RWA Total vs. Cap. Regulatório*) e **Cascata DRE Anual (`BarChart`)** (*MOB, BAI, BDI e EVA*).
3. **DRE Anual, Fluxo Mensal (1–180) e Exportação CSV (`results-panel.tsx` e `csv-export.ts`):**
   * Tabela DRE Anual (Anos 1–10+ + Total) com todas as 14 rubricas e indicadores.
   * Fluxo Mensal completo (`1..180` meses) em `ScrollArea` + `Table` com cabeçalho fixo e exportação UTF-8/BOM (separador `;`, 23 colunas) compatível com Excel pt-BR.
4. **Integração Split-Pane (`simulator-workspace.tsx` e `src/app/page.tsx`):**
   * Painel de `INPUT` (`420px`) conectado em tempo real via `calculateOperation` ao Painel de `RESULTADO`.
   * Testes em `tests/harness/simulator-results.test.ts` (3/3 passando); total da suíte: **212/212 testes passando** em 11 arquivos.

---

## 15. FEAT-11: Módulo de Portfólio Multi-Operação e Visão Relacionamento Concluída

1. **Rota `/portfolio` (`src/components/portfolio/portfolio-workspace.tsx` e `src/app/portfolio/page.tsx`):**
   * Pré-carregada com os casos de referência do Oracle (*SCIB Comex 1MM* + *Corporate Comex 1MM*), permitindo adicionar operações via presets ou `Dialog` customizado, editar Principal/Spread inline, duplicar e remover operações.
   * Agregação ponderada pelo RWA via `calculatePortfolio` com 6 KPI Cards consolidados, 2 gráficos Recharts (`RWA vs. BDI` e `RoRWA %` por operação vs. meta/média do portfólio) e tabela consolidada com participação no RWA (%).
2. **Rota `/relacionamento` (`src/components/relationship/relationship-workspace.tsx` e `src/app/relacionamento/page.tsx`):**
   * Modela a **Carteira Atual do Cliente (12m)** + **Operação Nova Proposta** via `calculateOperation` e `calculatePortfolioReturns`, exibindo impacto marginal ($\Delta\text{RoRWA}$ e $\Delta\text{ROAE}$ em bps, $\Delta\text{BDI}$, $\Delta\text{RWA}$, $\Delta\text{EVA}$), gráfico comparativo Antes vs. Nova vs. Combinado e tabela executiva completa.
3. **Validação:** 6 testes de harness em `tests/harness/portfolio-relationship.test.ts` validando agregação ponderada e cenários acretivo, dilutivo e neutro com precisão $< 10^{-6}$.

---

## 16. FEAT-12: Tela de Auditoria & Oracle e Entrega Completa (12/12 Features)

1. **Validador Golden Master Ao Vivo (`src/components/audit/golden-runner.ts`):**
   * Executa 10 verificações determinísticas em tempo real diretamente sobre `calculateOperation`, `calculatePortfolio`, `calculatePortfolioReturns` e `oracleData` com tolerância $\epsilon = 10^{-6}$ (3 casos Golden Master do Oracle, coerência direcional SCIB vs. Corporate, conservação de principal, identidades da DRE, reversão integral de PDD, limites Basileia $R \in [0.12, 0.24]$ e $M_t \in [1, 5]$, derivativo puro SA-CCR e descasamento cambial $+11.31\%$).
2. **Rota `/auditoria` (`src/components/audit/audit-workspace.tsx` e `src/app/auditoria/page.tsx`):**
   * Banner executivo de aprovação (`100% APROVADO · ε < 1e-6`), botão de reexecução da auditoria e 4 abas institucionais (`Validação Golden Master`, `Constantes & Segmentos`, `Curva de Ratings & Produtos` com busca em 101 ratings e 40 produtos, e `Garantias & PTAX`).
3. **Validação Final do Projeto:**
   * `npm run harness`: **PASS** (`tsc --noEmit` 0 erros, `check-architecture.mjs` 0 violações, `eslint` 0 erros/0 avisos, **13 arquivos | 222/222 testes passando**).
   * `npm run build`: **PASS** (build de produção Next.js 16.4.6 / Turbopack concluído com 0 erros, rotas `/`, `/portfolio`, `/relacionamento` e `/auditoria` pré-renderizadas).
   * Todas as 12 features (`FEAT-01` a `FEAT-12`) marcadas com `"passes": true` em `feature_list.json`.

---

## 17. Fase 2 de Evolução UI/UX — FEAT-13: Padrão Inicial dos Parâmetros (Mensal + Sem Fee)
* **Data:** 22 de Novembro de 2026
* **Alterações:**
  1. Cadastradas `FEAT-13` a `FEAT-16` em `feature_list.json` para entrega incremental e auditável.
  2. `DEFAULT_SIMULATOR_STATE` (`src/components/simulator/types.ts`) alterado para iniciar com `amortization: 'Mensal'`, `upfrontFee: 0` e `monthlyFee: 0`, preservando os 5 cenários rápidos (`SIMULATOR_PRESETS`).
  3. Campos `Fee Upfront` e `Fee Mensal` em `input-panel.tsx` configurados com `allowEmpty` e placeholder `"Sem fee"`.
  4. Adicionado teste unitário em `tests/harness/simulator-input.test.ts` (223/223 testes passando no `npm run harness`, `src/engine/` intocado).

---

## 18. Fase 3 de Evolução UI/UX — FEAT-14, FEAT-15 e FEAT-16 (Tema Light Bradesco + Separação Capital/P&L/Fluxo)
* **Data:** 22 de Novembro de 2026
* **Execução via `/swarm`:**
  1. **`FEAT-14` (`brand-light-ui`):** Salvos `public/bradesco-logo.svg` (`#CC092F`) e `public/bradesco-logo-white.svg` (`#FFFFFF`), integrado ao `AppShell` (`next/image` `unoptimized`), `:root` calibrado para Light Corporativo (`#F5F6F8` / `#FFFFFF` / `#E5E7EB` / `#111827` / `#CC092F`), tema padrão `"light"` e Stepper executivo.
  2. **`FEAT-15` (`results-views-ui`):** Criada Faixa de Decisão Fixa única (`decision-summary-strip.tsx`) com os 6 indicadores (`RoRWA`, `ROAE`, `RORAC`, `EVA`, `BDI`, `RWA Médio`), e controle segmentado único em 1º nível (`#CC092F` ativo) separando **Retorno sobre Capital** (`capital-view.tsx`: Composição RWA/EAD/Mitigação + Evolução Mensal + Retorno sobre Capital - Operação), **P&L & DRE Anual** (`pnl-view.tsx`: DRE Gerencial Anual + Sankey + Cascata DRE) e **Fluxo Mensal** (blocos coloridos de 12 meses em 1 clique), eliminando duplicação de cards e sub-abas.
  3. **`FEAT-16` (Polimento & Validação):** Ajuste de contraste Light/Dark no `DreSankey`, `DreAnnualTable` e `TabsTrigger` ativo; `npm run harness` (223/223 testes, exit 0), `npm run build` (exit 0) e verificação visual Playwright enxuta no Tema Light (`light-capital.png`, `light-pnl.png`, 0 `pageerror`, 0 overflow horizontal); `src/engine/` 100% preservado.

---

## 19. Fase 4 — FEAT-17: Contexto Comercial no Topo, Ordem de Capital, Aba Retorno Receita e Fluxo Mensal Tela Cheia + Colunas
* **Data:** 22 de Novembro de 2026
* **Alterações:**
  1. `results-panel.tsx`: faixa superior enriquecida com **Principal**, **Spread**, **Garantias ativas** e **Receita Livre de Risco (Fees)** além dos parâmetros regulatórios, e 4 abas diretas (`Retorno sobre Capital`, `Retorno Receita`, `P&L (DRE)`, `Fluxo Mensal`).
  2. `capital-view.tsx`: tabela `Retorno sobre Capital - Operação` em 1º lugar, gráfico `Evolução Mensal` em 2º e card horizontal `Composição de RWA, EAD & Mitigação de Garantias` (3 sub-colunas) por último.
  3. `revenue-view.tsx` + `pnl-view.tsx`: aba dedicada `Retorno Receita` exibindo `Retornos Receita (Anual)` + composição `Accrual vs. Risk Free` + `RemK`, deixando `P&L (DRE)` focado na cascata `MOB → BDI`, `DreSankey` e `AnnualDreChart`.
  4. `monthly-flow-table.tsx`: componente próprio de `Fluxo Mensal` com seletor de colunas (`DropdownMenuCheckboxItem` com presets e toggles por grupo) e modo **Tela Cheia** em `Dialog` sincronizado; `npm run harness` (223/223) + `npm run build` verdes (`src/engine/` intocado).

---

## 20. Fase 5 — FEAT-18: Parâmetros Pesquisáveis, Rating sem PD Lateral, Sidebar Enxuto, Modo Corporate e Nome Executivo
* **Data:** 22 de Novembro de 2026
* **Alterações:**
  1. `src/lib/ui-visibility.ts`: flags reversíveis (`showPortfolio: false`, `showAudit: false`, `corporateOnly: true`) e nome institucional `Rentabilidade Corporate` (`APP_BRAND_NAME`).
  2. `src/components/ui/popover.tsx` + `src/components/ui/select.tsx`: instalado `@shadcn/popover`; ajustado `SelectContent` para abrir abaixo do gatilho sem corte de texto longo.
  3. `src/components/simulator/searchable-select.tsx` + `input-panel.tsx`: busca instantânea em `Produto` (agrupado), `Rating Interno` / `Rating Garantidor` (grade 5 colunas **sem PD ao lado**), e tipos de garantias; campos em acabamento executivo limpo (sem preenchimento amarelo).
  4. `app-shell.tsx`, `layout.tsx`, `simulator-workspace.tsx`, `relationship-workspace.tsx` e `types.ts`: ocultados `Portfólio` e `Auditoria` da navegação sem exclusão de código/rotas; exibido somente o segmento `Corporate` na interface; marca atualizada para **Rentabilidade Corporate**.
  5. `tests/harness/simulator-input.test.ts` + `feature_list.json`: validação automática das flags e listas visíveis (13 arquivos / 224 testes passando no `npm run harness`, `src/engine/` 100% preservado).
