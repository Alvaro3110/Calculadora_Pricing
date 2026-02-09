"""Motor de precificação com solver de spread para meta de ROAE."""

from __future__ import annotations

from dataclasses import asdict, dataclass

from pricing_app.data.parametros import PARAMETROS_GLOBAIS
from pricing_app.engine.capital import calcular_capital_regulatorio, calcular_rwa, custo_capital_anual
from pricing_app.engine.margem import (
    custo_funding,
    custo_opex,
    impostos,
    margem_antes_impostos,
    margem_financeira,
    margem_liquida,
    receita_financeira,
)
from pricing_app.engine.risco_credito import perda_esperada
from pricing_app.engine.roae import calcular_roae, lucro_distribuivel


@dataclass(frozen=True)
class EntradaPricing:
    ead: float
    pd_anual: float
    lgd: float
    fator_risco: float
    funding_anual: float
    spread_anual: float


@dataclass(frozen=True)
class ResultadoPricing:
    perda_esperada: float
    rwa: float
    capital_regulatorio: float
    custo_capital: float
    receita_financeira: float
    custo_funding: float
    opex: float
    margem_financeira: float
    margem_antes_impostos: float
    impostos: float
    margem_liquida: float
    lucro_distribuivel: float
    roae: float
    spread_minimo: float
    preco_final_sugerido: float
    flag_viabilidade: bool
    flag_roae_meta: bool
    flag_margem_positiva: bool

    def to_dict(self) -> dict:
        return asdict(self)


def _metricas_sem_solver(entrada: EntradaPricing) -> dict:
    p = PARAMETROS_GLOBAIS
    perda = perda_esperada(entrada.pd_anual, entrada.lgd, entrada.ead)
    rwa = calcular_rwa(entrada.ead, entrada.fator_risco)
    capital = calcular_capital_regulatorio(rwa)
    custo_capital_valor = custo_capital_anual(capital, p.custo_capital)

    receita = receita_financeira(entrada.ead, entrada.spread_anual)
    funding = custo_funding(entrada.ead, entrada.funding_anual)
    opex = custo_opex(entrada.ead, p.opex_anual_pct_ead)

    margem_fin = margem_financeira(receita, funding, perda)
    margem_ai = margem_antes_impostos(margem_fin, opex, custo_capital_valor)
    impostos_valor = impostos(margem_ai, p.aliquota_imposto)
    margem_liq = margem_liquida(margem_ai, impostos_valor)

    lucro = lucro_distribuivel(margem_liq, p.payout)
    roae = calcular_roae(lucro, capital)

    return {
        "perda": perda,
        "rwa": rwa,
        "capital": capital,
        "custo_capital": custo_capital_valor,
        "receita": receita,
        "funding": funding,
        "opex": opex,
        "margem_fin": margem_fin,
        "margem_ai": margem_ai,
        "impostos": impostos_valor,
        "margem_liq": margem_liq,
        "lucro": lucro,
        "roae": roae,
    }


def simular_precificacao(entrada: EntradaPricing) -> ResultadoPricing:
    p = PARAMETROS_GLOBAIS
    m = _metricas_sem_solver(entrada)
    spread_min = resolver_spread_minimo_roae(entrada)

    flag_roae = m["roae"] >= p.roae_meta
    flag_margem = m["margem_liq"] > p.piso_margem_liquida
    flag_viabilidade = flag_roae and flag_margem

    return ResultadoPricing(
        perda_esperada=m["perda"],
        rwa=m["rwa"],
        capital_regulatorio=m["capital"],
        custo_capital=m["custo_capital"],
        receita_financeira=m["receita"],
        custo_funding=m["funding"],
        opex=m["opex"],
        margem_financeira=m["margem_fin"],
        margem_antes_impostos=m["margem_ai"],
        impostos=m["impostos"],
        margem_liquida=m["margem_liq"],
        lucro_distribuivel=m["lucro"],
        roae=m["roae"],
        spread_minimo=spread_min,
        preco_final_sugerido=entrada.funding_anual + spread_min,
        flag_viabilidade=flag_viabilidade,
        flag_roae_meta=flag_roae,
        flag_margem_positiva=flag_margem,
    )


def resolver_spread_minimo_roae(entrada: EntradaPricing) -> float:
    p = PARAMETROS_GLOBAIS

    def objetivo(spread: float) -> float:
        metricas = _metricas_sem_solver(
            EntradaPricing(
                ead=entrada.ead,
                pd_anual=entrada.pd_anual,
                lgd=entrada.lgd,
                fator_risco=entrada.fator_risco,
                funding_anual=entrada.funding_anual,
                spread_anual=spread,
            )
        )
        return metricas["roae"] - p.roae_meta

    low, high = p.spread_minimo_piso, p.spread_maximo_teto
    f_low, f_high = objetivo(low), objetivo(high)
    if f_low >= 0:
        return low
    if f_high < 0:
        raise ValueError("Não foi possível encontrar spread para atingir ROAE meta no intervalo configurado.")

    for _ in range(p.max_iter_solver):
        mid = (low + high) / 2
        f_mid = objetivo(mid)
        if abs(f_mid) <= p.tolerancia_solver:
            return mid
        if f_mid > 0:
            high = mid
        else:
            low = mid

    return (low + high) / 2
