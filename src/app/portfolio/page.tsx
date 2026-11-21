import type { Metadata } from "next";
import { Briefcase, Layers, PieChart, Scale } from "lucide-react";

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
  title: "Portfólio",
};

export default function PortfolioPage() {
  const goldenCount = oracleTables.portfolio_golden_cases.length;

  return (
    <div className="flex flex-1 flex-col gap-6">
      <section className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-semibold tracking-tight text-foreground">
              Portfólio Multi-Operação
            </h1>
            <Badge variant="secondary" className="font-mono text-[11px]">
              Slot FEAT-11
            </Badge>
          </div>
          <p className="text-sm text-muted-foreground">
            Simulação em lote equivalente à aba Portfolio do Excel com
            consolidação ponderada pelo RWA Regulatório.
          </p>
        </div>
        <Badge variant="outline" className="w-fit font-mono text-[11px] tabular-nums">
          {goldenCount} casos Golden Master de portfólio no Oracle
        </Badge>
      </section>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <Card size="sm">
          <CardHeader>
            <CardDescription className="flex items-center gap-1.5 text-xs font-medium">
              <Briefcase className="size-3.5" />
              Operações no Lote
            </CardDescription>
            <CardTitle className="font-mono text-2xl font-semibold text-muted-foreground/70 tabular-nums">
              0
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-xs text-muted-foreground">
              Adição dinâmica de empréstimos, garantias e derivativos SA-CCR.
            </p>
          </CardContent>
        </Card>

        <Card size="sm">
          <CardHeader>
            <CardDescription className="flex items-center gap-1.5 text-xs font-medium">
              <Scale className="size-3.5" />
              RoRWA Consolidado
            </CardDescription>
            <CardTitle className="font-mono text-2xl font-semibold text-muted-foreground/70 tabular-nums">
              —
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-xs text-muted-foreground">
              Média ponderada pelo consumo de RWA médio de cada operação.
            </p>
          </CardContent>
        </Card>

        <Card size="sm">
          <CardHeader>
            <CardDescription className="flex items-center gap-1.5 text-xs font-medium">
              <PieChart className="size-3.5" />
              Lucro Econômico (EVA)
            </CardDescription>
            <CardTitle className="font-mono text-2xl font-semibold text-muted-foreground/70 tabular-nums">
              —
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-xs text-muted-foreground">
              Soma do valor econômico adicionado líquido na carteira simulada.
            </p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="border-b border-border">
          <CardTitle className="flex items-center gap-2 text-sm font-semibold">
            <Layers className="size-4 text-muted-foreground" />
            Consolidação de Lote &amp; Tabela de Operações
          </CardTitle>
          <CardDescription>
            Estrutura preparada para receber o gestor multi-operação e a DRE
            consolidada na implementação da FEAT-11.
          </CardDescription>
        </CardHeader>
        <CardContent className="pt-4">
          <div className="flex min-h-48 flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-border bg-muted/20 p-8 text-center">
            <Briefcase className="size-6 text-muted-foreground/60" />
            <p className="text-sm font-medium text-foreground">
              Módulo de Portfólio pronto para integração
            </p>
            <p className="max-w-md text-xs text-muted-foreground">
              Na FEAT-11 esta área exibirá a grade de operações do portfólio,
              comparativo de consumo de RWA por produto e exportação consolidada.
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
