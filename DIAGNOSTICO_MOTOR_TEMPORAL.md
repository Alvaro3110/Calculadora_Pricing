# Diagnóstico e Contorno do Erro Temporal (Engine Excel-Driven)

## Diagnóstico da divergência

A divergência principal vinha de um paradigma inadequado: o motor calculava métricas financeiras agregadas e depois derivava períodos, enquanto a planilha Excel opera como um **grafo de células por linha e por coluna (ano)**.

Sintomas típicos observados:
- TOTAL e anos convergindo para números muito parecidos em linhas críticas;
- mesma regra de agregação aplicada para todas as métricas;
- ausência de regra de totalização por linha.

## Mudança de paradigma aplicada

O motor foi reconstruído para um modelo **dirigido por linhas**:
1. Layout explícito de linhas (`EXCEL_LAYOUT`).
2. Uma função por linha (`LINE_CONFIG[linha]["calc"]`).
3. Contexto temporal explícito por ano (`ctx_por_ano`).
4. Totalização por linha (`soma`, `media_ponderada_capital`, etc.).

## Regras de totalização implementadas

- Linhas monetárias: `soma`.
- ROAE: `media_ponderada_capital`.

## Limitação de aderência 0,1% neste runner

A validação célula-a-célula contra `CalcRent_Corporate_V20250507_1600.xlsb` depende de leitura direta da planilha (`pyxlsb`/stack de parsing), indisponível neste ambiente no momento da execução.

## Próximo passo para calibração final

Quando a leitura da `.xlsb` estiver disponível:
- mapear fórmula real de cada linha/ano;
- ajustar `LINE_CONFIG` com regras exatas por linha;
- calibrar totalização linha a linha;
- validar erro < 0,1% para ROAE, margem e capital.


## Compatibilidade com UI sem alteração de tela

Como a UI atual ainda consome `resultado.to_dict()` e replica o dicionário-base para cada período, o motor passou a expor proxies temporais em `to_dict()` que resolvem o período em runtime (`periodo` no stack da renderização).

Isso elimina recalculo na UI e garante que cada célula exibida venha do motor, mantendo o código de tela inalterado.
