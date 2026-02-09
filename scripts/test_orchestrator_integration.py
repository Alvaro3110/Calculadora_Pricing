from pathlib import Path
import sys

PROJECT_ROOT = Path(__file__).resolve().parents[1]
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from pricing_app.engine.precificacao import EntradaPricing, simular_precificacao


def run_simulation(example_inputs: dict):
    entrada = EntradaPricing(**example_inputs)
    return simular_precificacao(entrada)


if __name__ == "__main__":
    res = run_simulation(
        {
            "ead": 1_000_000,
            "pd_anual": 0.012,
            "lgd": 0.4,
            "fator_risco": 0.5,
            "funding_anual": 0.116,
            "spread_anual": 0.18,
            "prazo_meses": 60,
        }
    )
    print("periodos", sorted(res.results.keys()))
    print("credito", [res.results[f"Ano {i}"]["Crédito"] for i in range(1, 6)])
    print("total", res.results["TOTAL"]["Crédito"])
