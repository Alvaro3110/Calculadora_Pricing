# Excel Oracle e Especificação Matemática Completa

Este documento especifica como integrar a planilha de apoio `reference/CalcRent_Corporate_V20250507_1600.xlsx` (ou `.xlsb`) ao projeto e detalha todas as equações implementadas no motor `src/engine/`.

---

## 1. Protocolo de Extração da Planilha Excel de Apoio (`scripts/extract-excel-oracle.mjs`)

Na Fase 0, instale o pacote `xlsx` (SheetJS) como dependência de desenvolvimento e crie `scripts/extract-excel-oracle.mjs` para inspecionar a pasta `reference/`:

1. **Abas a extrair para `src/data/oracle-tables.json`:**
   * `BASE_FINAL`: Parâmetros por segmento (`Corporate`, `SCIB`, `GIU`, `Universidades`, `E3`, `Private`), `Capital = 15.0%`, `RemK = 12.9%`, `COE Ano = 14.70%`, `COI` e `Impostos`.
   * `BASE_PD_LGD`: Tabela completa de ratings (`0` a `9,3`) com `PD_RWA`, `PD_IFRS9`, `PD_Econ` e curvas de `LGD`.
   * `BASE_PRODUTO`: Regras por produto (modelo `IRB` vs. `STD`, `CCF`, flags de maturidade e regras de *Stand By* / *Ciclo Estendido*).
   * `PTAX_COE_PROXY`: Taxas de câmbio (USD, EUR), curva de remuneração livre de risco, CoE mensal e limites do `Fator Pymes` ($\le \text{R\$ } 2.500.000 \rightarrow 76.19\%$; $> \text{R\$ } 2.500.000 \rightarrow 85.00\%$).
   * `BASE_CLIENTES` e `Portfolio`: Exemplos reais de clientes e operações cadastradas para alimentar os testes *Golden Master* (`tests/harness/golden-cases.test.ts`).
2. **Modo Resiliente (Fallback Documentado):**
   * Caso o arquivo `.xlsx` tenha sido salvo pelo LibreOffice com `#NAME?` em fórmulas que usavam intervalos nomeados proprietários do Excel, o script deve ler os **valores brutos das tabelas paramétricas** (que não dependem de macros) e validar as fórmulas reconstruídas contra os valores numéricos esperados.

---

## 2. Parâmetros de Referência Extraídos do Modelo

| Segmento | Cost-to-Income ($\text{COI}$) | Alíquota de Impostos ($\tau_{\text{imp}}$) | Abordagem RWA Padrão |
| :--- | :---: | :---: | :---: |
| `Corporate` | $12.74\%$ | $33.82\%$ | IRB (exceto Stand By / Ciclo Estendido) |
| `SCIB` | $25.33\%$ | $33.47\%$ | IRB (exceto Stand By / Ciclo Estendido) |
| `GIU` | $24.15\%$ | $35.21\%$ | STD |
| `Universidades` | $20.97\%$ | $35.00\%$ | STD |
| `E3` | $24.31\%$ | $35.95\%$ | STD |
| `Private` | $44.46\%$ | $35.47\%$ | STD |

* **Capital Regulatório ($k_{\text{reg}}$):** $15.0\%$ do $\text{RWA}_{\text{Total}}$.
* **Remuneração de Capital ($k_{\text{rem}}$):** $12.9\%$ do $\text{RWA}_{\text{Total}}$ multiplicado pela taxa mensal de remuneração de recursos livres ($r_{\text{livre}, m}$).
* **Custo de Capital Próprio ($\text{CoE}_{\text{ano}}$):** $14.70\%$ a.a. $\implies \text{CoE}_m = (1 + 0.147)^{1/12} - 1$.
* **Large Corporate ($\text{Faturamento} > 500\text{ MM EUR}$):** Aplica LGD regulatória F-IRB $= 40.0\%$ e $\text{CCF} = 0\%$ para linhas *revolving*.

---

## 3. Equações do Motor de Fluxo (`src/engine/schedule.ts`)

Para cada mês $t \in \{1, 2, \dots, N\}$ (com $N \le 180$ meses):

1. **Taxa Mensal de Spread:**
   $$r_m = (1 + S_{\text{ano}})^{1/12} - 1$$
2. **Saldo Inicial e Juros:**
   $$\text{SaldoIni}_t = \begin{cases} P & \text{se } t = 1 \\ \text{SaldoFim}_{t-1} & \text{se } t > 1 \end{cases}$$
   $$\text{Juros}_t = \text{SaldoIni}_t \times r_m$$
3. **Amortização de Principal ($\text{Amort}_t$):**
   * Durante carência ($t \le C$): $\text{Amort}_t = 0$.
   * **Bullet:** $\text{Amort}_N = P$ e $\text{Amort}_t = 0$ para $t < N$.
   * **Periódico (Mensal $p=1$, Bimestral $p=2$, Trimestral $p=3$, Semestral $p=6$, Anual $p=12$):**
     $$\text{Amort}_t = \frac{P}{\lfloor (N - C) / p \rfloor} \quad \text{nos meses de vencimento de parcela}$$
   * **Irregular:** Vetor $\text{Amort}_{\text{custom}}[t]$ informado pelo usuário.
4. **Saldo Devedor Final:**
   $$\text{SaldoFim}_t = \max\left(0, \text{SaldoIni}_t - \text{Amort}_t\right)$$

---

## 4. Exposição (EAD), Derivativos (SA-CCR) e Mitigação (`src/engine/risk-and-capital.ts`)

### 4.1 EAD de Crédito e Derivativos
* **Crédito:**
  $$\text{EAD}_{\text{Cred}, t} = \text{SaldoIni}_t \times \text{CCF} + \text{LimiteNaoUtilizado}_t \times \text{CCF}_{\text{limite}}$$
* **Derivativos (SA-CCR Simplificado — Aba `EAD DERIVATIVO`):**
  $$\text{EAD}_{\text{Deriv}, t} = 1.4 \times \left(\text{RC}_t + \text{AddOn}_t\right)$$
  $$\text{AddOn}_t = \text{SF} \times \text{Duration}_t \times \text{Horizon} \times \text{Notional}_t$$
  Onde $\text{SF} \in \{0.5\% \text{ (Juros)}, 4.0\% \text{ (Câmbio)}, 18.0\% \text{ (Commodities)}, 20.0\% \text{ (Outros)}, 32.0\% \text{ (Ações)}\}$.

### 4.2 Mitigação de Garantias
* **Garantia Financeira (até 3 garantias):**
  * Descasamento cambial ($\text{Moeda}_{\text{garantia}} \neq \text{Moeda}_{\text{operação}}$) adiciona $+11.31\%$ ao haircut:
    $$H_{\text{total}} = H_{\text{base}} + \mathbb{I}_{\text{moeda} \neq} \times 0.1131$$
  * Valor efetivo mitigado: $G_{\text{efetiva}} = V_{\text{garantia}} \times (1 - H_{\text{total}})$.
  * LGD Mitigada:
    $$\text{LGD}_{\text{mitigada}, t} = \text{LGD}_{\text{base}} \times \max\left(0, 1 - \frac{\sum G_{\text{efetiva}}}{\text{EAD}_t}\right)$$
* **Garantia Pessoal (Aval / Fiança):** Substitui $\text{PD}$ e $\text{LGD}$ da parcela garantida pelos parâmetros do garantidor se $\text{PD}_{\text{garantidor}} < \text{PD}_{\text{tomador}}$.

---

## 5. RWA Regulatório, RWA Operacional, PDD (IFRS 9) e CER

### 5.1 RWA de Crédito — IRB (Basileia)
1. **Correlação ($R$):**
   $$R = 0.12 \times \frac{1 - e^{-50 \cdot \text{PD}}}{1 - e^{-50}} + 0.24 \times \left(1 - \frac{1 - e^{-50 \cdot \text{PD}}}{1 - e^{-50}}\right)$$
2. **Ajuste de Maturidade ($b$ e $M_t$):**
   $$b = \left[0.11852 - 0.05478 \cdot \ln(\text{PD})\right]^2, \quad M_t = \min\left(5, \max\left(1, \frac{N - t + 1}{12}\right)\right)$$
3. **Requerimento de Capital ($K_t$) e RWA:**
   $$K_t = \left[ \text{LGD}_{\text{mitigada}, t} \cdot \Phi\left( \frac{\Phi^{-1}(\text{PD}) + \sqrt{R} \cdot \Phi^{-1}(0.999)}{\sqrt{1 - R}} \right) - \text{PD} \cdot \text{LGD}_{\text{mitigada}, t} \right] \cdot \frac{1 + (M_t - 2.5) \cdot b}{1 - 1.5 \cdot b}$$
   $$\text{RWA}_{\text{IRB}, t} = K_t \times 12.5 \times \text{EAD}_t \times \text{Fator}_{\text{SME}}$$

### 5.2 RWA Padrão (STD), Leasing e RWA Operacional
* **STD:** $\text{RWA}_{\text{STD}, t} = \text{EAD}_t \times \text{RW}_{\text{produto}} \times \text{Fator}_{\text{SME}}$.
* **Leasing:** $\text{EAD}_t = \text{VP}(\text{Contraprestações}) + \text{VP}(\text{VRG})$.
* **RWA Operacional:**
  $$\text{RWA}_{\text{Op}, t} = \begin{cases} 0 & \text{se Derivativo puro} \\ \dfrac{\text{SaldoIni}_t \times 0.15 \times 0.035 \times 12.5}{3} & \text{caso contrário} \end{cases}$$

### 5.3 PDD (IFRS 9) e Capital Econômico (CER)
* **Estoque de Provisão ($\text{ECL}_t$):** $\text{ECL}_t = \text{SaldoIni}_t \times \text{PD}_{\text{IFRS9}} \times \text{LGD}_{\text{IFRS9, mitigada}, t}$
* **Despesa Mensal de PDD:** $\text{PDD}_1 = \text{ECL}_1$ e $\text{PDD}_t = \text{ECL}_t - \text{ECL}_{t-1}$ para $t > 1$.
* **Capital Econômico ($\text{CER}_t$):** $\text{CER}_t = \text{UL}_{\text{Cred}, t} + \text{CER}_{\text{Op}, t}$.

---

## 6. DRE Gerencial e Indicadores de Rentabilidade (`src/engine/pnl-and-returns.ts`)

Para cada mês $t$:
* $\text{MOB}_t = \text{Juros}_t + \text{Fees}_t$
* $\text{MOL}_t = \text{MOB}_t - \text{PDD}_t$
* $\text{Gastos}_t = \text{MOB}_t \times \text{COI}$
* $\text{BAI}_t = \text{MOL}_t - \text{Gastos}_t$
* $\text{RemK}_t = \text{RWA}_{\text{Total}, t} \times 0.129 \times r_{\text{livre}, m}$
* $\text{Imp}_t = (\text{BAI}_t + \text{RemK}_t) \times \tau_{\text{imp}}$
* $\text{BDI}_t = \text{BAI}_t + \text{RemK}_t - \text{Imp}_t$
* $\text{CapReg}_t = 0.15 \times \text{RWA}_{\text{Total}, t}$
* $\text{LE}_t = \text{BDI}_t - (\text{CapReg}_t \times \text{CoE}_m)$

**Indicadores Consolidados (Anos 1 a 10 e Total):**
* $\text{RoRWA} = \dfrac{\text{BDI}_{\text{Anualizado}}}{\overline{\text{RWA}_{\text{Total}}}}$, $\quad \text{ROAE} = \dfrac{\text{BDI}_{\text{Anualizado}}}{\overline{\text{CapReg}}}$, $\quad \text{RORAC} = \dfrac{\text{BDI}_{\text{Anualizado}}}{\overline{\text{CER}}}$
* **Portfólio:** $\text{RoRWA}_{\text{Portfolio}} = \dfrac{\sum_i \text{BDI}_{\text{Anual}, i}}{\sum_i \overline{\text{RWA}}_i}$