'use client';

import * as React from 'react';
import {
  Activity,
  BadgeDollarSign,
  Landmark,
  Percent,
  ShieldAlert,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';

import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';

import {
  formatCompactCurrency,
  formatCurrency,
  formatPercent,
  getRorwaSemaphore,
  type OperationResult,
  type SemaphoreStatus,
} from './types';

interface DecisionSummaryStripProps {
  result: OperationResult;
}

const RORWA_TARGET = 0.022;

const SEMAPHORE_STYLES: Record<
  SemaphoreStatus,
  {
    badge: string;
    dot: string;
    value: string;
    accentBorder: string;
  }
> = {
  positive: {
    badge:
      'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300',
    dot: 'bg-emerald-600 dark:bg-emerald-400',
    value: 'text-emerald-700 dark:text-emerald-400',
    accentBorder: 'border-l-emerald-600 dark:border-l-emerald-500',
  },
  warning: {
    badge:
      'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-300',
    dot: 'bg-amber-600 dark:bg-amber-400',
    value: 'text-amber-700 dark:text-amber-400',
    accentBorder: 'border-l-amber-600 dark:border-l-amber-500',
  },
  negative: {
    badge:
      'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300',
    dot: 'bg-rose-600 dark:bg-rose-400',
    value: 'text-rose-700 dark:text-rose-400',
    accentBorder: 'border-l-rose-600 dark:border-l-rose-500',
  },
};

function formatSpreadPp(diffRatio: number): string {
  if (!Number.isFinite(diffRatio)) return '—';
  const pp = diffRatio * 100;
  const sign = pp >= 0 ? '+' : '';
  return `${sign}${pp.toLocaleString('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} p.p.`;
}

function formatSpreadBps(diffRatio: number): string {
  if (!Number.isFinite(diffRatio)) return '—';
  const bps = Math.round(diffRatio * 10_000);
  const sign = bps >= 0 ? '+' : '';
  return `${sign}${bps.toLocaleString('pt-BR')} bps`;
}

function getSemaphoreShortLabel(status: SemaphoreStatus): string {
  if (status === 'positive') return 'Verde';
  if (status === 'warning') return 'Atenção';
  return 'Crítico';
}

export function DecisionSummaryStrip({ result }: DecisionSummaryStripProps) {
  const { totals, resolvedParams, monthly } = result;
  const currency = resolvedParams.currency || 'BRL';

  const rorwaSemaphore = getRorwaSemaphore(totals.rorwa);
  const rorwaStyles = SEMAPHORE_STYLES[rorwaSemaphore.status];
  const rorwaDiffBps = formatSpreadBps(totals.rorwa - RORWA_TARGET);

  const roaeDiff = totals.roae - resolvedParams.coeAnnual;
  const roaeStatus: SemaphoreStatus =
    totals.roae >= resolvedParams.coeAnnual
      ? 'positive'
      : totals.roae >= resolvedParams.coeAnnual * 0.7 && totals.roae > 0
        ? 'warning'
        : 'negative';
  const roaeStyles = SEMAPHORE_STYLES[roaeStatus];

  const roracStatus: SemaphoreStatus =
    totals.rorac >= resolvedParams.coeAnnual
      ? 'positive'
      : totals.rorac > 0
        ? 'warning'
        : 'negative';
  const roracStyles = SEMAPHORE_STYLES[roracStatus];

  const evaPositive = totals.economicProfit >= 0;
  const evaStyles = SEMAPHORE_STYLES[evaPositive ? 'positive' : 'negative'];

  const totalCostOfCapital = React.useMemo(
    () => monthly.reduce((acc, row) => acc + row.costOfCapital, 0),
    [monthly]
  );

  const netMargin =
    Math.abs(totals.mob) > 1e-9 ? totals.bdi / totals.mob : Number.NaN;
  const bdiPositive = totals.bdi >= 0;

  return (
    <Card
      size="sm"
      data-decision-summary-strip
      className="border border-border bg-card shadow-none ring-0"
    >
      <CardContent className="grid grid-cols-2 gap-2.5 py-0 sm:grid-cols-3 lg:grid-cols-6">
        {/* 1. RoRWA */}
        <div
          className={cn(
            'flex min-w-0 flex-col justify-between gap-1 rounded-lg border border-border/80 border-l-2 bg-muted/15 px-2.5 py-2',
            rorwaStyles.accentBorder
          )}
        >
          <div className="flex items-center justify-between gap-1.5">
            <span className="flex items-center gap-1 whitespace-nowrap text-[10px] font-semibold tracking-wide text-muted-foreground uppercase">
              <Activity className="size-3 shrink-0" />
              RoRWA
            </span>
            <Badge
              variant="outline"
              className={cn(
                'h-4 shrink-0 gap-1 px-1.5 py-0 text-[9.5px] font-semibold',
                rorwaStyles.badge
              )}
            >
              <span
                aria-hidden="true"
                className={cn('size-1.5 rounded-full', rorwaStyles.dot)}
              />
              {getSemaphoreShortLabel(rorwaSemaphore.status)}
            </Badge>
          </div>
          <div
            className={cn(
              'whitespace-nowrap font-numeric text-lg leading-none font-bold tracking-tight tabular-nums',
              rorwaStyles.value
            )}
          >
            {formatPercent(totals.rorwa, 2)}
          </div>
          <div className="truncate whitespace-nowrap font-numeric text-[10.5px] text-muted-foreground tabular-nums">
            {rorwaDiffBps} vs. 2,20%
          </div>
        </div>

        {/* 2. ROAE */}
        <div
          className={cn(
            'flex min-w-0 flex-col justify-between gap-1 rounded-lg border border-border/80 border-l-2 bg-muted/15 px-2.5 py-2',
            roaeStyles.accentBorder
          )}
        >
          <div className="flex items-center justify-between gap-1.5">
            <span className="flex items-center gap-1 whitespace-nowrap text-[10px] font-semibold tracking-wide text-muted-foreground uppercase">
              <Percent className="size-3 shrink-0" />
              ROAE
            </span>
            <span
              className={cn(
                'whitespace-nowrap font-numeric text-[10px] font-semibold tabular-nums',
                roaeStyles.value
              )}
            >
              {formatSpreadPp(roaeDiff)}
            </span>
          </div>
          <div
            className={cn(
              'whitespace-nowrap font-numeric text-lg leading-none font-bold tracking-tight tabular-nums',
              roaeStyles.value
            )}
          >
            {formatPercent(totals.roae, 2)}
          </div>
          <div className="truncate whitespace-nowrap font-numeric text-[10.5px] text-muted-foreground tabular-nums">
            vs. CoE {formatPercent(resolvedParams.coeAnnual, 2)}
          </div>
        </div>

        {/* 3. RORAC */}
        <div className="flex min-w-0 flex-col justify-between gap-1 rounded-lg border border-border/80 bg-muted/15 px-2.5 py-2">
          <div className="flex items-center justify-between gap-1.5">
            <span className="flex items-center gap-1 whitespace-nowrap text-[10px] font-semibold tracking-wide text-muted-foreground uppercase">
              <ShieldAlert className="size-3 shrink-0" />
              RORAC
            </span>
            <Badge
              variant="outline"
              className={cn(
                'h-4 shrink-0 px-1.5 py-0 text-[9.5px] font-medium',
                roracStyles.badge
              )}
            >
              CER
            </Badge>
          </div>
          <div className="whitespace-nowrap font-numeric text-lg leading-none font-bold tracking-tight text-foreground tabular-nums">
            {formatPercent(totals.rorac, 2)}
          </div>
          <Tooltip>
            <TooltipTrigger
              render={<span className="inline-block w-full cursor-default" />}
            >
              <div className="truncate whitespace-nowrap font-numeric text-[10.5px] text-muted-foreground tabular-nums">
                CER Médio {formatCompactCurrency(totals.averageCer)}
              </div>
            </TooltipTrigger>
            <TooltipContent side="top">
              <span className="font-numeric tabular-nums">
                CER Médio exato: {formatCurrency(totals.averageCer, currency)}
              </span>
            </TooltipContent>
          </Tooltip>
        </div>

        {/* 4. EVA */}
        <div
          className={cn(
            'flex min-w-0 flex-col justify-between gap-1 rounded-lg border border-border/80 border-l-2 bg-muted/15 px-2.5 py-2',
            evaStyles.accentBorder
          )}
        >
          <div className="flex items-center justify-between gap-1.5">
            <span className="flex items-center gap-1 whitespace-nowrap text-[10px] font-semibold tracking-wide text-muted-foreground uppercase">
              {evaPositive ? (
                <TrendingUp className="size-3 shrink-0 text-emerald-600 dark:text-emerald-400" />
              ) : (
                <TrendingDown className="size-3 shrink-0 text-rose-600 dark:text-rose-400" />
              )}
              EVA
            </span>
            <Badge
              variant="outline"
              className={cn(
                'h-4 shrink-0 px-1.5 py-0 text-[9.5px] font-medium',
                evaStyles.badge
              )}
            >
              {evaPositive ? 'Criação' : 'Destruição'}
            </Badge>
          </div>
          <Tooltip>
            <TooltipTrigger
              render={<span className="inline-block w-fit cursor-default" />}
            >
              <div
                className={cn(
                  'whitespace-nowrap font-numeric text-lg leading-none font-bold tracking-tight tabular-nums',
                  evaStyles.value
                )}
              >
                {formatCompactCurrency(totals.economicProfit)}
              </div>
            </TooltipTrigger>
            <TooltipContent side="top">
              <div className="space-y-0.5 font-numeric text-[11px] tabular-nums">
                <div>
                  EVA exato: {formatCurrency(totals.economicProfit, currency)}
                </div>
                <div>
                  Custo Cap.: -{formatCurrency(totalCostOfCapital, currency)}
                </div>
              </div>
            </TooltipContent>
          </Tooltip>
          <div className="truncate whitespace-nowrap font-numeric text-[10.5px] text-muted-foreground tabular-nums">
            {evaPositive ? 'Criação de Valor' : 'Destruição de Valor'}
          </div>
        </div>

        {/* 5. BDI */}
        <div className="flex min-w-0 flex-col justify-between gap-1 rounded-lg border border-border/80 bg-muted/15 px-2.5 py-2">
          <div className="flex items-center justify-between gap-1.5">
            <span className="flex items-center gap-1 whitespace-nowrap text-[10px] font-semibold tracking-wide text-muted-foreground uppercase">
              <BadgeDollarSign className="size-3 shrink-0" />
              BDI
            </span>
            <span className="whitespace-nowrap font-numeric text-[10px] font-medium text-muted-foreground tabular-nums">
              {Number.isFinite(netMargin) ? formatPercent(netMargin, 1) : '—'}
            </span>
          </div>
          <Tooltip>
            <TooltipTrigger
              render={<span className="inline-block w-fit cursor-default" />}
            >
              <div
                className={cn(
                  'whitespace-nowrap font-numeric text-lg leading-none font-bold tracking-tight tabular-nums',
                  bdiPositive
                    ? 'text-foreground'
                    : 'text-rose-700 dark:text-rose-400'
                )}
              >
                {formatCompactCurrency(totals.bdi)}
              </div>
            </TooltipTrigger>
            <TooltipContent side="top">
              <div className="space-y-0.5 font-numeric text-[11px] tabular-nums">
                <div>BDI exato: {formatCurrency(totals.bdi, currency)}</div>
                <div>MOB total: {formatCurrency(totals.mob, currency)}</div>
                <div>Impostos: {formatCurrency(totals.taxes, currency)}</div>
              </div>
            </TooltipContent>
          </Tooltip>
          <div className="truncate whitespace-nowrap font-numeric text-[10.5px] text-muted-foreground tabular-nums">
            Margem {Number.isFinite(netMargin) ? formatPercent(netMargin, 1) : '—'} · MOB{' '}
            {formatCompactCurrency(totals.mob)}
          </div>
        </div>

        {/* 6. RWA Médio */}
        <div className="flex min-w-0 flex-col justify-between gap-1 rounded-lg border border-border/80 bg-muted/15 px-2.5 py-2">
          <div className="flex items-center justify-between gap-1.5">
            <span className="flex items-center gap-1 whitespace-nowrap text-[10px] font-semibold tracking-wide text-muted-foreground uppercase">
              <Landmark className="size-3 shrink-0" />
              RWA Médio
            </span>
            <Badge
              variant="outline"
              className="h-4 shrink-0 border-border bg-card px-1.5 py-0 font-mono text-[9.5px] font-semibold text-foreground"
            >
              {resolvedParams.approach}
            </Badge>
          </div>
          <Tooltip>
            <TooltipTrigger
              render={<span className="inline-block w-fit cursor-default" />}
            >
              <div className="whitespace-nowrap font-numeric text-lg leading-none font-bold tracking-tight text-foreground tabular-nums">
                {formatCompactCurrency(totals.averageRwa)}
              </div>
            </TooltipTrigger>
            <TooltipContent side="top">
              <div className="space-y-0.5 font-numeric text-[11px] tabular-nums">
                <div>RWA Médio: {formatCurrency(totals.averageRwa, currency)}</div>
                <div>
                  Crédito: {formatCurrency(totals.averageRwaCredit, currency)}
                </div>
                <div>
                  Operacional:{' '}
                  {formatCurrency(totals.averageRwaOperational, currency)}
                </div>
                <div>
                  Cap. Reg. (15%):{' '}
                  {formatCurrency(totals.averageRegCapital, currency)}
                </div>
              </div>
            </TooltipContent>
          </Tooltip>
          <div className="truncate whitespace-nowrap font-numeric text-[10.5px] text-muted-foreground tabular-nums">
            Cap. 15% {formatCompactCurrency(totals.averageRegCapital)}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
