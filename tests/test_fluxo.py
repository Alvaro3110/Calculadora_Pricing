import unittest

from pricing_app.engine.fluxo import gerar_fluxo_amortizacao
from pricing_app.engine.precificacao import EntradaPricing, simular_precificacao


class TestFluxo(unittest.TestCase):
    def test_fluxo_sac_basico(self):
        fluxo = gerar_fluxo_amortizacao(
            {
                "ead": 120000,
                "prazo_meses": 12,
                "spread_anual": 0.12,
                "funding_anual": 0.06,
                "sistema_amortizacao": "SAC",
            }
        )
        self.assertEqual(len(fluxo), 12)
        self.assertAlmostEqual(fluxo[0]["amortizacao"], 10000.0, places=4)
        self.assertAlmostEqual(fluxo[-1]["saldo_final"], 0.0, places=4)

    def test_coe_decomposicao(self):
        r = simular_precificacao(
            EntradaPricing(
                ead=1_000_000,
                pd_anual=0.012,
                lgd=0.4,
                fator_risco=0.5,
                funding_anual=0.116,
                spread_anual=0.18,
                prazo_meses=60,
            )
        )
        total = r.results["TOTAL"]
        coe_esperado = (
            total["Risk Free"]
            + total["PDD"]
            + total["Operacional"]
            + total["Impostos"]
            + total["Rem. Capital"]
        )
        self.assertAlmostEqual(total["COE"], coe_esperado, places=6)
        self.assertAlmostEqual(r.coe, total["COE"], places=6)

    def test_roae_e_margem_consistentes(self):
        r = simular_precificacao(
            EntradaPricing(
                ead=1_000_000,
                pd_anual=0.012,
                lgd=0.4,
                fator_risco=0.5,
                funding_anual=0.116,
                spread_anual=0.18,
                prazo_meses=60,
            )
        )
        total = r.results["TOTAL"]
        self.assertAlmostEqual(total["MC Total Operação"], total["Crédito"] - total["COE"], places=6)
        self.assertAlmostEqual(total["ROAE"], r.roae, places=8)

    def test_integracao_motor_reflete_periodos(self):
        r1 = simular_precificacao(
            EntradaPricing(
                ead=1_000_000,
                pd_anual=0.012,
                lgd=0.4,
                fator_risco=0.5,
                funding_anual=0.116,
                spread_anual=0.18,
                prazo_meses=60,
            )
        )
        r2 = simular_precificacao(
            EntradaPricing(
                ead=1_500_000,
                pd_anual=0.012,
                lgd=0.4,
                fator_risco=0.5,
                funding_anual=0.116,
                spread_anual=0.18,
                prazo_meses=36,
            )
        )
        self.assertNotEqual(r1.results["Ano 1"]["Crédito"], r1.results["Ano 2"]["Crédito"])
        self.assertNotEqual(r1.results["TOTAL"]["Crédito"], r1.results["Ano 1"]["Crédito"])
        self.assertNotEqual(r1.results["TOTAL"]["Crédito"], r2.results["TOTAL"]["Crédito"])


if __name__ == "__main__":
    unittest.main()
