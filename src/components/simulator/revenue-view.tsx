'use client';

import * as React from 'react';
import { Percent, Wallet } from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';

import { DreAnnualTable } from './dre-annual-table';
import {
  formatCurrency,
  formatPercent,
  type OperationResult,
} from './types';

interface RevenueReturnViewProps {
  result: OperationResult;
}

export function RevenueReturnView({ result }: RevenueReturnViewProps) {
  const { totals, resolvedParams, input, monthly } = result;
  const currency = resolvedParams.currency || 'BRL';

  const totalMob = totals.mob;
  const accrualShare =
    Math.abs(totalMob) > 1e-9 ? totals.totalInterest / totalMob : 1;
  const riskFreeShare =
    Math.abs(totalMob) > 1e-9 ? totals.totalFees / totalMob : 0;
  const accrualBarPct = Math.min(100, Math.max(0, accrualShare * 100));

  return (
    <div className="flex flex-col gap-4">
      <DreAnnualTable
        result={result}
        sections={['revenue']}
        title="Retornos Receita (Anual)"
        description={`Decomposição da receita total (MOB) entre Accrual (Juros) e Risk Free (Fees / Tarifas) em ${currency}.`}
      />

      <Card className="border border-border bg-card shadow-none ring-0">
        <CardHeader className="pb-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="space-y-0.5">
              <div className="flex items-center gap-1.5">
                <Wallet className="size-4 text-muted-foreground" />
                <CardTitle className="text-sm font-semibold text-foreground">
                  Composição &amp; Fontes da Receita (Accrual vs. Risk Free)
                </CardTitle>
              </div>
              <CardDescription className="text-xs">
                Visão consolidada do mix de receitas e remuneração de recursos livres no prazo ({monthly.length}m).
              </CardDescription>
            </div>
            <Badge
              variant="outline"
              className="gap-1 font-numeric text-[11px] tabular-nums"
            >
              <Percent className="size-3" />
              Spread {formatPercent(input.spreadAnnual, 2)} a.a.
            </Badge>
          </div>
        </CardHeader>

        <CardContent className="grid grid-cols-1 gap-4 text-xs lg:grid-cols-12">
          <div className="space-y-2.5 rounded-lg border border-border/80 bg-muted/20 p-3 lg:col-span-6">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-foreground">
                MOB Total (Margem Operacional Bruta)
              </span>
              <span className="font-numeric font-bold text-sky-700 tabular-nums dark:text-sky-400">
                {formatCurrency(totals.mob, currency)}
              </span>
            </div>

            <div className="flex h-2 w-full overflow-hidden rounded-full bg-muted">
              <div
                className="h-full bg-[var(--chart-2)] transition-all"
                style={{ width: `${accrualBarPct}%` }}
              />
              <div
                className="h-full bg-[var(--chart-4)] transition-all"
                style={{ width: `${Math.max(0, 100 - accrualBarPct)}%` }}
              />
            </div>

            <div className="flex items-center justify-between gap-2 font-numeric text-[11px] tabular-nums">
              <span className="flex items-center gap-1.5 text-muted-foreground">
                <span className="size-2 shrink-0 rounded-xs bg-[var(--chart-2)]" />
                Accrual / Juros ({formatPercent(accrualShare, 1)})
              </span>
              <span className="font-medium text-foreground">
                {formatCurrency(totals.totalInterest, currency)}
              </span>
            </div>

            <div className="flex items-center justify-between gap-2 font-numeric text-[11px] tabular-nums">
              <span className="flex items-center gap-1.5 text-muted-foreground">
                <span className="size-2 shrink-0 rounded-xs bg-[var(--chart-4)]" />
                Risk Free / Fees ({formatPercent(riskFreeShare, 1)})
              </span>
              <span className="font-medium text-foreground">
                {formatCurrency(totals.totalFees, currency)}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 rounded-lg border border-border/80 bg-muted/10 p-3 sm:grid-cols-4 lg:col-span-6">
            <div className="space-y-0.5">
              <div className="text-[10px] font-medium tracking-wide text-muted-foreground uppercase">
                Spread Anual
              </div>
              <div className="font-numeric text-sm font-semibold text-foreground tabular-nums">
                {formatPercent(input.spreadAnnual, 2)}
              </div>
              <div className="font-numeric text-[11px] text-muted-foreground tabular-nums">
                Taxa mensal {formatPercent(resolvedParams.monthlyRate, 4)}
              </div>
            </div>

            <div className="space-y-0.5">
              <div className="text-[10px] font-medium tracking-wide text-muted-foreground uppercase">
                Fee Upfront
              </div>
              <div className="font-numeric text-sm font-semibold text-foreground tabular-nums">
                {formatCurrency(input.upfrontFee ?? 0, currency)}
              </div>
              <div className="text-[11px] text-muted-foreground">
                Apropriado no M1
              </div>
            </div>

            <div className="space-y-0.5">
              <div className="text-[10px] font-medium tracking-wide text-muted-foreground uppercase">
                Fee Mensal
              </div>
              <div className="font-numeric text-sm font-semibold text-foreground tabular-nums">
                {formatCurrency(input.monthlyFee ?? 0, currency)}
              </div>
              <div className="font-numeric text-[11px] text-muted-foreground tabular-nums">
                Por mês ({monthly.length}m)
              </div>
            </div>

            <div className="space-y-0.5">
              <div className="text-[10px] font-medium tracking-wide text-muted-foreground uppercase">
                Rem. Capital (RemK)
              </div>
              <div className="font-numeric text-sm font-semibold text-indigo-700 tabular-nums dark:text-indigo-400">
                {formatCurrency(totals.remK, currency)}
              </div>
              <div className="font-numeric text-[11px] text-muted-foreground tabular-nums">
                Taxa livre {formatPercent(resolvedParams.freeResourcesRateAnnual, 2)}
              </div>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
