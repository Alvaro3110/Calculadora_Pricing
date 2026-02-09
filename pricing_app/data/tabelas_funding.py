"""Tabelas de funding/base rates.

Valores iniciais para execução local; substituir pelos dados exatos do Excel.
"""

from __future__ import annotations

import pandas as pd


def curva_funding() -> pd.DataFrame:
    return pd.DataFrame(
        {
            "prazo_meses": [1, 3, 6, 12, 24, 36, 48, 60],
            "funding_anual": [0.106, 0.107, 0.109, 0.112, 0.116, 0.119, 0.122, 0.125],
        }
    )


def obter_funding_por_prazo(prazo_meses: int) -> float:
    df = curva_funding().sort_values("prazo_meses")
    if prazo_meses <= int(df["prazo_meses"].min()):
        return float(df["funding_anual"].iloc[0])
    if prazo_meses >= int(df["prazo_meses"].max()):
        return float(df["funding_anual"].iloc[-1])

    ponto_superior = df.loc[df["prazo_meses"] >= prazo_meses].iloc[0]
    ponto_inferior = df.loc[df["prazo_meses"] <= prazo_meses].iloc[-1]

    x0, y0 = float(ponto_inferior["prazo_meses"]), float(ponto_inferior["funding_anual"])
    x1, y1 = float(ponto_superior["prazo_meses"]), float(ponto_superior["funding_anual"])

    if x1 == x0:
        return y0

    return y0 + (y1 - y0) * ((prazo_meses - x0) / (x1 - x0))
