"""Cálculos de margem financeira e líquida."""


def receita_financeira(ead: float, spread_anual: float) -> float:
    return ead * spread_anual


def custo_funding(ead: float, funding_anual: float) -> float:
    return ead * funding_anual


def custo_opex(ead: float, opex_pct_ead: float) -> float:
    return ead * opex_pct_ead


def margem_financeira(receita: float, funding: float, perda_esperada_valor: float) -> float:
    return receita - funding - perda_esperada_valor


def margem_antes_impostos(margem_financeira_valor: float, opex: float, custo_capital_valor: float) -> float:
    return margem_financeira_valor - opex - custo_capital_valor


def impostos(margem_antes_impostos_valor: float, aliquota_imposto: float) -> float:
    if margem_antes_impostos_valor <= 0:
        return 0.0
    return margem_antes_impostos_valor * aliquota_imposto


def margem_liquida(margem_antes_impostos_valor: float, impostos_valor: float) -> float:
    return margem_antes_impostos_valor - impostos_valor
