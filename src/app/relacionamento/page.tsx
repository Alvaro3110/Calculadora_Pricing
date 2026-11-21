import type { Metadata } from "next";
import { ArrowRightLeft, GitCompareArrows, Users } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export const metadata: Metadata = {
  title: "Relacionamento",
};

export default function RelacionamentoPage() {
  return (
    <div className="flex flex-1 flex-col gap-6">
      <section className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-semibold tracking-tight text-foreground">
              Visão Relacionamento
            </h1>
            <Badge variant="secondary" className="font-mono text-[11px]">
              Slot FEAT-11
            </Badge>
          </div>
          <p className="text-sm text-muted-foreground">
            Análise do impacto marginal de novas operações e cenários de
            repactuação sobre a carteira vigente do grupo econômico.
          </p>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader className="border-b border-border">
            <CardTitle className="flex items-center gap-2 text-sm font-semibold">
              <Users className="size-4 text-muted-foreground" />
              Carteira Vigente
            </CardTitle>
            <CardDescription>
              Posição atual do cliente (RWA, BDI, RoRWA e ROAE baseline).
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-4">
            <div className="rounded-lg border border-dashed border-border bg-muted/20 p-4 font-mono text-xs text-muted-foreground tabular-nums">
              Aguardando entrada da posição atual do cliente (FEAT-11).
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="border-b border-border">
            <CardTitle className="flex items-center gap-2 text-sm font-semibold">
              <ArrowRightLeft className="size-4 text-muted-foreground" />
              Operação Nova / Repactuação
            </CardTitle>
            <CardDescription>
              Nova estrutura de crédito ou reprecificação em negociação.
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-4">
            <div className="rounded-lg border border-dashed border-border bg-muted/20 p-4 font-mono text-xs text-muted-foreground tabular-nums">
              Integrado ao motor de cálculo individual (FEAT-11).
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="border-b border-border">
            <CardTitle className="flex items-center gap-2 text-sm font-semibold">
              <GitCompareArrows className="size-4 text-muted-foreground" />
              Relacionamento Consolidado
            </CardTitle>
            <CardDescription>
              Delta marginal de RoRWA, ROAE, RWA Total e EVA do relacionamento.
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-4">
            <div className="rounded-lg border border-dashed border-border bg-muted/20 p-4 font-mono text-xs text-muted-foreground tabular-nums">
              Cálculo ponderado pelo RWA consolidado (FEAT-11).
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
