# Diagnóstico do Motor Temporal de Pricing

## Evidências da quebra temporal no código anterior

1. O motor calculava um único bloco de métricas e não executava loop anual explícito.
2. A saída agregada era baseada em um único cenário sem cronograma de amortização/saldo médio por ano.
3. Como consequência, os dados enviados para apresentação não diferenciavam Ano 1..Ano 5 no núcleo de cálculo.

## Limitação de análise direta do Excel neste ambiente

A planilha `CalcRent_Corporate_V20250507_1600.xlsb` exige leitor específico (`pyxlsb`/ferramenta compatível) não disponível neste runner sem acesso às dependências necessárias. Por isso, a engenharia temporal foi implementada com regras financeiras auditáveis e explícitas, prontas para calibração final célula-a-célula quando a extração da planilha estiver habilitada.

## Correção aplicada no motor

- Implementado loop anual explícito (`Ano 1` a `Ano 5`) no núcleo do motor.
- Incluído cronograma temporal com amortização anual linear para produzir:
  - saldo médio anual;
  - receita, funding, perdas, capital, impostos e ROAE por ano.
- Implementado `TOTAL` como agregação explícita:
  - somatório para componentes monetários;
  - ROAE total como razão entre lucro distribuível total e capital regulatório total (média ponderada por capital).

## Próximo passo de aderência ao Excel (<0,1%)

Ao habilitar leitura da `.xlsb`, mapear aba a aba:
- convenção de cronograma (bullet/SAC/price);
- bases de anualização;
- critérios exatos de totalização por linha;
- arredondamentos intermediários por célula.
