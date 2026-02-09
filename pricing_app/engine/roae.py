"""Cálculo de ROAE."""


def lucro_distribuivel(margem_liquida_valor: float, payout: float) -> float:
    return margem_liquida_valor * (1.0 - payout)


def calcular_roae(lucro_distribuivel_valor: float, capital_regulatorio: float) -> float:
    if capital_regulatorio <= 0:
        return 0.0
    return lucro_distribuivel_valor / capital_regulatorio
