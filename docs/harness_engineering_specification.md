# Arquitetura de Harness Engineering — CalcRent Corporate

Este documento define a engenharia de controle ao redor do agente (**Agent = Model + Harness**), garantindo determinismo matemático, rastreabilidade entre sessões e conformidade arquitetural.

---

## 1. Filosofia: Guides (Feedforward) vs. Sensors (Feedback)

1. **Guides (Controle Preventivo):** Reduzem a chance de erro antes da geração de código por meio de revelação progressiva (`GEMINI.md` $\rightarrow$ `docs/`), padrões explícitos em vez de suposições, extração automatizada do Excel de apoio e componentes oficiais via MCP `shadcn`.
2. **Sensors (Controle Corretivo):** Validam computacionalmente o resultado após cada edição. Todo sensor segue o princípio **Silent Success, Verbose Failure**:
   * Quando passa: saída mínima e limpa.
   * Quando falha: emite diagnóstico detalhado explicando **qual invariante violou**, **onde está o arquivo** e **como corrigir**.

---

## 2. Artefatos de Estado Persistente (Long-Running Agent)

### 2.1 `feature_list.json`
Arquivo JSON na raiz que funciona como contrato de escopo. Cada item possui:
```json
{
  "id": "FEAT-01",
  "category": "oracle | engine | ui | portfolio | audit",
  "title": "Extração das tabelas paramétricas da planilha Excel de apoio",
  "acceptance_criteria": [
    "Script scripts/extract-excel-oracle.mjs lê reference/CalcRent_Corporate_V20250507_1600.xlsx",
    "Gera src/data/oracle-tables.json com curvas de PD, LGD, COI, Impostos e PTAX",
    "npm run harness passa sem erros"
  ],
  "passes": false
}
```
* **Regra rígida:** Nunca remova itens de `feature_list.json` nem altere seus critérios de aceite. Apenas atualize `"passes": true` após comprovação nos sensors.

### 2.2 `agent-progress.txt`
Log cronológico em texto simples na raiz do projeto, atualizado ao final de cada feature concluída:
```text
=== [DATA/HORA] | COMMIT: <hash> | FEATURE: FEAT-XX ===
- O que foi implementado: ...
- Arquivos criados/alterados: ...
- Resultado do Harness: PASS (typecheck, arch-lint, vitest)
- Próxima feature recomendada: FEAT-YY
==========================================================
```

### 2.3 `evolucao.md`
Diário de bordo institucional e histórico contínuo da engenharia do projeto na raiz. Registra a visão panorâmica de cada sessão, decisões de modelagem matemática, análise e solução de inconsistências (ex.: oráculo Excel e intervalos nomeados), marcos de infraestrutura e próximos passos estratégicos.

---

## 3. Scripts do Harness (`scripts/`)

### 3.1 `scripts/init.sh` (Bootstrap e Smoke Check)
Deve ser criado na Fase 0 com permissão de execução (`chmod +x scripts/init.sh`):
```bash
#!/usr/bin/env bash
set -euo pipefail

echo "=== [HARNESS INIT] Verificando ambiente CalcRent Corporate ==="
pwd
node -v
npm -v

if [ ! -f "reference/CalcRent_Corporate_V20250507_1600.xlsx" ] && [ ! -f "reference/CalcRent_Corporate_V20250507_1600.xlsb" ]; then
  echo "AVISO: Planilha de apoio não encontrada em reference/. Usando fallback paramétrico documentado até o arquivo ser adicionado."
else
  echo "OK: Planilha Excel de apoio detectada em reference/."
fi

if [ -f "package.json" ]; then
  npm run harness
fi
```

### 3.2 `scripts/check-architecture.mjs` (Sensor Estrutural)
Este script implementa verificação arquitetural automatizada com mensagens orientadas ao agente:
1. **Isolamento do Motor Matemático:** Varre todos os arquivos em `src/engine/` e bloqueia qualquer `import` de `react`, `next`, `lucide-react` ou `@/components`.
   * *Mensagem de erro para o LLM:* `[ARCH-VIOLATION] src/engine/ deve ser 100% puro e livre de dependências de UI. Mova a lógica de apresentação para src/components/.`
2. **Conformidade com shadcn/ui:** Varre `src/components/` e `src/app/` (exceto `src/components/ui/`) verificando se tags HTML nativas proibidas (`<button`, `<input`, `<select`, `<table`) foram usadas diretamente em vez dos componentes do `shadcn/ui`.
   * *Mensagem de erro para o LLM:* `[UI-VIOLATION] Use componentes oficiais instalados via MCP shadcn (@/components/ui/button, input, select, table) em vez de tags HTML nativas.`
3. **Integridade do `feature_list.json`:** Garante que o JSON é válido e que todas as features marcadas com `"passes": true` possuem testes correspondentes.

---

## 4. Invariantes Matemáticos e Contábeis (`tests/harness/invariants.test.ts`)

Todo cálculo executado por `calculateOperation(input)` deve satisfazer (tolerância $\epsilon = 10^{-6}$):

1. **Conservação de Principal:**
   $$\left| \sum_{t=1}^{N} \text{Amort}_t - P \right| < \epsilon \quad \text{e} \quad \text{SaldoFim}_N = 0$$
2. **Identidades da DRE Gerencial (em todo mês $t \in [1, N]$):**
   $$\text{MOL}_t = \text{MOB}_t - \text{PDD}_t$$
   $$\text{BAI}_t = \text{MOL}_t - \text{Gastos}_t$$
   $$\text{BDI}_t = \text{BAI}_t + \text{RemK}_t - \text{Imp}_t$$
   $$\text{LE}_t = \text{BDI}_t - \left(0.15 \times \text{RWA}_{\text{Total}, t} \times \text{CoE}_m\right)$$
3. **Reversão Integral de PDD (IFRS 9) sem Default:**
   Como a provisão acompanha o saldo devedor até a liquidação total em $t = N$ ($\text{SaldoFim}_N = 0$), a soma das variações mensais de PDD ao longo do contrato deve zerar:
   $$\left| \sum_{t=1}^{N} \text{PDD}_t \right| < \epsilon$$
4. **Limites Regulatórios de Basileia:**
   * Correlação IRB: $0.12 \le R \le 0.24$ para todo $\text{PD} \in (0, 1)$.
   * Maturidade Efetiva: $1.0 \le M_t \le 5.0$ em todos os meses.
   * Derivativo Puro: $\text{RWA}_{\text{Op}, t} = 0$.
   * Monotonicidade de Garantia: Adicionar garantia financeira elegível sem descasamento cambial nunca pode aumentar o $\text{RWA}_{\text{Cred}, t}$.