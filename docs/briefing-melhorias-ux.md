# Contexto de UI/UX — CalcRent Corporate (Para Ideação e Refinamento no Gemini)

Use este documento como contexto inicial em uma conversa com o Gemini para planejar melhorias de **usabilidade, clareza visual, fluxo do usuário (banker / analista de pricing) e experiência nas telas** antes de trazer o plano de implementação de volta para o projeto.

---

## 1. Visão Geral do Sistema

- **Nome:** CalcRent Corporate (Precificação e Rentabilidade Ajustada ao Risco de Crédito — Banco de Atacado).
- **Público-alvo principal:** Gerentes de Relacionamento (Bankers) e Analistas de Inteligência Comercial / Pricing (Atacado — foco em **Corporate** e **SCIB**).
- **Objetivo de negócio:** Permitir simular rapidamente uma operação de crédito ou derivativo, enxergar na hora se ela cria valor (**RoRWA ≥ 2,20%**, **ROAE ≥ 14,70%**, **EVA > 0**) e testar alavancas comerciais (garantias, prazo, amortização, spread, fees ou pacote de relacionamento) sem precisar esperar um comitê ou cálculos manuais.
- **Stack atual (importante manter):**
  - **Next.js 16 (App Router)** + **React 19** + **TypeScript (`strict: true`)**
  - **Tailwind CSS v4** + **shadcn/ui** (`@base-ui/react`) — tema escuro e claro (`next-themes`)
  - **Recharts** para gráficos interativos
  - **Arquitetura isolada:** O motor matemático fica em `src/engine/` (100% puro, testado por 222 testes automatizados e tolerância `< 10⁻⁶`). **As melhorias devem ser focadas em UI/UX, organização das telas, componentes visuais e fluxos — sem alterar as fórmulas do motor.**

---

## 2. Mapa das 4 Telas Atuais do Sistema

### Tela 1 — Simulador Individual (`/`)
- **Layout atual:** Split-pane (painel esquerdo fixo de `420px` para inputs + painel direito fluido para resultados), dentro de um App Shell com Sidebar recolhível.
- **Painel de Entrada (Esquerda):**
  - **5 Presets em 1 clique** (ex.: Corporate Bullet, Giro Garantia USD, Swap Juros SA-CCR, SME Pymes, SCIB Comex).
  - **Acordeões / seções de formulário:**
    1. Dados da Operação (Segmento, Produto — 40 opções, Rating — 0,1 a 9,3, Valor Principal, Moeda, Faturamento/Porte, Large Corporate).
    2. Cronograma & Taxas (Prazo 1–180 meses, Carência, Sistema de Amortização — 7 tipos + Modal de Amortização Irregular, Spread a.a., Fees/Comissões, Limite Não Utilizado).
    3. Garantias Financeiras (até 3 colaterais simultâneos com tipo, valor e moeda — com alerta automático de descasamento cambial `+11,31%`), Garantia Não Financeira e Garantia Pessoal (Aval/Fiança com rating do garantidor).
    4. Derivativos SA-CCR (quando aplicável: Classe de Risco, Notional, MtM).
- **Painel de Resultado (Direita):**
  - **Semáforo de Decisão** (Verde `≥ 2,20%`, Âmbar `1,50%–2,19%`, Vermelho `< 1,50%`) + **6 KPI Cards** (`RoRWA`, `ROAE`, `RORAC`, `EVA`, `RWA Médio`, `BDI Total`).
  - **Abas de Visualização:**
    1. *Gráficos (Recharts):* Evolução mensal de Saldo Devedor × RWA × Capital Regulatório e composição de receita/margem.
    2. *DRE Anual:* Cascata anual (MOB, PDD, COI, BAI, RemK, Impostos, BDI, Custo de Capital, EVA).
    3. *Fluxo Mensal:* Tabela completa mês a mês + botão de **Exportação CSV** (23 colunas prontas para Power BI).

### Tela 2 — Portfólio Multi-Operações (`/portfolio`)
- Permite montar um pacote/cesta com várias operações juntas (ex.: um Comex SCIB + um Giro Corporate + um Swap SA-CCR).
- Mostra os **KPIs consolidados ponderados pelo RWA** do pacote inteiro (`RWA Total`, `BDI Total`, `RoRWA Ponderado`, `ROAE`, `EVA Total`) e permite editar operações inline, duplicar ou remover.

### Tela 3 — Relacionamento do Cliente (`/relacionamento`)
- Compara a **Carteira Atual (12m)** de um grupo econômico com a **Nova Operação / Pacote** proposta.
- Exibe o **Impacto Marginal** em *basis points* (ex.: ROAE subindo de `12,33%` para `15,08%`, `+275 bps`) para embasar defesa em comitê de crédito/pricing.

### Tela 4 — Auditoria & Parâmetros (`/auditoria`)
- Executa **10 verificações matemáticas/contábeis ao vivo** (conservação de principal, cascata DRE, `Σ PDD = 0`, limites de Basileia, SA-CCR, descasamento cambial).
- Exibe tabelas pesquisáveis dos parâmetros vigentes (101 ratings, 40 produtos, fatores SA-CCR, garantias e moedas).

---

## 3. Pontos de Atenção Atuais (Onde Podemos Melhorar Muito a UX)

1. **Densidade do Painel de Inputs (`/`):** Há muitos campos técnicos (40 produtos, garantias, carência, SA-CCR, porte). Para um usuário novo ou um banker com pressa, pode parecer "formulário técnico demais".
2. **Descoberta de Alavancas Comerciais:** Quando a operação fica **Âmbar** ou **Vermelho**, o usuário hoje precisa testar manualmente "e se eu subir o spread?" ou "e se eu pedir 50% de CDI?". Um assistente visual de *breakeven* ou botões de "Simular Alavanca" deixaria a tela muito mais inteligente.
3. **Hierarquia Visual e Leitura Rápida:** Destacar ainda mais o "Veredito Executivo" no topo (Aprovada / Otimizar / Reestruturar) e deixar explicações em linguagem de negócio (tooltips amigáveis para RWA, RoRWA, RORAC, EVA, Haircut FX).
4. **Fluxo entre Telas:** Facilitar enviar uma operação simulada em `/` diretamente para `/portfolio` ou `/relacionamento` em 1 clique, sem redigitar.
5. **Visualização em Telas Menores / Apresentação Executiva:** Garantir que o layout fique limpo e respirável tanto em notebooks (`1366×768` / `1440×900`) quanto em monitores grandes.

---

## 4. Minhas Dicas e Ideias de Melhoria (Preencha aqui antes de enviar ao Gemini!)

> Escreva abaixo o que você sentiu usando as telas e o que gostaria de mudar:

- **Tela 1 (Simulador `/`):**
  - [ ] *(ex.: quero um modo "Simples" vs "Avançado" nos inputs...)*
  - [ ] *(ex.: quero um botão "Calcular Spread Mínimo (Breakeven)"...)*
  - [ ] ...
- **Tela 2 (Portfólio `/portfolio`):**
  - [ ] ...
- **Tela 3 (Relacionamento `/relacionamento`):**
  - [ ] ...
- **Tela 4 (Auditoria `/auditoria`):**
  - [ ] ...
- **Visual Geral / Cores / Navegação:**
  - [ ] *(ex.: identidade visual, tamanhos de fonte, gráficos, tooltips...)*

---

## 5. Prompt Pronto para Colar no Gemini

Copie e cole este documento junto com o comando abaixo na sua conversa com o Gemini:

> **"Atue como um Product Designer Sênior (UX/UI) especialista em plataformas financeiras institucionais (Bloomberg, Itaú BBA, Bradesco Atacado, BTG). Com base no contexto acima e nas minhas dicas da Seção 4, proponha um plano prático de melhorias de interface e experiência do usuário para o CalcRent Corporate usando exclusivamente componentes `shadcn/ui`, Tailwind CSS v4 e Recharts, sem alterar a lógica do motor matemático (`src/engine/`).**
>
> **Organize a resposta em:**
> **1. Diagnóstico rápido de UX (o que mais gera fricção hoje);**
> **2. Melhorias priorizadas por tela (`/`, `/portfolio`, `/relacionamento`, `/auditoria`), divididas em 'Ganhos Rápidos (Quick Wins)' e 'Evoluções de Alto Impacto';**
> **3. Wireframe textual (layout ASCII) das mudanças propostas na tela principal;**
> **4. Checklist técnico objetivo (pronto para eu entregar ao meu agente de código implementar)."**
