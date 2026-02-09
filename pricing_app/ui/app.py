"""UI Streamlit para simulação de pricing."""

from __future__ import annotations

import sys
from importlib import import_module
from pathlib import Path

import pandas as pd
import streamlit as st

# Garante imports do pacote mesmo quando o Streamlit for iniciado fora da raiz do repositório.
CURRENT_FILE = Path(__file__).resolve()
PROJECT_ROOT = CURRENT_FILE.parents[2]
PACKAGE_PARENT = CURRENT_FILE.parents[1]
for path_candidate in (PROJECT_ROOT, PACKAGE_PARENT):
    path_str = str(path_candidate)
    if path_str not in sys.path:
        sys.path.insert(0, path_str)

funding_module = import_module("pricing_app.data.tabelas_funding")
risco_module = import_module("pricing_app.data.tabelas_risco")
orchestrator_module = import_module("pricing_app.orchestrator")

curva_funding = funding_module.curva_funding
tabela_rating_pd = risco_module.tabela_rating_pd
tabela_segmento_lgd = risco_module.tabela_segmento_lgd
executar_pricing = orchestrator_module.executar_pricing

st.set_page_config(page_title="Pricing Engine", layout="wide")
st.title("Motor de Pricing Corporativo")

col1, col2, col3 = st.columns(3)
with col1:
    ead = st.number_input("EAD (R$)", min_value=1_000.0, value=1_000_000.0, step=50_000.0)
    prazo_meses = st.number_input("Prazo (meses)", min_value=1, max_value=120, value=24)
with col2:
    ratings = tabela_rating_pd()["rating"].tolist()
    rating = st.selectbox("Rating", options=ratings, index=3)
    segmentos = tabela_segmento_lgd()["segmento"].tolist()
    segmento = st.selectbox("Segmento", options=segmentos, index=0)
with col3:
    spread = st.number_input("Spread anual (%)", min_value=0.01, value=10.0, step=0.1) / 100

if st.button("Simular", type="primary"):
    resultado = executar_pricing(
        ead=float(ead),
        rating=str(rating),
        segmento=str(segmento),
        prazo_meses=int(prazo_meses),
        spread_anual=float(spread),
    )
    r = resultado.to_dict()

    st.subheader("Resultados")
    st.dataframe(
        pd.DataFrame(
            {
                "Métrica": list(r.keys()),
                "Valor": list(r.values()),
            }
        ),
        use_container_width=True,
    )

    st.subheader("Flags de Aprovação")
    st.write(f"Viável economicamente: {'✅' if resultado.flag_viabilidade else '❌'}")
    st.write(f"ROAE >= meta: {'✅' if resultado.flag_roae_meta else '❌'}")
    st.write(f"Margem líquida positiva: {'✅' if resultado.flag_margem_positiva else '❌'}")

with st.expander("Tabelas-base (debug)"):
    st.write("Tabela de risco")
    st.dataframe(tabela_rating_pd(), use_container_width=True)
    st.write("Tabela de LGD")
    st.dataframe(tabela_segmento_lgd(), use_container_width=True)
    st.write("Curva de funding")
    st.dataframe(curva_funding(), use_container_width=True)
