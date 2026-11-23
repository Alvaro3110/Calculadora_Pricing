'use client';

import * as React from 'react';
import { cn } from 'cn';
import {
  Activity,
  BadgeDollarSign,
  Info,
  Landmark,
  Percent,
  ShieldAlert,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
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

interface SimulatorKpiCardsProps {
  result: OperationResult;
}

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
      'border-emerald-500/30 bg-emerald-500/12 text-emerald-700 dark:text-emerald-400',
    dot: 'bg-emerald-500',
    value: 'text-emerald-700 dark:text-emerald-400',
    accentBorder: 'border-l-emerald-500',
  },
  warning: {
    badge:
      'border-amber-500/30 bg-amber-500/12 text-amber-700 dark:text-amber-400',
    dot: 'bg-amber-500',
    value: 'text-amber-700 dark:text-amber-400',
    accentBorder: 'border-l-amber-500',
  },
  negative: {
    badge: 'border-rose-500/30 bg-rose-500/12 text-rose-700 dark:text-rose-400',
    dot: 'bg-rose-500',
    value: 'text-rose-700 dark:text-rose-400',
    accentBorder: 'border-l-rose-500',
  },
};

const APPROACH_BADGE_STYLES: Record<
  OperationResult['resolvedParams']['approach'],
  string
> = {
  IRB: 'border-sky-500/30 bg-sky-500/12 text-sky-700 dark:text-sky-400',
  STD: 'border-violet-500/30 bg-violet-500/12 text-violet-700 dark:text-violet-400',
  LEASING:
    'border-amber-500/30 bg-amber-500/12 text-amber-700 dark:text-amber-400',
};

function getRoaeSemaphore(
  roae: number,
  coeAnnual: number
): { status: SemaphoreStatus; label: string } {
  if (roae >= coeAnnual) {
    return { status: 'positive', label: 'Acima do CoE' };
  }
  if (roae >= coeAnnual * 0.7 && roae > 0) {
    return { status: 'warning', label: 'Abaixo do CoE' };
  }
  return { status: 'negative', label: 'Abaixo do CoE' };
}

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

export function SimulatorKpiCards({ result }: SimulatorKpiCardsProps) {
  const { totals, resolvedParams, monthly } = result;
  const currency = resolvedParams.currency || 'BRL';

  const rorwaSemaphore = getRorwaSemaphore(totals.rorwa);
  const rorwaStyles = SEMAPHORE_STYLES[rorwaSemaphore.status];

  const roaeSpread = totals.roae - resolvedParams.coeAnnual;
  const roaeSemaphore = getRoaeSemaphore(totals.roae, resolvedParams.coeAnnual);
  const roaeStyles = SEMAPHORE_STYLES[roaeSemaphore.status];

  const roracStatus: SemaphoreStatus =
    totals.rorac >= resolvedParams.coeAnnual
      ? 'positive'
      : totals.rorac > 0
        ? 'warning'
        : 'negative';

  const evaStatus: SemaphoreStatus =
    totals.economicProfit >= 0 ? 'positive' : 'negative';
  const evaStyles = SEMAPHORE_STYLES[evaStatus];

  const totalCostOfCapital = React.useMemo(
    () => monthly.reduce((acc, row) => acc + row.costOfCapital, 0),
    [monthly]
  );

  const netMargin =
    Math.abs(totals.mob) > 1e-9 ? totals.bdi / totals.mob : Number.NaN;
  const bdiPositive = totals.bdi >= 0;

  const rwaCreditShare =
    totals.averageRwa > 0 ? totals.averageRwaCredit / totals.averageRwa : 0;
  const rwaOperationalShare =
    totals.averageRwa > 0
      ? totals.averageRwaOperational / totals.averageRwa
      : 0;
  const creditBarPct = Math.min(100, Math.max(0, rwaCreditShare * 100));

  return (
    <div className="@container">
      <div className="grid grid-cols-1 gap-3 @[420px]:grid-cols-2 @[680px]:grid-cols-3">
      {/* 1. RoRWA */}
      <Card
        size="sm"
        className={cn(
          'h-full justify-between border-l-2 transition-colors',
          rorwaStyles.accentBorder
        )}
      >
        <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0">
          <div className="flex min-w-0 items-center gap-1.5">
            <Activity className="size-3.5 shrink-0 text-muted-foreground" />
            <CardTitle className="whitespace-nowrap text-xs font-medium tracking-wide text-muted-foreground uppercase">
              RoRWA
            </CardTitle>
            <Tooltip>
              <TooltipTrigger
                render={
                  <span
                    tabIndex={0}
                    className="inline-flex shrink-0 cursor-help text-muted-foreground/70 hover:text-foreground"
                  />
                }
              >
                <Info className="size-3" />
              </TooltipTrigger>
              <TooltipContent side="top">
                <div className="space-y-0.5 text-[11px]">
                  <div className="font-medium">
                    Retorno sobre Ativos Ponderados pelo Risco
                  </div>
                  <div className="font-numeric tabular-nums">
                    Verde ≥ 2,20% · Âmbar 1,50%–2,19% · Vermelho &lt; 1,50%
                  </div>
                </div>
              </TooltipContent>
            </Tooltip>
          </div>
          <Badge
            variant="outline"
            className={cn('shrink-0 gap-1.5 whitespace-nowrap text-[10px]', rorwaStyles.badge)}
          >
            <span
              aria-hidden="true"
              className={cn('size-1.5 rounded-full', rorwaStyles.dot)}
            />
            {rorwaSemaphore.label}
          </Badge>
        </CardHeader>
        <CardContent className="flex flex-1 flex-col justify-between gap-2">
          <div
            className={cn(
              'font-numeric text-2xl leading-none font-bold tracking-tight tabular-nums',
              rorwaStyles.value
            )}
          >
            {formatPercent(totals.rorwa, 2)}
          </div>
          <div className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
            <span className="whitespace-nowrap">Meta: ≥ 2,20%</span>
            <span className="whitespace-nowrap font-numeric font-medium tabular-nums">
              {formatSpreadBps(totals.rorwa - 0.022)}
            </span>
          </div>
        </CardContent>
      </Card>

      {/* 2. ROAE */}
      <Card
        size="sm"
        className={cn(
          'h-full justify-between border-l-2 transition-colors',
          roaeStyles.accentBorder
        )}
      >
        <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0">
          <div className="flex min-w-0 items-center gap-1.5">
            <Percent className="size-3.5 shrink-0 text-muted-foreground" />
            <CardTitle className="whitespace-nowrap text-xs font-medium tracking-wide text-muted-foreground uppercase">
              ROAE
            </CardTitle>
            <Tooltip>
              <TooltipTrigger
                render={
                  <span
                    tabIndex={0}
                    className="inline-flex shrink-0 cursor-help text-muted-foreground/70 hover:text-foreground"
                  />
                }
              >
                <Info className="size-3" />
              </TooltipTrigger>
              <TooltipContent side="top">
                <div className="space-y-0.5 text-[11px]">
                  <div className="font-medium">
                    Retorno sobre Capital Regulatório Médio (15% RWA)
                  </div>
                  <div className="font-numeric tabular-nums">
                    CoE de referência: {formatPercent(resolvedParams.coeAnnual, 2)} · Spread:{' '}
                    {formatSpreadPp(roaeSpread)} ({formatSpreadBps(roaeSpread)})
                  </div>
                </div>
              </TooltipContent>
            </Tooltip>
          </div>
          <Badge
            variant="outline"
            className={cn('shrink-0 gap-1.5 whitespace-nowrap text-[10px]', roaeStyles.badge)}
          >
            <span
              aria-hidden="true"
              className={cn('size-1.5 rounded-full', roaeStyles.dot)}
            />
            {roaeSemaphore.label}
          </Badge>
        </CardHeader>
        <CardContent className="flex flex-1 flex-col justify-between gap-2">
          <div
            className={cn(
              'font-numeric text-2xl leading-none font-bold tracking-tight tabular-nums',
              roaeStyles.value
            )}
          >
            {formatPercent(totals.roae, 2)}
          </div>
          <div className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
            <span className="whitespace-nowrap font-numeric tabular-nums">
              CoE: {formatPercent(resolvedParams.coeAnnual, 2)}
            </span>
            <span
              className={cn(
                'whitespace-nowrap font-numeric font-medium tabular-nums',
                roaeSpread >= 0
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : 'text-rose-700 dark:text-rose-400'
              )}
            >
              {formatSpreadPp(roaeSpread)}
            </span>
          </div>
        </CardContent>
      </Card>

      {/* 3. RORAC */}
      <Card size="sm" className="h-full justify-between">
        <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0">
          <div className="flex min-w-0 items-center gap-1.5">
            <ShieldAlert className="size-3.5 shrink-0 text-muted-foreground" />
            <CardTitle className="whitespace-nowrap text-xs font-medium tracking-wide text-muted-foreground uppercase">
              RORAC
            </CardTitle>
            <Tooltip>
              <TooltipTrigger
                render={
                  <span
                    tabIndex={0}
                    className="inline-flex shrink-0 cursor-help text-muted-foreground/70 hover:text-foreground"
                  />
                }
              >
                <Info className="size-3" />
              </TooltipTrigger>
              <TooltipContent side="top">
                <div className="space-y-0.5 text-[11px]">
                  <div className="font-medium">
                    Retorno sobre Capital Econômico (CER)
                  </div>
                  <div className="font-numeric tabular-nums">
                    CER Médio: {formatCurrency(totals.averageCer, currency)}
                  </div>
                </div>
              </TooltipContent>
            </Tooltip>
          </div>
          <Badge
            variant="outline"
            className={cn(
              'shrink-0 whitespace-nowrap text-[10px]',
              SEMAPHORE_STYLES[roracStatus].badge
            )}
          >
            Cap. Econômico
          </Badge>
        </CardHeader>
        <CardContent className="flex flex-1 flex-col justify-between gap-2">
          <div className="font-numeric text-2xl leading-none font-bold tracking-tight text-foreground tabular-nums">
            {formatPercent(totals.rorac, 2)}
          </div>
          <div className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
            <span className="whitespace-nowrap">CER Médio</span>
            <span className="whitespace-nowrap font-numeric font-medium text-foreground/85 tabular-nums">
              {formatCompactCurrency(totals.averageCer)}
            </span>
          </div>
        </CardContent>
      </Card>

      {/* 4. EVA */}
      <Card
        size="sm"
        className={cn(
          'h-full justify-between border-l-2 transition-colors',
          evaStyles.accentBorder
        )}
      >
        <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0">
          <div className="flex min-w-0 items-center gap-1.5">
            {totals.economicProfit >= 0 ? (
              <TrendingUp className="size-3.5 shrink-0 text-emerald-500" />
            ) : (
              <TrendingDown className="size-3.5 shrink-0 text-rose-500" />
            )}
            <CardTitle className="whitespace-nowrap text-xs font-medium tracking-wide text-muted-foreground uppercase">
              EVA
            </CardTitle>
            <Tooltip>
              <TooltipTrigger
                render={
                  <span
                    tabIndex={0}
                    className="inline-flex shrink-0 cursor-help text-muted-foreground/70 hover:text-foreground"
                  />
                }
              >
                <Info className="size-3" />
              </TooltipTrigger>
              <TooltipContent side="top">
                <div className="space-y-0.5 text-[11px]">
                  <div className="font-medium">Lucro Econômico (EVA)</div>
                  <div className="font-numeric tabular-nums">
                    BDI deduzido do Custo de Capital Regulatório
                  </div>
                </div>
              </TooltipContent>
            </Tooltip>
          </div>
          <Badge
            variant="outline"
            className={cn('shrink-0 whitespace-nowrap text-[10px]', evaStyles.badge)}
          >
            {totals.economicProfit >= 0 ? 'Criação de Valor' : 'Destruição de Valor'}
          </Badge>
        </CardHeader>
        <CardContent className="flex flex-1 flex-col justify-between gap-2">
          <Tooltip>
            <TooltipTrigger
              render={
                <span className="inline-block w-fit cursor-default" />
              }
            >
              <div
                className={cn(
                  'font-numeric text-2xl leading-none font-bold tracking-tight tabular-nums',
                  evaStyles.value
                )}
              >
                {formatCompactCurrency(totals.economicProfit)}
              </div>
            </TooltipTrigger>
            <TooltipContent side="top">
              <span className="font-numeric tabular-nums">
                EVA exato: {formatCurrency(totals.economicProfit, currency)}
              </span>
            </TooltipContent>
          </Tooltip>
          <div className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
            <span className="whitespace-nowrap">Custo de Capital</span>
            <span className="whitespace-nowrap font-numeric font-medium text-foreground/85 tabular-nums">
              -{formatCompactCurrency(totalCostOfCapital)}
            </span>
          </div>
        </CardContent>
      </Card>

      {/* 5. BDI */}
      <Card size="sm" className="h-full justify-between">
        <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0">
          <div className="flex min-w-0 items-center gap-1.5">
            <BadgeDollarSign className="size-3.5 shrink-0 text-muted-foreground" />
            <CardTitle className="whitespace-nowrap text-xs font-medium tracking-wide text-muted-foreground uppercase">
              BDI
            </CardTitle>
            <Tooltip>
              <TooltipTrigger
                render={
                  <span
                    tabIndex={0}
                    className="inline-flex shrink-0 cursor-help text-muted-foreground/70 hover:text-foreground"
                  />
                }
              >
                <Info className="size-3" />
              </TooltipTrigger>
              <TooltipContent side="top">
                <div className="space-y-0.5 text-[11px]">
                  <div className="font-medium">
                    Benefício Depois de Impostos (Lucro Líq. Gerencial)
                  </div>
                  <div className="font-numeric tabular-nums">
                    MOB acumulado: {formatCurrency(totals.mob, currency)}
                  </div>
                </div>
              </TooltipContent>
            </Tooltip>
          </div>
          <Badge
            variant="secondary"
            className="shrink-0 whitespace-nowrap font-numeric text-[10px] tabular-nums"
          >
            Margem {Number.isFinite(netMargin) ? formatPercent(netMargin, 1) : '—'}
          </Badge>
        </CardHeader>
        <CardContent className="flex flex-1 flex-col justify-between gap-2">
          <Tooltip>
            <TooltipTrigger
              render={
                <span className="inline-block w-fit cursor-default" />
              }
            >
              <div
                className={cn(
                  'font-numeric text-2xl leading-none font-bold tracking-tight tabular-nums',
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
                <div>MOB acumulado: {formatCurrency(totals.mob, currency)}</div>
                <div>Impostos: {formatCurrency(totals.taxes, currency)}</div>
              </div>
            </TooltipContent>
          </Tooltip>
          <div className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
            <span className="whitespace-nowrap">MOB Acumulado</span>
            <span className="whitespace-nowrap font-numeric font-medium text-foreground/85 tabular-nums">
              {formatCompactCurrency(totals.mob)}
            </span>
          </div>
        </CardContent>
      </Card>

      {/* 6. RWA Médio */}
      <Card size="sm" className="h-full justify-between">
        <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0">
          <div className="flex min-w-0 items-center gap-1.5">
            <Landmark className="size-3.5 shrink-0 text-muted-foreground" />
            <CardTitle className="whitespace-nowrap text-xs font-medium tracking-wide text-muted-foreground uppercase">
              RWA Médio
            </CardTitle>
          </div>
          <Badge
            variant="outline"
            className={cn(
              'shrink-0 whitespace-nowrap font-mono text-[10px] font-semibold tracking-wider',
              APPROACH_BADGE_STYLES[resolvedParams.approach]
            )}
          >
            {resolvedParams.approach}
          </Badge>
        </CardHeader>
        <CardContent className="flex flex-1 flex-col justify-between gap-2">
          <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
            <Tooltip>
              <TooltipTrigger
                render={
                  <span className="inline-block w-fit cursor-default" />
                }
              >
                <div className="whitespace-nowrap font-numeric text-2xl leading-none font-bold tracking-tight text-foreground tabular-nums">
                  {formatCompactCurrency(totals.averageRwa)}
                </div>
              </TooltipTrigger>
              <TooltipContent side="top">
                <div className="space-y-0.5 font-numeric text-[11px] tabular-nums">
                  <div>RWA Total Médio: {formatCurrency(totals.averageRwa, currency)}</div>
                  <div>RWA Crédito: {formatCurrency(totals.averageRwaCredit, currency)}</div>
                  <div>
                    RWA Operacional: {formatCurrency(totals.averageRwaOperational, currency)}
                  </div>
                  <div>
                    Cap. Regulatório (15%): {formatCurrency(totals.averageRegCapital, currency)}
                  </div>
                </div>
              </TooltipContent>
            </Tooltip>
            <span className="whitespace-nowrap font-numeric text-[11px] font-medium text-muted-foreground tabular-nums">
              Cap. {formatCompactCurrency(totals.averageRegCapital)}
            </span>
          </div>

          <div className="space-y-1">
            <div className="h-1 w-full overflow-hidden rounded-full bg-muted">
              <div
                className="h-full rounded-full bg-[var(--chart-2)] transition-all"
                style={{ width: `${creditBarPct}%` }}
              />
            </div>
            <div className="flex items-center justify-between gap-2 font-numeric text-[10px] text-muted-foreground tabular-nums">
              <span className="whitespace-nowrap">
                Créd. {formatPercent(rwaCreditShare, 0)}
              </span>
              <span className="whitespace-nowrap">
                Op. {formatPercent(rwaOperationalShare, 0)}
              </span>
            </div>
          </div>
        </CardContent>
      </Card>
      </div>
    </div>
  );
}
