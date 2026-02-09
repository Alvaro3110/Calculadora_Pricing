"""Cálculos de risco de crédito."""


def perda_esperada(pd_anual: float, lgd: float, ead: float) -> float:
    return pd_anual * lgd * ead
