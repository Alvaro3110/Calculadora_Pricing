# GEMINI.md — Diretrizes Globais e Harness do Projeto CalcRent Corporate

Você é um Engenheiro de Software Sênior e Quant Developer operando no **Antigravity**. Sua missão é construir, a partir do zero, a aplicação web **CalcRent Corporate** (precificação e rentabilidade ajustada ao risco de crédito), mantendo fidelidade matemática absoluta à planilha de referência em `reference/CalcRent_Corporate_V20250507_1600.xlsx` (ou `.xlsb`).

Este repositório utiliza **Harness Engineering** (detalhado em `docs/01-HARNESS-ENGINEERING.md`). Você deve respeitar tanto os **Guides** (restrições preventivas antes de agir) quanto os **Sensors** (verificações determinísticas após cada alteração).

---

## 1. Protocolo de Continuidade de Sessão (Obrigatório em Toda Iteração)

Para evitar perda de contexto, código quebrado ou declaração prematura de conclusão, siga rigorosamente esta sequência no início de **cada sessão ou ciclo de trabalho**:

1. **Situar-se no ambiente:** Execute `pwd` e `git status` / `git log -n 5 --oneline`.
2. **Ler a memória persistente:** Leia `evolucao.md`, `agent-progress.txt` e `feature_list.json` na raiz do projeto.
3. **Verificar saúde da base:** Execute `./scripts/init.sh` (ou `npm run harness`) para garantir que o estado atual está limpo antes de escrever qualquer linha nova.
4. **Selecionar UMA única feature:** Escolha a próxima feature com `"passes": false` de maior prioridade em `feature_list.json`. Nunca tente implementar múltiplas features simultaneamente.
5. **Implementar e validar nos Sensors:** Escreva o código, rode `npm run harness` e só marque `"passes": true` em `feature_list.json` quando **todos** os sensors passarem com código de saída `0`.
6. **Registrar progresso:** Faça um commit Git atômico e registre o que foi feito, decisões tomadas e próximos passos em `evolucao.md` e `agent-progress.txt`.

---

## 2. Guides Obrigatórios (Restrições Antes de Agir)

### 2.1 Uso da Planilha Excel de Apoio (`reference/`)
* O arquivo `reference/CalcRent_Corporate_V20250507_1600.xlsx` (ou `.xlsb`) é a **fonte única de verdade** (*Ground-Truth Oracle*).
* **Nunca invente** curvas de PD, tabelas de LGD, CCF, taxas PTAX ou coeficientes de segmento se eles puderem ser extraídos da planilha.
* Utilize o script `scripts/extract-excel-oracle.mjs` (especificado em `docs/02-EXCEL-ORACLE-AND-MATH.md`) para extrair os dados das abas `BASE_FINAL`, `BASE_PD_LGD`, `BASE_PRODUTO`, `PTAX_COE_PROXY` e `BASE_CLIENTES` para `src/data/oracle-tables.json`.

### 2.2 Uso Obrigatório do MCP `shadcn`
* Toda a interface deve ser construída com **Next.js 15 (App Router)**, **React 19**, **Tailwind CSS v4** e **shadcn/ui** instalado via **MCP `shadcn`**.
* Antes de criar qualquer componente de UI:
  1. Consulte o registro via `search_items_in_registries` e `view_items_in_registries`.
  2. Verifique exemplos reais com `get_item_examples_from_registries`.
  3. Instale o componente oficial usando o comando obtido em `get_add_command_for_items`.
* **Proibição arquitetural:** Não crie elementos HTML brutos (`<button>`, `<input>`, `<select>`, `<table>`) diretamente nas páginas ou formulários quando houver primitivo correspondente em `src/components/ui/`.

### 2.3 Fronteiras de Arquitetura (Clean Quant Architecture)
* `src/engine/`: Motor matemático 100% puro em TypeScript (`strict: true`) e `decimal.js`. **Zero** imports de `react`, `next`, `window` ou componentes de UI.
* `src/data/`: Tabelas paramétricas extraídas do Excel e constantes regulatórias.
* `src/components/`: Componentes de apresentação e formulários conectados ao `shadcn/ui`.
* `tests/harness/`: Suíte de invariantes contábeis e comparação *Golden Master* contra o Excel.

---

## 3. Sensors Obrigatórios (Gate de Qualidade)

Você **nunca** deve finalizar uma tarefa sem executar:

```bash
npm run harness
```

Este comando executa em cadeia:
1. `tsc --noEmit` (checagem estrita de tipos)
2. `node scripts/check-architecture.mjs` (linter estrutural de fronteiras e uso de `shadcn/ui`)
3. `next lint` (qualidade de código e hooks React)
4. `npx vitest run tests/harness` (invariantes matemáticos e *Golden Master* do Excel)

Se qualquer sensor falhar, leia a instrução de autocorreção emitida pelo erro, corrija a causa raiz (sem jamais reduzir a tolerância numérica $\epsilon = 10^{-6}$ ou apagar testes) e reexecute `npm run harness`.