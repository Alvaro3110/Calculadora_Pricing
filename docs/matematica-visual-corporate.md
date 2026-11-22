# CalcRent Corporate — Especificação Matemática Visual (Guia de Referência)

## 1. Introdução e Escopo

Este documento consolida a especificação matemática completa, auditável e visual do motor de precificação e rentabilidade ajustada ao risco de crédito do **CalcRent Corporate**. Todas as equações, regras condicionais, pisos, tetos e constantes foram extraídos diretamente da implementação determinística em alta precisão (`Decimal.js`, 40 dígitos significativos, arredondamento `ROUND_HALF_EVEN`) nos módulos em `src/engine/` e das tabelas paramétricas extraídas do Excel Oracle em `src/data/oracle-tables.json`.

A arquitetura segue o princípio de **Clean Quant Architecture**: o motor em `src/engine/` é 100% TypeScript puro, orquestrado por `calculateOperation` e `calculatePortfolio` em `src/engine/calculator.ts`, cobrindo cinco estágios encadeados:

1. **Inputs & Oracle:** validação da operação e *lookup* de curvas de PD (101 faixas de rating `0.0` a `9.3`), parâmetros de produto (64 produtos), garantias (13 financeiras, 10 não financeiras), fatores SA-CCR (5 classes de ativos), moedas (10 moedas) e constantes regulatórias.
2. **Cronograma Mensal (`1..180m`):** conversão composta de taxas anuais para mensais, geração de fluxo de amortização, carência, juros de competência vs. caixa, tarifas e limite não utilizado.
3. **EAD & Mitigação de Garantias:** cálculo da exposição em default (Crédito, Derivativos SA-CCR e Leasing), mitigação de LGD por até 3 garantias financeiras (com penalidade de descasamento cambial) e substituição de PD/LGD por garantia pessoal via decomposição em tranches.
4. **RWA Regulatório & Operacional:** árvore de decisão `IRB` vs. `STD` vs. `LEASING`, fórmula IRB de Basileia (correlação, maturidade efetiva, fator SME/Pymes, fator escalar e multiplicador de segmento) e RWA Operacional.
5. **PDD (IFRS 9), CER, DRE & KPIs Finais:** apuração mensal da perda esperada com reversão telescópica integral, cascata da DRE gerencial (`MOB -> MOL -> BAI -> RemK -> BDI -> EVA`), capital regulatório/econômico e indicadores de retorno (`RoRWA`, `ROAE`, `RORAC`) individuais, de portfólio e de relacionamento.

---

## 2. Padrão Visual e Legenda da Paleta de Cores

Todos os diagramas `flowchart TD` deste documento adotam uma paleta semântica padronizada de cinco classes de nós e contêineres temáticos (`subgraph`) com borda tracejada (`stroke-dasharray: 4 2`) e preenchimento translúcido (compatível com temas claro e escuro):

| Classe Mermaid | Papel Semântico | Preenchimento (`fill`) | Borda (`stroke`) | Texto (`color`) | Exemplos no Motor |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `inputNode` | **Inputs & Oracle** (Azul) | `#1e3a8a` | `#60a5fa` | `#eff6ff` | Parâmetros da operação, lookups de rating/produto, constantes |
| `calcNode` | **Cálculos Intermediários** (Roxo/Índigo) | `#312e81` | `#818cf8` | `#eef2ff` | Taxa mensal, cronograma, EAD, RWA IRB/STD, DRE, Capital |
| `decisionNode` | **Regras de Decisão / Condicionais** (Âmbar/Laranja) | `#78350f` | `#f59e0b` | `#fffbeb` | Large Corporate, modalidade EAD, abordagem RWA, elegibilidade de aval |
| `riskNode` | **Penalidades / Mitigações / Risco** (Vermelho/Coral) | `#7f1d1d` | `#f87171` | `#fef2f2` | LGD F-IRB 40%, haircut cambial `+11,31%`, tranches, RWA Op, PDD IFRS 9 |
| `outputNode` | **Saídas & KPIs Finais** (Verde/Esmeralda) | `#064e3b` | `#34d399` | `#ecfdf5` | `RoRWA`, `ROAE`, `RORAC`, `EVA`, consolidação de portfólio |

Bloco `classDef` canônico reproduzido em todos os diagramas:

```text
classDef inputNode fill:#1e3a8a,stroke:#60a5fa,color:#eff6ff,stroke-width:1.5px
classDef calcNode fill:#312e81,stroke:#818cf8,color:#eef2ff,stroke-width:1.5px
classDef decisionNode fill:#78350f,stroke:#f59e0b,color:#fffbeb,stroke-width:1.5px
classDef riskNode fill:#7f1d1d,stroke:#f87171,color:#fef2f2,stroke-width:1.5px
classDef outputNode fill:#064e3b,stroke:#34d399,color:#ecfdf5,stroke-width:1.5px
```

---

## 3. Nota sobre Renderização Mermaid + LaTeX (KaTeX)

> [!NOTE]
> **Sintaxe Oficial (Mermaid v10.9+ com KaTeX):**
> - Expressões matemáticas dentro de nós de fluxogramas (`flowchart`) são delimitadas por cifrões duplos **`$$ ... $$`** diretamente no rótulo do nó.
> - **Aspas duplas obrigatórias:** todo rótulo de nó contendo comandos LaTeX, chaves `{}`, parênteses `()`, colchetes `[]` ou caracteres especiais é envolvido em aspas duplas (ex.: `N1["Taxa: $$i_m = (1 + s)^{1/12} - 1$$"]`) para evitar conflitos com o parser de formas do Mermaid.
> - **Um bloco `$$ ... $$` por nó:** cada nó contém no máximo um bloco matemático `$$ ... $$` (sem tags HTML como `<br/>`), garantindo compatibilidade inclusive com versões do Mermaid anteriores à `v11.16.0` (que utilizavam regex gulosa ao encontrar múltiplos blocos `$$` no mesmo nó).
> - **Compatibilidade de Viewers:** em visualizadores Markdown onde o suporte a KaTeX inline dentro do Mermaid não esteja habilitado (ou em versões `< v10.9`), o texto dentro de `$$ ... $$` permanece legível como notação LaTeX limpa, e todas as equações completas são também apresentadas em blocos matemáticos Markdown padrão (`$$ ... $$`) ao longo das seções seguintes.

---

## 4. Tabela de Constantes Vigentes do Oracle (Corporate)

Valores extraídos diretamente de `src/data/oracle-tables.json`, `src/engine/calculator.ts`, `src/engine/rwa.ts` e `src/engine/pnl-and-returns.ts`:

### 4.1 Constantes Globais e Parâmetros do Segmento Corporate

| Parâmetro / Chave Oracle | Símbolo | Valor Vigente | Unidade / Formato | Uso no Motor |
| :--- | :---: | :---: | :---: | :--- |
| `segments.Corporate.coi` | $\text{COI}$ | `0.1274` (`12,74%`) | Razão sobre MOB | Gastos operacionais mensais (`Gastos = COI * MOB`) |
| `segments.Corporate.tax_rate` | $\tau$ | `0.3382` (`33,82%`) | Alíquota IR/CSLL | Impostos sobre base tributável (`BAI + RemK`) |
| `segments.Corporate.default_model` | — | `IRB` | Abordagem RWA | Modelo padrão Corporate (exceto produtos STD-only) |
| `constants.capital_reg_pct` | $\alpha_{\text{cap}}$ | `0.15` (`15,00%`) | Razão sobre RWA | Capital Regulatório (`CapReg = 15% * RWA`) e `ROAE = RoRWA / 0.15` |
| `constants.remk_pct` | $\alpha_{\text{RemK}}$ | `0.129` (`12,90%`) | Base de RemK | Fator de capital alocado para Remuneração de Capital (`RemK`) |
| `constants.coe_annual` | $\text{CoE}_a$ | `0.147` (`14,70%`) | Taxa efetiva a.a. | Custo de Capital Próprio anual (`EVA` / `Cost of Capital`) |
| `constants.coe_monthly` | $\text{CoE}_m$ | `0.011494715485939944` (`1,1495%`) | Taxa composta a.m. | Equivalente mensal $(1 + 0{,}147)^{1/12} - 1$ |
| `constants.taxa_rem_recursos_livres_annual` | $r_{\text{livres},a}$ | `0.019` (`1,90%`) | Taxa efetiva a.a. | Taxa de remuneração de recursos livres aplicada em `RemK` |
| `constants.turnover_large_corp_eur` | $F_{\text{LC}}$ | `500.000.000` | EUR | Limiar de faturamento anual para classificação Large Corporate |
| `constants.lgd_large_corp_firb` | $\text{LGD}_{\text{F-IRB}}$ | `0.40` (`40,00%`) | Proporção | LGD regulatória F-IRB aplicada quando `isLargeCorporate = true` |
| `constants.currency_mismatch_haircut` | $h_{\Delta\text{FX}}$ | `0.1131` (`+11,31%`) | Adicional de haircut | Penalidade em garantias financeiras quando moeda difere da operação |
| `constants.sme_factor_threshold_brl` | $L_{\text{SME}}$ | `2.500.000` | BRL | Limiar de faturamento/exposição para o Fator Pymes / SME |
| `constants.sme_factor_low` | $\text{SME}_{\text{low}}$ | `0.7619` (`76,19%`) | Multiplicador RWA | Fator SME para porte até `R$ 2,5 MM` |
| `constants.sme_factor_high` | $\text{SME}_{\text{high}}$ | `0.85` (`85,00%`) | Multiplicador RWA | Fator SME para porte acima de `R$ 2,5 MM` (quando elegível) |
| `DEFAULT_SCALING_FACTOR` | $F_{\text{esc}}$ | `1.0` | Multiplicador IRB | Fator escalar regulatório IRB (pós-2025; `1.06` pré-2025 via override) |
| `SCIB_SEGMENT_MULTIPLIER` | $F_{\text{seg}}$ | `1.0` (Corporate) / `1.10` (SCIB) | Multiplicador RWA | Multiplicador de segmento aplicado ao RWA de crédito IRB |
| `MAX_FINANCIAL_GUARANTEES` | $G_{\max}$ | `3` | Slots por operação | Número máximo de garantias financeiras simultâneas |

### 4.2 Parâmetros Comparativos dos Demais Segmentos do Oracle

| Segmento | `coi` | `tax_rate` ($\tau$) | `default_model` | Observações em `calculator.ts` |
| :--- | :---: | :---: | :---: | :--- |
| **Corporate** | `12,74%` | `33,82%` | `IRB` | Produtos STD-only: `STAND BY`, `CICLO ESTENDIDO (NEGÓCIOS IMOBILIÁRIO)` |
| **SCIB** | `25,33%` | `33,47%` | `IRB` | Usa `pd_rwa_scib`, `lgd_ifrs9_cib`, $F_{\text{seg}} = 1{,}10$, sem SME automático; STD-only: `STAND BY`, `PROJECT FINANCE`, `PROJECT FINANCE INFRAESTRUTURA`, `BANCO` |
| **GIU** | `24,15%` | `35,21%` | `STD` | Abordagem padronizada padrão |
| **Universidades** | `20,97%` | `35,00%` | `STD` | Abordagem padronizada padrão |
| **E3** | `24,31%` | `35,95%` | `STD` | Abordagem padronizada padrão |
| **Private** | `44,46%` | `35,47%` | `STD` | Abordagem padronizada padrão |

---

## 5. Visão Geral End-to-End (`calculateOperation`)

O fluxograma a seguir representa o pipeline completo executado por `calculateOperation` em `src/engine/calculator.ts`, conectando os insumos do Oracle ao cronograma mensal, cálculo de EAD, mitigação de garantias, apuração de RWA e consolidação da DRE gerencial e KPIs de retorno.

```mermaid
flowchart TD
    subgraph SG_INPUTS["1. Inputs & Oracle"]
        IN_OP["Operação\nP, N, s_aa, Amort, C, Fees, Garantias"]:::inputNode
        IN_ORC["Oracle Lookup\nPD_RWA, PD_IFRS9, LGD, CCF, COI, τ, CoE"]:::inputNode
        DEC_LC{"Large Corp?\nF > 500 MM EUR"}:::decisionNode
        RISK_LC["Regra F-IRB\nLGD_IRB = 40% | CCF_undrawn = 0"]:::riskNode
        IN_OP --> IN_ORC
        IN_ORC --> DEC_LC
        DEC_LC -->|Sim| RISK_LC
    end

    subgraph SG_SCHEDULE["2. Cronograma Mensal"]
        CALC_RATE["Taxa Mensal\niₘ = (1 + s_aa)^(1/12) − 1"]:::calcNode
        CALC_SCHED["Fluxo Mensal (t = 1..N)\nSₜ₋₁, Jₜ, Aₜ, Sₜ, Feeₜ, Uₜ"]:::calcNode
        CALC_RATE --> CALC_SCHED
    end

    IN_OP --> CALC_RATE
    DEC_LC -->|Não| CALC_SCHED
    RISK_LC --> CALC_SCHED

    subgraph SG_EAD["3. EAD & Mitigação de Garantias"]
        DEC_MOD{"Modalidade:\nCrédito / SA-CCR / Leasing?"}:::decisionNode
        CALC_EAD["Exposição (EADₜ)\nEAD_Créd + EAD_SA-CCR ou EAD_Leas"]:::calcNode
        RISK_FIN["Garantia Financeira\nh_ef = h + 11,31% · 𝟙(ΔFX) ⇒ LGD_mit"]:::riskNode
        DEC_PERS{"Garantia Pessoal?\nPD_g < PD_b"}:::decisionNode
        RISK_TRANCHE["Tranches de Risco\nEAD_cob(PD_g) + EAD_desc(PD_b)"]:::riskNode

        DEC_MOD --> CALC_EAD
        CALC_EAD --> RISK_FIN
        RISK_FIN --> DEC_PERS
        DEC_PERS -->|Sim| RISK_TRANCHE
    end

    CALC_SCHED --> DEC_MOD

    subgraph SG_RWA["4. RWA Regulatório & Operacional"]
        DEC_RWA{"Abordagem:\nIRB vs. STD vs. Leasing?"}:::decisionNode
        CALC_IRB["IRB Basileia\nRWA_Créd = Σ EADⱼ · 12,5 · Kⱼ · SME · F_esc · F_seg"]:::calcNode
        CALC_STD["Padronizado (STD)\nRWA_Créd = EADₜ · RW · SME"]:::calcNode
        RISK_OP["RWA Operacional\n0 se Derivativo Puro | senão (Sₜ·0,15·0,035·12,5)/3"]:::riskNode
        CALC_RWAT["RWA Total Mensal\nRWAₜ = RWA_Créd,t + RWA_Op,t"]:::calcNode

        DEC_RWA -->|IRB| CALC_IRB
        DEC_RWA -->|STD| CALC_STD
        CALC_IRB --> CALC_RWAT
        CALC_STD --> CALC_RWAT
        RISK_OP --> CALC_RWAT
    end

    DEC_PERS -->|Não| DEC_RWA
    RISK_TRANCHE --> DEC_RWA
    CALC_SCHED --> RISK_OP

    subgraph SG_PNL["5. PDD, CER, DRE & KPIs Finais"]
        RISK_PDD["PDD IFRS 9\nPDDₜ = ECLₜ − ECLₜ₋₁  |  Σ PDDₜ = 0"]:::riskNode
        CALC_DRE["Cascata DRE\nMOBₜ → MOLₜ → BAIₜ → RemKₜ → BDIₜ"]:::calcNode
        CALC_CAP["Capital & EVA\nCapRegₜ = 15%·RWAₜ | CERₜ | EVAₜ"]:::calcNode
        OUT_KPI["KPIs Finais\nRoRWA | ROAE = RoRWA/0,15 | RORAC | EVA"]:::outputNode

        RISK_PDD --> CALC_DRE
        CALC_DRE --> CALC_CAP
        CALC_CAP --> OUT_KPI
    end

    CALC_SCHED --> RISK_PDD
    RISK_FIN --> RISK_PDD
    CALC_RWAT --> CALC_DRE
    CALC_RWAT --> CALC_CAP

    classDef inputNode fill:#1e3a8a,stroke:#60a5fa,color:#eff6ff,stroke-width:1.5px
    classDef calcNode fill:#312e81,stroke:#818cf8,color:#eef2ff,stroke-width:1.5px
    classDef decisionNode fill:#78350f,stroke:#f59e0b,color:#fffbeb,stroke-width:1.5px
    classDef riskNode fill:#7f1d1d,stroke:#f87171,color:#fef2f2,stroke-width:1.5px
    classDef outputNode fill:#064e3b,stroke:#34d399,color:#ecfdf5,stroke-width:1.5px

    style SG_INPUTS fill:#1e3a8a,fill-opacity:0.08,stroke:#60a5fa,stroke-dasharray: 4 2
    style SG_SCHEDULE fill:#312e81,fill-opacity:0.08,stroke:#818cf8,stroke-dasharray: 4 2
    style SG_EAD fill:#78350f,fill-opacity:0.08,stroke:#f59e0b,stroke-dasharray: 4 2
    style SG_RWA fill:#7f1d1d,fill-opacity:0.08,stroke:#f87171,stroke-dasharray: 4 2
    style SG_PNL fill:#064e3b,fill-opacity:0.08,stroke:#34d399,stroke-dasharray: 4 2
```

---

## 6. Bloco 1 — Fundamentos Matemáticos (`math-utils.ts`) e Cronograma Financeiro Mensal (`schedule.ts`)

> **Fonte da Verdade:** Extraído diretamente de `src/engine/math-utils.ts` e `src/engine/schedule.ts`.

### 6.1 Fluxo Visual — Fundamentos Matemáticos (`math-utils.ts`)

```mermaid
flowchart TD
    subgraph SG_GAUSS["Distribuição Normal Padrão e Inversa"]
        direction TB
        IN_X["Entrada\nx ∈ ℝ"]:::inputNode
        DEC_ERF{"|x| ≤ 3,5?"}:::decisionNode
        CALC_TAYLOR["Série de Taylor (n ≤ 59)\nerf(x) = sgn(x)·(2/√π)·Σ (−1)ⁿ|x|²ⁿ⁺¹ / [n!(2n+1)]"]:::calcNode
        CALC_LENTZ["Fração Contínua de Lentz\nerf(x) = sgn(x)·(1 − e^(−x²) / (√π · f_Lentz))"]:::calcNode
        OUT_PHI["Normal Acumulada\nΦ(x) = ½ · [1 + erf(x / √2)]"]:::outputNode

        IN_P["Probabilidade\np ∈ (0, 1)"]:::inputNode
        DEC_ACKLAM{"p < 0,02425 ou\np > 0,97575?"}:::decisionNode
        CALC_TAIL["Aproximação nas Caudas\nq = √(−2·ln(min(p, 1−p))) | x₀ = ± P_C(q)/Q_D(q)"]:::calcNode
        CALC_CENTER["Região Central (Acklam)\nq = p − 0,5, r = q² | x₀ = q·P_A(r)/Q_B(r)"]:::calcNode
        CALC_HALLEY["Resíduo de Halley\ne = Φ(x₀) − p | u = e·√(2π)·e^(x₀²/2)"]:::calcNode
        OUT_INV["Inversa Normal (erro < 10⁻¹²)\nΦ⁻¹(p) = x₀ − u / (1 + 0,5·x₀·u)"]:::outputNode
    end

    subgraph SG_RATES["Taxas Equivalentes e Retorno (IRR / XIRR)"]
        direction TB
        IN_RA["Taxa de Entrada\nr_a ou r_m (Decimal 40 dígitos)"]:::inputNode
        OUT_CONV["Conversão Composta\nrₘ = (1 + r_a)^(1/12) − 1  ⇔  r_a = (1 + rₘ)¹² − 1"]:::outputNode

        IN_CF["Série de Fluxos\n{CFᵢ}, {Dᵢ} (i = 0..n−1)"]:::inputNode
        CALC_NR["Passo Newton-Raphson\nrₖ₊₁ = rₖ − f(rₖ) / f'(rₖ)  (tol = 10⁻¹⁰)"]:::calcNode
        DEC_CONV{"|f(rₖ)| < 10⁻¹⁰ ou\n|rₖ₊₁ − rₖ| < 10⁻¹⁰?"}:::decisionNode
        OUT_IRR["Taxa Interna\nIRR / XIRR ∈ (−1, +∞) ou NaN"]:::outputNode
    end

    IN_X --> DEC_ERF
    DEC_ERF -->|Sim| CALC_TAYLOR
    DEC_ERF -->|Não| CALC_LENTZ
    CALC_TAYLOR --> OUT_PHI
    CALC_LENTZ --> OUT_PHI

    IN_P --> DEC_ACKLAM
    DEC_ACKLAM -->|Caudas| CALC_TAIL
    DEC_ACKLAM -->|Região Central| CALC_CENTER
    CALC_TAIL --> CALC_HALLEY
    CALC_CENTER --> CALC_HALLEY
    OUT_PHI -.-> CALC_HALLEY
    CALC_HALLEY --> OUT_INV

    IN_RA --> OUT_CONV
    IN_CF --> CALC_NR
    CALC_NR --> DEC_CONV
    DEC_CONV -->|Sim| OUT_IRR
    DEC_CONV -->|Não| CALC_NR

    classDef inputNode fill:#1e3a8a,stroke:#60a5fa,color:#eff6ff,stroke-width:1.5px
    classDef calcNode fill:#312e81,stroke:#818cf8,color:#eef2ff,stroke-width:1.5px
    classDef decisionNode fill:#78350f,stroke:#f59e0b,color:#fffbeb,stroke-width:1.5px
    classDef riskNode fill:#7f1d1d,stroke:#f87171,color:#fef2f2,stroke-width:1.5px
    classDef outputNode fill:#064e3b,stroke:#34d399,color:#ecfdf5,stroke-width:1.5px

    style SG_GAUSS fill:#312e81,fill-opacity:0.08,stroke:#818cf8,stroke-dasharray: 4 2
    style SG_RATES fill:#1e3a8a,fill-opacity:0.08,stroke:#60a5fa,stroke-dasharray: 4 2
```

### 6.2 Fluxo Visual — Cronograma Financeiro Mensal (`schedule.ts`)

```mermaid
flowchart TD
    subgraph SG_INPUT["Entradas e Validação (1 ≤ N ≤ 180)"]
        direction TB
        S_IN["Parâmetros do Cronograma\nP > 0 | N ∈ [1,180] | C ∈ [0,N−1] | r_a ≥ 0 | L_total"]:::inputNode
        S_RM["Taxa Mensal\nrₘ = (1 + r_a)^(1/12) − 1"]:::calcNode
    end

    subgraph SG_AMORT["Construção do Vetor de Amortizações"]
        direction TB
        S_SYS{"Sistema de\nAmortização?"}:::decisionNode
        S_BULLET["Bullet\nAmortₜ = P · 𝟙(t = N)"]:::calcNode
        S_PER["Periódico (k = 1, 2, 3, 6, 12)\nM = {t > C : (t−C) mod k = 0} ∪ {N} | A_reg = P / |M|"]:::calcNode
        S_IRR["Irregular\nAₜ ≥ 0 | |Σ Aₜ − P| ≤ 10⁻⁶"]:::calcNode
        S_CONS["Conservação de Principal\nAmort_N = P − Σ Amortₜ (t < N) ⇒ Σ Amortₜ = P"]:::outputNode
    end

    subgraph SG_LOOP["Iteração Mensal (t = 1 ... N)"]
        direction TB
        S_BAL["Saldo Inicial\nSaldoIni₁ = P | SaldoIniₜ = SaldoFimₜ₋₁"]:::calcNode
        S_INT["Juros por Competência\nJurosₜ = SaldoIniₜ · rₘ"]:::calcNode
        S_FREQ{"Frequência de\nJuros (Caixa)?"}:::decisionNode
        S_PAY["Pagamento em Caixa\nJurosPagoₜ = JurosAcumₜ ⇒ JurosAcumₜ = 0"]:::calcNode
        S_ACC["Capitalização em Acumulado\nJurosPagoₜ = 0 | JurosAcumₜ += Jurosₜ"]:::calcNode
        S_END["Saldo Final\n0 se t = N | senão max(0, SaldoIniₜ − Amortₜ)"]:::calcNode
        S_AUX["Fees & Limite Livre\nFeeₜ = 𝟙(t=1)·F_up + F_m | Undrawnₜ = max(0, L − SaldoIniₜ)"]:::calcNode
        S_OUT["Saída do Mês\nPagₜ = Amortₜ + JurosPagoₜ | SaldoFim_N = 0"]:::outputNode
    end

    S_IN --> S_RM
    S_IN --> S_SYS
    S_SYS -->|Bullet| S_BULLET
    S_SYS -->|Periódico k=1,2,3,6,12| S_PER
    S_SYS -->|Irregular| S_IRR
    S_BULLET --> S_CONS
    S_PER --> S_CONS
    S_IRR --> S_CONS

    S_RM --> S_INT
    S_CONS --> S_BAL
    S_BAL --> S_INT
    S_INT --> S_FREQ
    S_FREQ -->|t = N ou t mod k_int = 0| S_PAY
    S_FREQ -->|Outros meses| S_ACC
    S_BAL --> S_END
    S_CONS --> S_END
    S_BAL --> S_AUX
    S_PAY --> S_OUT
    S_ACC --> S_OUT
    S_END --> S_OUT
    S_AUX --> S_OUT

    classDef inputNode fill:#1e3a8a,stroke:#60a5fa,color:#eff6ff,stroke-width:1.5px
    classDef calcNode fill:#312e81,stroke:#818cf8,color:#eef2ff,stroke-width:1.5px
    classDef decisionNode fill:#78350f,stroke:#f59e0b,color:#fffbeb,stroke-width:1.5px
    classDef riskNode fill:#7f1d1d,stroke:#f87171,color:#fef2f2,stroke-width:1.5px
    classDef outputNode fill:#064e3b,stroke:#34d399,color:#ecfdf5,stroke-width:1.5px

    style SG_INPUT fill:#1e3a8a,fill-opacity:0.08,stroke:#60a5fa,stroke-dasharray: 4 2
    style SG_AMORT fill:#78350f,fill-opacity:0.08,stroke:#f59e0b,stroke-dasharray: 4 2
    style SG_LOOP fill:#312e81,fill-opacity:0.08,stroke:#818cf8,stroke-dasharray: 4 2
```

### 6.3 Equações Completas Desenvolvidas

#### A. Função Erro $\operatorname{erf}(x)$ e Normal Acumulada $\Phi(x)$

Para $x \in \mathbb{R} \cup \{-\infty, +\infty\}$, definindo $s = \operatorname{sgn}(x) \in \{-1, +1\}$ e $z = |x|$:

$$
\operatorname{erf}(x) =
\begin{cases}
1, & x = +\infty \\
-1, & x = -\infty \\
\text{NaN}, & x = \text{NaN} \\
0, & x = 0 \\
s \cdot \dfrac{2}{\sqrt{\pi}} \displaystyle\sum_{n=0}^{n_{\max}} \dfrac{(-1)^n z^{2n+1}}{n!\,(2n+1)}, & 0 < z \le 3.5 \\[12pt]
s \cdot \left(1 - \dfrac{e^{-z^2}}{\sqrt{\pi}\, f_{\text{Lentz}}(z)}\right), & z > 3.5
\end{cases}
$$

- **Critério de parada (Taylor, $z \le 3.5$):** $n \le 59$ ou $\left|\dfrac{\text{term}_n}{2n+1}\right| < 10^{-17} \cdot |\text{sum}_n|$, com $\text{term}_0 = z$ e $\text{term}_n = -\dfrac{\text{term}_{n-1} z^2}{n}$.
- **Fração contínua de Lentz ($z > 3.5$):** inicializa $f_0 = c_0 = z$, $d_0 = 0$; para $i = 1, \dots, 35$ com $a_i = i/2$:

$$
\tilde{d}_i = z + a_i d_{i-1}, \quad
d_i = \frac{1}{\text{nz}(\tilde{d}_i)}, \quad
c_i = \text{nz}\!\left(z + \frac{a_i}{c_{i-1}}\right), \quad
\Delta_i = c_i d_i, \quad
f_i = f_{i-1}\,\Delta_i
$$

onde $\text{nz}(v) = 10^{-30}$ se $v = 0$ e $v$ caso contrário, interrompendo quando $|\Delta_i - 1| < 10^{-17}$. Erro máximo: $|\varepsilon| < 2 \times 10^{-16}$.

A **Distribuição Normal Padrão Acumulada** é:

$$
\Phi(x) =
\begin{cases}
1, & x = +\infty \\
0, & x = -\infty \\
\text{NaN}, & x = \text{NaN} \\
0.5, & x = 0 \\
\dfrac{1}{2}\left(1 + \operatorname{erf}\!\left(\dfrac{x}{\sqrt{2}}\right)\right), & \text{caso contrário}
\end{cases}
$$

#### B. Quantil Normal Inverso $\Phi^{-1}(p)$ (Acklam + Refinamento de Halley)

Para $p \in [0, 1]$ (lança exceção se $p < 0$ ou $p > 1$), com limiares $p_{\text{low}} = 0.02425$ e $p_{\text{high}} = 1 - p_{\text{low}} = 0.97575$:

$$
x_0(p) =
\begin{cases}
-\infty, & p = 0 \\
+\infty, & p = 1 \\[4pt]
\dfrac{\sum_{k=0}^{5} c_k\, q^{5-k}}{1 + \sum_{k=0}^{3} d_k\, q^{4-k}}, \quad q = \sqrt{-2\ln p}, & 0 < p < p_{\text{low}} \\[12pt]
\dfrac{q \sum_{k=0}^{5} a_k\, r^{5-k}}{1 + \sum_{k=0}^{4} b_k\, r^{5-k}}, \quad q = p - 0.5,\; r = q^2, & p_{\text{low}} \le p \le p_{\text{high}} \\[12pt]
-\dfrac{\sum_{k=0}^{5} c_k\, q^{5-k}}{1 + \sum_{k=0}^{3} d_k\, q^{4-k}}, \quad q = \sqrt{-2\ln(1 - p)}, & p_{\text{high}} < p < 1
\end{cases}
$$

Para $p \in (0, 1)$, aplica-se **1 iteração de Halley** com a $\Phi(\cdot)$ exata (erro máximo $< 10^{-12}$):

$$
e = \Phi(x_0) - p, \qquad
u = e\sqrt{2\pi}\,\exp\!\left(\frac{x_0^2}{2}\right), \qquad
\Phi^{-1}(p) = x_0 - \frac{u}{1 + \frac{1}{2} x_0 u}
$$

#### C. Conversão de Taxas Compostas (`Decimal.js`, 40 dígitos)

$$
r_m = (1 + r_a)^{1/12} - 1, \qquad
r_a = (1 + r_m)^{12} - 1
$$

#### D. Taxa Interna de Retorno (`irr`) e XTIR (`xirr`) via Newton-Raphson

- **`irr(CF, r_0 = 0.01)`** ($|CF| \ge 2$, $K_{\max} = 200$, $\epsilon = 10^{-10}$):

$$
\operatorname{NPV}(r) = \sum_{i=0}^{n-1} \frac{CF_i}{(1+r)^i}, \qquad
\operatorname{NPV}'(r) = -\sum_{i=1}^{n-1} \frac{i \cdot CF_i}{(1+r)^{i+1}}
$$

- **`xirr(CF, D, r_0 = 0.10)`** ($|CF| = |D| \ge 2$, $K_{\max} = 300$, $\epsilon = 10^{-10}$, base 365 dias):

$$
t_i = \frac{D_i - D_0}{365 \times 86\,400\,000\text{ ms}}, \qquad
\operatorname{XNPV}(r) = \sum_{i=0}^{n-1} \frac{CF_i}{(1+r)^{t_i}}, \qquad
\operatorname{XNPV}'(r) = -\sum_{\substack{i=0 \\ t_i \neq 0}}^{n-1} \frac{t_i \cdot CF_i}{(1+r)^{t_i + 1}}
$$

- **Regra de atualização e casos de borda** (idêntica para `irr` e `xirr`, com $f \in \{\operatorname{NPV}, \operatorname{XNPV}\}$):

$$
r_{k+1} =
\begin{cases}
r_k + 0.001, & |f'(r_k)| < 10^{-30} \\
r_k - \dfrac{f(r_k)}{f'(r_k)}, & \text{caso contrário}
\end{cases}
$$

Retorna $r_k$ se $|f(r_k)| < 10^{-10}$; retorna $r_{k+1}$ se $|r_{k+1} - r_k| < 10^{-10}$; retorna $\text{NaN}$ se $r_{k+1} < -1$, se $r_{k+1}$ não for finito ou se exceder $K_{\max}$ iterações.

#### E. Cronograma Financeiro Mensal (`generateSchedule`, $1 \le N \le 180$)

**Validações de domínio:** $P > 0$, $N \in \mathbb{Z} \cap [1, 180]$, $r_a \ge 0$, $C \in \mathbb{Z} \cap [0, N-1]$.

1. **Vetor de amortizações $\text{Amort}_t$ ($t = 1, \dots, N$):**
   - **Bullet:**
     $$\text{Amort}_t = \begin{cases} P, & t = N \\ 0, & 1 \le t < N \end{cases}$$
   - **Sistemas Periódicos** ($k \in \{1, 2, 3, 6, 12\}$ para `Mensal`, `Bimestral`, `Trimestral`, `Semestral`, `Anual`):
     $$\mathcal{M} = \{t \in \{C+1, \dots, N\} \mid (t - C) \bmod k = 0\} \cup \{N\}, \qquad m = |\mathcal{M}|, \qquad A_{\text{reg}} = \frac{P}{m}$$
     $$\text{Amort}_t = \begin{cases} 0, & t \le C \;\lor\; t \notin \mathcal{M} \\ A_{\text{reg}}, & t \in \mathcal{M} \setminus \{N\} \\ P - (m - 1)\,A_{\text{reg}}, & t = N \end{cases}$$
   - **Irregular:** vetor $\{A_t\}_{t=1}^N$ com $A_t \ge 0$ tal que $\left|\sum_{t=1}^N A_t - P\right| \le 10^{-6}$. Se a diferença $\delta = P - \sum_{t=1}^N A_t$ for não nula ($0 < |\delta| \le 10^{-6}$), ajusta-se o último mês $t^* = \max(\{t : A_t > 0\} \cup \{N\})$:
     $$\text{Amort}_{t^*} = A_{t^*} + \left(P - \sum_{j=1}^N A_j\right)$$

2. **Recorrência mensal ($t = 1, \dots, N$, com $\text{SaldoIni}_1 = P$, $\text{JurosAcum}_0 = 0$):**

$$
\text{Ano}_t = \left\lceil \frac{t}{12} \right\rceil, \qquad
\text{isGracePeriod}_t = \mathbb{I}(t \le C), \qquad
\text{Juros}_t = \text{SaldoIni}_t \cdot r_m
$$

$$
\text{JurosAcum}_t^{\text{pre}} = \text{JurosAcum}_{t-1} + \text{Juros}_t
$$

$$
\text{JurosPago}_t =
\begin{cases}
\text{JurosAcum}_t^{\text{pre}}, & (\text{freq} = \text{Bullet} \land t = N) \;\lor\; (\text{freq} \neq \text{Bullet} \land (t \bmod k_{\text{int}} = 0 \lor t = N)) \\
0, & \text{caso contrário}
\end{cases}
$$

$$
\text{JurosAcum}_t =
\begin{cases}
0, & \text{se houve pagamento de juros no mês } t \\
\text{JurosAcum}_t^{\text{pre}}, & \text{caso contrário}
\end{cases}
$$

$$
\text{SaldoFim}_t =
\begin{cases}
0, & (\text{SaldoIni}_t - \text{Amort}_t < 0) \;\lor\; (t = N) \\
\text{SaldoIni}_t - \text{Amort}_t, & \text{caso contrário}
\end{cases},
\qquad \text{SaldoIni}_{t+1} = \text{SaldoFim}_t
$$

$$
\text{Fee}_t = \mathbb{I}(t = 1)\cdot F_{\text{upfront}} + F_{\text{mensal}}, \qquad
\text{Pag}_t = \text{Amort}_t + \text{JurosPago}_t, \qquad
\text{Undrawn}_t = \max\!\left(0,\; L_{\text{total}} - \text{SaldoIni}_t\right)
$$

3. **Invariantes de conservação e totais:**

$$
\sum_{t=1}^{N} \text{Amort}_t = P, \qquad
\text{SaldoFim}_N = 0, \qquad
\overline{\text{Saldo}} = \frac{1}{N}\sum_{t=1}^{N} \text{SaldoIni}_t
$$

### 6.4 Glossário de Variáveis — Bloco 1

| Símbolo LaTeX | Significado | Unidade | Origem |
| :--- | :--- | :--- | :--- |
| $x, z$ | Escore padronizado ($z = \lvert x \rvert$) para $\operatorname{erf}$ e $\Phi$ | Adimensional | Entrada de `erf` / `normCdf` (`math-utils.ts`) |
| $p$ | Probabilidade acumulada em $(0, 1)$ | Decimal $[0, 1]$ | Entrada de `normInv` (`math-utils.ts`) |
| $\Phi(x), \Phi^{-1}(p)$ | CDF normal padrão e seu quantil inverso | Decimal / $\mathbb{R}$ | `normCdf`, `normInv` (`math-utils.ts`) |
| $r_a, r_m$ | Taxa anual e taxa mensal equivalente composta | Decimal a.a. / a.m. | `annualToMonthly`, `monthlyToAnnual` (`math-utils.ts`) |
| $CF_i, D_i, t_i$ | Fluxo de caixa, data calendário e fração de ano (base 365) | Moeda / Data / Anos | `irr`, `xirr` (`math-utils.ts`) |
| $P$ | Valor principal contratado da operação | Moeda | `ScheduleInput.principal` (`schedule.ts`) |
| $N$ | Prazo total da operação ($1 \le N \le 180$) | Meses | `ScheduleInput.termMonths` (`schedule.ts`) |
| $C$ | Meses de carência de principal ($0 \le C < N$) | Meses | `ScheduleInput.graceMonths` (`schedule.ts`) |
| $k, k_{\text{int}}$ | Periodicidade de amortização e de pagamento de juros ($1,2,3,6,12$) | Meses | `PERIOD_MAP`, `INTEREST_PERIOD_MAP` (`schedule.ts`) |
| $\text{SaldoIni}_t, \text{SaldoFim}_t$ | Saldo devedor no início e no fim do mês $t$ | Moeda | `ScheduleMonth` (`schedule.ts`) |
| $\text{Amort}_t$ | Amortização de principal no mês $t$ | Moeda | `buildAmortizationVector` (`schedule.ts`) |
| $\text{Juros}_t, \text{JurosPago}_t$ | Juros por competência (DRE) vs. juros efetivamente pagos (caixa) | Moeda | `generateSchedule` (`schedule.ts`) |
| $F_{\text{upfront}}, F_{\text{mensal}}, \text{Fee}_t$ | Tarifa upfront (mês 1), tarifa recorrente e fee apropriado no mês $t$ | Moeda | `ScheduleInput` / `ScheduleMonth` (`schedule.ts`) |
| $L_{\text{total}}, \text{Undrawn}_t$ | Limite total contratado (padrão $P$) e parcela não utilizada no mês $t$ | Moeda | `ScheduleInput.totalLimit` / `ScheduleMonth.undrawnLimit` |

### 6.5 Intuição Financeira e Regulatória — Bloco 1

A precisão de máquina em $\Phi(x)$ e $\Phi^{-1}(p)$ ($< 10^{-12}$) elimina desvios acumulados na curva de capital Basileia IRB ($\Phi^{-1}(0.999)$ e $\Phi^{-1}(PD)$), onde pequenas imprecisões nas caudas distorcem diretamente o RWA. No cronograma mensal, a separação entre juros de competência ($\text{Juros}_t$) e juros de caixa ($\text{JurosPago}_t$) permite apurar a DRE gerencial mensal sem distorcer o fluxo de caixa real, enquanto a aritmética `Decimal.js` de 40 dígitos garante conservação exata do principal ($\sum \text{Amort}_t = P$ e $\text{SaldoFim}_N = 0$) mesmo em prazos de até 15 anos (180 meses).

---

## 7. Bloco 2 — EAD e Mitigação de Garantias (`risk-and-capital.ts`)

> **Fonte da Verdade:** Extraído diretamente de `src/engine/risk-and-capital.ts` e `src/data/oracle-tables.json`.

### 7.1 Fluxo Visual — EAD (Crédito & SA-CCR) e Mitigação de Garantias

```mermaid
flowchart TD
    subgraph SG_EAD_CRED["EAD Crédito (calculateCreditEAD)"]
        direction TB
        C_IN["Entradas de Crédito\nSaldoIniₜ, CCF, Undrawnₜ, CCF_undrawn"]:::inputNode
        C_DEC{"Large Corporate\nRevolving?"}:::decisionNode
        C_ZERO["Regra Large Corp\nCCF_undrawn(ef) = 0"]:::riskNode
        C_KEEP["Regra Padrão\nCCF_undrawn(ef) = CCF_undrawn"]:::calcNode
        C_OUT["EAD Crédito\nEAD_Cred,t = SaldoIniₜ·CCF + Undrawnₜ·CCF_undrawn(ef)"]:::outputNode
    end

    subgraph SG_EAD_DERIV["EAD Derivativos SA-CCR (calculateDerivativeEAD)"]
        direction TB
        D_IN["Entradas SA-CCR\nNotionalₜ, Classe, t, N, τₜ = (N−t)/12"]:::inputNode
        D_RC_DEC{"Modo Replacement\nCost (RC)?"}:::decisionNode
        D_RC_EXP["Explícito\nRCₜ = max(0, replacementCost)"]:::calcNode
        D_RC_REC["REC (padrão)\nRCₜ = 0,355 · Notionalₜ"]:::calcNode
        D_RC_FULL["FULL\nRCₜ = 1,00 · Notionalₜ"]:::calcNode
        D_RC_ZERO["ZERO\nRCₜ = 0"]:::calcNode
        D_DUR_DEC{"Classe = Juros?"}:::decisionNode
        D_DUR_IR["Duration Juros\nDurₜ = min(5, (1 − e^(−0,05·τₜ)) / 0,05)"]:::calcNode
        D_DUR_ONE["Demais Classes\nDurₜ = 1,0"]:::calcNode
        D_ADDON["Add-On SA-CCR\nAddOnₜ = SF · Durₜ · √min(1, τₜ) · Notionalₜ"]:::calcNode
        D_OUT["EAD Derivativo\nEAD_Deriv,t = 1,4 · (RCₜ + AddOnₜ)"]:::outputNode
    end

    subgraph SG_FIN["Mitigação de Garantia Financeira (até 3 slots)"]
        direction TB
        F_IN["Garantias (k ≤ 3)\nVⱼ, H_base,j, moedaⱼ, moeda_op, LGD_base"]:::inputNode
        F_FX{"moedaⱼ ≠ moeda_op?"}:::decisionNode
        F_PEN["Descasamento FX (+11,31%)\nH_tot,j = clamp[0,1](H_base,j + 0,1131)"]:::riskNode
        F_NOP["Mesma Moeda\nH_tot,j = clamp[0,1](H_base,j)"]:::calcNode
        F_SUM["Colateral Efetivo\nG_tot = Σ Vⱼ·(1 − H_tot,j) | c_fin = clamp[0,1](G_tot / EAD)"]:::calcNode
        F_OUT["LGD Mitigada\nLGD_mit = LGD_base · (1 − c_fin) ≥ 0"]:::outputNode
    end

    subgraph SG_PERS["Garantia Pessoal — Aval / Fiança (Substitution Approach)"]
        direction TB
        P_IN["Parâmetros Pessoais\nEAD, V_gar, PD_tom, LGD_tom, PD_gar, LGD_gar"]:::inputNode
        P_DEC{"V_gar > 0, EAD > 0\ne PD_gar < PD_tom?"}:::decisionNode
        P_NO["Sem Substituição\nTranche único uncovered: PD_tom, LGD_tom"]:::riskNode
        P_SPLIT["Decomposição de EAD\nEAD_cov = min(EAD, V_gar) | EAD_uncov = EAD − EAD_cov"]:::calcNode
        P_OUT["Tranches Finais\ncovered (PD_gar, LGD_gar) + uncovered (PD_tom, LGD_tom)"]:::outputNode
    end

    C_IN --> C_DEC
    C_DEC -->|Sim| C_ZERO
    C_DEC -->|Não| C_KEEP
    C_ZERO --> C_OUT
    C_KEEP --> C_OUT

    D_IN --> D_RC_DEC
    D_RC_DEC -->|Explícito| D_RC_EXP
    D_RC_DEC -->|REC padrão| D_RC_REC
    D_RC_DEC -->|FULL| D_RC_FULL
    D_RC_DEC -->|ZERO| D_RC_ZERO
    D_IN --> D_DUR_DEC
    D_DUR_DEC -->|Sim| D_DUR_IR
    D_DUR_DEC -->|Não| D_DUR_ONE
    D_DUR_IR --> D_ADDON
    D_DUR_ONE --> D_ADDON
    D_RC_EXP --> D_OUT
    D_RC_REC --> D_OUT
    D_RC_FULL --> D_OUT
    D_RC_ZERO --> D_OUT
    D_ADDON --> D_OUT

    C_OUT --> F_IN
    D_OUT --> F_IN
    F_IN --> F_FX
    F_FX -->|Sim +11,31%| F_PEN
    F_FX -->|Não| F_NOP
    F_PEN --> F_SUM
    F_NOP --> F_SUM
    F_SUM --> F_OUT

    F_OUT --> P_IN
    P_IN --> P_DEC
    P_DEC -->|Não| P_NO
    P_DEC -->|Sim| P_SPLIT
    P_SPLIT --> P_OUT

    classDef inputNode fill:#1e3a8a,stroke:#60a5fa,color:#eff6ff,stroke-width:1.5px
    classDef calcNode fill:#312e81,stroke:#818cf8,color:#eef2ff,stroke-width:1.5px
    classDef decisionNode fill:#78350f,stroke:#f59e0b,color:#fffbeb,stroke-width:1.5px
    classDef riskNode fill:#7f1d1d,stroke:#f87171,color:#fef2f2,stroke-width:1.5px
    classDef outputNode fill:#064e3b,stroke:#34d399,color:#ecfdf5,stroke-width:1.5px

    style SG_EAD_CRED fill:#1e3a8a,fill-opacity:0.08,stroke:#60a5fa,stroke-dasharray: 4 2
    style SG_EAD_DERIV fill:#312e81,fill-opacity:0.08,stroke:#818cf8,stroke-dasharray: 4 2
    style SG_FIN fill:#78350f,fill-opacity:0.08,stroke:#f59e0b,stroke-dasharray: 4 2
    style SG_PERS fill:#7f1d1d,fill-opacity:0.08,stroke:#f87171,stroke-dasharray: 4 2
```

### 7.2 Equações Completas Desenvolvidas

#### A. EAD de Crédito (`calculateCreditEAD`)

Com validações $\text{SaldoIni}_t \ge 0$, $\text{CCF} \in [0, 1]$ (padrão $1.0$), $\text{Undrawn}_t \ge 0$ (padrão $0$) e $\text{CCF}_{\text{undrawn}} \in [0, 1]$ (padrão $0$):

$$
\text{CCF}_{\text{undrawn}}^{\text{eff}} =
\begin{cases}
0, & \text{se } \text{isLargeCorporateRevolving} = \text{true} \\
\text{CCF}_{\text{undrawn}}, & \text{caso contrário}
\end{cases}
$$

$$
\text{EAD}_{\text{Cred},t} = \text{SaldoIni}_t \cdot \text{CCF} + \text{Undrawn}_t \cdot \text{CCF}_{\text{undrawn}}^{\text{eff}}
$$

#### B. EAD de Derivativos — SA-CCR Simplificado (`calculateDerivativeEAD`)

Com $\text{Notional}_t \ge 0$, $N \ge 1$, $t \in \mathbb{Z} \cap [1, N]$, prazo remanescente em anos $\tau_t = \dfrac{N - t}{12}$ e multiplicador regulatório $\alpha = 1.4$:

1. **Replacement Cost ($RC_t$):** o valor explícito `replacementCost` tem precedência sobre `derivativeType` (padrão `'REC'`):

$$
RC_t =
\begin{cases}
\max(0,\; \text{replacementCost}), & \text{se } \text{replacementCost} \neq \text{undefined} \\
0.355 \cdot \text{Notional}_t, & \text{se } \text{derivativeType} = \texttt{REC} \text{ (padrão)} \\
1.00 \cdot \text{Notional}_t, & \text{se } \text{derivativeType} = \texttt{FULL} \\
0, & \text{se } \text{derivativeType} = \texttt{ZERO}
\end{cases}
$$

2. **Duration Supervisória (`saccrDuration`) e Horizonte Supervisório (`saccrHorizon`):**

$$
\text{Duration}_t =
\begin{cases}
0, & \text{classe} = \text{Juros} \land \tau_t \le 0 \\[4pt]
\min\!\left(5,\; \dfrac{1 - e^{-0.05\,\tau_t}}{0.05}\right), & \text{classe} = \text{Juros} \land \tau_t > 0 \\[8pt]
1.0, & \text{classe} \in \{\text{Câmbio},\, \text{Ações},\, \text{Commodities},\, \text{Outros}\}
\end{cases}
$$

$$
\text{Horizon}_t =
\begin{cases}
0, & \tau_t \le 0 \\
\sqrt{\min(1,\; \tau_t)}, & \tau_t > 0
\end{cases}
$$

3. **Fator Supervisório ($SF$) por Classe de Ativo (`oracle-tables.json` $\to$ `saccr_factors`):**

| Classe de Ativo (`DerivativeAssetClass`) | Referência Oracle (`name_en`) | Fator Supervisório ($SF$) | Duration Aplicada |
| :--- | :--- | :---: | :--- |
| `Juros` | Rates | $0.005$ ($0.5\%$) | Exponencial com teto $5$ |
| `Câmbio` | FX | $0.040$ ($4.0\%$) | $1.0$ |
| `Ações` | Equity single | $0.320$ ($32.0\%$) | $1.0$ |
| `Commodities` | Agricultural/Oil&Gas | $0.180$ ($18.0\%$) | $1.0$ |
| `Outros` | Equity index | $0.200$ ($20.0\%$) | $1.0$ |

4. **Add-On e EAD Final SA-CCR:**

$$
\text{AddOn}_t = SF \cdot \text{Duration}_t \cdot \text{Horizon}_t \cdot \text{Notional}_t
$$

$$
\text{EAD}_{\text{Deriv},t} = 1.4 \cdot \left(RC_t + \text{AddOn}_t\right)
$$

#### C. Mitigação por Garantia Financeira (`calculateFinancialGuaranteeMitigation`, até 3 slots)

O motor principal (`calculator.ts`) limita a operação a no máximo `MAX_FINANCIAL_GUARANTEES = 3` garantias financeiras ($k \le 3$). Para cada garantia $j \in \{1, \dots, k\}$ com valor nominal $V_j \ge 0$ e moeda $\text{moeda}_j$:

$$
H_{\text{base},j} =
\begin{cases}
\text{baseHaircutOverride}_j, & \text{se informado} \\
\text{lookupOracle}(\text{nome}_j), & \text{caso contrário}
\end{cases}
$$

$$
H_{\text{fx},j} = \mathbb{I}\!\left(\text{norm}(\text{moeda}_j) \neq \text{norm}(\text{moeda}_{\text{op}})\right) \cdot 0.1131
$$

$$
H_{\text{total},j} = \min\!\Big(1,\; \max\!\big(0,\; H_{\text{base},j} + H_{\text{fx},j}\big)\Big)
$$

$$
G_{\text{efetiva},j} = V_j \cdot \left(1 - H_{\text{total},j}\right), \qquad
G_{\text{total}} = \sum_{j=1}^{k} G_{\text{efetiva},j}
$$

Com tratamento explícito do caso de borda $\text{EAD} = 0$, cobertura limitada a $[0, 1]$ e piso de LGD em $0$:

$$
c_{\text{fin}} =
\begin{cases}
0, & \text{EAD} = 0 \\[4pt]
\min\!\left(1,\; \max\!\left(0,\; \dfrac{G_{\text{total}}}{\text{EAD}}\right)\right), & \text{EAD} > 0
\end{cases}
$$

$$
\text{LGD}_{\text{mitigada}} = \text{LGD}_{\text{base}} \cdot \left(1 - c_{\text{fin}}\right) \in [0,\; \text{LGD}_{\text{base}}]
$$

**Tabela de Haircuts Base do Oracle (`oracle-tables.json` $\to$ `financial_guarantees`):**

| Garantia Financeira (Oracle) | Mitigação ($1 - H_{\text{base}}$) | Haircut Base ($H_{\text{base}}$) |
| :--- | :---: | :---: |
| `CAPITALIZACAO`, `CDB / POUPANCA`, `CDI`, `COMPROMISSADA`, `DEPOSITO EXTERIOR / TIME DEPOSIT / NOTA OFFSHORE`, `LCA`, `LCI`, `LETRA FINANCEIRA / LETRA HIPOTECARIA` | $100.00\%$ | $0.00\%$ |
| `TITULOS PUBLICOS` | $94.35\%$ | $5.65\%$ |
| `ACOES LISTADAS EM BOLSA`, `FUNDOS DE RENDA FIXA / EUROBONDS / LETRAS DE CAMBIO` | $78.79\%$ | $21.21\%$ |
| `CERTIFICADO DE RECEBIVEIS IMOBILIARIOS (CRI)` | $66.08\%$ | $33.92\%$ |
| `FUNDOS CUSTODIADOS EM BANCOS TERCEIROS` | $64.65\%$ | $35.35\%$ |

#### D. Mitigação por Garantia Pessoal — Aval / Fiança (`applyPersonalGuaranteeSubstitution`)

Com $\text{EAD} \ge 0$, $\text{PD}_{\text{tom}} \in (0, 1]$, $\text{LGD}_{\text{tom}} \in [0, 1]$ e $\text{LGD}_{\text{gar}} = \text{guarantorLgd} \text{ ?? } \text{LGD}_{\text{tom}}$:

1. **Regra de ativação (abordagem de substituição):**

$$
\text{substitutionApplied} \iff
(\text{personalGuarantee definida}) \;\land\; (V_{\text{gar}} > 0) \;\land\; (\text{EAD} > 0) \;\land\; (\text{PD}_{\text{gar}} < \text{PD}_{\text{tom}})
$$

2. **Caso não aplicada ($\text{substitutionApplied} = \text{false}$):**

$$
w_{\text{cov}} = 0, \qquad
\text{PD}_{\text{eff}} = \text{PD}_{\text{tom}}, \qquad
\text{LGD}_{\text{eff}} = \text{LGD}_{\text{tom}}, \qquad
\mathcal{T} = \big\{(\texttt{uncovered},\; \text{EAD},\; 1,\; \text{PD}_{\text{tom}},\; \text{LGD}_{\text{tom}})\big\}
$$

3. **Caso aplicada ($\text{substitutionApplied} = \text{true}$):**

$$
\text{EAD}_{\text{cov}} = \min(\text{EAD},\; V_{\text{gar}}), \qquad
\text{EAD}_{\text{uncov}} = \text{EAD} - \text{EAD}_{\text{cov}}
$$

$$
w_{\text{cov}} = \frac{\text{EAD}_{\text{cov}}}{\text{EAD}} \in (0, 1], \qquad
w_{\text{uncov}} = 1 - w_{\text{cov}} \in [0, 1)
$$

$$
\text{PD}_{\text{eff}} = w_{\text{cov}}\cdot \text{PD}_{\text{gar}} + w_{\text{uncov}}\cdot \text{PD}_{\text{tom}}, \qquad
\text{LGD}_{\text{eff}} = w_{\text{cov}}\cdot \text{LGD}_{\text{gar}} + w_{\text{uncov}}\cdot \text{LGD}_{\text{tom}}
$$

$$
\mathcal{T} =
\begin{cases}
\big\{(\texttt{covered},\; \text{EAD}_{\text{cov}},\; w_{\text{cov}},\; \text{PD}_{\text{gar}},\; \text{LGD}_{\text{gar}})\big\}, & \text{EAD}_{\text{uncov}} = 0 \\[6pt]
\big\{(\texttt{covered},\; \text{EAD}_{\text{cov}},\; w_{\text{cov}},\; \text{PD}_{\text{gar}},\; \text{LGD}_{\text{gar}}),\; (\texttt{uncovered},\; \text{EAD}_{\text{uncov}},\; w_{\text{uncov}},\; \text{PD}_{\text{tom}},\; \text{LGD}_{\text{tom}})\big\}, & \text{EAD}_{\text{uncov}} > 0
\end{cases}
$$

### 7.3 Glossário de Variáveis — Bloco 2

| Símbolo LaTeX | Significado | Unidade | Origem |
| :--- | :--- | :--- | :--- |
| $\text{EAD}_{\text{Cred},t}$ | Exposição no default de operação de crédito no mês $t$ | Moeda | `calculateCreditEAD` (`risk-and-capital.ts`) |
| $\text{CCF}, \text{CCF}_{\text{undrawn}}$ | Fatores de conversão de crédito (saldo utilizado e limite livre) | Decimal $[0, 1]$ | `CreditEADInput` (`risk-and-capital.ts`) |
| $\text{Notional}_t, \tau_t$ | Valor nocional do derivativo e prazo remanescente $(N-t)/12$ | Moeda / Anos | `DerivativeEADInput` (`risk-and-capital.ts`) |
| $RC_t, \alpha$ | Replacement Cost (custo de reposição) e multiplicador SA-CCR ($1.4$) | Moeda / Adim. | `SACCR_ALPHA`, `REC_RC_FACTOR = 0.355` |
| $SF, \text{Duration}_t, \text{Horizon}_t$ | Fator supervisório, duration e horizonte SA-CCR | Decimal / Anos | `oracle-tables.json` (`saccr_factors`), `math-utils.ts` |
| $\text{AddOn}_t, \text{EAD}_{\text{Deriv},t}$ | Parcela de exposição potencial futura (PFE) e EAD final SA-CCR | Moeda | `calculateDerivativeEAD` (`risk-and-capital.ts`) |
| $V_j, H_{\text{base},j}, H_{\text{fx},j}$ | Valor nominal, haircut base e penalidade cambial ($+11.31\%$) da garantia $j$ | Moeda / Decimal | `FinancialGuaranteeInput`, `oracle-tables.json` |
| $G_{\text{efetiva},j}, G_{\text{total}}$ | Valor efetivo após haircuts da garantia $j$ e soma total (até 3 slots) | Moeda | `calculateFinancialGuaranteeMitigation` |
| $c_{\text{fin}}, \text{LGD}_{\text{mitigada}}$ | Razão de cobertura financeira em $[0, 1]$ e LGD após colateral | Decimal $[0, 1]$ | `FinancialMitigationResult` (`risk-and-capital.ts`) |
| $V_{\text{gar}}, \text{PD}_{\text{gar}}, \text{LGD}_{\text{gar}}$ | Valor garantido, PD e LGD do avalista/fiador | Moeda / Decimal | `PersonalGuaranteeInput` (`risk-and-capital.ts`) |
| $\text{EAD}_{\text{cov}}, \text{EAD}_{\text{uncov}}$ | Parcelas coberta e descoberta de EAD na substituição pessoal | Moeda | `RiskTranche` (`risk-and-capital.ts`) |
| $w_{\text{cov}}, w_{\text{uncov}}$ | Pesos proporcionais das tranches `covered` e `uncovered` | Decimal $[0, 1]$ | `applyPersonalGuaranteeSubstitution` |

### 7.4 Intuição Financeira e Regulatória — Bloco 2

O cálculo de EAD separa a exposição contratual de crédito (zerando o CCF de limite não utilizado em linhas *Large Corporate Revolving* conforme prática do Oracle) da exposição de contraparte em derivativos via SA-CCR ($\alpha = 1.4$ sobre custo de reposição mais exposição potencial futura). Na mitigação, garantias financeiras abatem diretamente a LGD (com penalidade de $+11.31\%$ para risco cambial e piso regulatório em zero), enquanto garantias pessoais aplicam a abordagem de substituição de Basileia apenas quando o avalista melhora a qualidade de crédito ($\text{PD}_{\text{gar}} < \text{PD}_{\text{tom}}$), preservando tranches separadas para que a função côncava de RWA IRB seja avaliada sem viés de média simples.

---

## 8. Bloco 3 — RWA Regulatório (IRB, STD, Leasing) e RWA Operacional (`rwa.ts`)

> **Fonte da Verdade:** Extraído diretamente de `src/engine/rwa.ts`, `src/engine/calculator.ts` e `src/data/oracle-tables.json`.

### 8.1 Fluxograma Matemático e Árvore de Decisão

```mermaid
flowchart TD
    subgraph SG_DEC["1. Resolução da Abordagem de RWA (calculator.ts — resolveRwaApproach)"]
        IN_OP["Operação\nSegmento, Produto, Override, Leasing"]:::inputNode
        D_OVR{"rwaApproachOverride\ninformado?"}:::decisionNode
        D_LEA{"Objeto leasing\npresente?"}:::decisionNode
        D_STD{"Produto STD-only?\nCorp: Stand By, Ciclo Est.\nSCIB: Stand By, PF, Banco"}:::decisionNode
        D_SEG{"default_model do segmento\nIRB: Corp, SCIB | STD: demais"}:::decisionNode
    end

    subgraph SG_IRB["2. Motor IRB Basileia (rwa.ts — calculateIrbRwa)"]
        C_R["Correlação IRB\nR(PD) = R_base(PD) − ΔR_porte(Turnover_EUR)"]:::calcNode
        C_B["Fator de Maturidade b\nb(PD) = [0,11852 − 0,05478 · ln(PD)]²"]:::calcNode
        C_M["Maturidade Efetiva\nMₜ = min(5, max(1, (N − t + 1) / 12))"]:::calcNode
        C_K["Requerimento de Capital Kₜ\nmax(0, [LGD·Φ((Φ⁻¹(PD)+√R·Φ⁻¹(0,999))/√(1−R)) − PD·LGD] · adj(Mₜ,b))"]:::riskNode
        C_SME["Fator Pymes / SME\nF_SME ∈ {0,7619 ; 0,85 ; 1,0}"]:::decisionNode
        C_RWA_IRB["RWA IRB por Tranche\nRWA_IRB = Kₜ · 12,5 · EADₜ · F_SME · F_esc · F_seg"]:::riskNode
    end

    subgraph SG_ALT["3. Abordagens STD e Leasing (rwa.ts)"]
        C_RWA_STD["RWA Padronizado (STD)\nRWA_STD = EADₜ · RW · F_SME"]:::riskNode
        C_EAD_L["EAD Leasing (Valor Presente)\nEAD_Leas = Σ Cⱼ / (1+rₘ)ʲ + VRG / (1+rₘ)^p_VRG"]:::calcNode
        D_LSUB{"Sub-abordagem Leasing:\ndefault_model == STD?"}:::decisionNode
    end

    subgraph SG_TR["4. Consolidação de Tranches e RWA Operacional"]
        C_SUM_TR["Soma dos Tranches\nRWA_Cred,t = Σ RWA_Cred,t^(k)"]:::calcNode
        D_DERIV{"Derivativo Puro?\nisPureDerivative == true"}:::decisionNode
        C_OP_ZERO["Derivativo Puro\nRWA_Op,t = 0"]:::outputNode
        C_OP_CALC["Crédito Padrão\nRWA_Op,t = (SaldoIniₜ · 0,15 · 0,035 · 12,5) / 3"]:::riskNode
        OUT_RWA["RWA Total Mensal\nRWA_Total,t = RWA_Cred,t + RWA_Op,t"]:::outputNode
    end

    IN_OP --> D_OVR
    D_OVR -->|Sim| D_SEG
    D_OVR -->|Não| D_LEA
    D_LEA -->|Sim — LEASING| C_EAD_L
    D_LEA -->|Não| D_STD
    D_STD -->|Sim — STD| C_RWA_STD
    D_STD -->|Não| D_SEG
    D_SEG -->|IRB| C_R
    D_SEG -->|STD| C_RWA_STD

    C_EAD_L --> D_LSUB
    D_LSUB -->|IRB| C_R
    D_LSUB -->|STD| C_RWA_STD

    C_R --> C_K
    C_B --> C_K
    C_M --> C_K
    C_K --> C_RWA_IRB
    C_SME --> C_RWA_IRB
    C_SME --> C_RWA_STD

    C_RWA_IRB --> C_SUM_TR
    C_RWA_STD --> C_SUM_TR

    IN_OP --> D_DERIV
    D_DERIV -->|Sim| C_OP_ZERO
    D_DERIV -->|Não| C_OP_CALC

    C_SUM_TR --> OUT_RWA
    C_OP_ZERO --> OUT_RWA
    C_OP_CALC --> OUT_RWA

    classDef inputNode fill:#1e3a8a,stroke:#60a5fa,color:#eff6ff,stroke-width:1.5px
    classDef calcNode fill:#312e81,stroke:#818cf8,color:#eef2ff,stroke-width:1.5px
    classDef decisionNode fill:#78350f,stroke:#f59e0b,color:#fffbeb,stroke-width:1.5px
    classDef riskNode fill:#7f1d1d,stroke:#f87171,color:#fef2f2,stroke-width:1.5px
    classDef outputNode fill:#064e3b,stroke:#34d399,color:#ecfdf5,stroke-width:1.5px

    style SG_DEC fill:#78350f,fill-opacity:0.08,stroke:#f59e0b,stroke-dasharray: 4 2
    style SG_IRB fill:#7f1d1d,fill-opacity:0.08,stroke:#f87171,stroke-dasharray: 4 2
    style SG_ALT fill:#312e81,fill-opacity:0.08,stroke:#818cf8,stroke-dasharray: 4 2
    style SG_TR fill:#064e3b,fill-opacity:0.08,stroke:#34d399,stroke-dasharray: 4 2
```

### 8.2 Equações Completas e Regras por Partes

#### A. Precedência de Escolha da Abordagem (`resolveRwaApproach`)

$$\text{Approach} = \begin{cases} \text{rwaApproachOverride}, & \text{se informado} \\ \text{LEASING}, & \text{se } \text{leasing} \neq \emptyset \\ \text{STD}, & \text{se } \text{Segmento} = \text{Corporate} \;\land\; \text{Produto} \in \mathcal{P}_{\text{STD}}^{\text{Corp}} \\ \text{STD}, & \text{se } \text{Segmento} = \text{SCIB} \;\land\; \text{Produto} \in \mathcal{P}_{\text{STD}}^{\text{SCIB}} \\ \text{IRB}, & \text{se } \text{default\_model}(\text{Segmento}) = \text{IRB} \\ \text{STD}, & \text{caso contrário} \end{cases}$$

Onde os conjuntos de produtos *STD-only* definidos em `calculator.ts` são:
- $\mathcal{P}_{\text{STD}}^{\text{Corp}} = \{\text{STAND BY},\; \text{CICLO ESTENDIDO (NEGÓCIOS IMOBILIÁRIO)}\}$
- $\mathcal{P}_{\text{STD}}^{\text{SCIB}} = \{\text{STAND BY},\; \text{PROJECT FINANCE},\; \text{PROJECT FINANCE INFRAESTRUTURA},\; \text{BANCO}\}$
- `default_model` por segmento (conforme Seção 4.2): `IRB` para `Corporate` e `SCIB`; `STD` para `GIU`, `Universidades`, `E3` e `Private`.

#### B. Correlação de Ativos IRB com Ajuste de Porte (`calculateIrbCorrelation`)

Para $PD \in (0, 1)$, a correlação base de Basileia varia monotonicamente em $[0{,}12,\; 0{,}24]$:

$$R_{\text{base}}(PD) = 0{,}12 \cdot \left(\frac{1 - e^{-50 \cdot PD}}{1 - e^{-50}}\right) + 0{,}24 \cdot \left(1 - \frac{1 - e^{-50 \cdot PD}}{1 - e^{-50}}\right)$$

Com redução opcional de porte para faturamento anual em milhões de euros $S = \text{turnoverEur} \ge 0$:

$$R(PD, S) = \begin{cases} R_{\text{base}}(PD), & \text{se } S \text{ omitido ou } S > 50 \\ R_{\text{base}}(PD) - 0{,}04 \cdot \left(1 - \dfrac{\min(50,\; \max(5, S)) - 5}{45}\right), & \text{se } 0 \le S \le 50 \end{cases}$$

#### C. Fator de Ajuste de Maturidade $b(PD)$ e Maturidade Efetiva $M_t$

$$b(PD) = \left[0{,}11852 - 0{,}05478 \cdot \ln(PD)\right]^2$$

Sendo $t \in \{1, \dots, N\}$ o mês corrente e $r_{\text{meses}} = \max(0, N - t + 1)$ os meses remanescentes:

$$M_t = \begin{cases} M_{\text{override}}, & \text{se } \text{effectiveMaturityOverride} \text{ informado} \\ \min\!\left(5,\; \max\!\left(1,\; \dfrac{N - t + 1}{12}\right)\right), & \text{padrão Corporate/Basileia } (\text{useScibMaturityRule} = \text{false}) \\ M_t^{\text{SCIB}}, & \text{se } \text{useScibMaturityRule} = \text{true} \end{cases}$$

Onde a regra SCIB opcional (documentada no Oracle) é:

$$M_t^{\text{SCIB, raw}} = \begin{cases} \dfrac{\max(0, N - t + 1)}{12}, & \text{se } \max(0, N - t + 1) \le 12 \\ 2{,}5, & \text{se } \max(0, N - t + 1) > 12 \end{cases}$$

$$M_t^{\text{SCIB}} = \begin{cases} \min\!\left(5,\; \max\!\left(1,\; M_t^{\text{SCIB, raw}}\right)\right), & \text{se } \text{enforceRegulatoryBounds} = \text{true} \\ M_t^{\text{SCIB, raw}}, & \text{caso contrário} \end{cases}$$

#### D. Requerimento de Capital Regulatório $K_t$ e RWA IRB (`calculateIrbRwa`)

Caso de borda imediato: se $EAD_t = 0$ ou $LGD = 0$, então $K_t = 0$ e $RWA_{IRB,t} = 0$. Caso contrário:

$$z_{\text{cond}} = \frac{\Phi^{-1}(PD) + \sqrt{R} \cdot \Phi^{-1}(0{,}999)}{\sqrt{1 - R}}$$

$$K_t = \max\!\left(0,\;\; \left[LGD \cdot \Phi(z_{\text{cond}}) - PD \cdot LGD\right] \cdot \frac{1 + (M_t - 2{,}5) \cdot b(PD)}{1 - 1{,}5 \cdot b(PD)}\right)$$

$$RWA_{IRB,t} = K_t \cdot 12{,}5 \cdot EAD_t \cdot F_{\text{SME}} \cdot F_{\text{esc}} \cdot F_{\text{seg}}$$

Onde:
- **Fator Pymes / SME ($F_{\text{SME}}$)** (`calculateSmeFactor`): seja $E_{\text{BRL}} = \text{turnoverBrl} \text{ ou } P$ (principal) e $\text{applySme} = (\text{turnoverBrl} \neq \emptyset \;\land\; \text{Segmento} \neq \text{SCIB})$ por padrão em `calculator.ts`:

$$F_{\text{SME}} = \begin{cases} 1{,}0, & \text{se } \neg\text{applySme} \;\lor\; \text{isLargeCorporate} \\ 0{,}7619, & \text{se } E_{\text{BRL}} \le 2.500.000 \\ 0{,}85, & \text{se } E_{\text{BRL}} > 2.500.000 \end{cases}$$

- **Fator Escalar ($F_{\text{esc}}$):** padrão $1{,}0$ (pós-2025 / Basileia III final; constante histórica pré-2025 `PRE_2025_SCALING_FACTOR = 1.06`).
- **Multiplicador de Segmento ($F_{\text{seg}}$):**

$$F_{\text{seg}} = \begin{cases} \text{segmentMultiplierOverride}, & \text{se informado} \\ 1{,}10, & \text{se } \text{Segmento} = \text{SCIB} \\ 1{,}00, & \text{demais segmentos (Corporate, GIU, Univ, E3, Private)} \end{cases}$$

#### E. Soma por Tranches de Garantia Pessoal (Aval / Fiança)

Quando há substituição por garantia pessoal em `calculator.ts`, a exposição é particionada em tranches $k \in \{\text{covered}, \text{uncovered}\}$ com pesos $w_k = EAD_t^{(k)} / EAD_t$ ($\sum_k w_k = 1$), cada qual avaliada com sua própria dupla $(PD^{(k)}, LGD^{(k)})$:

$$RWA_{\text{Cred},t} = \sum_{k} RWA_{\text{Cred},t}^{(k)}, \qquad \bar{R}_t = \sum_{k} w_k R_t^{(k)}, \qquad \bar{b}_t = \sum_{k} w_k b_t^{(k)}, \qquad \bar{K}_t = \sum_{k} w_k K_t^{(k)}$$

> **Regra de unicidade:** o $RWA_{\text{Op},t}$ é apurado **uma única vez** sobre o $SaldoIni_t$ total da operação (`trIdx === 0`), nunca duplicado entre tranches.

#### F. RWA Padrão (STD) e RWA de Leasing

- **Abordagem STD (`calculateStdRwa`):**

$$RWA_{\text{STD},t} = EAD_t \cdot RW \cdot F_{\text{SME}} \qquad (\text{padrão } RW = 1{,}0 = 100\%)$$

- **Leasing (`calculateLeasingEAD` e `calculateLeasingRwa`):** para $m$ contraprestações remanescentes $\{C_1, \dots, C_m\}$ a partir do mês $t$, taxa de desconto mensal $r_m \ge 0$, Valor Residual Garantido $VRG \ge 0$ e período do VRG $p_{\text{VRG}} = \text{vrgMonthOffset} \text{ (padrão } m\text{)}$:

$$EAD_{\text{Leasing},t} = \sum_{j=1}^{m} \frac{C_j}{(1 + r_m)^j} + \begin{cases} VRG, & \text{se } p_{\text{VRG}} = 0 \\ \dfrac{VRG}{(1 + r_m)^{p_{\text{VRG}}}}, & \text{se } p_{\text{VRG}} \ge 1 \end{cases}$$

Sobre $EAD_{\text{Leasing},t}$ aplica-se a sub-abordagem `STD` (se `default_model === 'STD'`) ou `IRB` (caso contrário).

#### G. RWA Operacional e RWA Total (`calculateOperationalRwa`)

$$RWA_{\text{Op},t} = \begin{cases} 0, & \text{se } \text{isPureDerivative} = \text{true} \\ \dfrac{SaldoIni_t \cdot 0{,}15 \cdot 0{,}035 \cdot 12{,}5}{3} = 0{,}021875 \cdot SaldoIni_t, & \text{caso contrário} \end{cases}$$

$$RWA_{\text{Total},t} = RWA_{\text{Cred},t} + RWA_{\text{Op},t}$$

### 8.3 Glossário de Variáveis — Bloco 3

| Símbolo LaTeX | Significado | Unidade | Origem |
| :--- | :--- | :--- | :--- |
| $EAD_t$ | Exposição no Default no mês $t$ | BRL | `risk-and-capital.ts` / `rwa.ts` |
| $PD$ | Probabilidade de Default regulatória IRB | Adimensional $(0,1)$ | `oracle-tables.json` (`ratings`) |
| $LGD$ | Loss Given Default regulatória mitigada | Adimensional $[0,1]$ | `oracle-tables.json` (`products` / `0.40` Large Corp) |
| $R(PD, S)$ | Correlação de ativos IRB com ajuste de porte | Adimensional $[0{,}08,\; 0{,}24]$ | `rwa.ts :: calculateIrbCorrelation` |
| $b(PD)$ | Coeficiente de inclinação do ajuste de maturidade | Adimensional | `math-utils.ts :: irbMaturityB` |
| $M_t$ | Maturidade efetiva remanescente no mês $t$ | Anos | `rwa.ts :: calculateEffectiveMaturity` |
| $\Phi(\cdot),\; \Phi^{-1}(\cdot)$ | CDF e quantil da Normal Padrão $\mathcal{N}(0,1)$ | Adimensional | `math-utils.ts` (`normCdf`, `normInv`) |
| $K_t$ | Requerimento de capital regulatório unitário IRB | Adimensional $\ge 0$ | `rwa.ts :: calculateIrbRwa` |
| $F_{\text{SME}}$ | Fator Pymes / SME redutor de RWA | $\{0{,}7619;\; 0{,}85;\; 1{,}0\}$ | `oracle-tables.json` (`constants`) |
| $F_{\text{esc}}$ | Fator escalar regulatório IRB | Adimensional ($1{,}0$ padrão) | `rwa.ts :: DEFAULT_SCALING_FACTOR` |
| $F_{\text{seg}}$ | Multiplicador de segmento | $1{,}10$ (SCIB) / $1{,}00$ (demais) | `rwa.ts :: SCIB_SEGMENT_MULTIPLIER` |
| $RW$ | Ponderador de risco na abordagem STD | Adimensional ($1{,}0$ padrão) | `OperationInput.stdRiskWeight` |
| $C_j,\; VRG$ | Contraprestações futuras e Valor Residual Garantido | BRL | `LeasingOperationConfig` |
| $RWA_{\text{Cred},t}$ | RWA de risco de crédito no mês $t$ | BRL | `rwa.ts :: calculateMonthlyRwa` |
| $RWA_{\text{Op},t}$ | RWA de risco operacional no mês $t$ | BRL | `rwa.ts :: calculateOperationalRwa` |
| $RWA_{\text{Total},t}$ | RWA regulatório consolidado no mês $t$ | BRL | `rwa.ts :: calculateMonthlyRwa` |

### 8.4 Intuição Financeira e Regulatória — Bloco 3

O modelo IRB de Vasicek-Basileia mensura a **perda inesperada** (diferença entre a perda condicional no quantil extremo de $99{,}9\%$ e a perda esperada $PD \cdot LGD$), ajustada pelo risco de migração de rating ao longo do prazo ($M_t$) e multiplicada por $12{,}5 = 1/0{,}08$ para converter capital mínimo em ativos ponderados pelo risco (RWA). O Fator SME e a redução de correlação mitigam o consumo de capital para empresas de menor porte (menor exposição ao risco sistêmico), enquanto o multiplicador de $1{,}10$ em SCIB e a regra de produtos *STD-only* refletem calibrações prudenciais internas; já o RWA Operacional captura risco operacional proporcional ao saldo ativo, sendo zerado em derivativos puros cujo risco é governado exclusivamente por SA-CCR.

---

## 9. Bloco 4 — PDD (IFRS 9), Capital Econômico (CER), DRE Gerencial e KPIs (`pnl-and-returns.ts`)

> **Fonte da Verdade:** Extraído diretamente de `src/engine/pnl-and-returns.ts`, `src/engine/calculator.ts`, `src/components/simulator/types.ts` e `src/components/relationship/relationship-workspace.tsx`.

### 9.1 Fluxograma da Cascata P&L, Capital e Rentabilidade

```mermaid
flowchart TD
    subgraph SG_PDD["1. Provisão IFRS 9 e Reversão Telescópica"]
        IN_BAL["Entradas IFRS 9\nSaldoFimₜ, PD_IFRS9, LGD_IFRS9_mit"]:::inputNode
        C_ECL["Estoque de Provisão\nECLₜ = SaldoFimₜ · PD_IFRS9 · LGD_IFRS9_mit"]:::riskNode
        C_PDD["Despesa Mensal PDD\nPDDₜ = ECLₜ − ECLₜ₋₁  (ECL₀ = 0)"]:::riskNode
    end

    subgraph SG_CAP["2. Capital Regulatório e Capital Econômico (CER)"]
        IN_RWA["RWA Mensal\nRWA_Cred,t, RWA_Op,t, RWA_Total,t"]:::inputNode
        C_CAPREG["Capital Regulatório\nCapRegₜ = 0,15 · RWA_Total,t"]:::calcNode
        C_CER["Capital Econômico\nCERₜ = UL_Cred,t + CER_Op,t (fallback 8%·RWA)"]:::calcNode
        C_REMK["Remuneração de Capital\nRemKₜ = RWA_Total,t · 0,129 · r_livres,m"]:::calcNode
        C_COSTK["Custo de Capital Próprio\nCustoCapₜ = CapRegₜ · CoEₘ"]:::riskNode
    end

    subgraph SG_DRE["3. Cascata da DRE Gerencial Mensal (pnl-and-returns.ts)"]
        C_MOB["Margem Bruta\nMOBₜ = Jurosₜ + Tarifaₜ"]:::inputNode
        C_MOL["Margem Líquida\nMOLₜ = MOBₜ − PDDₜ"]:::calcNode
        C_EXP["Gastos Administrativos\nGastosₜ = MOBₜ · COI"]:::calcNode
        C_BAI["Benefício Antes de IR\nBAIₜ = MOLₜ − Gastosₜ"]:::calcNode
        C_TAX["Impostos (IR/CSLL)\nImpostosₜ = (BAIₜ + RemKₜ) · τ"]:::calcNode
        C_BDI["Benefício Líquido (BDI)\nBDIₜ = BAIₜ + RemKₜ − Impostosₜ"]:::outputNode
        C_EVA["Lucro Econômico (EVA)\nEVAₜ = BDIₜ − CustoCapₜ"]:::outputNode
    end

    subgraph SG_KPI["4. Indicadores, Semáforo, Portfólio e Relacionamento"]
        C_ANN["Anualização do BDI\nBDI_anual = (Σ BDIₜ) · (12 / m)"]:::calcNode
        C_RORWA["Retorno sobre RWA\nRoRWA = BDI_anual / RWA_médio"]:::outputNode
        C_ROAE["Retorno sobre Capital\nROAE = BDI_anual / CapReg_médio = RoRWA / 0,15"]:::outputNode
        C_RORAC["Retorno Econômico\nRORAC = BDI_anual / CER_médio"]:::outputNode
        D_SEM{"Semáforo RoRWA\n≥ 2,20% Verde | 1,50–2,19% Âmbar | < 1,50% Vermelho"}:::decisionNode
        C_REL["Impacto Marginal (Relacionamento)\nΔRoRWA = RoRWA_Depois − RoRWA_Antes"]:::outputNode
    end

    IN_BAL --> C_ECL --> C_PDD
    IN_RWA --> C_CAPREG --> C_COSTK
    IN_RWA --> C_CER
    IN_RWA --> C_REMK

    C_MOB --> C_MOL
    C_PDD --> C_MOL
    C_MOB --> C_EXP
    C_MOL --> C_BAI
    C_EXP --> C_BAI
    C_BAI --> C_TAX
    C_REMK --> C_TAX
    C_BAI --> C_BDI
    C_REMK --> C_BDI
    C_TAX --> C_BDI
    C_BDI --> C_EVA
    C_COSTK --> C_EVA

    C_BDI --> C_ANN
    C_ANN --> C_RORWA --> D_SEM
    C_ANN --> C_ROAE
    C_ANN --> C_RORAC
    C_CAPREG --> C_ROAE
    C_CER --> C_RORAC
    C_RORWA --> C_REL

    classDef inputNode fill:#1e3a8a,stroke:#60a5fa,color:#eff6ff,stroke-width:1.5px
    classDef calcNode fill:#312e81,stroke:#818cf8,color:#eef2ff,stroke-width:1.5px
    classDef decisionNode fill:#78350f,stroke:#f59e0b,color:#fffbeb,stroke-width:1.5px
    classDef riskNode fill:#7f1d1d,stroke:#f87171,color:#fef2f2,stroke-width:1.5px
    classDef outputNode fill:#064e3b,stroke:#34d399,color:#ecfdf5,stroke-width:1.5px

    style SG_PDD fill:#7f1d1d,fill-opacity:0.08,stroke:#f87171,stroke-dasharray: 4 2
    style SG_CAP fill:#312e81,fill-opacity:0.08,stroke:#818cf8,stroke-dasharray: 4 2
    style SG_DRE fill:#1e3a8a,fill-opacity:0.08,stroke:#60a5fa,stroke-dasharray: 4 2
    style SG_KPI fill:#064e3b,fill-opacity:0.08,stroke:#34d399,stroke-dasharray: 4 2
```

### 9.2 Equações Completas e Regras por Partes

#### A. Provisão para Devedores Duvidosos (PDD — IFRS 9) e Reversão Telescópica

No mês $t \in \{1, \dots, N\}$, com estoque inicial $ECL_0 = 0$:

$$ECL_t = SaldoFim_t \cdot PD_{\text{IFRS9}} \cdot LGD_{\text{IFRS9, mit},t}$$

$$PDD_t = ECL_t - ECL_{t-1}$$

**Demonstração da Reversão Telescópica Integral (sem default):** como toda operação contratualmente liquidada satisfaz $SaldoFim_N = 0 \implies ECL_N = 0$, a soma da despesa de provisão ao longo do prazo é uma série telescópica exata:

$$\sum_{t=1}^{N} PDD_t = \sum_{t=1}^{N} \left(ECL_t - ECL_{t-1}\right) = ECL_N - ECL_0 = 0 - 0 = 0$$

Consequentemente, em uma operação adimplente até o vencimento, a PDD afeta o perfil temporal do resultado (constituição no mês 1, amortização/reversão conforme o saldo cai e reversão integral no mês $N$), mas tem impacto líquido nulo no acumulado total ($\sum MOL_t = \sum MOB_t$).

#### B. Capital Econômico (CER) e Capital Regulatório

$$UL_{\text{Cred},t} = \begin{cases} ulCredit_t, & \text{se informado} \\ 0{,}08 \cdot RWA_{\text{Cred},t}, & \text{fallback regulatório} \end{cases}, \qquad CER_{\text{Op},t} = \begin{cases} cerOperational_t, & \text{se informado} \\ 0{,}08 \cdot RWA_{\text{Op},t}, & \text{fallback regulatório} \end{cases}$$

$$CER_t = UL_{\text{Cred},t} + CER_{\text{Op},t}, \qquad CapReg_t = \alpha_{\text{cap}} \cdot RWA_{\text{Total},t} \quad (\alpha_{\text{cap}} = 0{,}15)$$

#### C. Cascata Completa da DRE Gerencial Mensal (`calculatePnlAndReturns`)

Conversões compostas de taxas anuais (`annualToMonthly`):

$$r_{\text{livres},m} = (1 + r_{\text{livres},a})^{1/12} - 1, \qquad CoE_m = (1 + CoE_a)^{1/12} - 1$$

Utilizando as constantes vigentes da Seção 4.1 ($\alpha_{\text{cap}} = 15{,}0\%$, $\alpha_{\text{RemK}} = 12{,}9\%$, $r_{\text{livres},a} = 1{,}90\%$ a.a. $\Rightarrow r_{\text{livres},m} = 0{,}156971\%$ a.m., $CoE_a = 14{,}70\%$ a.a. $\Rightarrow CoE_m = 1{,}149472\%$ a.m.) e os parâmetros `coi` e $\tau$ por segmento da Seção 4.2:

$$\begin{aligned}
MOB_t &= Juros_t + Tarifa_t \\
MOL_t &= MOB_t - PDD_t \\
Gastos_t &= MOB_t \cdot COI \\
BAI_t &= MOL_t - Gastos_t \\
RemK_t &= RWA_{\text{Total},t} \cdot \alpha_{\text{RemK}} \cdot r_{\text{livres},m} \\
Impostos_t &= \left(BAI_t + RemK_t\right) \cdot \tau \\
BDI_t &= BAI_t + RemK_t - Impostos_t = \left(BAI_t + RemK_t\right) \cdot (1 - \tau) \\
CustoCap_t &= CapReg_t \cdot CoE_m \\
EVA_t &= BDI_t - CustoCap_t
\end{aligned}$$

> **Caso de borda:** se `months.length === 0`, todos os totais e indicadores retornam exatamente `0`. Nota-se ainda que `Impostos_t` pode ser negativo em meses de prejuízo (`BAI_t + RemK_t < 0`), representando crédito fiscal simétrico.

#### D. Indicadores de Rentabilidade (Anual e Operação) e Semáforo Institucional

Para qualquer janela de $m$ meses (um ano calendário $y$ com $m_y$ meses ou a operação inteira com $m = N$):

$$BDI_{\text{anual}} = \left(\sum_{t=1}^{m} BDI_t\right) \cdot \frac{12}{m}, \qquad \overline{RWA} = \frac{1}{m}\sum_{t=1}^{m} RWA_{\text{Total},t}, \qquad \overline{CapReg} = \frac{1}{m}\sum_{t=1}^{m} CapReg_t, \qquad \overline{CER} = \frac{1}{m}\sum_{t=1}^{m} CER_t$$

$$RoRWA = \begin{cases} \dfrac{BDI_{\text{anual}}}{\overline{RWA}}, & \text{se } \overline{RWA} > 0 \\ 0, & \text{se } \overline{RWA} = 0 \end{cases}, \qquad ROAE = \begin{cases} \dfrac{BDI_{\text{anual}}}{\overline{CapReg}}, & \text{se } \overline{CapReg} > 0 \\ 0, & \text{se } \overline{CapReg} = 0 \end{cases}, \qquad RORAC = \begin{cases} \dfrac{BDI_{\text{anual}}}{\overline{CER}}, & \text{se } \overline{CER} > 0 \\ 0, & \text{se } \overline{CER} = 0 \end{cases}$$

Como $CapReg_t = 0{,}15 \cdot RWA_{\text{Total},t}$ para todo $t$, verifica-se a identidade estrutural exata:

$$ROAE = \frac{BDI_{\text{anual}}}{0{,}15 \cdot \overline{RWA}} = \frac{RoRWA}{0{,}15}$$

**Semáforo Institucional (`getRorwaSemaphore` em `src/components/simulator/types.ts`):**

$$\text{Semáforo}(RoRWA) = \begin{cases} \text{Verde (positive — Acima da Meta)}, & \text{se } RoRWA \ge 2{,}20\% \\ \text{Âmbar (warning — Atenção)}, & \text{se } 1{,}50\% \le RoRWA < 2{,}20\% \\ \text{Vermelho (negative — Abaixo do Mínimo)}, & \text{se } RoRWA < 1{,}50\% \end{cases}$$

#### E. Portfólio Ponderado pelo RWA e Impacto Marginal em Relacionamento

Para um portfólio de $K$ operações (`calculatePortfolioReturns`), cada operação $i$ contribui com $BDI_{\text{anual},i} = BDI_i \cdot (12 / N_i)$ (ou $0$ se $N_i = 0$):

$$RoRWA_{\text{Port}} = \frac{\sum_{i=1}^{K} BDI_{\text{anual},i}}{\sum_{i=1}^{K} \overline{RWA}_i} = \sum_{i=1}^{K} \left(\frac{\overline{RWA}_i}{\sum_j \overline{RWA}_j}\right) RoRWA_i$$

$$ROAE_{\text{Port}} = \frac{\sum_{i=1}^{K} BDI_{\text{anual},i}}{\sum_{i=1}^{K} \overline{CapReg}_i}, \qquad RORAC_{\text{Port}} = \frac{\sum_{i=1}^{K} BDI_{\text{anual},i}}{\sum_{i=1}^{K} \overline{CER}_i}$$

No módulo de **Relacionamento** (`relationship-workspace.tsx`), dada a carteira atual ($\text{Antes}$) e a carteira combinada com a nova operação ($\text{Depois} = \text{Antes} \cup \{\text{Nova}\}$):

$$\Delta RoRWA = RoRWA_{\text{Depois}} - RoRWA_{\text{Antes}}, \qquad \Delta ROAE = ROAE_{\text{Depois}} - ROAE_{\text{Antes}}, \qquad \Delta RORAC = RORAC_{\text{Depois}} - RORAC_{\text{Antes}}$$

$$\text{Acretiva?} \iff \Delta RoRWA \ge 0 \iff RoRWA_{\text{Nova}} \ge RoRWA_{\text{Antes}}$$

### 9.3 Glossário de Variáveis — Bloco 4

| Símbolo LaTeX | Significado | Unidade | Origem |
| :--- | :--- | :--- | :--- |
| $ECL_t$ | Estoque de perda esperada IFRS 9 no fim do mês $t$ | BRL | `pnl-and-returns.ts` |
| $PDD_t$ | Despesa (ou reversão) mensal de provisão IFRS 9 | BRL | `pnl-and-returns.ts` |
| $PD_{\text{IFRS9}}$ | Probabilidade de Default IFRS 9 (12m/Stage 1) | Adimensional $[0,1]$ | `oracle-tables.json` (`ratings`) |
| $LGD_{\text{IFRS9,mit}}$ | LGD IFRS 9 após mitigação financeira | Adimensional $[0,1]$ | `calculator.ts` / `oracle-tables.json` |
| $CER_t$ | Capital Econômico de Risco no mês $t$ | BRL | `pnl-and-returns.ts` |
| $CapReg_t$ | Capital Regulatório alocado ($15\%$ do RWA) | BRL | `pnl-and-returns.ts` |
| $MOB_t,\; MOL_t$ | Margem Operacional Bruta e Líquida no mês $t$ | BRL | `pnl-and-returns.ts` |
| $COI,\; \tau$ | Cost-to-Income e alíquota efetiva de IR/CSLL | Adimensional $[0,1]$ | `oracle-tables.json` (`segments`) |
| $BAI_t,\; BDI_t$ | Benefício Antes e Depois de Impostos | BRL | `pnl-and-returns.ts` |
| $RemK_t$ | Remuneração do Capital Livre ($12{,}9\% \cdot RWA \cdot r_{\text{livres},m}$) | BRL | `pnl-and-returns.ts` |
| $CustoCap_t,\; EVA_t$ | Custo do Capital ($CapReg \cdot CoE_m$) e Lucro Econômico | BRL | `pnl-and-returns.ts` |
| $RoRWA,\; ROAE,\; RORAC$ | Retorno anualizado sobre RWA, Capital Reg. e CER | % a.a. | `pnl-and-returns.ts` |
| $\Delta RoRWA,\; \Delta ROAE$ | Impacto marginal da nova operação no cliente | bps / p.p. | `relationship-workspace.tsx` |

### 9.4 Intuição Financeira e Regulatória — Bloco 4

A DRE gerencial traduz risco em rentabilidade ajustada ao capital: o spread e tarifas ($MOB$) financiam a provisão contábil ($PDD$) e a estrutura operacional ($COI$), enquanto a parcela de capital próprio alocada gera receita de tesouraria ($RemK$) antes da tributação ($BDI$). Ao comparar $BDI$ com o custo de oportunidade dos acionistas ($CoE = 14{,}70\%$ a.a. sobre $15\%$ do RWA), o $EVA$ revela criação ou destruição de valor econômico ($EVA > 0 \iff ROAE > CoE \iff RoRWA > 2{,}205\%$, razão pela qual a meta verde do semáforo institucional é $2{,}20\%$).

---

## 10. Walkthrough Numérico Completo — `CASE-02-CORP` (Valores Reais do Motor)

**Cenário de Entrada (`CASE-02-CORP` em `oracle-tables.json`):**
- **Segmento:** `Corporate` (`default_model = IRB`, $COI = 12{,}74\%$, $\tau = 33{,}82\%$, $F_{\text{seg}} = 1{,}00$)
- **Rating Interno:** `6.0` | **Produto:** `Comex` ($CCF = 1{,}00$) | **Large Corporate:** `true` ($LGD_{\text{IRB}} = 40{,}00\%$, $F_{\text{SME}} = 1{,}00$)
- **Principal:** $\text{R\$ } 1.000.000{,}00$ | **Prazo:** $N = 12$ meses | **Amortização & Juros:** `Bullet` | **Spread:** $1{,}50\%$ a.a. | **Tarifas:** $\text{R\$ } 0{,}00$

### 10.1 Parâmetros Resolvidos do Oracle e Taxas Mensais

- $PD_{\text{RWA}}^{\text{Corp}}(6{,}0) = 0{,}008014265868$ ($0{,}801427\%$)
- $PD_{\text{IFRS9}}(6{,}0) = 0{,}001642509186$ ($0{,}164251\%$)
- $LGD_{\text{IRB}} = 0{,}400000$ ($40{,}00\%$, regra F-IRB Large Corporate) | $LGD_{\text{IFRS9}}^{\text{Comex}} = 0{,}281808846354$ ($28{,}1809\%$)
- Taxa mensal do spread: $r_m = (1{,}015)^{1/12} - 1 = 0{,}001241487716$ ($0{,}124149\%$ a.m.)
- Taxa mensal de recursos livres: $r_{\text{livres},m} = (1{,}019)^{1/12} - 1 = 0{,}001569710227$ ($0{,}156971\%$ a.m.)
- Custo de capital mensal: $CoE_m = (1{,}147)^{1/12} - 1 = 0{,}011494715486$ ($1{,}149472\%$ a.m.)

### 10.2 Cálculo do RWA IRB e RWA Operacional (Bloco 3)

Como a operação é Bullet de 12 meses, $SaldoIni_t = \text{R\$ } 1.000.000{,}00$ e $EAD_t = 1.000.000{,}00 \times 1{,}00 = \text{R\$ } 1.000.000{,}00$ para todo $t = 1, \dots, 12$.

1. **Correlação $R(PD)$** (sem redução de porte, pois Large Corporate):
   $$R = 0{,}12 \cdot \frac{1 - e^{-50 \times 0{,}008014265868}}{1 - e^{-50}} + 0{,}24 \cdot \left(1 - \frac{1 - e^{-50 \times 0{,}008014265868}}{1 - e^{-50}}\right) = 0{,}20038105$$
2. **Fator de Maturidade $b(PD)$ e Maturidade Efetiva $M_t$:**
   $$b = \left[0{,}11852 - 0{,}05478 \cdot \ln(0{,}008014265868)\right]^2 = 0{,}14662576$$
   $$M_t = \min\!\left(5,\; \max\!\left(1,\; \frac{12 - t + 1}{12}\right)\right) = 1{,}000000 \quad (\forall\, t = 1, \dots, 12)$$
3. **Quantis Normais e PD Condicional ($99{,}9\%$):**
   $$\Phi^{-1}(PD) = -2{,}40826523, \qquad \Phi^{-1}(0{,}999) = 3{,}09023231$$
   $$z_{\text{cond}} = \frac{-2{,}40826523 + \sqrt{0{,}20038105} \cdot 3{,}09023231}{\sqrt{1 - 0{,}20038105}} = -1{,}14620802 \implies \Phi(z_{\text{cond}}) = 0{,}12585455$$
4. **Requerimento $K_t$ e RWA de Crédito:**
   - Parte central: $0{,}40 \cdot 0{,}12585455 - 0{,}00801427 \cdot 0{,}40 = 0{,}04713611$
   - Ajuste de maturidade (identidade exata para $M_t = 1$): $\dfrac{1 + (1{,}0 - 2{,}5)b}{1 - 1{,}5b} = \dfrac{1 - 1{,}5b}{1 - 1{,}5b} = 1{,}000000$
   - Logo $K_t = 0{,}04713611$ e:
   $$RWA_{\text{IRB},t} = 0{,}04713611 \times 12{,}5 \times 1.000.000{,}00 \times 1{,}0 \times 1{,}0 \times 1{,}0 = \text{R\$ } 589.201{,}40$$
5. **RWA Operacional e RWA Total:**
   $$RWA_{\text{Op},t} = \frac{1.000.000{,}00 \times 0{,}15 \times 0{,}035 \times 12{,}5}{3} = \text{R\$ } 21.875{,}00$$
   $$RWA_{\text{Total},t} = 589.201{,}40 + 21.875{,}00 = \text{R\$ } 611.076{,}40 \quad (\text{constante em } t = 1, \dots, 12)$$

### 10.3 PDD IFRS 9, Capital e DRE Mensal (Mês 1, Meses 2–11, Mês 12 e Total)

- Estoque IFRS 9 nos meses $t = 1, \dots, 11$: $ECL_t = 1.000.000{,}00 \times 0{,}00164251 \times 0{,}28180885 = \text{R\$ } 462{,}87$.
- No mês $t = 12$ (liquidação Bullet): $SaldoFim_{12} = 0 \implies ECL_{12} = \text{R\$ } 0{,}00 \implies PDD_{12} = 0 - 462{,}87 = -\text{R\$ } 462{,}87$.
- Capital mensal constante: $CapReg_t = 0{,}15 \times 611.076{,}40 = \text{R\$ } 91.661{,}46$; $CER_t = 0{,}08 \times 611.076{,}40 = \text{R\$ } 48.886{,}11$; $CustoCap_t = 91.661{,}46 \times 0{,}01149472 = \text{R\$ } 1.053{,}62$.

| Linha Gerencial (BRL) | Mês 1 ($t=1$) | Cada Mês $t \in [2, 11]$ | Mês 12 ($t=12$) | Total Acumulado (12m) |
| :--- | :---: | :---: | :---: | :---: |
| **Saldo Inicial / Final** | $1.000.000{,}00$ / $1.000.000{,}00$ | $1.000.000{,}00$ / $1.000.000{,}00$ | $1.000.000{,}00$ / $0{,}00$ | Média: $1.000.000{,}00$ |
| **MOB (Juros + Tarifas)** | $1.241{,}49$ | $1.241{,}49$ | $1.241{,}49$ | **$14.897{,}85$** |
| **Estoque $ECL_t$ (IFRS 9)** | $462{,}87$ | $462{,}87$ | $0{,}00$ | — |
| **PDD ($\Delta ECL_t$)** | $+462{,}87$ | $0{,}00$ | $-462{,}87$ | **$0{,}00$** *(reversão exata)* |
| **MOL ($MOB - PDD$)** | $778{,}61$ | $1.241{,}49$ | $1.704{,}36$ | **$14.897{,}85$** |
| **Gastos ($12{,}74\% \times MOB$)** | $158{,}17$ | $158{,}17$ | $158{,}17$ | **$1.897{,}99$** |
| **BAI ($MOL - Gastos$)** | $620{,}45$ | $1.083{,}32$ | $1.546{,}20$ | **$12.999{,}87$** |
| **RemK ($12{,}9\% \cdot RWA \cdot r_{\text{livres},m}$)** | $123{,}74$ | $123{,}74$ | $123{,}74$ | **$1.484{,}86$** |
| **Impostos ($33{,}82\% \cdot (BAI + RemK)$)** | $251{,}68$ | $408{,}23$ | $564{,}77$ | **$4.898{,}73$** |
| **BDI ($BAI + RemK - Impostos$)** | $492{,}50$ | $798{,}83$ | $1.105{,}16$ | **$9.585{,}99$** |
| **Custo de Capital ($CapReg \cdot CoE_m$)** | $1.053{,}62$ | $1.053{,}62$ | $1.053{,}62$ | **$12.643{,}47$** |
| **EVA ($BDI - CustoCap$)** | $-561{,}12$ | $-254{,}79$ | $+51{,}54$ | **$-3.057{,}48$** |

### 10.4 Indicadores Finais e Diagnóstico

$$RoRWA = \frac{9.585{,}99 \times (12/12)}{611.076{,}40} = \mathbf{1{,}5687\%} \quad \longrightarrow \quad \text{Semáforo: \textbf{Âmbar (Atenção)} } (1{,}50\% \le RoRWA < 2{,}20\%)$$

$$ROAE = \frac{9.585{,}99}{91.661{,}46} = \frac{1{,}5687\%}{0{,}15} = \mathbf{10{,}4580\%} < CoE\;(14{,}70\%) \implies EVA = -\text{R\$ } 3.057{,}48 < 0$$

$$RORAC = \frac{9.585{,}99}{48.886{,}11} = \mathbf{19{,}6088\%}$$

> **Leitura Executiva:** Com spread de $1{,}50\%$ a.a. sem tarifas acessórias, a operação `CASE-02-CORP` gera $RoRWA = 1{,}57\%$ (faixa Âmbar) e $ROAE = 10{,}46\%$ (abaixo do $CoE$ de $14{,}70\%$), destruindo $\text{R\$ } 3.057{,}48$ de valor econômico ($EVA < 0$). Para atingir a faixa Verde ($\ge 2{,}20\%$ de $RoRWA$, equivalente a $ROAE \ge 14{,}67\%$) seriam necessários spread maior, tarifa *upfront* ou mitigação de LGD via garantias elegíveis.
