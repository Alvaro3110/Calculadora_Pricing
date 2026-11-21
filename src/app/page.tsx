import {
  Activity,
  BarChart3,
  Calculator,
  Layers,
  Scale,
  Shield,
  SlidersHorizontal,
} from "lucide-react";

import oracleTables from "@/data/oracle-tables.json";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";

function formatPct(value: number): string {
  return `${(value * 100).toFixed(2).replace(".", ",")}%`;
}

const KPI_PREVIEW = [
  {
    label: "RoRWA Total",
    benchmark: "Meta ≥ 2,20%",
    note: "Retorno sobre RWA Regulatório",
  },
  {
    label: "ROAE Total",
    benchmark: `CoE ${formatPct(oracleTables.constants.coe_annual)}`,
    note: "Retorno sobre Capital Alocado",
  },
  {
    label: "RORAC Total",
    benchmark: "Base CER",
    note: "Retorno sobre Capital Econômico",
  },
  {
    label: "Lucro Econômico (EVA)",
    benchmark: "Criação de Valor",
    note: "BDI descontado do Custo de Capital",
  },
  {
    label: "BDI Total",
    benchmark: "Lucro Líquido",
    note: "Resultado Gerencial Acumulado",
  },
  {
    label: "RWA Médio & Cap. Reg.",
    benchmark: `Fator ${formatPct(oracleTables.constants.capital_reg_pct)}`,
    note: "Consumo Médio de Capital",
  },
] as const;

export default function SimuladorPage() {
  return (
    <div className="flex flex-1 flex-col gap-6">
      <section className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-semibold tracking-tight text-foreground">
              Simulador Individual de Operação
            </h1>
            <Badge variant="outline" className="font-mono text-[11px]">
              IRB · STD · SA-CCR
            </Badge>
          </div>
          <p className="text-sm text-muted-foreground">
            Ambiente institucional pronto para o Split-Pane de precificação
            (INPUT à esquerda, RESULTADO &amp; FLUXO à direita).
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 font-mono text-xs text-muted-foreground tabular-nums">
          <span>RemK {formatPct(oracleTables.constants.remk_pct)}</span>
          <span aria-hidden="true">·</span>
          <span>
            Haircut FX +{formatPct(oracleTables.constants.currency_mismatch_haircut)}
          </span>
        </div>
      </section>

      <div className="flex flex-1 flex-col gap-6 lg:flex-row lg:items-start">
        <Card className="w-full lg:w-[420px] lg:shrink-0">
          <CardHeader className="border-b border-border">
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="flex items-center gap-2 text-sm font-semibold">
                <SlidersHorizontal className="size-4 text-muted-foreground" />
                Painel INPUT
              </CardTitle>
              <Badge variant="secondary" className="font-mono text-[10px]">
                Slot FEAT-09
              </Badge>
            </div>
            <CardDescription>
              Parâmetros contratuais, fluxo de amortização, garantias e presets
              rápidos de mesa.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4 pt-2">
            <div className="space-y-2 rounded-lg border border-dashed border-border bg-muted/30 p-3">
              <div className="flex items-center justify-between text-xs font-medium text-foreground">
                <span className="flex items-center gap-1.5">
                  <Calculator className="size-3.5 text-muted-foreground" />
                  1. Cadastro &amp; Preço
                </span>
                <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
                  {Object.keys(oracleTables.segments).length} seg ·{" "}
                  {Object.keys(oracleTables.products).length} prod
                </span>
              </div>
              <p className="text-xs text-muted-foreground">
                Segmento, Rating Interno (0 a 9,3), Produto, Principal/Notional,
                Spread All-in, Fees Anos 1–10 e flags Large Corporate / Pymes.
              </p>
            </div>

            <div className="space-y-2 rounded-lg border border-dashed border-border bg-muted/30 p-3">
              <div className="flex items-center justify-between text-xs font-medium text-foreground">
                <span className="flex items-center gap-1.5">
                  <Activity className="size-3.5 text-muted-foreground" />
                  2. Fluxo &amp; Amortização
                </span>
                <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
                  1–180 meses
                </span>
              </div>
              <p className="text-xs text-muted-foreground">
                Prazo, carência (0–60 meses), sistemas Bullet a Anual e modal
                para cronograma de amortização irregular.
              </p>
            </div>

            <div className="space-y-2 rounded-lg border border-dashed border-border bg-muted/30 p-3">
              <div className="flex items-center justify-between text-xs font-medium text-foreground">
                <span className="flex items-center gap-1.5">
                  <Shield className="size-3.5 text-muted-foreground" />
                  3. Garantias &amp; Derivativos
                </span>
                <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
                  {Object.keys(oracleTables.financial_guarantees).length} fin ·{" "}
                  {Object.keys(oracleTables.saccr_factors).length} SA-CCR
                </span>
              </div>
              <p className="text-xs text-muted-foreground">
                Até 3 garantias financeiras com alerta de descasamento cambial,
                garantia pessoal e fatores SA-CCR.
              </p>
            </div>
          </CardContent>
        </Card>

        <div className="flex min-w-0 flex-1 flex-col gap-6">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {KPI_PREVIEW.map((kpi) => (
              <Card key={kpi.label} size="sm">
                <CardHeader>
                  <div className="flex items-center justify-between gap-2">
                    <CardDescription className="text-xs font-medium text-muted-foreground">
                      {kpi.label}
                    </CardDescription>
                    <Badge
                      variant="outline"
                      className="font-mono text-[10px] font-normal tabular-nums"
                    >
                      {kpi.benchmark}
                    </Badge>
                  </div>
                  <CardTitle className="font-mono text-xl font-semibold tracking-tight text-muted-foreground/70 tabular-nums">
                    —
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-xs text-muted-foreground">{kpi.note}</p>
                </CardContent>
              </Card>
            ))}
          </div>

          <Card>
            <CardHeader className="border-b border-border">
              <div className="flex items-center justify-between gap-2">
                <CardTitle className="flex items-center gap-2 text-sm font-semibold">
                  <BarChart3 className="size-4 text-muted-foreground" />
                  Painel RESULTADO &amp; FLUXO
                </CardTitle>
                <Badge variant="secondary" className="font-mono text-[10px]">
                  Slot FEAT-10
                </Badge>
              </div>
              <CardDescription>
                Espaço reservado para os gráficos Recharts, cascata DRE Anual
                (Anos 1–10 + Total) e Fluxo Mensal exportável em CSV.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4 pt-2 md:grid-cols-3">
              <div className="flex flex-col gap-1.5 rounded-lg border border-dashed border-border bg-muted/20 p-4">
                <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
                  <BarChart3 className="size-3.5 text-muted-foreground" />
                  Visão Gráfica
                </div>
                <p className="text-xs text-muted-foreground">
                  Curvas mensais de Saldo Devedor, RWA Total e Capital
                  Regulatório, mais cascata anual da DRE.
                </p>
              </div>

              <div className="flex flex-col gap-1.5 rounded-lg border border-dashed border-border bg-muted/20 p-4">
                <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
                  <Layers className="size-3.5 text-muted-foreground" />
                  DRE Anual Gerencial
                </div>
                <p className="text-xs text-muted-foreground">
                  MOB, PDD, MOL, COI, BAI, RemK, Impostos, BDI e Margem de
                  Contribuição do Ano 1 ao Ano 10.
                </p>
              </div>

              <div className="flex flex-col gap-1.5 rounded-lg border border-dashed border-border bg-muted/20 p-4">
                <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
                  <Scale className="size-3.5 text-muted-foreground" />
                  Fluxo Mensal (CSV)
                </div>
                <p className="text-xs text-muted-foreground">
                  Cronograma completo mês a mês com EAD, RWA, PDD IFRS 9 e
                  exportação direta para auditoria.
                </p>
              </div>
            </CardContent>
            <Separator />
            <div className="flex items-center justify-between px-4 py-2.5 font-mono text-[11px] text-muted-foreground tabular-nums">
              <span>Motor quantitativo validado (FEAT-02 a FEAT-06)</span>
              <span>Precisão decimal.js · ε &lt; 10⁻⁶</span>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
