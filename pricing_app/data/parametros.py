"""Parâmetros centrais de pricing extraídos/normalizados do Excel.

A ideia é manter tudo auditável e sem números mágicos espalhados no código.
"""

from dataclasses import dataclass


@dataclass(frozen=True)
class ParametrosGlobais:
    roae_meta: float = 0.16
    aliquota_imposto: float = 0.34
    opex_anual_pct_ead: float = 0.012
    opex_fixo_anual: float = 5000.0
    payout: float = 0.45
    custo_capital: float = 0.17
    piso_margem_liquida: float = 0.0
    spread_minimo_piso: float = 0.0001
    spread_maximo_teto: float = 0.60
    tolerancia_solver: float = 1e-7
    max_iter_solver: int = 200


PARAMETROS_GLOBAIS = ParametrosGlobais()
