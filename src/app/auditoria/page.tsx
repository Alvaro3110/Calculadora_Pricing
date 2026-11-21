import type { Metadata } from "next";
import { CheckCircle2, Database, FileSpreadsheet, ShieldCheck } from "lucide-react";

import oracleTables from "@/data/oracle-tables.json";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export const metadata: Metadata = {
  title: "Auditoria & Oracle",
};

function formatPct(value: number): string {
  return `${(value * 100).toFixed(2).replace(".", ",")}%`;
}

export default function AuditoriaPage() {
  const { constants } = oracleTables;
  const oracleStats = [
    {
      label: "Capital Regulatório",
      value: formatPct(constants.capital_reg_pct),
      detail: "Constante regulatória base",
    },
    {
      label: "Custo de Capital (CoE)",
      value: formatPct(constants.coe_annual),
      detail: `Mensal ${formatPct(constants.coe_monthly)}`,
    },
    {
      label: "Remuneração de Capital (RemK)",
      value: formatPct(constants.remk_pct),
      detail: `Rec. Livres ${formatPct(constants.taxa_rem_recursos_livres_annual)}`,
    },
    {
      label: "Haircut Descasamento FX",
      value: `+${formatPct(constants.currency_mismatch_haircut)}`,
      detail: `Fator Pymes ${constants.sme_factor_low.toFixed(4).replace(".", ",")} / ${constants.sme_factor_high.toFixed(2).replace(".", ",")}`,
    },
  ];

  const tablesSummary = [
    { label: "Segmentos (COI & Impostos)", count: Object.keys(oracleTables.segments).length },
    { label: "Escala de Ratings (PD / LGD)", count: Object.keys(oracleTables.ratings).length },
    { label: "Produtos & CCF", count: Object.keys(oracleTables.products).length },
    { label: "Garantias Financeiras", count: Object.keys(oracleTables.financial_guarantees).length },
    { label: "Garantias Não-Financeiras", count: Object.keys(oracleTables.non_financial_guarantees).length },
    { label: "Fatores SA-CCR", count: Object.keys(oracleTables.saccr_factors).length },
    { label: "Moedas & PTAX", count: Object.keys(oracleTables.currencies).length },
    { label: "Casos Golden Master", count: oracleTables.portfolio_golden_cases.length },
  ];

  return (
    <div className="flex flex-1 flex-col gap-6">
      <section className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-semibold tracking-tight text-foreground">
              Auditoria &amp; Oracle Excel
            </h1>
            <Badge variant="secondary" className="font-mono text-[11px]">
              Slot FEAT-12
            </Badge>
          </div>
          <p className="text-sm text-muted-foreground">
            Transparência total dos parâmetros extraídos da planilha de
            referência e verificação interativa dos cenários Golden Master.
          </p>
        </div>
        <Badge variant="outline" className="w-fit gap-1.5 font-mono text-[11px]">
          <FileSpreadsheet className="size-3.5" />
          CalcRent_Corporate_V20250507_1600
        </Badge>
      </section>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {oracleStats.map((item) => (
          <Card key={item.label} size="sm">
            <CardHeader>
              <CardDescription className="text-xs font-medium">
                {item.label}
              </CardDescription>
              <CardTitle className="font-mono text-2xl font-semibold tracking-tight tabular-nums">
                {item.value}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="font-mono text-xs text-muted-foreground tabular-nums">
                {item.detail}
              </p>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader className="border-b border-border">
            <CardTitle className="flex items-center gap-2 text-sm font-semibold">
              <Database className="size-4 text-muted-foreground" />
              Inventário do Oracle (src/data/oracle-tables.json)
            </CardTitle>
            <CardDescription>
              Tabelas paramétricas carregadas diretamente do Ground-Truth Oracle.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-1 gap-2 pt-3 sm:grid-cols-2">
            {tablesSummary.map((entry) => (
              <div
                key={entry.label}
                className="flex items-center justify-between rounded-lg border border-border bg-muted/20 px-3 py-2"
              >
                <span className="text-xs text-muted-foreground">
                  {entry.label}
                </span>
                <span className="font-mono text-xs font-semibold text-foreground tabular-nums">
                  {entry.count}
                </span>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="border-b border-border">
            <CardTitle className="flex items-center gap-2 text-sm font-semibold">
              <ShieldCheck className="size-4 text-muted-foreground" />
              Validação Golden Master &amp; Invariantes
            </CardTitle>
            <CardDescription>
              Painel interativo previsto para a FEAT-12 com inspeção de curvas e
              execução dos cenários de referência.
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-4">
            <div className="flex min-h-40 flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-border bg-muted/20 p-6 text-center">
              <CheckCircle2 className="size-6 text-emerald-500" />
              <p className="text-sm font-medium text-foreground">
                Oracle sincronizado com tolerância alvo ε = 10⁻⁶
              </p>
              <p className="max-w-sm text-xs text-muted-foreground">
                Na FEAT-12 esta área disponibilizará tabelas pesquisáveis de
                Segmentos, Ratings PD/LGD, Produtos CCF e o executor visual de
                cenários Golden Master.
              </p>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
