# Registro da Conversa Inicial e Bootstrap — Motor_Rentabilidade

Data: 21/11/2026
Caminho do Projeto: `/home/alvarocruz/Documentos/2026/Motor_Rentabilidade`

---

## 1. Contexto e Especificações Originais Lidas
1. `project_readme_zero_to_one_setup.md` -> Renomeado para `README.md`
2. `antigravity_master_rules.md` -> Renomeado para `GEMINI.md`
3. `harness_engineering_specification.md` -> Movido para `docs/` e `docs/01-HARNESS-ENGINEERING.md`
4. `excel_oracle_mathematical_specification.md` -> Movido para `docs/` e `docs/02-EXCEL-ORACLE-AND-MATH.md`
5. `shadcn_mcp_ui_architecture.md` -> Movido para `docs/` e `docs/03-SHADCN-MCP-UI-ARCHITECTURE.md`
6. `bootstrap_feature_list_runbook.md` -> Movido para `docs/` e `docs/04-BOOTSTRAP-AND-FEATURES.md`
7. `CalcRent_Corporate_V20250507_1600.xlsx` -> Movido para `reference/` com permissão somente-leitura (`chmod 444`).

---

## 2. Etapas Executadas

### Etapa 1: Organização da Estrutura Base
- Raiz limpa e padronizada com `GEMINI.md`, `README.md`, `docs/`, `reference/`, `scripts/`, `src/data/`.

### Etapa 2: Inspeção do Excel Oracle (Ground Truth)
- Todas as 20 abas inspecionadas (`INPUT`, `RESULTADO`, `FLUXO`, `BASE_FINAL`, `BASE_PD_LGD`, `PTAX_COE_PROXY`, `BASE_PRODUTO`, `EAD DERIVATIVO`, `Portfolio`, `BASE_CLIENTES`, etc.).
- Identificado o motivo das fórmulas com `#NAME?` em alguns visualizadores (intervalos nomeados do Excel que perderam bind no salvamento pelo LibreOffice) e aplicada a extração resiliente dos valores brutos e fórmulas diretas da planilha de referência.
- Gerado `src/data/oracle-tables.json` com:
  - 101 ratings (0 a 9.3)
  - 61 produtos
  - 13 garantias financeiras
  - 10 moedas / PTAX
  - Constantes regulatórias e fiscais
  - 3 Casos de teste Golden Master extraídos diretamente da aba `Portfolio`.
- Documentado relatório completo em `docs/excel_oracle_ground_truth_extracted.md`.

---

## 3. Próximo Passo: Etapa 3 (Bootstrap do Harness & Implementação)
- Inicializar Next.js 15 + TypeScript + Tailwind CSS no diretório.
- Instalar dependências matemáticas (`decimal.js`) e de teste (`vitest`).
- Instalar componentes oficiais shadcn/ui via MCP shadcn.
- Criar `feature_list.json` e `agent-progress.txt`.
- Implementar `scripts/init.sh` e `scripts/check-architecture.mjs`.
- Configurar comando `npm run harness`.
