# Arquitetura de Interface — MCP shadcn/ui

A interface do **CalcRent Corporate** deve ter estética de **Terminal Financeiro Institucional** (alta legibilidade, números tabulares `tabular-nums`, semáforos de rentabilidade e alternância entre tema escuro e claro).

---

## 1. Protocolo de Uso do MCP `shadcn`

Antes de escrever código JSX/TSX de componentes, o agente deve executar o fluxo oficial do servidor MCP `shadcn`:

1. **Descoberta:** Executar `search_items_in_registries` buscando pelos primitivos necessários.
2. **Inspeção:** Executar `view_items_in_registries` e `get_item_examples_from_registries` para confirmar props, variantes e padrões de composição do Tailwind v4.
3. **Instalação:** Obter o comando exato via `get_add_command_for_items` e instalar todos os componentes necessários de uma vez:
   ```bash
   npx shadcn@latest add button card input label select tabs table badge tooltip slider switch accordion dialog separator scroll-area sidebar chart sheet alert dropdown-menu
   ```

---

## 2. Mapa de Telas e Componentes

### 2.1 App Shell (`src/app/layout.tsx`)
* Utiliza `SidebarProvider`, `Sidebar`, `SidebarContent`, `SidebarGroup`, `SidebarMenu` e `SidebarTrigger`.
* Navegação principal:
  1. **Simulador Individual (`/`)** — Tela principal (equivalente às abas `INPUT` + `RESULTADO` + `FLUXO` do Excel).
  2. **Portfólio (`/portfolio`)** — Simulação em lote de múltiplas operações (equivalente à aba `Portfolio`).
  3. **Visão Relacionamento (`/relacionamento`)** — Impacto marginal na carteira vigente do cliente e cenário de repactuação.
  4. **Auditoria & Oracle (`/auditoria`)** — Exibe os parâmetros extraídos da planilha Excel de apoio e permite testar cenários *Golden Master* na interface.

### 2.2 Tela Principal (`/`) — Layout Split-Pane
* **Coluna Esquerda (Painel `INPUT` — 420px fixos em desktop):**
  * `Select` de **Presets Rápidos** no topo (*Corporate Bullet 10MM*, *Giro com Garantia USD*, *Swap Juros SA-CCR*, *SME Fator Pymes*).
  * `Tabs` dividindo as entradas exatamente como na planilha:
    * **Aba 1 (`Cadastro & Preço`):** Segmento, Rating Interno (`0` a `9,3`), Produto, Principal/Notional, Spread All-in (% a.a.), Fees Anos 1–10, Switches para *Large Corporate (> 500M EUR)* e *Elegível Pymes*.
    * **Aba 2 (`Fluxo`):** `Slider` + `Input` de Prazo ($1$ a $180$ meses), Carência ($0$ a $60$ meses), Sistema de Amortização (`Bullet`, `Mensal`, `Bimestral`, `Trimestral`, `Semestral`, `Anual`, `Irregular`) e `Dialog` para edição de amortização irregular.
    * **Aba 3 (`Garantias & Derivativos`):** `Accordion` com até 3 Garantias Financeiras (indicando automaticamente com `Badge` quando o haircut de $+11.31\%$ por descasamento cambial está ativo), Garantia Pessoal e parâmetros SA-CCR (`Classe de Ativo`, `Duration`, `Horizon`, `RC/EPE`).
* **Coluna Direita (Painel `RESULTADO` & `FLUXO` — Fluido):**
  * **Linha 1 — 6 KPI Cards (`Card` + `Badge`):**
    * `RoRWA Total` (Semáforo: Verde $\ge 2.20\%$, Âmbar $1.50\%\text{--}2.19\%$, Vermelho $< 1.50\%$)
    * `ROAE Total` (Comparado com `CoE = 14.70%`)
    * `RORAC Total` (Sobre Capital Econômico CER)
    * `Lucro Econômico (EVA)`
    * `BDI Total` (Lucro Líquido Gerencial)
    * `RWA Médio Total` & `Capital Regulatório (15%)`
  * **Linha 2 — Abas Analíticas (`Tabs`):**
    * **Visão Gráfica (`Chart`):** Gráfico de área/linha mostrando evolução mensal de *Saldo Devedor vs. RWA Total vs. Capital Regulatório* e gráfico de barras da *Cascata DRE Anual*.
    * **DRE Anual (`Table`):** Consolidação Ano 1 a Ano 10 + Total (`MOB`, `PDD`, `MOL`, `Gastos COI`, `BAI`, `RemK`, `Impostos`, `BDI`, `Margem de Contribuição`, `RoRWA`, `ROAE`).
    * **Fluxo Mensal (`Table`):** Tabela completa mês a mês ($t = 1 \dots N$) com botão de exportação `.csv`.