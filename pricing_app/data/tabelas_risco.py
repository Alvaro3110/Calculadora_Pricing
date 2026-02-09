"""Tabelas de risco de crédito.

Os valores abaixo são placeholders técnicos e devem ser substituídos
pela extração oficial da planilha .xlsb para replicação 100% fiel.
"""

from __future__ import annotations

import pandas as pd


def tabela_rating_pd() -> pd.DataFrame:
    return pd.DataFrame(
        {
            "rating": ["AAA", "AA", "A", "BBB", "BB", "B", "CCC"],
            "pd_anual": [0.0010, 0.0020, 0.0050, 0.0120, 0.0300, 0.0800, 0.1800],
            "fator_risco": [0.20, 0.25, 0.35, 0.50, 0.75, 1.00, 1.50],
        }
    )


def tabela_segmento_lgd() -> pd.DataFrame:
    return pd.DataFrame(
        {
            "segmento": ["Corporate", "Middle", "SME"],
            "lgd": [0.40, 0.45, 0.50],
        }
    )


def obter_pd_por_rating(rating: str) -> float:
    df = tabela_rating_pd()
    linha = df.loc[df["rating"] == rating.upper()]
    if linha.empty:
        raise ValueError(f"Rating inválido: {rating}")
    return float(linha["pd_anual"].iloc[0])


def obter_fator_risco_por_rating(rating: str) -> float:
    df = tabela_rating_pd()
    linha = df.loc[df["rating"] == rating.upper()]
    if linha.empty:
        raise ValueError(f"Rating inválido: {rating}")
    return float(linha["fator_risco"].iloc[0])


def obter_lgd_por_segmento(segmento: str) -> float:
    df = tabela_segmento_lgd()
    linha = df.loc[df["segmento"].str.lower() == segmento.lower()]
    if linha.empty:
        raise ValueError(f"Segmento inválido: {segmento}")
    return float(linha["lgd"].iloc[0])
