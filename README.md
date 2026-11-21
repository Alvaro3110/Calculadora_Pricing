# CalcRent Corporate — Calculadora de Precificação e Rentabilidade Ajustada ao Risco

Aplicação web institucional para simulação de crédito corporativo, derivativos, leasing e portfólios, calculando **RWA (IRB/STD/Operacional)**, **PDD (IFRS 9)**, **Capital Econômico (CER)**, **DRE Gerencial (MOB, MOL, BAI, BDI)**, **RoRWA**, **ROAE**, **RORAC** e **Lucro Econômico (EVA)**.

Este repositório foi estruturado com **Harness Engineering** para desenvolvimento autônomo no **Antigravity** a partir do zero, utilizando:
1. **Planilha Excel de Apoio (`reference/`)** como *Ground-Truth Oracle* para extração de parâmetros e validação matemática.
2. **MCP `shadcn`** para descoberta, instalação e composição padronizada da interface.
3. **Harness Determinístico (`npm run harness`)** com *Guides* (regras arquiteturais) e *Sensors* (invariantes contábeis, linter estrutural e testes *Golden Master*).

---

## 1. Preparação do Ambiente Antes de Iniciar o Antigravity

Crie uma pasta vazia para o projeto (ex.: `calcrent-corporate/`) e organize os arquivos iniciais exatamente nesta estrutura antes de abrir o **Antigravity**:

```text
calcrent-corporate/
├── GEMINI.md                                  # Regras globais e loop operacional do agente
├── README.md                                  # Este guia de inicialização
├── docs/
│   ├── 01-HARNESS-ENGINEERING.md              # Arquitetura de Guides, Sensors e estado do agente
│   ├── 02-EXCEL-ORACLE-AND-MATH.md            # Extrator da planilha e especificações matemáticas
│   ├── 03-SHADCN-MCP-UI-ARCHITECTURE.md       # Protocolo MCP shadcn e design das telas
│   └── 04-BOOTSTRAP-AND-FEATURES.md           # Checklist de bootstrap e feature_list.json inicial
└── reference/
    └── CalcRent_Corporate_V20250507_1600.xlsx # Planilha Excel de apoio (ou versão .xlsb)
```

> **Nota sobre o arquivo Excel de apoio:** Coloque o arquivo `CalcRent_Corporate_V20250507_1600.xlsx` (convertido no LibreOffice/Excel ou o `.xlsb` original) dentro da pasta `reference/`. O Antigravity executará um script determinístico para extrair as tabelas reais (`BASE_PD_LGD`, `BASE_FINAL`, `BASE_PRODUTO`, `PTAX_COE_PROXY`, `BASE_CLIENTES`) e validar as fórmulas contra as abas `FLUXO` e `RESULTADO`.

---

## 2. Arquitetura do Harness de Desenvolvimento

```mermaid
flowchart LR
    subgraph GUIDES["1. Guides (Controle Preventivo)"]
        G1["GEMINI.md + docs/<br/>(Progressive Disclosure)"]
        G2["feature_list.json<br/>(Escopo Atômico)"]
        G3["MCP shadcn<br/>(Componentes Oficiais)"]
        G4["reference/*.xlsx<br/>(Oracle Paramétrico)"]
    end

    subgraph AGENT["2. Loop do Agente (Antigravity)"]
        A1["1. Ler Estado & Git Log"]
        A2["2. Escolher 1 Feature"]
        A3["3. Implementar Código"]
        A4["4. Atualizar Progresso & Commit"]
        A1 --> A2 --> A3 --> A4
    end

    subgraph SENSORS["3. Sensors (Verificação Determinística)"]
        S1["tsc --noEmit<br/>(Tipagem Estrita)"]
        S2["check-architecture.mjs<br/>(Fronteiras & UI Rules)"]
        S3["Vitest Invariants<br/>(Identidades Contábeis)"]
        S4["Excel Golden Master<br/>(Divergência < 1e-6)"]
    end

    GUIDES --> AGENT
    A3 --> SENSORS
    SENSORS -- "Falha (Verbose Error)" --> A3
    SENSORS -- "100% Pass" --> A4
```

---

## 3. Como Iniciar o Antigravity (Prompt de Bootstrap)

1. Abra a pasta `calcrent-corporate/` no **Antigravity**.
2. Certifique-se de que o servidor **MCP `shadcn`** está ativo nas configurações de ferramentas do IDE.
3. Envie o seguinte comando inicial no chat do Antigravity:

```text
Você está iniciando este projeto do zero. Leia GEMINI.md e todos os arquivos em docs/.
Execute primeiro a Fase 0 (Bootstrap e Extração do Oracle Excel em reference/) descrita em docs/04-BOOTSTRAP-AND-FEATURES.md, gere os arquivos de controle do harness (feature_list.json, agent-progress.txt, scripts/init.sh, scripts/check-architecture.mjs) e valide o ambiente com npm run harness antes de iniciar a primeira feature.
```