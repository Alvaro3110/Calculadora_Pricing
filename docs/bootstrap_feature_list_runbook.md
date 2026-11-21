# Runbook de Bootstrap (Zero-to-One) e `feature_list.json`

Este guia orienta o **Antigravity** na execução inicial a partir de um diretório vazio contendo apenas `GEMINI.md`, `README.md`, `docs/` e `reference/`.

---

## Fase 0 — Inicialização da Infraestrutura e Extração do Oracle Excel

Antes de marcar qualquer feature como concluída, execute os passos abaixo:

1. **Inicializar Next.js 15 + TypeScript + Tailwind v4:**
   ```bash
   npx create-next-app@latest . --typescript --tailwind --eslint --app --src-dir --import-alias "@/*" --yes
   ```
2. **Instalar dependências matemáticas, de leitura Excel e de testes:**
   ```bash
   npm install decimal.js lucide-react
   npm install -D vitest @vitest/coverage-v8 xlsx
   ```
3. **Instalar componentes via MCP `shadcn`:**
   * Utilize `search_items_in_registries` e `get_add_command_for_items` do MCP `shadcn` para inicializar o `shadcn/ui` e instalar: `button`, `card`, `input`, `label`, `select`, `tabs`, `table`, `badge`, `tooltip`, `slider`, `switch`, `accordion`, `dialog`, `separator`, `scroll-area`, `sidebar`, `chart`, `sheet`, `alert`, `dropdown-menu`.
4. **Criar os arquivos de controle do Harness:**
   * Criar `scripts/init.sh` e `scripts/check-architecture.mjs` conforme `docs/01-HARNESS-ENGINEERING.md`.
   * Criar `scripts/extract-excel-oracle.mjs` conforme `docs/02-EXCEL-ORACLE-AND-MATH.md` e executá-lo para gerar `src/data/oracle-tables.json` a partir de `reference/CalcRent_Corporate_V20250507_1600.xlsx` (ou `.xlsb`).
   * Criar `feature_list.json` na raiz usando o template JSON da Seção 2 abaixo.
   * Criar `agent-progress.txt` na raiz registrando a conclusão da Fase 0.
   * Configurar `package.json` com `"harness": "npm run typecheck && node scripts/check-architecture.mjs && npm run lint && npx vitest run tests/harness"` e `"typecheck": "tsc --noEmit"`.
   * Inicializar Git (`git init && git add . && git commit -m "chore: bootstrap project and harness infrastructure"`).

---

## Template Inicial de `feature_list.json`

Crie o arquivo `feature_list.json` na raiz do projeto com exatamente esta estrutura:

```json
[
  {
    "id": "FEAT-01",
    "category": "oracle",
    "title": "Extração paramétrica da planilha Excel de apoio para src/data/oracle-tables.json",
    "acceptance_criteria": [
      "scripts/extract-excel-oracle.mjs lê reference/CalcRent_Corporate_V20250507_1600.xlsx ou .xlsb",
      "Exporta tabelas de segmentos (COI, Impostos), curvas de PD/LGD, CCF e fatores SA-CCR",
      "npm run harness passa com saída 0"
    ],
    "passes": false
  },
  {
    "id": "FEAT-02",
    "category": "engine",
    "title": "Utilitários matemáticos de alta precisão (Normal Acumulada, Acklam Inverse Normal, IRR/XIRR)",
    "acceptance_criteria": [
      "Implementado em src/engine/math-utils.ts sem dependências de UI",
      "Inversa normal validada com precisão < 1e-9 contra valores de referência de Basileia",
      "npm run harness passa com saída 0"
    ],
    "passes": false
  },
  {
    "id": "FEAT-03",
    "category": "engine",
    "title": "Motor de cronograma financeiro mensal (1 a 180 meses, carência e sistemas de amortização)",
    "acceptance_criteria": [
      "Suporta Bullet, Mensal, Bimestral, Trimestral, Semestral, Anual e Irregular",
      "Garante conservação de principal e SaldoFim_N = 0",
      "npm run harness passa com saída 0"
    ],
    "passes": false
  },
  {
    "id": "FEAT-04",
    "category": "engine",
    "title": "Cálculo de EAD (Crédito e SA-CCR Derivativos) e mitigação de garantias com descasamento cambial",
    "acceptance_criteria": [
      "Implementa EAD = 1.4 * (RC + AddOn) por classe de ativo",
      "Aplica haircut adicional de +11.31% quando moeda da garantia difere da operação",
      "Suporta substituição de PD/LGD por garantia pessoal",
      "npm run harness passa com saída 0"
    ],
    "passes": false
  },
  {
    "id": "FEAT-05",
    "category": "engine",
    "title": "Cálculo de RWA Regulatório (IRB, STD, Leasing) e RWA Operacional",
    "acceptance_criteria": [
      "Implementa fórmula IRB completa com correlação R, ajuste de maturidade M in [1,5] e Fator Pymes",
      "Zera RWA Operacional para derivativos puros",
      "npm run harness passa com saída 0"
    ],
    "passes": false
  },
  {
    "id": "FEAT-06",
    "category": "engine",
    "title": "Cálculo de PDD (IFRS 9), Capital Econômico (CER), DRE Gerencial e Indicadores (RoRWA, ROAE, RORAC, EVA)",
    "acceptance_criteria": [
      "Implementa cascata MOB -> PDD -> MOL -> COI -> BAI -> RemK -> Impostos -> BDI -> Lucro Econômico",
      "Garante reversão integral de PDD no vencimento sem default",
      "npm run harness passa com saída 0"
    ],
    "passes": false
  },
  {
    "id": "FEAT-07",
    "category": "harness",
    "title": "Suíte completa de Invariantes Contábeis e Cenários Golden Master",
    "acceptance_criteria": [
      "tests/harness/invariants.test.ts e tests/harness/golden-cases.test.ts implementados",
      "Validação cruzada com tolerância < 1e-6",
      "npm run harness passa com saída 0"
    ],
    "passes": false
  },
  {
    "id": "FEAT-08",
    "category": "ui",
    "title": "App Shell Institucional com Sidebar shadcn/ui e tema escuro/claro",
    "acceptance_criteria": [
      "Layout responsivo com navegação para Simulador, Portfólio, Relacionamento e Auditoria",
      "Zero violações no sensor scripts/check-architecture.mjs",
      "npm run harness passa com saída 0"
    ],
    "passes": false
  },
  {
    "id": "FEAT-09",
    "category": "ui",
    "title": "Painel de INPUT completo (Cadastro, Fluxo/Amortização, Garantias/Derivativos e Presets)",
    "acceptance_criteria": [
      "Formulário reativo usando exclusivamente componentes instalados via MCP shadcn",
      "Inclui presets de 1 clique e modal de amortização irregular",
      "npm run harness passa com saída 0"
    ],
    "passes": false
  },
  {
    "id": "FEAT-10",
    "category": "ui",
    "title": "Painel de RESULTADO com 6 KPI Cards, Gráficos Recharts, DRE Anual e Fluxo Mensal com exportação CSV",
    "acceptance_criteria": [
      "Exibe RoRWA, ROAE, RORAC, Lucro Econômico, BDI e RWA Médio com semáforos",
      "Tabela anual (Anos 1-10 + Total) e fluxo mensal (1-180) exportável em CSV",
      "npm run harness passa com saída 0"
    ],
    "passes": false
  },
  {
    "id": "FEAT-11",
    "category": "portfolio",
    "title": "Módulo de Portfólio Multi-Operação e Visão Relacionamento (Carteira Atual + Operação Nova)",
    "acceptance_criteria": [
      "Rotas /portfolio e /relacionamento funcionais com cálculo ponderado pelo RWA",
      "npm run harness passa com saída 0"
    ],
    "passes": false
  },
  {
    "id": "FEAT-12",
    "category": "audit",
    "title": "Tela de Auditoria & Oracle para inspeção transparente de parâmetros e validação Golden Master",
    "acceptance_criteria": [
      "Rota /auditoria exibe parâmetros vigentes e status dos testes Golden Master",
      "npm run build e npm run harness executam com 0 erros",
      "npm run harness passa com saída 0"
    ],
    "passes": false
  }
]
```