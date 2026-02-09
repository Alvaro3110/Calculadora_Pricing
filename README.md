# Calculadora_Pricing

Sistema Python para reengenharia de lógica de pricing originalmente presente no arquivo Excel `CalcRent_Corporate_V20250507_1600.xlsb`.

## Estrutura

```text
pricing_app/
│
├── data/
│   ├── parametros.py
│   ├── tabelas_risco.py
│   ├── tabelas_funding.py
│
├── engine/
│   ├── risco_credito.py
│   ├── capital.py
│   ├── margem.py
│   ├── roae.py
│   ├── precificacao.py
│
├── ui/
│   └── app.py
│
├── orchestrator.py
└── requirements.txt
```

## Como executar

```bash
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
streamlit run pricing_app/ui/app.py
```

> Se executar o Streamlit fora da raiz do repositório, o `ui/app.py` já ajusta `sys.path` automaticamente para localizar o pacote `pricing_app`.

## Observação importante

As tabelas de risco/funding presentes em `pricing_app/data` foram criadas como baseline técnico para o motor funcionar de ponta a ponta.
Para replicação fiel do Excel (divergência < 0.1%), substitua os valores de parâmetros e tabelas pelos extraídos da planilha oficial.
