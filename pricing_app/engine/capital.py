"""Cálculo de capital regulatório e custo de capital."""


def calcular_rwa(ead: float, fator_risco: float) -> float:
    return ead * fator_risco


def calcular_capital_regulatorio(rwa: float, indice_capital: float = 0.11) -> float:
    return rwa * indice_capital


def custo_capital_anual(capital_regulatorio: float, custo_capital: float) -> float:
    return capital_regulatorio * custo_capital
