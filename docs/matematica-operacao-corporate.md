# Guia Matemático Completo — Operação Corporate (CalcRent Corporate)

Este documento apresenta, de forma didática e rigorosa, **toda a matemática de uma operação Corporate** implementada no motor puro (`src/engine/`, precisão arbitrária de 40 dígitos com `Decimal.js`, arredondamento `ROUND_HALF_EVEN`) e alimentada pelas tabelas extraídas do Excel Oracle (`src/data/oracle-tables.json`).

Todas as equações, pisos, tetos e constantes abaixo correspondem **exatamente** ao código-fonte em:
- `src/engine/math-utils.ts`
- `src/engine/schedule.ts`
- `src/engine/risk-and-capital.ts`
- `src/engine/rwa.ts`
- `src/engine/pnl-and-returns.ts`
- `src/engine/calculator.ts`
- `src/data/oracle-tables.json`

---

## Visão Geral End-to-End (Pipeline Macro)

```mermaid
flowchart TD
    IN["Inputs da Operação + Oracle<br/>P, N, C, S_ano, Rating, Produto, Garantias"] --> SCH["Bloco 2 · Cronograma Mensal<br/>rₘ, Sₜ, Amortₜ, Jurosₜ, S_fim, Uₜ"]
    SCH --> EAD["Bloco 3A · Exposição no Default<br/>EADₜ = EAD_Cred + EAD_Deriv ou EAD_Leasing"]
    EAD --> MIT["Bloco 3B · Mitigação de Garantias<br/>LGD_mit e Tranches (PDⱼ, LGDⱼ, EADⱼ)"]
    MIT --> RWA["Bloco 4 · RWA Regulatório e Operacional<br/>RWA_Total = RWA_Cred + RWA_Op"]
    RWA --> PDD["Bloco 5A · PDD (IFRS 9) e Capital Econômico<br/>ECLₜ, PDDₜ = ECLₜ − ECLₜ₋₁, CERₜ"]
    SCH --> DRE
    PDD --> DRE["Bloco 5B · DRE Gerencial Mensal<br/>MOBₜ → MOLₜ → BAIₜ → BDIₜ → EVAₜ"]
    RWA --> DRE
    DRE --> KPI["Bloco 5C · Indicadores e Portfólio<br/>RoRWA, ROAE, RORAC, EVA"]
```

### Parâmetros Corporativos Vigentes do Oracle (`src/data/oracle-tables.json`)

| Parâmetro | Símbolo | Valor no Oracle | Uso no Motor |
| :--- | :---: | :---: | :--- |
| Capital Regulatório | $k_{\text{reg}}$ | $15{,}00\%$ (`0.15`) | $\text{CapReg}_t = 0{,}15 \cdot RWA^{\text{Total}}_t$ |
| Base de Remuneração de Capital | $k_{\text{rem}}$ | $12{,}90\%$ (`0.129`) | $\text{RemK}_t = RWA^{\text{Total}}_t \cdot 0{,}129 \cdot r_{\text{livre}, m}$ |
| Custo de Capital Próprio Anual | $\text{CoE}_{\text{ano}}$ | $14{,}70\%$ (`0.147`) | Hurdle do ROAE e custo no EVA |
| Taxa Recursos Livres Anual | $r_{\text{livre}}$ | $1{,}90\%$ (`0.019`) | Remuneração do capital alocado |
| Cost-to-Income (Corporate) | $\text{COI}_{\text{Corp}}$ | $12{,}74\%$ (`0.1274`) | Gastos administrativos sobre MOB |
| Alíquota de Impostos (Corporate) | $\tau_{\text{Corp}}$ | $33{,}82\%$ (`0.3382`) | IR/CSLL sobre $\text{BAI}_t + \text{RemK}_t$ |
| Haircut Descasamento Cambial | $H_{\text{FX}}$ | $+11{,}31\%$ (`0.1131`) | Adicional quando $\text{Moeda}_{\text{gar}} \neq \text{Moeda}_{\text{op}}$ |
| Limite Large Corporate | $\text{Rev}_{\text{LC}}$ | $500\text{ MM EUR}$ | $\text{LGD}_{\text{F-IRB}} = 40{,}0\%$ e $\text{CCF}_{\text{revolving}} = 0\%$ |
| Limite Fator Pymes (SME) | $\text{Rev}_{\text{SME}}$ | $\text{R\$ } 2{,}500{,}000$ | $\le 2{,}5\text{MM} \Rightarrow 0{,}7619$; $> 2{,}5\text{MM} \Rightarrow 0{,}8500$ |

---

## Bloco 1 — Fundamentos Matemáticos (`src/engine/math-utils.ts`)

### 1.1 Diagrama de Fluxo

```mermaid
flowchart TD
    Z["Escore z ou Probabilidade p"] --> ERF["Função Erro erf(x)<br/>|x| ≤ 3,5: Taylor  |  |x| > 3,5: Lentz"]
    ERF --> CDF["Normal Acumulada<br/>Φ(x) = ½ · [1 + erf(x / √2)]"]
    Z --> ACK["Aproximação Racional de Acklam<br/>x₀ = Φ̃⁻¹(p)"]
    ACK --> HAL["Refinamento de Halley (Ordem 3)<br/>x = x₀ − u / (1 + 0,5 · x₀ · u)"]
    CDF --> HAL
    R["Taxa Anual ou Fluxos"] --> CONV["Capitalização Composta (Decimal.js)<br/>rₘ = (1 + r_ano)^(1/12) − 1"]
    R --> NR["Newton-Raphson (IRR / XIRR)<br/>rₖ₊₁ = rₖ − NPV(rₖ) / NPV'(rₖ)"]
```

### 1.2 Equações Completas em LaTeX

1. **Função Erro $\operatorname{erf}(z)$ (precisão de máquina $< 2 \times 10^{-16}$):**
   - Para $|z| \le 3{,}5$ (série de Taylor, parada quando $|\Delta_n| < 10^{-17}|\text{soma}|$):
   $$\operatorname{erf}(z) = \operatorname{sgn}(z)\,\frac{2}{\sqrt{\pi}} \sum_{n=0}^{59} \frac{(-1)^n |z|^{2n+1}}{n!\,(2n+1)}$$
   - Para $|z| > 3{,}5$ (fração contínua de Laplace via método de Lentz para $\operatorname{erfc}(|z|)$):
   $$\operatorname{erf}(z) = \operatorname{sgn}(z)\left(1 - \frac{e^{-z^2}}{\sqrt{\pi}\,f}\right), \qquad f = |z| + \cfrac{1/2}{|z| + \cfrac{2/2}{|z| + \cfrac{3/2}{|z| + \cdots}}}$$

2. **Distribuição Normal Padrão Acumulada $\Phi(x)$:**
   $$\Phi(x) = \begin{cases} 0 & \text{se } x = -\infty \\ 0{,}5 & \text{se } x = 0 \\ 1 & \text{se } x = +\infty \\ \dfrac{1}{2}\left[1 + \operatorname{erf}\!\left(\dfrac{x}{\sqrt{2}}\right)\right] & \text{caso contrário} \end{cases}$$

3. **Inversa da Normal Padrão $\Phi^{-1}(p)$ (Acklam + 1 passo de Halley, erro $< 10^{-12}$):**
   Para $p \in (0, 1)$, com pontos de corte $p_{\text{low}} = 0{,}02425$ e $p_{\text{high}} = 1 - p_{\text{low}} = 0{,}97575$:
   $$x_0 = \begin{cases} \dfrac{\sum_{k=0}^{5} c_k q^{5-k}}{1 + \sum_{k=0}^{3} d_k q^{4-k}}, \quad q = \sqrt{-2\ln(p)} & \text{se } p < p_{\text{low}} \\[12pt] \dfrac{(p - 0{,}5)\sum_{k=0}^{5} a_k r^{5-k}}{1 + \sum_{k=0}^{4} b_k r^{5-k}}, \quad r = (p - 0{,}5)^2 & \text{se } p_{\text{low}} \le p \le p_{\text{high}} \\[12pt] -\dfrac{\sum_{k=0}^{5} c_k q^{5-k}}{1 + \sum_{k=0}^{3} d_k q^{4-k}}, \quad q = \sqrt{-2\ln(1 - p)} & \text{se } p > p_{\text{high}} \end{cases}$$
   Em seguida, aplica-se o refinamento cúbico de Halley:
   $$e = \Phi(x_0) - p, \qquad u = e\,\sqrt{2\pi}\,e^{\frac{1}{2}x_0^2}, \qquad \Phi^{-1}(p) = x_0 - \frac{u}{1 + 0{,}5\,x_0\,u}$$
   Casos de borda: $\Phi^{-1}(0) = -\infty$ e $\Phi^{-1}(1) = +\infty$. Quantil-chave de Basileia: $\Phi^{-1}(0{,}999) \approx 3{,}090232306168$.

4. **Conversão Composta de Taxas (40 dígitos em `Decimal.js`):**
   $$r_m = (1 + r_{\text{ano}})^{1/12} - 1, \qquad r_{\text{ano}} = (1 + r_m)^{12} - 1$$

5. **Taxa Interna de Retorno (IRR e XIRR por Newton-Raphson, tolerância $10^{-10}$):**
   - **IRR (fluxos periódicos $CF_0, \dots, CF_n$):** encontra $r$ tal que
   $$\text{NPV}(r) = \sum_{i=0}^{n} \frac{CF_i}{(1 + r)^i} = 0, \qquad \text{NPV}'(r) = -\sum_{i=1}^{n} \frac{i \cdot CF_i}{(1 + r)^{i+1}}$$
   - **XIRR (datas irregulares $d_0, \dots, d_n$, base $365$ dias):** com $\Delta_i = (d_i - d_0)/365$,
   $$\text{XNPV}(r) = \sum_{i=0}^{n} \frac{CF_i}{(1 + r)^{\Delta_i}} = 0, \qquad \text{XNPV}'(r) = -\sum_{i=1}^{n} \frac{\Delta_i \cdot CF_i}{(1 + r)^{\Delta_i + 1}}$$

### 1.3 Glossário de Variáveis

| Símbolo | Significado | Unidade | Origem |
| :---: | :--- | :---: | :--- |
| $\Phi(x)$ | Probabilidade acumulada da Normal Padrão $P(Z \le x)$ | Adimensional $[0, 1]$ | Cálculo (`normCdf`) |
| $\Phi^{-1}(p)$ | Quantil da Normal Padrão (inversa de $\Phi$) | Desvios-padrão | Cálculo (`normInv`) |
| $r_{\text{ano}}, r_m$ | Taxas de juros equivalentes anual e mensal | % a.a. / % a.m. | Input / Oracle / Cálculo |
| $CF_i, d_i$ | Fluxo de caixa e data do evento $i$ | Moeda / Data | Input / Cronograma |

### 1.4 Intuição Financeira e Regulatória

O modelo IRB de Basileia (modelo assintótico de fator único de Vasicek) projeta a taxa de inadimplência de uma carteira sob um cenário macroeconômico extremo de $99{,}9\%$ de confiança ($\Phi^{-1}(0{,}999)$). Pequenas imprecisões em $\Phi^{-1}(p)$ nas caudas (para ratings Corporate de alta qualidade, com $\text{PD} < 0{,}05\%$) distorceriam diretamente o RWA e o capital alocado; por isso o motor combina Acklam + Halley com precisão $< 10^{-12}$ e usa `Decimal.js` nas capitalizações mensais para eliminar deriva numérica em prazos de até 180 meses.

---

## Bloco 2 — Cronograma Financeiro Mensal (`src/engine/schedule.ts`)

### 2.1 Diagrama de Fluxo

```mermaid
flowchart TD
    P["Principal P, Prazo N ∈ [1, 180], Carência C"] --> RM["Taxa Mensal de Spread<br/>rₘ = (1 + S_ano)^(1/12) − 1"]
    P --> AM["Vetor de Amortização<br/>t ≤ C ⇒ Amortₜ = 0"]
    AM --> LOOP["Loop Mensal t = 1..N<br/>Sₜ = S_fim(t−1)  |  Jurosₜ = Sₜ · rₘ"]
    RM --> LOOP
    LOOP --> BAL["Saldo Final e Conservação<br/>S_fim(t) = max(0, Sₜ − Amortₜ)  |  S_fim(N) = 0"]
    LOOP --> CASH["Juros em Caixa, Fees e Limite<br/>Pagₜ = Amortₜ + J_pago  |  Uₜ = max(0, L − Sₜ)"]
```

### 2.2 Equações Completas em LaTeX

Para cada mês $t \in \{1, 2, \dots, N\}$, com $1 \le N \le 180$ e $0 \le C < N$:

1. **Taxa Mensal e Saldo Inicial:**
   $$r_m = (1 + S_{\text{ano}})^{1/12} - 1, \qquad S_t = \begin{cases} P & \text{se } t = 1 \\ S^{\text{fim}}_{t-1} & \text{se } t > 1 \end{cases}$$

2. **Amortização de Principal ($\text{Amort}_t$) por Sistema:**
   - Durante a carência ($t \le C$): $\text{Amort}_t = 0$.
   - **Bullet:**
     $$\text{Amort}_t = \begin{cases} P & \text{se } t = N \\ 0 & \text{se } t < N \end{cases}$$
   - **Sistemas Periódicos** (`Mensal` $p=1$, `Bimestral` $p=2$, `Trimestral` $p=3$, `Semestral` $p=6$, `Anual` $p=12$):
     Define-se o conjunto de meses de pagamento $\mathcal{M} = \{t \in [C+1, N] : (t - C) \bmod p = 0\} \cup \{N\}$, com $K = |\mathcal{M}|$ parcelas:
     $$\text{Amort}_t = \begin{cases} 0 & \text{se } t \notin \mathcal{M} \\ P / K & \text{se } t \in \mathcal{M} \text{ e } t < N \\ P - \sum_{\tau < N} \text{Amort}_\tau & \text{se } t = N \end{cases}$$
   - **Irregular:** vetor customizado $\text{Amort}^{\text{custom}}_t \ge 0$ validado com $\left|\sum_{t=1}^{N} \text{Amort}^{\text{custom}}_t - P\right| \le 10^{-6}$ (eventual resíduo sub-$\epsilon$ é ajustado na última parcela positiva).

3. **Conservação Estrita de Principal e Saldo Final:**
   $$S^{\text{fim}}_t = \begin{cases} 0 & \text{se } t = N \\ \max(0, S_t - \text{Amort}_t) & \text{se } t < N \end{cases}, \qquad \left|\sum_{t=1}^{N} \text{Amort}_t - P\right| < 10^{-6}, \qquad S^{\text{fim}}_N = 0$$

4. **Juros por Competência vs. Juros em Caixa, Fees e Limite Não Utilizado:**
   - **Juros por Competência (usados na DRE / MOB):**
     $$\text{Juros}_t = S_t \cdot r_m$$
   - **Juros Pagos em Caixa ($J^{\text{pago}}_t$):** acumulam-se em $A_t = A_{t-1} + \text{Juros}_t$ e são liquidados quando $t = N$ (no modo `Bullet`) ou quando $t \bmod p_J = 0 \lor t = N$ (nas frequências periódicas $p_J \in \{1, 2, 3, 6, 12\}$), zerando $A_t$ após o pagamento.
   - **Prestação, Tarifas e Limite Não Utilizado:**
     $$\text{Pag}_t = \text{Amort}_t + J^{\text{pago}}_t, \qquad \text{Fee}_t = \begin{cases} F_{\text{upfront}} + F_{\text{mensal}} & \text{se } t = 1 \\ F_{\text{mensal}} & \text{se } t > 1 \end{cases}, \qquad U_t = \max(0, L - S_t)$$
   - **Ano Contratual:** $\text{Ano}_t = \lceil t / 12 \rceil$.

### 2.3 Glossário de Variáveis

| Símbolo | Significado | Unidade | Origem |
| :---: | :--- | :---: | :--- |
| $P, L$ | Principal contratado e Limite total ($L \ge P$) | Moeda (BRL) | Input |
| $N, C$ | Prazo total ($1\text{--}180$) e Carência ($0 \le C < N$) | Meses | Input |
| $S_{\text{ano}}, r_m$ | Spread anual all-in e taxa mensal equivalente | % a.a. / % a.m. | Input / Bloco 1 |
| $S_t, S^{\text{fim}}_t$ | Saldo devedor inicial e final no mês $t$ | Moeda | Cálculo Anterior |
| $\text{Amort}_t, \text{Juros}_t$ | Amortização de principal e juros por competência | Moeda | Cálculo |
| $\text{Fee}_t, U_t$ | Tarifas apropriadas e limite não utilizado no mês $t$ | Moeda | Input / Cálculo |

### 2.4 Intuição Financeira e Regulatória

A separação entre **juros por competência** ($\text{Juros}_t$) e **juros pagos em caixa** ($J^{\text{pago}}_t$) reflete o regime contábil bancário: mesmo em um empréstimo *Bullet* (onde o caixa só entra no mês $N$), a receita de juros (MOB) é apropriada mês a mês sobre o saldo devedor. Da mesma forma, garantir $\sum \text{Amort}_t = P$ e $S^{\text{fim}}_N = 0$ em `Decimal.js` é pré-condição para que a provisão IFRS 9 reverta integralmente no vencimento sem sobras residuais.

---

## Bloco 3 — EAD e Mitigação de Garantias (`src/engine/risk-and-capital.ts`)

### 3.1 Diagrama de Fluxo

```mermaid
flowchart TD
    S["Saldo Sₜ, Limite Uₜ, Notional"] --> EADC["EAD Crédito<br/>EAD_Cred = Sₜ · CCF + Uₜ · CCF_lim"]
    S --> EADD["EAD Derivativo SA-CCR<br/>EAD_Deriv = 1,4 · (RCₜ + AddOnₜ)"]
    EADC --> EADT["EAD Total do Mês<br/>EADₜ = EAD_Cred + EAD_Deriv"]
    EADD --> EADT
    EADT --> FIN["Garantias Financeiras (até 3)<br/>H_tot = min(1, H_base + I_FX · 0,1131)"]
    FIN --> LGDM["LGD Mitigada<br/>LGD_mit = LGD_base · max(0, 1 − ΣG_ef / EADₜ)"]
    LGDM --> PERS["Garantia Pessoal (Substituição)<br/>PD_gar < PD_tom ⇒ Tranches (w_cob, w_desc)"]
```

### 3.2 Equações Completas em LaTeX

1. **EAD de Crédito (`calculateCreditEAD`):**
   $$EAD^{\text{Cred}}_t = S_t \cdot CCF + U_t \cdot CCF_{\text{lim}}^{\text{ef}}$$
   com a regra de *Large Corporate Revolving*:
   $$CCF_{\text{lim}}^{\text{ef}} = \begin{cases} 0 & \text{se Large Corporate } (> 500\text{ MM EUR}) \text{ e produto Revolving} \\ CCF_{\text{lim}} & \text{caso contrário} \end{cases}$$

2. **EAD de Derivativos — SA-CCR Simplificado (`calculateDerivativeEAD`):**
   $$EAD^{\text{Deriv}}_t = 1{,}4 \times \left(RC_t + AddOn_t\right), \qquad AddOn_t = SF \times \text{Duration}_t \times \text{Horizon}_t \times \text{Notional}_t$$
   - **Replacement Cost ($RC_t$):**
     $$RC_t = \begin{cases} \max(0, \text{MtM}_{\text{informado}}) & \text{se } RC \text{ explícito informado} \\ 0{,}355 \cdot \text{Notional}_t & \text{se tipo = REC (padrão)} \\ 1{,}000 \cdot \text{Notional}_t & \text{se tipo = FULL} \\ 0 & \text{se tipo = ZERO} \end{cases}$$
   - **Duration Supervisória ($\text{Duration}_t$) e Horizonte ($\text{Horizon}_t$):** sendo $\tau_t = (N - t)/12$ em anos:
     $$\text{Duration}_t = \begin{cases} 0 & \text{se } \text{Classe} = \text{Juros e } \tau_t \le 0 \\ \min\!\left(5,\; \dfrac{1 - e^{-0{,}05\,\tau_t}}{0{,}05}\right) & \text{se } \text{Classe} = \text{Juros e } \tau_t > 0 \\ 1{,}0 & \text{para demais classes} \end{cases}, \qquad \text{Horizon}_t = \begin{cases} 0 & \text{se } \tau_t \le 0 \\ \sqrt{\min(1,\; \tau_t)} & \text{se } \tau_t > 0 \end{cases}$$
   - **Fatores Supervisórios ($SF$) do Oracle:** Juros $= 0{,}50\%$, Câmbio $= 4{,}00\%$, Commodities $= 18{,}00\%$, Outros $= 20{,}00\%$, Ações $= 32{,}00\%$.

3. **Mitigação de Garantias Financeiras com Descasamento Cambial (`calculateFinancialGuaranteeMitigation`):**
   Para até 3 garantias financeiras $k \in \{1, 2, 3\}$:
   $$H_{\text{tot}, k} = \min\!\Big(1,\; \max\big(0,\; H_{\text{base}, k} + \mathbb{I}(\text{Moeda}_k \neq \text{Moeda}_{\text{op}}) \cdot 0{,}1131\big)\Big)$$
   $$G_{\text{ef}, k} = V_k \cdot (1 - H_{\text{tot}, k}), \qquad \theta_t = \begin{cases} 0 & \text{se } EAD_t = 0 \\ \min\!\left(1,\; \dfrac{\sum_k G_{\text{ef}, k}}{EAD_t}\right) & \text{se } EAD_t > 0 \end{cases}$$
   $$LGD^{\text{mit}}_t = LGD_{\text{base}} \cdot (1 - \theta_t)$$
   *(Haircuts base do Oracle: CDB/CDI/LCA/LCI/LF $= 0\%$, Títulos Públicos $= 5{,}65\%$, Ações/Fundos RF/Eurobonds $= 21{,}21\%$, CRI $= 33{,}92\%$, Fundos Terceiros $= 35{,}35\%$.)*

4. **Mitigação por Garantia Pessoal — Abordagem de Substituição (`applyPersonalGuaranteeSubstitution`):**
   Se $V_{\text{gar}} > 0$, $EAD_t > 0$ e $PD_{\text{gar}} < PD_{\text{tom}}$ (garantidor melhor que o tomador):
   $$EAD_{\text{cob}, t} = \min(EAD_t,\; V_{\text{gar}}), \qquad EAD_{\text{desc}, t} = EAD_t - EAD_{\text{cob}, t}$$
   $$w_{\text{cob}} = \frac{EAD_{\text{cob}, t}}{EAD_t}, \qquad w_{\text{desc}} = 1 - w_{\text{cob}}$$
   A operação é decomposta em até **2 tranches** para o cálculo de RWA:
   - **Tranche Coberto:** $(EAD_{\text{cob}, t},\; PD_{\text{gar}},\; LGD_{\text{gar}})$
   - **Tranche Descoberto** (se $EAD_{\text{desc}, t} > 0$): $(EAD_{\text{desc}, t},\; PD_{\text{tom}},\; LGD^{\text{mit}}_t)$
   - **Caso contrário** ($PD_{\text{gar}} \ge PD_{\text{tom}}$ ou $V_{\text{gar}} = 0$): a substituição **não** é aplicada (mantém-se $100\%$ no risco do tomador).

### 3.3 Glossário de Variáveis

| Símbolo | Significado | Unidade | Origem |
| :---: | :--- | :---: | :--- |
| $CCF, CCF_{\text{lim}}$ | Fatores de Conversão de Crédito (saldo e limite) | Adimensional $[0, 1]$ | Oracle (`k2`) / Input |
| $RC_t, AddOn_t$ | Custo de Reposição e Exposição Potencial Futura | Moeda | Input / Cálculo |
| $SF$ | Fator Supervisório SA-CCR por classe de ativo | % | Oracle (`saccr_factors`) |
| $H_{\text{base}, k}, H_{\text{FX}}$ | Haircut base da garantia e penalidade cambial ($11{,}31\%$) | % | Oracle (`BASE_FINAL`) |
| $G_{\text{ef}, k}, \theta_t$ | Valor efetivo da garantia e razão de cobertura | Moeda / $[0, 1]$ | Cálculo |
| $PD_{\text{gar}}, LGD_{\text{gar}}$ | Parâmetros de risco do avalista/fiador | % | Oracle (`ratings`) / Input |

### 3.4 Intuição Financeira e Regulatória

O multiplicador $\alpha = 1{,}4$ no SA-CCR protege o banco contra correlação adversa (*wrong-way risk*) em derivativos. Nas garantias financeiras, o haircut adicional de $+11{,}31\%$ penaliza o descasamento cambial porque, em uma crise de liquidez, a moeda da garantia pode se desvalorizar exatamente quando o tomador entra em default. Já na garantia pessoal, a substituição só é permitida quando $PD_{\text{gar}} < PD_{\text{tom}}$ para garantir que um fiador mais arriscado jamais aumente artificialmente o risco da operação.

---

## Bloco 4 — RWA Regulatório (IRB, STD, Leasing) e RWA Operacional (`src/engine/rwa.ts`)

### 4.1 Diagrama de Fluxo

```mermaid
flowchart TD
    IN["PD, LGD_mit, EADₜ, Mês t, Prazo N"] --> SME["Fator Pymes / SME<br/>F_SME ∈ {0,7619 ; 0,85 ; 1,0}"]
    IN --> CORR["Correlação IRB + Porte<br/>R = R_base(PD) − ΔR_SME"]
    IN --> MAT["Maturidade Efetiva e Fator b<br/>Mₜ ∈ [1, 5]  |  b = [0,11852 − 0,05478·ln(PD)]²"]
    CORR --> K["Requerimento de Capital IRB<br/>Kₜ = [LGD·Φ(·) − PD·LGD] · (1 + (Mₜ−2,5)·b) / (1 − 1,5·b)"]
    MAT --> K
    K --> RWAC["RWA Crédito (IRB / STD / Leasing)<br/>RWA_Cred = Kₜ · 12,5 · EADₜ · F_SME · F_esc · μ_seg"]
    SME --> RWAC
    IN --> RWAO["RWA Operacional<br/>Deriv. Puro ⇒ 0  |  (Sₜ · 0,15 · 0,035 · 12,5) / 3"]
    RWAC --> RWAT["RWA Total<br/>RWA_Total = RWA_Cred + RWA_Op"]
    RWAO --> RWAT
```

### 4.2 Equações Completas em LaTeX

1. **Fator Pymes / SME (`calculateSmeFactor`):**
   $$F_{\text{SME}} = \begin{cases} 1{,}0000 & \text{se não elegível Pymes ou Large Corporate} \\ 0{,}7619 & \text{se elegível Pymes e } \text{Fat}_{\text{BRL}} \le 2{,}500{,}000 \\ 0{,}8500 & \text{se elegível Pymes e } \text{Fat}_{\text{BRL}} > 2{,}500{,}000 \end{cases}$$

2. **Correlação de Ativos IRB com Ajuste de Porte (`calculateIrbCorrelation`):**
   $$R_{\text{base}}(PD) = 0{,}12 \cdot \frac{1 - e^{-50 \cdot PD}}{1 - e^{-50}} + 0{,}24 \cdot \left(1 - \frac{1 - e^{-50 \cdot PD}}{1 - e^{-50}}\right) \;\in [0{,}12,\; 0{,}24]$$
   Se o faturamento anual em milhões de euros ($\text{Rev}_{\text{EUR}}$) for informado e $\text{Rev}_{\text{EUR}} \le 50$:
   $$R = R_{\text{base}}(PD) - 0{,}04 \cdot \left(1 - \frac{\min(50,\; \max(5,\; \text{Rev}_{\text{EUR}})) - 5}{45}\right)$$
   Caso contrário, $R = R_{\text{base}}(PD)$.

3. **Ajuste de Maturidade ($b$ e $M_t$):**
   $$b(PD) = \big[0{,}11852 - 0{,}05478 \cdot \ln(PD)\big]^2$$
   - **Regime Padrão Corporate / Basileia:**
     $$M_t = \min\!\left(5,\; \max\!\left(1,\; \frac{N - t + 1}{12}\right)\right) \;\in [1,\; 5]$$
   - **Regra SCIB Opcional (`useScibMaturityRule`):** $(N - t + 1)/12$ se $(N - t + 1) \le 12$, ou $2{,}5$ se $> 12$ (com piso/teto $[1, 5]$ quando `enforceRegulatoryBounds = true`).

4. **RWA de Crédito — Abordagem IRB (`calculateIrbRwa`):**
   Se $EAD_t = 0$ ou $LGD^{\text{mit}}_t = 0$, então $K_t = 0$ e $RWA^{\text{IRB}}_t = 0$. Caso contrário:
   $$K_t = \max\!\left(0,\; \left[LGD^{\text{mit}}_t \cdot \Phi\!\left(\frac{\Phi^{-1}(PD) + \sqrt{R}\cdot \Phi^{-1}(0{,}999)}{\sqrt{1 - R}}\right) - PD \cdot LGD^{\text{mit}}_t\right] \cdot \frac{1 + (M_t - 2{,}5)\cdot b}{1 - 1{,}5\cdot b}\right)$$
   $$RWA^{\text{IRB}}_t = K_t \times 12{,}5 \times EAD_t \times F_{\text{SME}} \times F_{\text{esc}} \times \mu_{\text{seg}}$$
   onde $F_{\text{esc}} = 1{,}00$ (padrão pós-2025; pré-2025 $= 1{,}06$) e $\mu_{\text{seg}} = 1{,}00$ para **Corporate** (ou $1{,}10$ para **SCIB**). Quando há garantia pessoal (2 tranches), calcula-se $RWA^{\text{Cred}}_t = \sum_{j} RWA^{\text{Cred}}_{j, t}$ somando os tranches.

5. **RWA de Crédito — Abordagem Padrão STD (`calculateStdRwa`):**
   $$RWA^{\text{STD}}_t = EAD_t \times RW_{\text{produto}} \times F_{\text{SME}}$$
   *(Aplicada por padrão em GIU, Universidades, E3, Private e produtos específicos como Stand By / Ciclo Estendido em Corporate.)*

6. **EAD e RWA de Leasing (`calculateLeasingEAD` / `calculateLeasingRwa`):**
   $$EAD^{\text{Leasing}}_t = \sum_{k=1}^{m_t} \frac{C_{t+k-1}}{(1 + r_m)^k} + \frac{\text{VRG}}{(1 + r_m)^{k_{\text{VRG}}}}$$
   Sobre $EAD^{\text{Leasing}}_t$, aplica-se a sub-abordagem IRB (Corporate/SCIB) ou STD (demais segmentos).

7. **RWA Operacional (`calculateOperationalRwa`) e RWA Total:**
   $$RWA^{\text{Op}}_t = \begin{cases} 0 & \text{se Derivativo Puro} \\ \dfrac{S_t \times 0{,}15 \times 0{,}035 \times 12{,}5}{3} & \text{caso contrário} \end{cases}, \qquad RWA^{\text{Total}}_t = RWA^{\text{Cred}}_t + RWA^{\text{Op}}_t$$

### 4.3 Glossário de Variáveis

| Símbolo | Significado | Unidade | Origem |
| :---: | :--- | :---: | :--- |
| $R, b, M_t$ | Correlação IRB, inclinação e maturidade efetiva | Adim. / Anos | Cálculo (`rwa.ts`) |
| $K_t$ | Requerimento de capital regulatório por real de EAD | % | Cálculo (`calculateIrbRwa`) |
| $12{,}5$ | Inverso do mínimo de Basileia ($1 / 8\%$) | Multiplicador | Constante Basileia |
| $F_{\text{SME}}, F_{\text{esc}}, \mu_{\text{seg}}$ | Fator Pymes, fator escalar ($1{,}0$) e mult. segmento | Adimensional | Oracle / Regra Segmento |
| $C_k, \text{VRG}$ | Contraprestações futuras e Valor Residual Garantido | Moeda | Input (Leasing) |
| $RWA^{\text{Cred}}_t, RWA^{\text{Op}}_t, RWA^{\text{Total}}_t$ | Ativos Ponderados pelo Risco (Crédito, Op. e Total) | Moeda | Cálculo |

### 4.4 Intuição Financeira e Regulatória

Na fórmula IRB, o termo $LGD \cdot \Phi(\cdot)$ representa a **perda total sob estresse** (percentil $99{,}9\%$), e subtrair $PD \cdot LGD$ (perda esperada, já coberta por PDD/spread) isola exatamente a **perda inesperada (UL)** que precisa ser absorvida por capital próprio. O fator de maturidade $(1 + (M_t - 2{,}5)b)/(1 - 1{,}5b)$ cobra mais capital de operações mais longas porque o risco de deterioração de rating (*downgrade*) antes do vencimento cresce com o prazo; já o $RWA^{\text{Op}}_t$ é zerado para derivativos puros porque não há desembolso de saldo de crédito.

---

## Bloco 5 — PDD (IFRS 9), Capital Econômico (CER), DRE Gerencial e Indicadores (`src/engine/pnl-and-returns.ts`)

### 5.1 Diagrama de Fluxo

```mermaid
flowchart TD
    IN["Jurosₜ, Feeₜ, S_fim(t), RWA_Total"] --> PDD["PDD IFRS 9 (Fluxo Mensal)<br/>ECLₜ = S_fim · PD_IFRS9 · LGD_IFRS9  |  PDDₜ = ECLₜ − ECLₜ₋₁"]
    IN --> MOB["Margem Operacional Bruta<br/>MOBₜ = Jurosₜ + Feeₜ"]
    MOB --> MOL["Margem Operacional Líquida<br/>MOLₜ = MOBₜ − PDDₜ"]
    PDD --> MOL
    MOB --> EXP["Gastos Administrativos (COI)<br/>Gastosₜ = MOBₜ · COI"]
    MOL --> BAI["Benefício Antes de Impostos<br/>BAIₜ = MOLₜ − Gastosₜ"]
    EXP --> BAI
    IN --> REMK["Remuneração de Capital<br/>RemKₜ = RWA_Total · 0,129 · r_livre,m"]
    BAI --> BDI["Impostos e Benefício Líquido (BDI)<br/>BDIₜ = (BAIₜ + RemKₜ) · (1 − τ_imp)"]
    REMK --> BDI
    IN --> CAP["Capital Regulatório e Custo de Capital<br/>CapRegₜ = 0,15 · RWA_Total  |  CustoKₜ = CapRegₜ · CoEₘ"]
    BDI --> EVA["Lucro Econômico (EVA) e KPIs<br/>EVAₜ = BDIₜ − CustoKₜ ⇒ RoRWA, ROAE, RORAC"]
    CAP --> EVA
```

### 5.2 Equações Completas em LaTeX

1. **Provisão IFRS 9 ($ECL_t$ e $PDD_t$) e Invariante de Reversão Integral:**
   $$ECL_0 = 0, \qquad ECL_t = S^{\text{fim}}_t \times PD_{\text{IFRS9}} \times LGD_{\text{IFRS9, mit}, t}$$
   $$PDD_t = ECL_t - ECL_{t-1} \qquad (\text{com } PDD_1 = ECL_1)$$
   Como no vencimento sem default $S^{\text{fim}}_N = 0 \implies ECL_N = 0$, a soma telescópica zera exatamente:
   $$\sum_{t=1}^{N} PDD_t = \sum_{t=1}^{N} (ECL_t - ECL_{t-1}) = ECL_N - ECL_0 = 0$$

2. **Capital Econômico ($CER_t$):**
   $$CER_t = UL^{\text{Cred}}_t + CER^{\text{Op}}_t$$
   Quando não fornecidos explicitamente, o motor aplica o fallback regulatório de $8\%$:
   $$UL^{\text{Cred}}_t = 0{,}08 \cdot RWA^{\text{Cred}}_t, \qquad CER^{\text{Op}}_t = 0{,}08 \cdot RWA^{\text{Op}}_t$$

3. **Cascata da DRE Gerencial Mensal ($t = 1, \dots, N$):**
   $$\begin{aligned}
   MOB_t &= \text{Juros}_t + \text{Fee}_t \\
   MOL_t &= MOB_t - PDD_t \\
   \text{Gastos}_t &= MOB_t \times COI \\
   BAI_t &= MOL_t - \text{Gastos}_t \\
   RemK_t &= RWA^{\text{Total}}_t \times 0{,}129 \times r_{\text{livre}, m}, \quad r_{\text{livre}, m} = (1 + 0{,}019)^{1/12} - 1 \\
   \text{Imp}_t &= (BAI_t + RemK_t) \times \tau_{\text{imp}} \\
   BDI_t &= BAI_t + RemK_t - \text{Imp}_t \\
   CapReg_t &= 0{,}15 \times RWA^{\text{Total}}_t \\
   \text{CustoK}_t &= CapReg_t \times CoE_m, \quad CoE_m = (1 + 0{,}147)^{1/12} - 1 \\
   EVA_t &= BDI_t - \text{CustoK}_t
   \end{aligned}$$

4. **Indicadores Anualizados (por Ano $a \in \{1..15\}$ com $m_a$ meses, e Total com $N$ meses):**
   Sendo $\overline{X} = \frac{1}{m}\sum X_t$ a média mensal no período e $BDI_{\text{anual}} = \left(\sum BDI_t\right) \cdot \frac{12}{m}$:
   $$RoRWA = \begin{cases} \dfrac{BDI_{\text{anual}}}{\overline{RWA^{\text{Total}}}} & \text{se } \overline{RWA^{\text{Total}}} > 0 \\ 0 & \text{caso contrário} \end{cases}, \qquad ROAE = \begin{cases} \dfrac{BDI_{\text{anual}}}{\overline{CapReg}} = \dfrac{RoRWA}{0{,}15} & \text{se } \overline{CapReg} > 0 \\ 0 & \text{caso contrário} \end{cases}$$
   $$RORAC = \begin{cases} \dfrac{BDI_{\text{anual}}}{\overline{CER}} & \text{se } \overline{CER} > 0 \\ 0 & \text{caso contrário} \end{cases}$$

5. **Agregação Ponderada de Portfólio e Visão Relacionamento (`calculatePortfolioReturns`):**
   Para um conjunto de operações $i = 1, \dots, M$ (ou Carteira Atual + Operação Nova):
   $$RoRWA_{\text{Port}} = \frac{\sum_{i=1}^{M} BDI_{\text{anual}, i}}{\sum_{i=1}^{M} \overline{RWA}_i}, \qquad ROAE_{\text{Port}} = \frac{\sum_{i=1}^{M} BDI_{\text{anual}, i}}{\sum_{i=1}^{M} \overline{CapReg}_i}, \qquad RORAC_{\text{Port}} = \frac{\sum_{i=1}^{M} BDI_{\text{anual}, i}}{\sum_{i=1}^{M} \overline{CER}_i}$$
   O impacto marginal na Visão Relacionamento é $\Delta RoRWA = RoRWA_{\text{Combinado}} - RoRWA_{\text{Atual}}$ (expresso em *basis points*, $1\text{ bp} = 0{,}01\%$).

### 5.3 Glossário de Variáveis

| Símbolo | Significado | Unidade | Origem |
| :---: | :--- | :---: | :--- |
| $ECL_t, PDD_t$ | Estoque de provisão IFRS 9 e despesa/reversão mensal | Moeda | Cálculo |
| $MOB_t, MOL_t$ | Margem Operacional Bruta e Líquida de PDD | Moeda | Cálculo |
| $COI, \tau_{\text{imp}}$ | Cost-to-Income ($12{,}74\%$ Corp) e Impostos ($33{,}82\%$ Corp) | % | Oracle (`segments`) |
| $BAI_t, RemK_t, BDI_t$ | Lucro antes de IR, Remuneração de Capital e Lucro Líquido | Moeda | Cálculo |
| $CapReg_t, CER_t$ | Capital Regulatório ($15\% \cdot RWA$) e Econômico | Moeda | Cálculo |
| $EVA_t$ | Lucro Econômico (valor criado acima do CoE) | Moeda | Cálculo |
| $RoRWA, ROAE, RORAC$ | Retornos sobre RWA, Capital Regulatório e CER | % a.a. | Cálculo |

### 5.4 Intuição Financeira e Regulatória

Uma operação só **cria valor econômico** ($EVA > 0$) quando seu $ROAE$ supera o Custo de Capital Próprio ($\text{CoE} = 14{,}70\%$ a.a.) — o que, dado $k_{\text{reg}} = 15\%$, equivale exatamente ao *breakeven* de $RoRWA = 0{,}15 \times 14{,}70\% = 2{,}205\%$ a.a. (razão pela qual o semáforo verde institucional do simulador inicia em $RoRWA \ge 2{,}20\%$). O crédito de $RemK_t$ reconhece que o capital próprio retido pelo banco não fica ocioso em caixa, mas rende a taxa livre de risco ($r_{\text{livre}}$).

---

## Bloco 6 — Regras de Orquestração Corporate (`src/engine/calculator.ts`)

### 6.1 Diagrama de Resolução de Parâmetros Corporate

```mermaid
flowchart TD
    IN["Segmento = Corporate + Rating + Produto"] --> PD["Lookup Rating (Oracle)<br/>PD_RWA = pd_rwa_corporate  |  PD_IFRS9 = pd_ifrs9"]
    IN --> LGD["Lookup Produto + Large Corp<br/>Large Corp ⇒ LGD_IRB = 0,40  senão  lgd_irb"]
    IN --> MOD["Abordagem de RWA<br/>Leasing → LEASING  |  Stand By / Ciclo Est. → STD  |  Demais → IRB"]
    IN --> SME["Regra Fator SME<br/>turnoverBrl informado e não Large Corp ⇒ F_SME"]
    PD --> CALC["Loop Mensal 1..N + DRE + KPIs<br/>calculateOperation(input)"]
    LGD --> CALC
    MOD --> CALC
    SME --> CALC
```

### 6.2 Resumo dos Invariantes Validados Automaticamente pelo Harness ($\epsilon = 10^{-6}$)

Toda execução de `calculateOperation(input)` é validada continuamente na suíte `tests/harness/invariants.test.ts` e `tests/harness/golden-cases.test.ts` contra 4 famílias de invariantes:

1. **Conservação de Principal:** $\left|\sum_{t=1}^{N} \text{Amort}_t - P\right| < 10^{-6}$ e $S^{\text{fim}}_N = 0$.
2. **Identidades Contábeis da DRE (em todo mês $t \in [1, N]$):**
   $$MOL_t = MOB_t - PDD_t, \quad BAI_t = MOL_t - \text{Gastos}_t, \quad BDI_t = BAI_t + RemK_t - \text{Imp}_t, \quad EVA_t = BDI_t - (0{,}15 \cdot RWA^{\text{Total}}_t \cdot CoE_m)$$
3. **Reversão Integral de PDD sem Default:** $\left|\sum_{t=1}^{N} PDD_t\right| < 10^{-6}$ e $ECL_N = 0$.
4. **Limites Regulatórios de Basileia:** $0{,}12 \le R_{\text{base}} \le 0{,}24$, $1{,}0 \le M_t \le 5{,}0$, $RWA^{\text{Op}}_t = 0$ para derivativos puros e monotonicidade de garantias ($LGD^{\text{mit}}_t \le LGD_{\text{base}} \implies RWA^{\text{Cred}}_{\text{com gar}} \le RWA^{\text{Cred}}_{\text{sem gar}}$).
