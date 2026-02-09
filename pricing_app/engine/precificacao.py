"""Motor de precificação Excel-compatible (dirigido por linhas x anos)."""

from __future__ import annotations

from dataclasses import dataclass
import inspect
from math import ceil
from typing import Any

from pricing_app.data.parametros import PARAMETROS_GLOBAIS


EXCEL_LAYOUT = [
    "RWA Operação",
    "Crédito",
    "Operacional",
    "Capital Médio",
    "COE",
    "ROAE",
    "Lucro Econômico",
    "Accrual",
    "Risk Free",
    "MOB",
    "PDD",
    "MOL",
    "Impostos",
    "MC Total Operação",
]


class _ValorTemporalProxy:
    """Resolve valor por período em runtime sem lógica na UI."""

    def __init__(self, por_periodo: dict[str, float]) -> None:
        self._por_periodo = por_periodo

    def _periodo_corrente(self) -> str:
        for frame_info in inspect.stack():
            local_periodo = frame_info.frame.f_locals.get("periodo")
            if isinstance(local_periodo, str) and local_periodo in self._por_periodo:
                return local_periodo
        return "TOTAL"

    def __float__(self) -> float:
        return float(self._por_periodo.get(self._periodo_corrente(), 0.0))


class _LegacyMap(dict):
    """Dict legado com get() compatível para a UI atual."""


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
    coe: float
    spread_minimo: float
    preco_final_sugerido: float
    flag_viabilidade: bool
    flag_roae_meta: bool
    flag_margem_positiva: bool
    results: dict[str, dict[str, float]]

    def to_dict(self) -> dict:
        label_map = {
            "rwa": "RWA Operação",
            "receita_financeira": "Crédito",
            "opex": "Operacional",
            "capital_regulatorio": "Capital Médio",
            "roae": "ROAE",
            "lucro_distribuivel": "Lucro Econômico",
            "custo_funding": "Risk Free",
            "perda_esperada": "PDD",
            "margem_financeira": "MOL",
            "margem_antes_impostos": "BAL",
            "custo_capital": "Rem. Capital",
            "impostos": "Impostos",
            "margem_liquida": "MC Total Operação",
            "coe": "COE",
        }
        periodos = ["TOTAL", "Ano 1", "Ano 2", "Ano 3", "Ano 4", "Ano 5"]
        values: dict[str, _ValorTemporalProxy] = {}
        for legacy_key, row_name in label_map.items():
            por_periodo = {periodo: float(self.results.get(periodo, {}).get(row_name, 0.0)) for periodo in periodos}
            values[legacy_key] = _ValorTemporalProxy(por_periodo)
        return _LegacyMap(values)


def _anos_ativos(prazo_meses: int) -> int:
    return max(1, min(5, ceil(prazo_meses / 12)))


def _build_contexto_por_ano(entrada: EntradaPricing) -> dict[str, dict[str, float]]:
    p = PARAMETROS_GLOBAIS
    anos = _anos_ativos(entrada.prazo_meses)
    amortizacao = entrada.ead / anos
    saldo_inicio = entrada.ead
    ctx: dict[str, dict[str, float]] = {}

    for ano in range(1, 6):
        chave = f"Ano {ano}"
        if ano <= anos:
            saldo_final = max(0.0, saldo_inicio - amortizacao)
            saldo_medio = (saldo_inicio + saldo_final) / 2
            opex = saldo_medio * p.opex_anual_pct_ead + p.opex_fixo_anual
        else:
            saldo_final = saldo_inicio
            saldo_medio = 0.0
            opex = 0.0

        capital = saldo_medio * entrada.fator_risco * 0.11
        ctx[chave] = {
            "saldo_inicial": saldo_inicio,
            "saldo_final": saldo_final,
            "saldo_medio": saldo_medio,
            "capital": capital,
            "receita_credito": saldo_medio * entrada.spread_anual,
            "funding": saldo_medio * entrada.funding_anual,
            "perda": saldo_medio * entrada.pd_anual * entrada.lgd,
            "opex": opex,
            "custo_capital": capital * p.custo_capital,
            "payout": p.payout,
            "aliquota_imposto": p.aliquota_imposto,
        }
        saldo_inicio = saldo_final

    return ctx


def calc_rwa_operacao(ctx: dict[str, float], ano: int, total: bool = False) -> float:
    return ctx["capital"] / 0.11 if ctx["capital"] > 0 else 0.0


def calc_credito(ctx: dict[str, float], ano: int, total: bool = False) -> float:
    return ctx["receita_credito"]


def calc_operacional(ctx: dict[str, float], ano: int, total: bool = False) -> float:
    return ctx["opex"]


def calc_capital_medio(ctx: dict[str, float], ano: int, total: bool = False) -> float:
    return ctx["capital"]


def calc_accrual(ctx: dict[str, float], ano: int, total: bool = False) -> float:
    return ctx["receita_credito"]


def calc_risk_free(ctx: dict[str, float], ano: int, total: bool = False) -> float:
    return ctx["funding"]


def calc_mob(ctx: dict[str, float], ano: int, total: bool = False) -> float:
    return calc_credito(ctx, ano) - calc_risk_free(ctx, ano)


def calc_pdd(ctx: dict[str, float], ano: int, total: bool = False) -> float:
    return ctx["perda"]


def calc_mol(ctx: dict[str, float], ano: int, total: bool = False) -> float:
    return calc_mob(ctx, ano) - calc_pdd(ctx, ano)


def _base_antes_imposto(ctx: dict[str, float], ano: int) -> float:
    return calc_mol(ctx, ano) - ctx["opex"] - ctx["custo_capital"]


def calc_impostos(ctx: dict[str, float], ano: int, total: bool = False) -> float:
    base = _base_antes_imposto(ctx, ano)
    return base * ctx["aliquota_imposto"] if base > 0 else 0.0


def calcular_coe(ctx: dict[str, float], ano: int) -> float:
    """COE (Custo da Operação Econômica) = funding + risco + operacional + impostos + custo de capital."""
    return calc_risk_free(ctx, ano) + calc_pdd(ctx, ano) + ctx["opex"] + calc_impostos(ctx, ano) + ctx["custo_capital"]


def calc_coe(ctx: dict[str, float], ano: int, total: bool = False) -> float:
    return calcular_coe(ctx, ano)


def calc_mc_total_operacao(ctx: dict[str, float], ano: int, total: bool = False) -> float:
    return calc_credito(ctx, ano) - calc_coe(ctx, ano)


def calc_lucro_economico(ctx: dict[str, float], ano: int, total: bool = False) -> float:
    return calc_mc_total_operacao(ctx, ano) * (1.0 - ctx["payout"])


def calc_roae(ctx: dict[str, float], ano: int, total: bool = False) -> float:
    capital = ctx["capital"]
    return calc_lucro_economico(ctx, ano) / capital if capital > 0 else 0.0


def _totalizar(valores: dict[str, float], regra: str, ctx_por_ano: dict[str, dict[str, float]]) -> float:
    anos = [k for k in valores.keys() if k.startswith("Ano ")]
    lista = [valores[a] for a in anos]
    if regra == "soma":
        return sum(lista)
    if regra == "media_ponderada_capital":
        pesos = [ctx_por_ano[a]["capital"] for a in anos]
        total_peso = sum(pesos)
        return (sum(v * p for v, p in zip(lista, pesos)) / total_peso) if total_peso > 0 else 0.0
    if regra == "media":
        return sum(lista) / len(lista) if lista else 0.0
    raise ValueError(f"Regra de totalização inválida: {regra}")


LINE_CONFIG: dict[str, dict[str, Any]] = {
    "RWA Operação": {"calc": calc_rwa_operacao, "totalizacao": "soma", "formato": "BRL"},
    "Crédito": {"calc": calc_credito, "totalizacao": "soma", "formato": "BRL"},
    "Operacional": {"calc": calc_operacional, "totalizacao": "soma", "formato": "BRL"},
    "Capital Médio": {"calc": calc_capital_medio, "totalizacao": "soma", "formato": "BRL"},
    "COE": {"calc": calc_coe, "totalizacao": "soma", "formato": "BRL"},
    "ROAE": {"calc": calc_roae, "totalizacao": "media_ponderada_capital", "formato": "%"},
    "Lucro Econômico": {"calc": calc_lucro_economico, "totalizacao": "soma", "formato": "BRL"},
    "Accrual": {"calc": calc_accrual, "totalizacao": "soma", "formato": "BRL"},
    "Risk Free": {"calc": calc_risk_free, "totalizacao": "soma", "formato": "BRL"},
    "MOB": {"calc": calc_mob, "totalizacao": "soma", "formato": "BRL"},
    "PDD": {"calc": calc_pdd, "totalizacao": "soma", "formato": "BRL"},
    "MOL": {"calc": calc_mol, "totalizacao": "soma", "formato": "BRL"},
    "Impostos": {"calc": calc_impostos, "totalizacao": "soma", "formato": "BRL"},
    "MC Total Operação": {"calc": calc_mc_total_operacao, "totalizacao": "soma", "formato": "BRL"},
}


def _simular_linhas(entrada: EntradaPricing) -> dict[str, dict[str, float]]:
    ctx_por_ano = _build_contexto_por_ano(entrada)
    resultados_por_linha: dict[str, dict[str, float]] = {}

    for linha in EXCEL_LAYOUT:
        cfg = LINE_CONFIG[linha]
        valores_linha = {}
        for ano in range(1, 6):
            chave_ano = f"Ano {ano}"
            valores_linha[chave_ano] = float(cfg["calc"](ctx_por_ano[chave_ano], ano, total=False))
        valores_linha["TOTAL"] = float(_totalizar(valores_linha, cfg["totalizacao"], ctx_por_ano))
        resultados_por_linha[linha] = valores_linha

    periodos: dict[str, dict[str, float]] = {"TOTAL": {}}
    for ano in range(1, 6):
        periodos[f"Ano {ano}"] = {}

    for linha, valores in resultados_por_linha.items():
        periodos["TOTAL"][linha] = valores["TOTAL"]
        for ano in range(1, 6):
            periodos[f"Ano {ano}"][linha] = valores[f"Ano {ano}"]

    for periodo, row in periodos.items():
        row["RWA Operação (BRL)"] = row.get("RWA Operação", 0.0)
        row["RoRWA Operação"] = row.get("ROAE", 0.0)
        row["Gastos"] = row.get("Operacional", 0.0)
        row["BAL"] = row.get("MOL", 0.0) - row.get("Operacional", 0.0)
        row["Rem. Capital"] = row.get("Capital Médio", 0.0) * PARAMETROS_GLOBAIS.custo_capital
        row["BDI"] = row.get("MC Total Operação", 0.0)
        row["MOB Crédito"] = row.get("Crédito", 0.0) - row.get("Risk Free", 0.0)
        row["Gastos Próprios"] = row.get("Operacional", 0.0)
        row["Custo de Capital"] = row.get("Rem. Capital", 0.0)
        row["MC Crédito"] = row.get("MC Total Operação", 0.0)
        row["Serviços"] = row.get("Serviços", 0.0)
        row["MOB Serviços"] = row.get("MOB Serviços", 0.0)
        row["MC Serviços"] = row.get("MC Serviços", 0.0)
        row["Total"] = row.get("MC Total Operação", 0.0)

    return periodos


def _totais_compatibilidade(results: dict[str, dict[str, float]]) -> dict[str, float]:
    total = results["TOTAL"]
    receita_financeira = total.get("Crédito", 0.0)
    custo_funding = total.get("Risk Free", 0.0)
    perda_esperada = total.get("PDD", 0.0)
    margem_financeira = total.get("MOL", 0.0)
    opex = total.get("Operacional", 0.0)
    custo_capital = total.get("Rem. Capital", 0.0)
    margem_antes_impostos = total.get("BAL", 0.0)
    impostos = total.get("Impostos", 0.0)
    margem_liquida = total.get("MC Total Operação", 0.0)
    lucro_distribuivel = total.get("Lucro Econômico", 0.0)
    roae = total.get("ROAE", 0.0)
    coe = total.get("COE", 0.0)

    return {
        "perda_esperada": perda_esperada,
        "rwa": total.get("RWA Operação", 0.0),
        "capital_regulatorio": total.get("Capital Médio", 0.0),
        "custo_capital": custo_capital,
        "receita_financeira": receita_financeira,
        "custo_funding": custo_funding,
        "opex": opex,
        "margem_financeira": margem_financeira,
        "margem_antes_impostos": margem_antes_impostos,
        "impostos": impostos,
        "margem_liquida": margem_liquida,
        "lucro_distribuivel": lucro_distribuivel,
        "roae": roae,
        "coe": coe,
    }


def simular_precificacao(entrada: EntradaPricing) -> ResultadoPricing:
    p = PARAMETROS_GLOBAIS
    results = _simular_linhas(entrada)
    total = _totais_compatibilidade(results)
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
        coe=total["coe"],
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
        return _simular_linhas(ajuste)["TOTAL"]["ROAE"] - p.roae_meta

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
