# Revisão Crítica de Cálculos (Excel → Motor) com COE

## Escopo da revisão

- Motor de cálculo (`pricing_app/engine/precificacao.py` e integração de fluxo).
- UI/UX mantida sem mudança estrutural (somente consumo de output do motor).

## Limitação de auditoria célula-a-célula neste runner

A leitura direta de fórmulas/valores calculados do `CalcRent_Corporate_V20250507_1600.xlsb` depende de `pyxlsb` disponível em runtime. Neste ambiente, a instalação/leitura está bloqueada por proxy de pacotes, logo a validação completa célula-a-célula ficou pendente para execução no ambiente alvo.

## Classificação dos cálculos do motor

| Cálculo | Classificação | Observação |
|---|---|---|
| Fluxo (amortização/prestação) | ⚠️ Parcialmente aderente | Leitura `.xlsb` pronta no código, porém sem validação local por indisponibilidade de `pyxlsb`. |
| Crédito / Accrual / Risk Free | ✔️ Aderente (ao modelo implementado) | Derivado diretamente de saldo médio e taxas de entrada. |
| PDD / MOL / Impostos | ✔️ Aderente (ao modelo implementado) | Fórmulas explícitas e auditáveis por período. |
| ROAE | ✔️ Aderente (ao modelo implementado) | Razão entre lucro econômico e capital, totalizado por média ponderada de capital. |
| Margem (`MC Total Operação`) | ✔️ Aderente (ao modelo implementado) | `Crédito - COE` por período, com totalização soma. |
| COE | ✔️ Aderente (novo bloco explícito) | Decomposição explícita: funding + PDD + opex + impostos + custo de capital. |

## Definição implementada de COE

```python
def calcular_coe(ctx, ano):
    return risk_free + pdd + operacional + impostos + custo_capital
```

No código:
- `Risk Free` = funding
- `PDD` = perda esperada
- `Operacional` = opex
- `Impostos` = imposto sobre base positiva
- `Custo de Capital` = remuneração do capital

## Evidências de consistência incluídas em testes

- `COE == Risk Free + PDD + Operacional + Impostos + Rem. Capital`
- `MC Total Operação == Crédito - COE`
- `ROAE TOTAL == r.roae`

## Pendências para fechar aderência Excel (<0,1%)

1. Executar leitura da aba/fórmulas da planilha no ambiente com `pyxlsb` funcional.
2. Comparar linha-a-linha Python vs Excel para Fluxo, COE, Margem e ROAE.
3. Registrar diferenças residuais somente de arredondamento intermediário.
