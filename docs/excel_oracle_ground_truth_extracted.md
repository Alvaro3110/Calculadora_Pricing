# Relatório de Inspeção e Mapeamento do Excel Oracle (Ground Truth)

Este documento registra a inspeção detalhada do arquivo `reference/CalcRent_Corporate_V20250507_1600.xlsx`, mapeando suas abas, parâmetros regulatórios, premissas fiscais, equações do motor financeiro e os casos de teste reais extraídos da folha de cálculo.

---

## 1. Estrutura de Abas do Arquivo Excel

| Aba | Visibilidade | Finalidade no Modelo |
| :--- | :---: | :--- |
| `INPUT` | Visível | Painel de entrada de dados da operação (Cadastro, Preço, Prazos, Garantias, Derivativos) |
| `RESULTADO` | Oculta | Painel consolidado com KPIs (RoRWA, ROAE, RORAC, EVA, BDI), DRE Anual (Anos 1-10 + Total) e Margem de Contribuição |
| `FLUXO` | Visível | Motor mensal de 1 a 180 meses ($t \in [1, 180]$) com 79 colunas analíticas |
| `BASE_FINAL` | Oculta | Parâmetros de segmentos (COI, Impostos), Capital Regulatório (15%), RemK (12.9%), CoE (14.70%), Haircuts de Garantias |
| `BASE_PD_LGD` | Visível | Escala de 101 ratings (0 a 9.3) com PD IFRS 9, PD Econômica, PD RWA (SCIB, Corporate, Incorp) e tabela de 61 produtos |
| `BASE_PRODUTO` | Oculta | Mapeamento de produtos, maturidade, CCF (K2), modelos IRB vs. STD e LGDs |
| `PTAX_COE_PROXY`| Oculta | Cotações PTAX de 10 moedas, histórico Selic/Remuneração Livre de Risco, CoE mensal acumulado e Fator Pymes |
| `EAD DERIVATIVO`| Visível | Cálculo SA-CCR para derivativos: $1.4 \times (\text{RC} + \text{AddOn})$ com fatores supervisórios por classe de ativo |
| `Portfolio` | Visível | Simulação em lote com operações reais cadastradas e cálculo consolidado ponderado pelo RWA |
| `BASE_CLIENTES` | Oculta | Base cadastral histórica de clientes (277.498 linhas) com histórico de RWA 12m, BDI e LE |

---

## 2. Parâmetros Extraídos do Oráculo

### 2.1 Segmentos, Eficiência Operacional e Carga Tributária
* **Capital Regulatório ($k_{\text{reg}}$):** $15.0\%$ do $\text{RWA}_{\text{Total}}$.
* **Remuneração de Capital ($k_{\text{rem}}$):** $12.9\%$ do $\text{RWA}_{\text{Total}} \times r_{\text{livre}, m}$ (a partir de 2025: $100\%$ da base; antes de 2025: $85\%$).
* **Custo de Capital Próprio ($\text{CoE}_{\text{ano}}$):** $14.70\%$ a.a. $\implies \text{CoE}_m = (1 + 0.147)^{1/12} - 1 \approx 1.149472\%$.
* **Taxa de Remuneração de Recursos Livres ($r_{\text{livre}}$):** $1.90\%$ a.a.

| Segmento | Cost-to-Income ($\text{COI}$) | Alíquota de Impostos ($\tau_{\text{imp}}$) | Modelo de RWA Padrão | Multiplicador IRB |
| :--- | :---: | :---: | :---: | :---: |
| `Corporate` | $12.74\%$ | $33.82\%$ | IRB (exceto Stand By e Ciclo Estendido) | $1.0 \times \text{Fator}_{\text{Pymes}}$ |
| `SCIB` | $25.33\%$ | $33.47\%$ | IRB (exceto Stand By, Banco, Proj Fin) | $1.10$ |
| `GIU` | $24.15\%$ | $35.21\%$ | STD | — |
| `Universidades` | $20.97\%$ | $35.00\%$ | STD | — |
| `E3` | $24.31\%$ | $35.95\%$ | STD | — |
| `Private` | $44.46\%$ | $35.47\%$ | STD | — |

### 2.2 Fator Pymes e Large Corporate
* **Fator Pymes ($\text{Fator}_{\text{SME}}$):**
  * Faturamento $\le \text{R\$ } 2.500.000$: $76.19\%$ ($0.7619$)
  * Faturamento $> \text{R\$ } 2.500.000$: $85.00\%$ ($0.8500$)
* **Large Corporate:** Faturamento $> 500\text{ MM EUR} \implies \text{LGD}_{\text{F-IRB}} = 40.0\%$ e $\text{CCF}_{\text{revolving}} = 0\%$.

### 2.3 Garantias Financeiras e Haircuts
* **Descasamento Cambial:** Se $\text{Moeda}_{\text{garantia}} \neq \text{Moeda}_{\text{operação}}$, adiciona-se $+11.31\%$ ao haircut base.
* Tabela de Haircuts Base:
  * CDB / CDI / Poupança / Compromissada / Depósito Exterior / LCA / LCI / LF: $\text{Haircut} = 0.0\%$ ($\text{Mitigação} = 100\%$)
  * Títulos Públicos Federais: $\text{Haircut} = 5.65\%$ ($\text{Mitigação} = 94.35\%$)
  * Ações Listadas em Bolsa: $\text{Haircut} = 21.21\%$ ($\text{Mitigação} = 78.79\%$)
  * Fundos de Renda Fixa / Eurobonds: $\text{Haircut} = 21.21\%$ ($\text{Mitigação} = 78.79\%$)
  * CRI (Certificado de Recebíveis Imobiliários): $\text{Haircut} = 33.92\%$ ($\text{Mitigação} = 66.08\%$)
  * Fundos Custodiados em Terceiros: $\text{Haircut} = 35.35\%$ ($\text{Mitigação} = 64.65\%$)

### 2.4 Fatores Supervisórios SA-CCR (Derivativos)
$$\text{EAD}_{\text{Deriv}, t} = 1.4 \times (\text{RC}_t + \text{AddOn}_t)$$
$$\text{AddOn}_t = \text{SF} \times \text{Duration}_t \times \text{Horizon}_t \times \text{Notional}_t$$
* **Fatores Supervisórios ($\text{SF}$):**
  * Juros (Rates): $0.50\%$
  * Câmbio (FX): $4.00\%$
  * Commodities (Agro / Oil & Gas): $18.00\%$
  * Outros (Índices Acionários): $20.00\%$
  * Ações (Single Stocks): $32.00\%$
* **Duration Supervisória de Juros:**
  $$\text{Duration}_t = \min\left(5, \frac{1 - e^{-0.05 \cdot \frac{N - t}{12}}}{0.05}\right)$$
  (Para as demais classes de ativos, $\text{Duration} = 1.0$).
* **Horizonte Supervisório:**
  $$\text{Horizon}_t = \sqrt{\min\left(1, \frac{N - t}{12}\right)}$$
* **RC (Replacement Cost):** Se a operação é tipo "REC", $\text{RC} = \text{Notional} \times 35.5\%$; caso contrário, $\text{RC} = \text{Notional}$.

---

## 3. Mapeamento das Equações de Fluxo e DRE Gerencial (`FLUXO`)

Para cada mês $t \in [1, N]$:

1. **Juros Mensais:**
   $$r_m = (1 + S_{\text{ano}})^{1/12} - 1, \quad \text{Juros}_t = \text{SaldoIni}_t \times r_m$$
2. **Amortização e Saldo Devedor:**
   $$\text{SaldoAtualizado}_t = \text{SaldoIni}_t + \text{Juros}_t$$
   $$\text{SaldoFim}_t = \max(0, \text{SaldoAtualizado}_t - \text{Prestação}_t) = \max(0, \text{SaldoIni}_t - \text{Amort}_t)$$
3. **EAD de Crédito:**
   $$\text{EAD}_t = \text{SaldoIni}_t \times \text{CCF} + \text{LimiteNaoUtilizado}_t \times \text{CCF}_{\text{limite}}$$
4. **Maturidade Efetiva ($M_t$):**
   * Corporate: $M_t = \min\left(5, \max\left(1, \frac{N - t + 1}{12}\right)\right)$
   * SCIB: $M_t = \begin{cases} \frac{N - t + 1}{12} & \text{se } N - t + 1 \le 12 \\ 2.5 & \text{se } N - t + 1 > 12 \end{cases}$
5. **Correlação IRB ($R$):**
   $$R_{\text{base}} = 0.12 \times \frac{1 - e^{-50 \cdot \text{PD}}}{1 - e^{-50}} + 0.24 \times \left(1 - \frac{1 - e^{-50 \cdot \text{PD}}}{1 - e^{-50}}\right)$$
   Se Faturamento $\le 50\text{ MM EUR}$:
   $$R = R_{\text{base}} - 0.04 \times \left(1 - \frac{\min(50, \max(5, \text{Faturamento})) - 5}{45}\right)$$
   Caso contrário: $R = R_{\text{base}}$.
6. **Ajuste de Maturidade ($b$):**
   $$b = \left[0.11852 - 0.05478 \cdot \ln(\text{PD})\right]^2$$
7. **Ponderador de Risco IRB ($K_t$) e RWA Crédito:**
   $$K_t = \left[ \text{LGD}_{\text{mitigada}, t} \cdot \Phi\left( \frac{\Phi^{-1}(\text{PD}) + \sqrt{R} \cdot \Phi^{-1}(0.999)}{\sqrt{1 - R}} \right) - \text{PD} \cdot \text{LGD}_{\text{mitigada}, t} \right] \cdot \frac{1 + (M_t - 2.5) \cdot b}{1 - 1.5 \cdot b}$$
   $$\text{RWA}_{\text{Cred}, t} = K_t \times 12.5 \times \text{EAD}_t \times \text{Fator}_{\text{Escalar}} \times \text{Multiplicador}_{\text{Seg}}$$
   Onde $\text{Fator}_{\text{Escalar}} = 1.00$ a partir de 2025 (ou $1.06$ pré-2025), e $\text{Multiplicador}_{\text{Seg}} = 1.10$ para SCIB ou $\text{Fator}_{\text{SME}}$ para Corporate.
8. **RWA Operacional:**
   $$\text{RWA}_{\text{Op}, t} = \begin{cases} 0 & \text{se Derivativo puro} \\ \dfrac{\text{SaldoIni}_t \times 0.15 \times 0.035 \times 12.5}{3} & \text{caso contrário} \end{cases}$$
9. **RWA Total:**
   $$\text{RWA}_{\text{Total}, t} = \text{RWA}_{\text{Cred}, t} + \text{RWA}_{\text{Op}, t}$$
10. **PDD e Provisão IFRS 9:**
    $$\text{ECL}_t = \text{SaldoDevedor}_t \times \text{PD}_{\text{IFRS9}} \times \text{LGD}_{\text{IFRS9, mitigada}, t}$$
    $$\text{PDD}_t = -(\text{ECL}_t - \text{ECL}_{t-1}) \quad (\text{com } \text{ECL}_0 = 0)$$
11. **DRE Mensal:**
    * $\text{MOB}_t = \text{Juros}_t + \text{Fees}_t$
    * $\text{MOL}_t = \text{MOB}_t - \text{PDD}_t$
    * $\text{Gastos}_t = \text{MOB}_t \times \text{COI}$
    * $\text{BAI}_t = \text{MOL}_t - \text{Gastos}_t$
    * $\text{RemK}_t = \text{RWA}_{\text{Total}, t} \times 0.129 \times r_{\text{livre}, m}$
    * $\text{Imp}_t = (\text{BAI}_t + \text{RemK}_t) \times \tau_{\text{imp}}$
    * $\text{BDI}_t = \text{BAI}_t + \text{RemK}_t - \text{Imp}_t$
    * $\text{CapReg}_t = 0.15 \times \text{RWA}_{\text{Total}, t}$
    * $\text{LE}_t = \text{BDI}_t - (\text{CapReg}_t \times \text{CoE}_m)$
12. **Indicadores Anualizados:**
    $$\text{RoRWA} = \frac{\text{BDI}_{\text{Anualizado}}}{\overline{\text{RWA}_{\text{Total}}}}, \quad \text{ROAE} = \frac{\text{BDI}_{\text{Anualizado}}}{\overline{\text{CapReg}}} = \frac{\text{RoRWA}}{0.15}$$

---

## 4. Casos de Teste Reais Extraídos da Folha de Cálculo (Golden Master)

Extraídos diretamente da aba `Portfolio` do arquivo Excel:

### Caso 1: Operação SCIB (Comex 1.000.000 BRL, 12 Meses Bullet)
* **Inputs:**
  * Segmento: `SCIB`
  * Rating Interno: `6.0` ($\text{PD}_{\text{SCIB}} = 0.223499\%$, $\text{PD}_{\text{IFRS9}} = 0.164251\%$)
  * Produto: `Comex` (IRB, $\text{LGD} = 0.40$ por Large Corporate)
  * Principal: `1.000.000,00 BRL`
  * Prazo: `12 meses` (Amortização: Bullet, Carência: 0)
  * Spread: `1.50% a.a.`
  * Large Corporate: `SIM`
* **Outputs Esperados do Excel:**
  * $\text{RWA}_{\text{Total Médio}} = 293.695,43 \text{ BRL}$
  * $\text{BDI}_{\text{Ano 1}} = 11.667,71 \text{ BRL}$
  * $\text{RoRWA}_{\text{Ano 1}} = 3.9727\%$ ($0.03972722976$)
  * $\text{ROAE}_{\text{Ano 1}} = 26.4848\%$ ($0.26484819842$)

### Caso 2: Operação Corporate (Comex 1.000.000 BRL, 12 Meses Bullet)
* **Inputs:**
  * Segmento: `Corporate`
  * Rating Interno: `6.0` ($\text{PD}_{\text{Corporate}} = 0.801427\%$, $\text{PD}_{\text{IFRS9}} = 0.164251\%$)
  * Produto: `Comex` (IRB, $\text{LGD} = 0.40$ por Large Corporate)
  * Principal: `1.000.000,00 BRL`
  * Prazo: `12 meses` (Amortização: Bullet, Carência: 0)
  * Spread: `1.50% a.a.`
  * Large Corporate: `SIM`
* **Outputs Esperados do Excel:**
  * $\text{RWA}_{\text{Total Médio}} = 564.693,05 \text{ BRL}$
  * $\text{BDI}_{\text{Ano 1}} = 14.534,48 \text{ BRL}$
  * $\text{RoRWA}_{\text{Ano 1}} = 2.5739\%$ ($0.02573871830$)
  * $\text{ROAE}_{\text{Ano 1}} = 17.1591\%$ ($0.17159145533$)

### Caso 3: Portfólio Consolidado (Casos 1 e 2 Juntos)
* **Outputs Esperados do Excel:**
  * $\text{RWA}_{\text{Total Médio Portfólio}} = 858.388,49 \text{ BRL} \ (= 293.695,43 + 564.693,05)$
  * $\text{BDI}_{\text{Total Portfólio}} = 26.202,18 \text{ BRL} \ (= 11.667,71 + 14.534,48)$
  * $\text{RoRWA}_{\text{Portfólio}} = 3.0525\%$ ($0.03052485186$)
