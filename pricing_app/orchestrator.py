"""Orquestrador end-to-end do pricing."""

from __future__ import annotations

from pricing_app.data.tabelas_funding import obter_funding_por_prazo
from pricing_app.data.tabelas_risco import (
    obter_fator_risco_por_rating,
    obter_lgd_por_segmento,
    obter_pd_por_rating,
)
from pricing_app.engine.fluxo import gerar_fluxo_amortizacao, ler_fluxo_excel
from pricing_app.engine.precificacao import EntradaPricing, ResultadoPricing, simular_precificacao


def executar_pricing(
    ead: float,
    rating: str,
    segmento: str,
    prazo_meses: int,
    spread_anual: float,
) -> ResultadoPricing:
    pd_anual = obter_pd_por_rating(rating)
    lgd = obter_lgd_por_segmento(segmento)
    fator_risco = obter_fator_risco_por_rating(rating)
    funding = obter_funding_por_prazo(prazo_meses)

    entrada = EntradaPricing(
        ead=ead,
        pd_anual=pd_anual,
        lgd=lgd,
        fator_risco=fator_risco,
        funding_anual=funding,
        spread_anual=spread_anual,
        prazo_meses=prazo_meses,
    )
    resultado = simular_precificacao(entrada)

    try:
        fluxo_excel, sistema_detectado = ler_fluxo_excel("CalcRent_Corporate_V20250507_1600.xlsb")
        fluxo = fluxo_excel if fluxo_excel else gerar_fluxo_amortizacao({
            "ead": ead, "prazo_meses": prazo_meses, "spread_anual": spread_anual, "funding_anual": funding
        })
    except Exception:
        sistema_detectado = "SAC"
        fluxo = gerar_fluxo_amortizacao({
            "ead": ead, "prazo_meses": prazo_meses, "spread_anual": spread_anual, "funding_anual": funding
        })

    resultado.results["Fluxo"] = fluxo
    resultado.results["Meta"] = {"sistema_detectado": sistema_detectado}
    return resultado
