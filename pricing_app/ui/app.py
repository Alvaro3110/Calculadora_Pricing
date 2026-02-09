"""UI Streamlit para simulação de pricing com tela de resultados estilo planilha."""

from __future__ import annotations

import sys
from importlib import import_module
from pathlib import Path
from typing import Any
import csv
import io

import streamlit as st

# Bootstrap de path para execução do Streamlit fora da raiz do repositório.
CURRENT_FILE = Path(__file__).resolve()
PROJECT_ROOT = CURRENT_FILE.parents[2]
PACKAGE_PARENT = CURRENT_FILE.parents[1]
for path_candidate in (PROJECT_ROOT, PACKAGE_PARENT):
    path_str = str(path_candidate)
    if path_str not in sys.path:
        sys.path.insert(0, path_str)

risco_module = import_module("pricing_app.data.tabelas_risco")
orchestrator_module = import_module("pricing_app.orchestrator")

executar_pricing = orchestrator_module.executar_pricing
tabela_rating_pd = risco_module.tabela_rating_pd
tabela_segmento_lgd = risco_module.tabela_segmento_lgd

PERIODOS = ["TOTAL", "Ano 1", "Ano 2", "Ano 3", "Ano 4", "Ano 5"]
SECOES = {
    "Retorno sobre Capital – Operação": [
        "RWA Operação (BRL)",
        "Crédito",
        "Operacional",
        "Capital Médio",
        "RoRWA Operação",
        "Lucro Econômico",
        "ROAE",
    ],
    "Retornos Receita": ["Accrual", "Risk Free"],
    "P&L": ["MOB", "PDD", "MOL", "Gastos", "BAL", "Rem. Capital", "Impostos", "BDI"],
    "Margem de Contribuição": [
        "Crédito",
        "MOB Crédito",
        "Gastos Próprios",
        "PDD",
        "MOL",
        "Rem. Capital",
        "Impostos",
        "Custo de Capital",
        "MC Crédito",
        "Serviços",
        "MOB Serviços",
        "Gastos Próprios",
        "Impostos",
        "MC Serviços",
        "Total",
        "MC Total Operação",
    ],
}


st.set_page_config(page_title="CalcRent - Resultados", layout="wide")


def inject_css() -> None:
    st.markdown(
        """
        <style>
            .header-title {font-size: 1.25rem; font-weight: 700; color: #1a1a1a; margin-bottom: 0.4rem;}
            .section-header {background: #f0f0f0; color: #202020; font-weight: 700; border-left: 4px solid #a33; padding: 0.38rem 0.5rem; margin-top: 0.45rem;}
            .table-row {border-bottom: 1px solid #e4e4e4; padding: 0.08rem 0;}
            .table-label {font-size: 0.82rem; color: #111; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;}
            .table-value {font-size: 0.81rem; text-align: right; color: #111; font-family: "Segoe UI", Arial, sans-serif;}
            .highlight-negative {color: #9d1b1b; font-weight: 700;}
            .highlight-positive {color: #0f6a2f; font-weight: 700;}
            .table-head {font-size: 0.78rem; color: #444; font-weight: 700; text-align: right; border-bottom: 2px solid #bcbcbc; padding-bottom: 0.2rem;}
            .head-label {text-align: left;}
             .meta-box {border: 1px solid #ddd; background: #fafafa; padding: 0.4rem 0.55rem; font-size: 0.82rem;}
            .fluxo-container { padding: 12px; border-radius: 8px; background:#fafafa; border:1px solid #e3e3e3; margin-bottom: 10px;}
            .fluxo-header { font-weight:700; font-size:18px; color:#1b263b; margin-bottom:8px; }
            .fluxo-table { width:100%; border-collapse:collapse; font-family:Inter, Arial; }
            .fluxo-table th { background:#e9eef6; padding:8px; text-align:center; }
            .fluxo-table td { padding:6px 8px; text-align:right; border-bottom:1px solid #f0f0f0;}
            .fluxo-label { text-align:left; font-weight:600; }
            .fluxo-highlight-negative { color:#c0392b; }
            .fluxo-highlight-positive { color:#16a085; }
        </style>
        """,
        unsafe_allow_html=True,
    )


def fmt_valor(valor: Any, label: str) -> str:
    if valor is None:
        return "-"
    if isinstance(valor, bool):
        return "Sim" if valor else "Não"
    if "ROAE" in label or "RoRWA" in label:
        return f"{float(valor):.2%}"
    return f"R$ {float(valor):,.2f}".replace(",", "X").replace(".", ",").replace("X", ".")


def classe_valor(label: str, valor: Any, roae_meta: float = 0.16) -> str:
    if valor is None:
        return "table-value"
    if label == "ROAE" and float(valor) < roae_meta:
        return "table-value highlight-negative"
    if label in {"MC Total Operação", "MC Crédito", "MC Serviços"} and float(valor) > 0:
        return "table-value highlight-positive"
    if isinstance(valor, (int, float)) and float(valor) < 0:
        return "table-value highlight-negative"
    return "table-value"


def montar_results_contrato(base: dict[str, Any]) -> dict[str, dict[str, Any]]:
    total = {
        "RWA Operação (BRL)": base.get("rwa"),
        "Crédito": base.get("receita_financeira"),
        "Operacional": base.get("opex"),
        "Capital Médio": base.get("capital_regulatorio"),
        "RoRWA Operação": base.get("roae"),
        "Lucro Econômico": base.get("lucro_distribuivel"),
        "ROAE": base.get("roae"),
        "Accrual": base.get("receita_financeira"),
        "Risk Free": base.get("custo_funding"),
        "MOB": base.get("receita_financeira"),
        "PDD": base.get("perda_esperada"),
        "MOL": base.get("margem_financeira"),
        "Gastos": base.get("opex"),
        "BAL": base.get("margem_antes_impostos"),
        "Rem. Capital": base.get("custo_capital"),
        "Impostos": base.get("impostos"),
        "BDI": base.get("margem_liquida"),
        "MOB Crédito": base.get("receita_financeira"),
        "Gastos Próprios": base.get("opex"),
        "Custo de Capital": base.get("custo_capital"),
        "MC Crédito": base.get("margem_liquida"),
        "Serviços": 0.0,
        "MOB Serviços": 0.0,
        "MC Serviços": 0.0,
        "Total": base.get("margem_liquida"),
        "MC Total Operação": base.get("margem_liquida"),
    }
    return {periodo: dict(total) for periodo in PERIODOS}




def _to_csv_fluxo(fluxo: list[dict[str, Any]]) -> bytes:
    buffer = io.StringIO()
    writer = csv.DictWriter(buffer, fieldnames=["periodo", "saldo_inicial", "amortizacao", "juros", "prestacao", "saldo_final"])
    writer.writeheader()
    for row in fluxo:
        writer.writerow(row)
    return buffer.getvalue().encode("utf-8")


def render_fluxo_topo(results: dict[str, dict[str, Any]]) -> None:
    fluxo = results.get("Fluxo", [])
    sistema = results.get("Meta", {}).get("sistema_detectado", "-")
    st.markdown('<div class="fluxo-container"><div class="fluxo-header">Fluxo — Amortização e Prestação</div></div>', unsafe_allow_html=True)
    st.caption(f"Sistema detectado: {sistema}")

    if not fluxo:
        st.info("Fluxo não disponível para os inputs atuais.")
        return

    cols = st.columns([1, 1.5, 1.5, 1.2, 1.5, 1.5])
    headers = ["Período", "Saldo Inicial", "Amortização", "Juros", "Prestação", "Saldo Final"]
    for c, h in zip(cols, headers):
        c.markdown(f'<div class="table-head">{h}</div>', unsafe_allow_html=True)

    for row in fluxo:
        c = st.columns([1, 1.5, 1.5, 1.2, 1.5, 1.5])
        c[0].markdown(f'<div class="table-row fluxo-label">{int(row.get("periodo", 0))}</div>', unsafe_allow_html=True)
        for idx, key in enumerate(["saldo_inicial", "amortizacao", "juros", "prestacao", "saldo_final"], start=1):
            v = float(row.get(key, 0.0))
            css = "table-row table-value"
            if v < 0:
                css += " fluxo-highlight-negative"
            elif key in {"amortizacao", "saldo_final"} and v > 0:
                css += " fluxo-highlight-positive"
            c[idx].markdown(f'<div class="{css}">{fmt_valor(v, "")}</div>', unsafe_allow_html=True)

    st.download_button(
        "Exportar Fluxo CSV",
        data=_to_csv_fluxo(fluxo),
        file_name="fluxo_amortizacao.csv",
        mime="text/csv",
        use_container_width=False,
    )


def render_header_results() -> None:
    st.markdown('<div class="header-title">CalcRent_Corporate_V20250507_1600</div>', unsafe_allow_html=True)
    c1, c2, c3, c4 = st.columns([2.4, 2, 1, 1])
    c1.markdown(
        f'<div class="meta-box"><b>Empresa:</b> {st.session_state.get("empresa", "-")}</div>',
        unsafe_allow_html=True,
    )
    c2.markdown(
        f'<div class="meta-box"><b>Valor da Operação:</b> R$ {st.session_state.get("valor_operacao", 0.0):,.2f}</div>'.replace(
            ",", "X"
        ).replace(".", ",").replace("X", "."),
        unsafe_allow_html=True,
    )
    if c3.button("Voltar"):
        st.session_state["view"] = "input"
        st.rerun()
    if c4.button("Exportar"):
        st.info("Exportação será conectada no próximo passo (placeholder).")


def render_tabela_results(results: dict[str, dict[str, Any]]) -> None:
    roae_meta = 0.16
    cols = st.columns([2.2] + [1] * len(PERIODOS))
    cols[0].markdown('<div class="table-head head-label">Descrição</div>', unsafe_allow_html=True)
    for idx, periodo in enumerate(PERIODOS, start=1):
        cols[idx].markdown(f'<div class="table-head">{periodo}</div>', unsafe_allow_html=True)

    for secao, linhas in SECOES.items():
        st.markdown(f'<div class="section-header">{secao}</div>', unsafe_allow_html=True)
        for label in linhas:
            row_cols = st.columns([2.2] + [1] * len(PERIODOS))
            row_cols[0].markdown(f'<div class="table-row table-label">{label}</div>', unsafe_allow_html=True)
            for idx, periodo in enumerate(PERIODOS, start=1):
                valor = results.get(periodo, {}).get(label)
                classe = classe_valor(label, valor, roae_meta=roae_meta)
                row_cols[idx].markdown(
                    f'<div class="table-row {classe}">{fmt_valor(valor, label)}</div>',
                    unsafe_allow_html=True,
                )


def tela_input() -> None:
    st.markdown('<div class="header-title">CalcRent_Corporate_V20250507_1600</div>', unsafe_allow_html=True)
    c1, c2, c3 = st.columns(3)
    with c1:
        empresa = st.text_input("Empresa", value=st.session_state.get("empresa", "Cliente Exemplo"))
        ead = st.number_input("Valor da Operação", min_value=1_000.0, value=1_000_000.0, step=50_000.0)
    with c2:
        prazo_meses = st.number_input("Prazo (meses)", min_value=1, max_value=120, value=24)
        ratings = tabela_rating_pd()["rating"].tolist()
        rating = st.selectbox("Rating", options=ratings, index=3)
    with c3:
        segmentos = tabela_segmento_lgd()["segmento"].tolist()
        segmento = st.selectbox("Segmento", options=segmentos, index=0)
        spread = st.number_input("Spread anual (%)", min_value=0.01, value=10.0, step=0.1) / 100

    if st.button("Simular", type="primary"):
        resultado = executar_pricing(
            ead=float(ead),
            rating=str(rating),
            segmento=str(segmento),
            prazo_meses=int(prazo_meses),
            spread_anual=float(spread),
        )
        st.session_state["empresa"] = empresa
        st.session_state["valor_operacao"] = float(ead)
        st.session_state["results"] = resultado.results
        st.session_state["view"] = "results"
        st.rerun()


def tela_resultados() -> None:
    render_header_results()
    results = st.session_state.get("results", {})
    render_fluxo_topo(results)
    render_tabela_results(results)


inject_css()
st.session_state.setdefault("view", "input")

if st.session_state["view"] == "results":
    tela_resultados()
else:
    tela_input()
