"""Leitura e geração de fluxo de amortização/prestação (Excel-driven quando disponível)."""

from __future__ import annotations

from typing import Any


COLUNAS_FLUXO = ["periodo", "saldo_inicial", "amortizacao", "juros", "prestacao", "saldo_final"]


def _normalizar_linha_excel(linha: dict[str, Any]) -> dict[str, float]:
    return {
        "periodo": int(linha.get("periodo", 0)),
        "saldo_inicial": float(linha.get("saldo_inicial", 0.0)),
        "amortizacao": float(linha.get("amortizacao", 0.0)),
        "juros": float(linha.get("juros", 0.0)),
        "prestacao": float(linha.get("prestacao", 0.0)),
        "saldo_final": float(linha.get("saldo_final", 0.0)),
    }


def _detectar_sistema_amortizacao(linhas: list[dict[str, float]]) -> str:
    if not linhas:
        return "SAC"
    amortizacoes = [round(float(l["amortizacao"]), 6) for l in linhas if l["amortizacao"] > 0]
    prestacoes = [round(float(l["prestacao"]), 6) for l in linhas if l["prestacao"] > 0]

    if amortizacoes and len(set(amortizacoes)) == 1:
        return "SAC"
    if prestacoes and len(set(prestacoes)) == 1:
        return "PRICE"
    if len(amortizacoes) >= 2 and sum(1 for a in amortizacoes[:-1] if a == 0) >= len(amortizacoes[:-1]) - 1:
        return "BULLET"
    return "HIBRIDO"


def ler_fluxo_excel(caminho_xlsb: str) -> tuple[list[dict[str, float]], str]:
    """Tenta ler aba Fluxo via pyxlsb; retorna linhas normalizadas e sistema detectado."""
    try:
        from pyxlsb import open_workbook  # type: ignore
    except Exception as exc:  # pragma: no cover - depende de ambiente
        raise RuntimeError("pyxlsb indisponível no ambiente") from exc

    linhas_brutas: list[list[Any]] = []
    with open_workbook(caminho_xlsb) as wb:  # pragma: no cover - depende do arquivo real
        with wb.get_sheet("Fluxo") as sheet:
            for row in sheet.rows():
                linhas_brutas.append([c.v for c in row])

    if not linhas_brutas:
        return [], "SAC"

    cab = [str(x).strip().lower() if x is not None else "" for x in linhas_brutas[0][:6]]
    idx = {nome: i for i, nome in enumerate(cab)}
    chaves = {
        "periodo": next((idx[k] for k in idx if "per" in k or "parcela" in k or "ano" in k), 0),
        "saldo_inicial": next((idx[k] for k in idx if "saldo" in k and "in" in k), 1),
        "amortizacao": next((idx[k] for k in idx if "amort" in k), 2),
        "juros": next((idx[k] for k in idx if "jur" in k), 3),
        "prestacao": next((idx[k] for k in idx if "prest" in k or "pmt" in k), 4),
        "saldo_final": next((idx[k] for k in idx if "saldo" in k and ("fim" in k or "final" in k)), 5),
    }

    linhas: list[dict[str, float]] = []
    for raw in linhas_brutas[1:]:
        if raw[chaves["periodo"]] is None:
            continue
        linha = {
            "periodo": raw[chaves["periodo"]],
            "saldo_inicial": raw[chaves["saldo_inicial"]],
            "amortizacao": raw[chaves["amortizacao"]],
            "juros": raw[chaves["juros"]],
            "prestacao": raw[chaves["prestacao"]],
            "saldo_final": raw[chaves["saldo_final"]],
        }
        linhas.append(_normalizar_linha_excel(linha))

    return linhas, _detectar_sistema_amortizacao(linhas)


def gerar_fluxo_amortizacao(inputs: dict[str, Any]) -> list[dict[str, float]]:
    """Retorna fluxo ordenado: periodo, saldo_inicial, amortizacao, juros, prestacao, saldo_final."""
    ead = float(inputs.get("ead", 0.0))
    prazo_meses = int(inputs.get("prazo_meses", 12))
    taxa_juros = float(inputs.get("spread_anual", 0.0)) + float(inputs.get("funding_anual", 0.0))
    sistema = str(inputs.get("sistema_amortizacao", "SAC")).upper()

    if prazo_meses <= 0:
        return []

    linhas: list[dict[str, float]] = []
    saldo = ead

    if sistema == "PRICE":
        taxa_mensal = (1 + taxa_juros) ** (1 / 12) - 1
        fator = (taxa_mensal * (1 + taxa_mensal) ** prazo_meses) / (((1 + taxa_mensal) ** prazo_meses) - 1)
        prestacao_const = ead * fator if taxa_mensal > 0 else ead / prazo_meses
        for periodo in range(1, prazo_meses + 1):
            juros = saldo * taxa_mensal
            amort = prestacao_const - juros
            saldo_final = max(0.0, saldo - amort)
            linhas.append(
                {
                    "periodo": periodo,
                    "saldo_inicial": saldo,
                    "amortizacao": amort,
                    "juros": juros,
                    "prestacao": prestacao_const,
                    "saldo_final": saldo_final,
                }
            )
            saldo = saldo_final
    elif sistema == "BULLET":
        taxa_mensal = (1 + taxa_juros) ** (1 / 12) - 1
        for periodo in range(1, prazo_meses + 1):
            juros = saldo * taxa_mensal
            amort = saldo if periodo == prazo_meses else 0.0
            prestacao = juros + amort
            saldo_final = max(0.0, saldo - amort)
            linhas.append(
                {
                    "periodo": periodo,
                    "saldo_inicial": saldo,
                    "amortizacao": amort,
                    "juros": juros,
                    "prestacao": prestacao,
                    "saldo_final": saldo_final,
                }
            )
            saldo = saldo_final
    else:  # SAC default
        taxa_mensal = (1 + taxa_juros) ** (1 / 12) - 1
        amort_const = ead / prazo_meses
        for periodo in range(1, prazo_meses + 1):
            juros = saldo * taxa_mensal
            amort = amort_const
            prestacao = juros + amort
            saldo_final = max(0.0, saldo - amort)
            linhas.append(
                {
                    "periodo": periodo,
                    "saldo_inicial": saldo,
                    "amortizacao": amort,
                    "juros": juros,
                    "prestacao": prestacao,
                    "saldo_final": saldo_final,
                }
            )
            saldo = saldo_final

    return linhas
