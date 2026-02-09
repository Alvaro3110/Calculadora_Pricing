"""Motor de precificação com estrutura temporal anual e solver de spread."""

from __future__ import annotations

from dataclasses import asdict, dataclass
from math import ceil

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
    prazo_meses: int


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
    results: dict[str, dict[str, float]]

    def to_dict(self) -> dict:
        # Compatibilidade com UI atual: retorna o bloco TOTAL no formato legado.
        base = asdict(self)
        base.pop("results", None)
        return base


def _anos_ativos(prazo_meses: int) -> int:
    return max(1, min(5, ceil(prazo_meses / 12)))


def _calcular_ano(saldo_medio: float, entrada: EntradaPricing) -> dict[str, float]:
    p = PARAMETROS_GLOBAIS
    perda = perda_esperada(entrada.pd_anual, entrada.lgd, saldo_medio)
    rwa = calcular_rwa(saldo_medio, entrada.fator_risco)
    capital = calcular_capital_regulatorio(rwa)
    custo_capital_valor = custo_capital_anual(capital, p.custo_capital)

    receita = receita_financeira(saldo_medio, entrada.spread_anual)
    funding = custo_funding(saldo_medio, entrada.funding_anual)
    opex = custo_opex(saldo_medio, p.opex_anual_pct_ead) + (p.opex_fixo_anual if saldo_medio > 0 else 0.0)

    margem_fin = margem_financeira(receita, funding, perda)
    margem_ai = margem_antes_impostos(margem_fin, opex, custo_capital_valor)
    impostos_valor = impostos(margem_ai, p.aliquota_imposto)
    margem_liq = margem_liquida(margem_ai, impostos_valor)

    lucro = lucro_distribuivel(margem_liq, p.payout)
    roae = calcular_roae(lucro, capital)

    return {
        "perda_esperada": perda,
        "rwa": rwa,
        "capital_regulatorio": capital,
        "custo_capital": custo_capital_valor,
        "receita_financeira": receita,
        "custo_funding": funding,
        "opex": opex,
        "margem_financeira": margem_fin,
        "margem_antes_impostos": margem_ai,
        "impostos": impostos_valor,
        "margem_liquida": margem_liq,
        "lucro_distribuivel": lucro,
        "roae": roae,
        "saldo_medio": saldo_medio,
    }


def _simular_por_periodo(entrada: EntradaPricing) -> dict[str, dict[str, float]]:
    anos = _anos_ativos(entrada.prazo_meses)
    amortizacao_anual = entrada.ead / anos
    saldo_inicio = entrada.ead
    periodos: dict[str, dict[str, float]] = {}

    for ano in range(1, 6):
        if ano <= anos:
            saldo_fim = max(0.0, saldo_inicio - amortizacao_anual)
            saldo_medio = (saldo_inicio + saldo_fim) / 2
            dados = _calcular_ano(saldo_medio, entrada)
            saldo_inicio = saldo_fim
        else:
            dados = {k: 0.0 for k in _calcular_ano(0.0, entrada).keys()}
        periodos[f"Ano {ano}"] = dados

    total_monetario = {
        "perda_esperada": sum(periodos[a]["perda_esperada"] for a in periodos),
        "rwa": sum(periodos[a]["rwa"] for a in periodos),
        "capital_regulatorio": sum(periodos[a]["capital_regulatorio"] for a in periodos),
        "custo_capital": sum(periodos[a]["custo_capital"] for a in periodos),
        "receita_financeira": sum(periodos[a]["receita_financeira"] for a in periodos),
        "custo_funding": sum(periodos[a]["custo_funding"] for a in periodos),
        "opex": sum(periodos[a]["opex"] for a in periodos),
        "margem_financeira": sum(periodos[a]["margem_financeira"] for a in periodos),
        "margem_antes_impostos": sum(periodos[a]["margem_antes_impostos"] for a in periodos),
        "impostos": sum(periodos[a]["impostos"] for a in periodos),
        "margem_liquida": sum(periodos[a]["margem_liquida"] for a in periodos),
        "lucro_distribuivel": sum(periodos[a]["lucro_distribuivel"] for a in periodos),
        "saldo_medio": sum(periodos[a]["saldo_medio"] for a in periodos),
    }

    capital_total = total_monetario["capital_regulatorio"]
    total_monetario["roae"] = (
        total_monetario["lucro_distribuivel"] / capital_total if capital_total > 0 else 0.0
    )

    periodos["TOTAL"] = total_monetario
    return periodos


def simular_precificacao(entrada: EntradaPricing) -> ResultadoPricing:
    p = PARAMETROS_GLOBAIS
    results = _simular_por_periodo(entrada)
    total = results["TOTAL"]
    spread_min = resolver_spread_minimo_roae(entrada)

    flag_roae = total["roae"] >= p.roae_meta
    flag_margem = total["margem_liquida"] > p.piso_margem_liquida

    return ResultadoPricing(
        perda_esperada=total["perda_esperada"],
        rwa=total["rwa"],
        capital_regulatorio=total["capital_regulatorio"],
        custo_capital=total["custo_capital"],
        receita_financeira=total["receita_financeira"],
        custo_funding=total["custo_funding"],
        opex=total["opex"],
        margem_financeira=total["margem_financeira"],
        margem_antes_impostos=total["margem_antes_impostos"],
        impostos=total["impostos"],
        margem_liquida=total["margem_liquida"],
        lucro_distribuivel=total["lucro_distribuivel"],
        roae=total["roae"],
        spread_minimo=spread_min,
        preco_final_sugerido=entrada.funding_anual + spread_min,
        flag_viabilidade=flag_roae and flag_margem,
        flag_roae_meta=flag_roae,
        flag_margem_positiva=flag_margem,
        results=results,
    )


def resolver_spread_minimo_roae(entrada: EntradaPricing) -> float:
    p = PARAMETROS_GLOBAIS

    def objetivo(spread: float) -> float:
        ajuste = EntradaPricing(
            ead=entrada.ead,
            pd_anual=entrada.pd_anual,
            lgd=entrada.lgd,
            fator_risco=entrada.fator_risco,
            funding_anual=entrada.funding_anual,
            spread_anual=spread,
            prazo_meses=entrada.prazo_meses,
        )
        total = _simular_por_periodo(ajuste)["TOTAL"]
        return total["roae"] - p.roae_meta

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
