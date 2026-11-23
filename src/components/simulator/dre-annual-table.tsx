'use client';

import * as React from 'react';
import {
  ChevronsDownUp,
  ChevronsUpDown,
  Minus,
  Plus,
} from 'lucide-react';

import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { ScrollArea, ScrollBar } from '@/components/ui/scroll-area';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

import {
  formatCurrency,
  formatPercent,
  getRorwaSemaphore,
  type OperationResult,
} from './types';

export type DreTableSection = 'capital' | 'revenue' | 'pnl';

export interface DreAnnualTableProps {
  result: OperationResult;
  sections?: readonly DreTableSection[];
  title?: string;
  description?: string;
}

const DEFAULT_SECTIONS: readonly DreTableSection[] = [
  'capital',
  'revenue',
  'pnl',
];

interface ExpandState {
  capitalSection: boolean;
  rwaBreakdown: boolean;
  revenueSection: boolean;
  pnlSection: boolean;
  molDetail: boolean;
  baiDetail: boolean;
  bdiDetail: boolean;
}

const ALL_EXPANDED: ExpandState = {
  capitalSection: true,
  rwaBreakdown: true,
  revenueSection: true,
  pnlSection: true,
  molDetail: true,
  baiDetail: true,
  bdiDetail: true,
};

const ALL_COLLAPSED: ExpandState = {
  capitalSection: false,
  rwaBreakdown: false,
  revenueSection: false,
  pnlSection: false,
  molDetail: false,
  baiDetail: false,
  bdiDetail: false,
};

interface AnnualMonthlyBreakdown {
  rwaCreditAvg: number;
  rwaOperationalAvg: number;
  interestSum: number;
  feeSum: number;
}

const ZERO_EPS = 0.005;

function normalizeZero(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.abs(value) < ZERO_EPS ? 0 : value;
}

function formatDreCurrency(
  value: number,
  currency: string,
  showPlusOnPositive = false
): string {
  const clean = normalizeZero(value);
  const formatted = formatCurrency(clean, currency);
  if (showPlusOnPositive && clean > 0) {
    return `+${formatted}`;
  }
  return formatted;
}

function getRorwaValueClass(value: number): string {
  const { status } = getRorwaSemaphore(value);
  if (status === 'positive') return 'text-emerald-700 dark:text-emerald-400';
  if (status === 'warning') return 'text-amber-700 dark:text-amber-400';
  return 'text-rose-700 dark:text-rose-400';
}

function getRoaeValueClass(value: number, coeAnnual: number): string {
  if (value >= coeAnnual) return 'text-emerald-700 dark:text-emerald-400';
  if (value > 0) return 'text-amber-700 dark:text-amber-400';
  return 'text-rose-700 dark:text-rose-400';
}

function getSignedFlowClass(
  value: number,
  kind: 'pdd' | 'coi' | 'remK' | 'taxes' | 'eva' | 'bdi'
): string {
  const clean = normalizeZero(value);
  if (clean === 0 && kind !== 'eva' && kind !== 'bdi') {
    return 'text-muted-foreground';
  }
  switch (kind) {
    case 'pdd':
      return clean < 0
        ? 'text-amber-700 dark:text-amber-400'
        : 'text-emerald-700 dark:text-emerald-400';
    case 'coi':
      return clean < 0
        ? 'text-rose-700 dark:text-rose-400'
        : 'text-foreground';
    case 'remK':
      return 'text-indigo-700 dark:text-indigo-400';
    case 'taxes':
      return clean < 0
        ? 'text-rose-700 dark:text-rose-400'
        : 'text-emerald-700 dark:text-emerald-400';
    case 'eva':
      return clean >= 0
        ? 'text-emerald-700 dark:text-emerald-400'
        : 'text-rose-700 dark:text-rose-400';
    case 'bdi':
      return clean >= 0
        ? 'text-emerald-800 dark:text-emerald-300'
        : 'text-rose-700 dark:text-rose-400';
  }
}

export function DreAnnualTable({
  result,
  sections = DEFAULT_SECTIONS,
  title,
  description,
}: DreAnnualTableProps) {
  const { annual, totals, monthly, resolvedParams } = result;
  const currency = resolvedParams.currency || 'BRL';

  const showCapital = sections.includes('capital');
  const showRevenue = sections.includes('revenue');
  const showPnl = sections.includes('pnl');

  const [state, setState] = React.useState<ExpandState>(ALL_EXPANDED);

  const annualBreakdown = React.useMemo(() => {
    const accMap = new Map<
      number,
      {
        count: number;
        rwaCreditSum: number;
        rwaOperationalSum: number;
        interestSum: number;
        feeSum: number;
      }
    >();

    for (const row of monthly) {
      const existing = accMap.get(row.year) ?? {
        count: 0,
        rwaCreditSum: 0,
        rwaOperationalSum: 0,
        interestSum: 0,
        feeSum: 0,
      };
      existing.count += 1;
      existing.rwaCreditSum += row.rwaCredit;
      existing.rwaOperationalSum += row.rwaOperational;
      existing.interestSum += row.interest;
      existing.feeSum += row.fee;
      accMap.set(row.year, existing);
    }

    const resultMap = new Map<number, AnnualMonthlyBreakdown>();
    for (const [year, acc] of accMap.entries()) {
      const denom = acc.count > 0 ? acc.count : 1;
      resultMap.set(year, {
        rwaCreditAvg: acc.rwaCreditSum / denom,
        rwaOperationalAvg: acc.rwaOperationalSum / denom,
        interestSum: acc.interestSum,
        feeSum: acc.feeSum,
      });
    }
    return resultMap;
  }, [monthly]);

  const hasAnyExpanded = React.useMemo(
    () =>
      (showCapital && state.capitalSection) ||
      (showRevenue && state.revenueSection) ||
      (showPnl && state.pnlSection),
    [
      showCapital,
      showRevenue,
      showPnl,
      state.capitalSection,
      state.revenueSection,
      state.pnlSection,
    ]
  );

  const toggleKey = React.useCallback((key: keyof ExpandState) => {
    setState((prev) => ({ ...prev, [key]: !prev[key] }));
  }, []);

  const handleToggleAll = React.useCallback(() => {
    setState((prev) => {
      const anyOpen =
        (showCapital && prev.capitalSection) ||
        (showRevenue && prev.revenueSection) ||
        (showPnl && prev.pnlSection);
      return anyOpen ? ALL_COLLAPSED : ALL_EXPANDED;
    });
  }, [showCapital, showRevenue, showPnl]);

  const evaIsPositive = totals.economicProfit >= -ZERO_EPS;
  const bdiIsPositive = totals.bdi >= -ZERO_EPS;

  const resolvedTitle = title ?? 'DRE Anual Gerencial & Retorno sobre Capital';
  const resolvedDescription =
    description ??
    `Visão anual fiel ao demonstrativo executivo: Retorno sobre Capital, Retornos de Receita e P&L (MOB → MOL → BAI → BDI) em ${currency}.`;

  return (
    <Card className="border border-border bg-card shadow-none ring-0">
      <CardHeader className="pb-2">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-0.5">
            <CardTitle className="text-sm font-semibold text-foreground">
              {resolvedTitle}
            </CardTitle>
            <CardDescription className="text-xs">
              {resolvedDescription}
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge
              variant="outline"
              className="border-border bg-muted/40 font-numeric text-[11px] text-foreground tabular-nums"
            >
              {monthly.length}m · {annual.length}{' '}
              {annual.length === 1 ? 'ano' : 'anos'}
            </Badge>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleToggleAll}
              className="whitespace-nowrap border-border bg-card text-xs text-foreground hover:bg-muted"
            >
              {hasAnyExpanded ? (
                <>
                  <ChevronsDownUp className="size-3.5" />
                  Recolher Tudo
                </>
              ) : (
                <>
                  <ChevronsUpDown className="size-3.5" />
                  Expandir Tudo
                </>
              )}
            </Button>
          </div>
        </div>
      </CardHeader>

      <CardContent className="px-0 pb-2">
        <ScrollArea className="w-full border-t border-border">
          <div className="[&_[data-slot=table-container]]:overflow-visible">
            <Table className="text-xs">
              <TableHeader>
                <TableRow className="border-b border-border bg-muted/50 hover:bg-muted/50">
                  <TableHead className="sticky left-0 z-10 min-w-[275px] bg-card bg-linear-to-r from-muted/50 to-muted/50 px-4 text-xs font-semibold text-foreground">
                    Linha / Indicador
                  </TableHead>
                  <TableHead className="min-w-[140px] border-r border-border bg-muted/75 px-4 text-right font-numeric text-xs font-bold text-foreground uppercase tabular-nums">
                    TOTAL
                  </TableHead>
                  {annual.map((col) => (
                    <TableHead
                      key={col.year}
                      className="min-w-[124px] text-right font-numeric text-xs font-semibold text-foreground tabular-nums"
                    >
                      Ano {col.year}
                    </TableHead>
                  ))}
                </TableRow>
              </TableHeader>

              <TableBody>
                {/* ═══════════════════════════════════════════════════════════════
                    BLOCO 1 — RETORNO SOBRE CAPITAL - OPERAÇÃO
                   ═══════════════════════════════════════════════════════════════ */}
                {showCapital && (
                  <>
                    <TableRow
                      data-dre-section="capital"
                      className="border-b border-border bg-muted/45 hover:bg-muted/65 dark:bg-rose-500/[0.12] dark:hover:bg-rose-500/[0.16]"
                    >
                      <TableCell className="sticky left-0 z-10 border-l-4 border-l-[#CC092F] bg-card bg-linear-to-r from-muted/45 to-muted/45 px-3 py-2.5 dark:border-l-rose-500 dark:from-rose-500/[0.12] dark:to-rose-500/[0.12]">
                        <div className="flex items-center gap-2">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-xs"
                            onClick={() => toggleKey('capitalSection')}
                            aria-expanded={state.capitalSection}
                            aria-label={`${state.capitalSection ? 'Recolher' : 'Expandir'} Retorno sobre Capital - Operação`}
                            className="size-5 shrink-0 rounded-md border border-border bg-card text-foreground hover:bg-muted dark:border-rose-400/40 dark:bg-rose-500/20 dark:text-rose-200"
                          >
                            {state.capitalSection ? (
                              <Minus className="size-3" />
                            ) : (
                              <Plus className="size-3" />
                            )}
                          </Button>
                          <span className="truncate text-xs font-bold tracking-tight text-foreground dark:text-rose-200">
                            Retorno sobre Capital - Operação
                          </span>
                        </div>
                      </TableCell>
                      <TableCell className="border-r border-border bg-muted/65 px-4 text-right font-numeric font-bold tabular-nums dark:bg-rose-500/[0.18]">
                        {!state.capitalSection && (
                          <span className={getRorwaValueClass(totals.rorwa)}>
                            RoRWA {formatPercent(totals.rorwa, 2)}
                          </span>
                        )}
                      </TableCell>
                      {annual.map((col) => (
                        <TableCell
                          key={col.year}
                          className="text-right font-numeric font-semibold tabular-nums"
                        >
                          {!state.capitalSection && (
                            <span className={getRorwaValueClass(col.rorwa)}>
                              {formatPercent(col.rorwa, 2)}
                            </span>
                          )}
                        </TableCell>
                      ))}
                    </TableRow>

                    {state.capitalSection && (
                      <>
                        {/* 1.1 RWA Operação — expansível em Crédito + Operacional */}
                        <TableRow
                          data-dre-group="rwa"
                          className="border-b border-border/70 bg-muted/25 hover:bg-muted/45 dark:bg-sky-500/[0.08] dark:hover:bg-sky-500/[0.12]"
                        >
                          <TableCell className="sticky left-0 z-10 border-l-[3px] border-l-blue-600 bg-card bg-linear-to-r from-muted/25 to-muted/25 py-2 pr-4 pl-4 dark:border-l-sky-500 dark:from-sky-500/[0.08] dark:to-sky-500/[0.08]">
                            <div className="flex items-center gap-2">
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon-xs"
                                onClick={() => toggleKey('rwaBreakdown')}
                                aria-expanded={state.rwaBreakdown}
                                aria-label={`${state.rwaBreakdown ? 'Recolher' : 'Expandir'} RWA Operação`}
                                className="size-5 shrink-0 rounded-md border border-border bg-card text-foreground hover:bg-muted dark:border-sky-500/35 dark:bg-sky-500/10 dark:text-sky-300"
                              >
                                {state.rwaBreakdown ? (
                                  <Minus className="size-3" />
                                ) : (
                                  <Plus className="size-3" />
                                )}
                              </Button>
                              <span className="truncate font-semibold text-foreground">
                                RWA Operação ({currency})
                              </span>
                            </div>
                          </TableCell>
                          <TableCell className="border-r border-border bg-muted/40 px-4 text-right font-numeric font-bold text-foreground tabular-nums dark:bg-sky-500/[0.13]">
                            {formatDreCurrency(totals.averageRwa, currency)}
                          </TableCell>
                          {annual.map((col) => (
                            <TableCell
                              key={col.year}
                              className="text-right font-numeric font-semibold text-foreground tabular-nums"
                            >
                              {formatDreCurrency(col.averageRwa, currency)}
                            </TableCell>
                          ))}
                        </TableRow>

                        {state.rwaBreakdown && (
                          <>
                            <TableRow
                              data-dre-child-of="rwa"
                              className="border-b border-border/60 bg-card hover:bg-muted/35"
                            >
                              <TableCell className="sticky left-0 z-10 border-l-2 border-l-blue-600/35 bg-card py-1.5 pr-4 pl-10 dark:border-l-sky-500/35">
                                <div className="flex items-center gap-2 text-muted-foreground">
                                  <span
                                    aria-hidden="true"
                                    className="size-1.5 shrink-0 rounded-full bg-blue-600/70 dark:bg-sky-500/65"
                                  />
                                  <span className="truncate font-normal text-foreground/85">
                                    Crédito
                                  </span>
                                </div>
                              </TableCell>
                              <TableCell className="border-r border-border bg-muted/30 px-4 py-1.5 text-right font-numeric font-medium text-muted-foreground tabular-nums">
                                {formatDreCurrency(
                                  totals.averageRwaCredit,
                                  currency
                                )}
                              </TableCell>
                              {annual.map((col) => {
                                const brk = annualBreakdown.get(col.year);
                                return (
                                  <TableCell
                                    key={col.year}
                                    className="py-1.5 text-right font-numeric text-muted-foreground tabular-nums"
                                  >
                                    {formatDreCurrency(
                                      brk?.rwaCreditAvg ?? 0,
                                      currency
                                    )}
                                  </TableCell>
                                );
                              })}
                            </TableRow>

                            <TableRow
                              data-dre-child-of="rwa"
                              className="border-b border-border/60 bg-card hover:bg-muted/35"
                            >
                              <TableCell className="sticky left-0 z-10 border-l-2 border-l-blue-600/35 bg-card py-1.5 pr-4 pl-10 dark:border-l-sky-500/35">
                                <div className="flex items-center gap-2 text-muted-foreground">
                                  <span
                                    aria-hidden="true"
                                    className="size-1.5 shrink-0 rounded-full bg-blue-600/70 dark:bg-sky-500/65"
                                  />
                                  <span className="truncate font-normal text-foreground/85">
                                    Operacional
                                  </span>
                                </div>
                              </TableCell>
                              <TableCell className="border-r border-border bg-muted/30 px-4 py-1.5 text-right font-numeric font-medium text-muted-foreground tabular-nums">
                                {formatDreCurrency(
                                  totals.averageRwaOperational,
                                  currency
                                )}
                              </TableCell>
                              {annual.map((col) => {
                                const brk = annualBreakdown.get(col.year);
                                return (
                                  <TableCell
                                    key={col.year}
                                    className="py-1.5 text-right font-numeric text-muted-foreground tabular-nums"
                                  >
                                    {formatDreCurrency(
                                      brk?.rwaOperationalAvg ?? 0,
                                      currency
                                    )}
                                  </TableCell>
                                );
                              })}
                            </TableRow>
                          </>
                        )}

                        {/* 1.2 Capital Médio (15% RWA) */}
                        <TableRow
                          data-dre-row="capital-medio"
                          className="border-b border-border/60 bg-card hover:bg-muted/35"
                        >
                          <TableCell className="sticky left-0 z-10 border-l-[3px] border-l-border bg-card py-2 pr-4 pl-6 font-medium text-foreground">
                            Capital Médio
                          </TableCell>
                          <TableCell className="border-r border-border bg-muted/30 px-4 text-right font-numeric font-semibold text-foreground tabular-nums">
                            {formatDreCurrency(
                              totals.averageRegCapital,
                              currency
                            )}
                          </TableCell>
                          {annual.map((col) => (
                            <TableCell
                              key={col.year}
                              className="text-right font-numeric text-foreground/90 tabular-nums"
                            >
                              {formatDreCurrency(col.averageRegCapital, currency)}
                            </TableCell>
                          ))}
                        </TableRow>

                        {/* 1.3 RoRWA Operação */}
                        <TableRow
                          data-dre-row="rorwa"
                          className="border-b border-border/70 bg-muted/30 hover:bg-muted/50"
                        >
                          <TableCell className="sticky left-0 z-10 border-l-[3px] border-l-[#CC092F]/55 bg-card bg-linear-to-r from-muted/30 to-muted/30 py-2 pr-4 pl-6 font-bold text-foreground">
                            RoRWA Operação
                          </TableCell>
                          <TableCell
                            className={cn(
                              'border-r border-border bg-muted/50 px-4 text-right font-numeric font-bold tabular-nums',
                              getRorwaValueClass(totals.rorwa)
                            )}
                          >
                            {formatPercent(totals.rorwa, 2)}
                          </TableCell>
                          {annual.map((col) => (
                            <TableCell
                              key={col.year}
                              className={cn(
                                'text-right font-numeric font-bold tabular-nums',
                                getRorwaValueClass(col.rorwa)
                              )}
                            >
                              {formatPercent(col.rorwa, 2)}
                            </TableCell>
                          ))}
                        </TableRow>

                        {/* 1.4 Lucro Econômico (EVA) */}
                        <TableRow
                          data-dre-row="eva"
                          className={cn(
                            'border-b border-border/70',
                            evaIsPositive
                              ? 'bg-emerald-50/70 hover:bg-emerald-50 dark:bg-emerald-500/[0.11] dark:hover:bg-emerald-500/[0.15]'
                              : 'bg-rose-50/70 hover:bg-rose-50 dark:bg-rose-500/[0.11] dark:hover:bg-rose-500/[0.15]'
                          )}
                        >
                          <TableCell
                            className={cn(
                              'sticky left-0 z-10 bg-card py-2 pr-4 pl-6 font-bold',
                              evaIsPositive
                                ? 'border-l-[3px] border-l-emerald-600 bg-linear-to-r from-emerald-50/70 to-emerald-50/70 text-emerald-900 dark:border-l-emerald-500 dark:from-emerald-500/[0.11] dark:to-emerald-500/[0.11] dark:text-emerald-300'
                                : 'border-l-[3px] border-l-rose-600 bg-linear-to-r from-rose-50/70 to-rose-50/70 text-rose-900 dark:border-l-rose-500 dark:from-rose-500/[0.11] dark:to-rose-500/[0.11] dark:text-rose-300'
                            )}
                          >
                            Lucro Econômico
                          </TableCell>
                          <TableCell
                            className={cn(
                              'border-r border-border px-4 text-right font-numeric font-bold tabular-nums',
                              evaIsPositive
                                ? 'bg-emerald-100/60 dark:bg-emerald-500/[0.17]'
                                : 'bg-rose-100/60 dark:bg-rose-500/[0.17]',
                              getSignedFlowClass(totals.economicProfit, 'eva')
                            )}
                          >
                            {formatDreCurrency(totals.economicProfit, currency)}
                          </TableCell>
                          {annual.map((col) => (
                            <TableCell
                              key={col.year}
                              className={cn(
                                'text-right font-numeric font-bold tabular-nums',
                                getSignedFlowClass(col.economicProfit, 'eva')
                              )}
                            >
                              {formatDreCurrency(col.economicProfit, currency)}
                            </TableCell>
                          ))}
                        </TableRow>

                        {/* 1.5 ROAE */}
                        <TableRow
                          data-dre-row="roae"
                          className="border-b border-border/70 bg-muted/30 hover:bg-muted/50"
                        >
                          <TableCell className="sticky left-0 z-10 border-l-[3px] border-l-[#CC092F]/55 bg-card bg-linear-to-r from-muted/30 to-muted/30 py-2 pr-4 pl-6 font-bold text-foreground">
                            ROAE
                          </TableCell>
                          <TableCell
                            className={cn(
                              'border-r border-border bg-muted/50 px-4 text-right font-numeric font-bold tabular-nums',
                              getRoaeValueClass(
                                totals.roae,
                                resolvedParams.coeAnnual
                              )
                            )}
                          >
                            {formatPercent(totals.roae, 2)}
                          </TableCell>
                          {annual.map((col) => (
                            <TableCell
                              key={col.year}
                              className={cn(
                                'text-right font-numeric font-bold tabular-nums',
                                getRoaeValueClass(
                                  col.roae,
                                  resolvedParams.coeAnnual
                                )
                              )}
                            >
                              {formatPercent(col.roae, 2)}
                            </TableCell>
                          ))}
                        </TableRow>
                      </>
                    )}
                  </>
                )}

                {/* ═══════════════════════════════════════════════════════════════
                    BLOCO 2 — RETORNOS RECEITA
                   ═══════════════════════════════════════════════════════════════ */}
                {showRevenue && (
                  <>
                    <TableRow
                      data-dre-section="revenue"
                      className={cn(
                        'border-b border-border bg-muted/45 hover:bg-muted/65 dark:bg-sky-500/[0.12] dark:hover:bg-sky-500/[0.16]',
                        showCapital && 'border-t-2 border-t-border'
                      )}
                    >
                      <TableCell className="sticky left-0 z-10 border-l-4 border-l-blue-700 bg-card bg-linear-to-r from-muted/45 to-muted/45 px-3 py-2.5 dark:border-l-sky-500 dark:from-sky-500/[0.12] dark:to-sky-500/[0.12]">
                        <div className="flex items-center gap-2">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-xs"
                            onClick={() => toggleKey('revenueSection')}
                            aria-expanded={state.revenueSection}
                            aria-label={`${state.revenueSection ? 'Recolher' : 'Expandir'} Retornos Receita`}
                            className="size-5 shrink-0 rounded-md border border-border bg-card text-foreground hover:bg-muted dark:border-sky-400/40 dark:bg-sky-500/15 dark:text-sky-200"
                          >
                            {state.revenueSection ? (
                              <Minus className="size-3" />
                            ) : (
                              <Plus className="size-3" />
                            )}
                          </Button>
                          <span className="truncate font-bold text-foreground dark:text-sky-200">
                            Retornos Receita
                          </span>
                          <span className="hidden text-[11px] font-medium text-muted-foreground sm:inline dark:text-sky-300/80">
                            · Total Receita (MOB)
                          </span>
                        </div>
                      </TableCell>
                      <TableCell className="border-r border-border bg-muted/65 px-4 text-right font-numeric font-bold text-blue-800 tabular-nums dark:bg-sky-500/[0.18] dark:text-sky-300">
                        {formatDreCurrency(totals.mob, currency)}
                      </TableCell>
                      {annual.map((col) => (
                        <TableCell
                          key={col.year}
                          className="text-right font-numeric font-semibold text-blue-800 tabular-nums dark:text-sky-300"
                        >
                          {formatDreCurrency(col.mob, currency)}
                        </TableCell>
                      ))}
                    </TableRow>

                    {state.revenueSection && (
                      <>
                        <TableRow
                          data-dre-child-of="revenue"
                          className="border-b border-border/60 bg-card hover:bg-muted/35"
                        >
                          <TableCell className="sticky left-0 z-10 border-l-2 border-l-blue-600/35 bg-card py-1.5 pr-4 pl-9 dark:border-l-sky-500/35">
                            <div className="flex items-center gap-2">
                              <span
                                aria-hidden="true"
                                className="size-1.5 shrink-0 rounded-full bg-blue-600/70 dark:bg-sky-500/65"
                              />
                              <span className="truncate text-foreground/90">
                                Accrual
                              </span>
                            </div>
                          </TableCell>
                          <TableCell className="border-r border-border bg-muted/30 px-4 py-1.5 text-right font-numeric font-medium text-blue-700 tabular-nums dark:text-sky-400">
                            {formatDreCurrency(totals.totalInterest, currency)}
                          </TableCell>
                          {annual.map((col) => {
                            const brk = annualBreakdown.get(col.year);
                            return (
                              <TableCell
                                key={col.year}
                                className="py-1.5 text-right font-numeric text-blue-700 tabular-nums dark:text-sky-400"
                              >
                                {formatDreCurrency(
                                  brk?.interestSum ?? 0,
                                  currency
                                )}
                              </TableCell>
                            );
                          })}
                        </TableRow>

                        <TableRow
                          data-dre-child-of="revenue"
                          className="border-b border-border/60 bg-card hover:bg-muted/35"
                        >
                          <TableCell className="sticky left-0 z-10 border-l-2 border-l-blue-600/35 bg-card py-1.5 pr-4 pl-9 dark:border-l-sky-500/35">
                            <div className="flex items-center gap-2">
                              <span
                                aria-hidden="true"
                                className="size-1.5 shrink-0 rounded-full bg-indigo-600/70 dark:bg-indigo-500/65"
                              />
                              <span className="truncate text-foreground/90">
                                Risk Free
                              </span>
                            </div>
                          </TableCell>
                          <TableCell
                            className={cn(
                              'border-r border-border bg-muted/30 px-4 py-1.5 text-right font-numeric font-medium tabular-nums',
                              normalizeZero(totals.totalFees) === 0
                                ? 'text-muted-foreground'
                                : 'text-indigo-700 dark:text-indigo-400'
                            )}
                          >
                            {formatDreCurrency(totals.totalFees, currency)}
                          </TableCell>
                          {annual.map((col) => {
                            const brk = annualBreakdown.get(col.year);
                            const val = brk?.feeSum ?? 0;
                            return (
                              <TableCell
                                key={col.year}
                                className={cn(
                                  'py-1.5 text-right font-numeric tabular-nums',
                                  normalizeZero(val) === 0
                                    ? 'text-muted-foreground'
                                    : 'text-indigo-700 dark:text-indigo-400'
                                )}
                              >
                                {formatDreCurrency(val, currency)}
                              </TableCell>
                            );
                          })}
                        </TableRow>
                      </>
                    )}
                  </>
                )}

                {/* ═══════════════════════════════════════════════════════════════
                    BLOCO 3 — P&L (SEQUÊNCIA EXATA DO EXCEL: MOB → PDD → MOL → Gastos → BAI → Rem. Capital → Impostos → BDI)
                   ═══════════════════════════════════════════════════════════════ */}
                {showPnl && (
                  <>
                    <TableRow
                      data-dre-section="pnl"
                      className={cn(
                        'border-b border-border bg-muted/55 hover:bg-muted/75 dark:bg-slate-400/[0.12] dark:hover:bg-slate-400/[0.16]',
                        (showCapital || showRevenue) &&
                          'border-t-2 border-t-border'
                      )}
                    >
                      <TableCell className="sticky left-0 z-10 border-l-4 border-l-slate-700 bg-card bg-linear-to-r from-muted/55 to-muted/55 px-3 py-2.5 dark:border-l-slate-400 dark:from-slate-400/[0.12] dark:to-slate-400/[0.12]">
                        <div className="flex items-center gap-2">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-xs"
                            onClick={() => toggleKey('pnlSection')}
                            aria-expanded={state.pnlSection}
                            aria-label={`${state.pnlSection ? 'Recolher' : 'Expandir'} P&L`}
                            className="size-5 shrink-0 rounded-md border border-border bg-card text-foreground hover:bg-muted"
                          >
                            {state.pnlSection ? (
                              <Minus className="size-3" />
                            ) : (
                              <Plus className="size-3" />
                            )}
                          </Button>
                          <span className="truncate font-bold tracking-tight text-foreground">
                            P&amp;L
                          </span>
                          <span className="hidden text-[11px] font-normal text-muted-foreground sm:inline">
                            · Cascata DRE (MOB → BDI)
                          </span>
                        </div>
                      </TableCell>
                      <TableCell className="border-r border-border bg-muted/75 px-4 text-right font-numeric font-bold tabular-nums dark:bg-slate-400/[0.17]">
                        {!state.pnlSection && (
                          <span className={getSignedFlowClass(totals.bdi, 'bdi')}>
                            BDI {formatDreCurrency(totals.bdi, currency)}
                          </span>
                        )}
                      </TableCell>
                      {annual.map((col) => (
                        <TableCell
                          key={col.year}
                          className="text-right font-numeric font-semibold tabular-nums"
                        >
                          {!state.pnlSection && (
                            <span className={getSignedFlowClass(col.bdi, 'bdi')}>
                              {formatDreCurrency(col.bdi, currency)}
                            </span>
                          )}
                        </TableCell>
                      ))}
                    </TableRow>

                    {state.pnlSection && (
                      <>
                        {/* 3.1 MOB */}
                        <TableRow
                          data-dre-row="mob"
                          className="border-b border-border/70 bg-muted/25 hover:bg-muted/45 dark:bg-sky-500/[0.08] dark:hover:bg-sky-500/[0.12]"
                        >
                          <TableCell className="sticky left-0 z-10 border-l-[3px] border-l-blue-600 bg-card bg-linear-to-r from-muted/25 to-muted/25 py-2 pr-4 pl-6 font-semibold text-blue-900 dark:border-l-sky-500 dark:from-sky-500/[0.08] dark:to-sky-500/[0.08] dark:text-sky-300">
                            MOB
                          </TableCell>
                          <TableCell className="border-r border-border bg-muted/40 px-4 text-right font-numeric font-bold text-blue-800 tabular-nums dark:bg-sky-500/[0.13] dark:text-sky-300">
                            {formatDreCurrency(totals.mob, currency)}
                          </TableCell>
                          {annual.map((col) => (
                            <TableCell
                              key={col.year}
                              className="text-right font-numeric font-semibold text-blue-800 tabular-nums dark:text-sky-400"
                            >
                              {formatDreCurrency(col.mob, currency)}
                            </TableCell>
                          ))}
                        </TableRow>

                        {/* 3.2 PDD */}
                        {state.molDetail && (
                          <TableRow
                            data-dre-child-of="mol"
                            className="border-b border-border/60 bg-card hover:bg-muted/35"
                          >
                            <TableCell className="sticky left-0 z-10 border-l-2 border-l-cyan-600/35 bg-card py-1.5 pr-4 pl-9 dark:border-l-cyan-500/35">
                              <div className="flex items-center gap-2">
                                <span
                                  aria-hidden="true"
                                  className="size-1.5 shrink-0 rounded-full bg-amber-500/80"
                                />
                                <span className="truncate text-foreground/90">
                                  PDD
                                </span>
                                <span className="text-[10px] text-muted-foreground">
                                  (IFRS 9)
                                </span>
                              </div>
                            </TableCell>
                            <TableCell
                              className={cn(
                                'border-r border-border bg-muted/30 px-4 py-1.5 text-right font-numeric font-medium tabular-nums',
                                getSignedFlowClass(-totals.pdd, 'pdd')
                              )}
                            >
                              {formatDreCurrency(-totals.pdd, currency, true)}
                            </TableCell>
                            {annual.map((col) => (
                              <TableCell
                                key={col.year}
                                className={cn(
                                  'py-1.5 text-right font-numeric tabular-nums',
                                  getSignedFlowClass(-col.pdd, 'pdd')
                                )}
                              >
                                {formatDreCurrency(-col.pdd, currency, true)}
                              </TableCell>
                            ))}
                          </TableRow>
                        )}

                        {/* 3.3 MOL */}
                        <TableRow
                          data-dre-group="mol"
                          className="border-b border-border/70 bg-muted/30 hover:bg-muted/50 dark:bg-cyan-500/[0.10] dark:hover:bg-cyan-500/[0.14]"
                        >
                          <TableCell className="sticky left-0 z-10 border-l-[3px] border-l-cyan-600 bg-card bg-linear-to-r from-muted/30 to-muted/30 py-2 pr-4 pl-4 dark:border-l-cyan-500 dark:from-cyan-500/[0.10] dark:to-cyan-500/[0.10]">
                            <div className="flex items-center gap-2">
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon-xs"
                                onClick={() => toggleKey('molDetail')}
                                aria-expanded={state.molDetail}
                                aria-label={`${state.molDetail ? 'Recolher' : 'Expandir'} detalhe PDD de MOL`}
                                className="size-5 shrink-0 rounded-md border border-border bg-card text-foreground hover:bg-muted dark:border-cyan-500/35 dark:bg-cyan-500/10 dark:text-cyan-300"
                              >
                                {state.molDetail ? (
                                  <Minus className="size-3" />
                                ) : (
                                  <Plus className="size-3" />
                                )}
                              </Button>
                              <span className="truncate font-semibold text-foreground dark:text-cyan-300">
                                MOL
                              </span>
                            </div>
                          </TableCell>
                          <TableCell className="border-r border-border bg-muted/50 px-4 text-right font-numeric font-bold text-foreground tabular-nums dark:bg-cyan-500/[0.15] dark:text-cyan-300">
                            {formatDreCurrency(totals.mol, currency)}
                          </TableCell>
                          {annual.map((col) => (
                            <TableCell
                              key={col.year}
                              className="text-right font-numeric font-semibold text-foreground/90 tabular-nums dark:text-cyan-300"
                            >
                              {formatDreCurrency(col.mol, currency)}
                            </TableCell>
                          ))}
                        </TableRow>

                        {/* 3.4 Gastos (COI) */}
                        {state.baiDetail && (
                          <TableRow
                            data-dre-child-of="bai"
                            className="border-b border-border/60 bg-card hover:bg-muted/35"
                          >
                            <TableCell className="sticky left-0 z-10 border-l-2 border-l-indigo-600/35 bg-card py-1.5 pr-4 pl-9 dark:border-l-indigo-500/35">
                              <div className="flex items-center gap-2">
                                <span
                                  aria-hidden="true"
                                  className="size-1.5 shrink-0 rounded-full bg-rose-600/75 dark:bg-rose-500/70"
                                />
                                <span className="truncate text-foreground/90">
                                  Gastos
                                </span>
                                <span className="text-[10px] text-muted-foreground">
                                  (COI)
                                </span>
                              </div>
                            </TableCell>
                            <TableCell
                              className={cn(
                                'border-r border-border bg-muted/30 px-4 py-1.5 text-right font-numeric font-medium tabular-nums',
                                getSignedFlowClass(-totals.expenses, 'coi')
                              )}
                            >
                              {formatDreCurrency(-totals.expenses, currency)}
                            </TableCell>
                            {annual.map((col) => (
                              <TableCell
                                key={col.year}
                                className={cn(
                                  'py-1.5 text-right font-numeric tabular-nums',
                                  getSignedFlowClass(-col.expenses, 'coi')
                                )}
                              >
                                {formatDreCurrency(-col.expenses, currency)}
                              </TableCell>
                            ))}
                          </TableRow>
                        )}

                        {/* 3.5 BAI */}
                        <TableRow
                          data-dre-group="bai"
                          className="border-b border-border/70 bg-muted/30 hover:bg-muted/50 dark:bg-indigo-500/[0.10] dark:hover:bg-indigo-500/[0.14]"
                        >
                          <TableCell className="sticky left-0 z-10 border-l-[3px] border-l-indigo-600 bg-card bg-linear-to-r from-muted/30 to-muted/30 py-2 pr-4 pl-4 dark:border-l-indigo-500 dark:from-indigo-500/[0.10] dark:to-indigo-500/[0.10]">
                            <div className="flex items-center gap-2">
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon-xs"
                                onClick={() => toggleKey('baiDetail')}
                                aria-expanded={state.baiDetail}
                                aria-label={`${state.baiDetail ? 'Recolher' : 'Expandir'} detalhe Gastos de BAI`}
                                className="size-5 shrink-0 rounded-md border border-border bg-card text-foreground hover:bg-muted dark:border-indigo-500/35 dark:bg-indigo-500/10 dark:text-indigo-300"
                              >
                                {state.baiDetail ? (
                                  <Minus className="size-3" />
                                ) : (
                                  <Plus className="size-3" />
                                )}
                              </Button>
                              <span className="truncate font-semibold text-foreground dark:text-indigo-300">
                                BAI
                              </span>
                            </div>
                          </TableCell>
                          <TableCell className="border-r border-border bg-muted/50 px-4 text-right font-numeric font-bold text-indigo-800 tabular-nums dark:bg-indigo-500/[0.15] dark:text-indigo-300">
                            {formatDreCurrency(totals.bai, currency)}
                          </TableCell>
                          {annual.map((col) => (
                            <TableCell
                              key={col.year}
                              className="text-right font-numeric font-semibold text-indigo-800 tabular-nums dark:text-indigo-300"
                            >
                              {formatDreCurrency(col.bai, currency)}
                            </TableCell>
                          ))}
                        </TableRow>

                        {/* 3.6 Rem. Capital & 3.7 Impostos */}
                        {state.bdiDetail && (
                          <>
                            <TableRow
                              data-dre-child-of="bdi"
                              className="border-b border-border/60 bg-card hover:bg-muted/35"
                            >
                              <TableCell className="sticky left-0 z-10 border-l-2 border-l-emerald-600/35 bg-card py-1.5 pr-4 pl-9 dark:border-l-emerald-500/35">
                                <div className="flex items-center gap-2">
                                  <span
                                    aria-hidden="true"
                                    className="size-1.5 shrink-0 rounded-full bg-indigo-600/75 dark:bg-indigo-500/70"
                                  />
                                  <span className="truncate text-foreground/90">
                                    Rem. Capital
                                  </span>
                                </div>
                              </TableCell>
                              <TableCell
                                className={cn(
                                  'border-r border-border bg-muted/30 px-4 py-1.5 text-right font-numeric font-medium tabular-nums',
                                  getSignedFlowClass(totals.remK, 'remK')
                                )}
                              >
                                {formatDreCurrency(totals.remK, currency)}
                              </TableCell>
                              {annual.map((col) => (
                                <TableCell
                                  key={col.year}
                                  className={cn(
                                    'py-1.5 text-right font-numeric tabular-nums',
                                    getSignedFlowClass(col.remK, 'remK')
                                  )}
                                >
                                  {formatDreCurrency(col.remK, currency)}
                                </TableCell>
                              ))}
                            </TableRow>

                            <TableRow
                              data-dre-child-of="bdi"
                              className="border-b border-border/60 bg-card hover:bg-muted/35"
                            >
                              <TableCell className="sticky left-0 z-10 border-l-2 border-l-emerald-600/35 bg-card py-1.5 pr-4 pl-9 dark:border-l-emerald-500/35">
                                <div className="flex items-center gap-2">
                                  <span
                                    aria-hidden="true"
                                    className="size-1.5 shrink-0 rounded-full bg-rose-600/75 dark:bg-rose-500/70"
                                  />
                                  <span className="truncate text-foreground/90">
                                    Impostos
                                  </span>
                                  <span className="text-[10px] text-muted-foreground">
                                    (IR / CSLL)
                                  </span>
                                </div>
                              </TableCell>
                              <TableCell
                                className={cn(
                                  'border-r border-border bg-muted/30 px-4 py-1.5 text-right font-numeric font-medium tabular-nums',
                                  getSignedFlowClass(-totals.taxes, 'taxes')
                                )}
                              >
                                {formatDreCurrency(-totals.taxes, currency, true)}
                              </TableCell>
                              {annual.map((col) => (
                                <TableCell
                                  key={col.year}
                                  className={cn(
                                    'py-1.5 text-right font-numeric tabular-nums',
                                    getSignedFlowClass(-col.taxes, 'taxes')
                                  )}
                                >
                                  {formatDreCurrency(-col.taxes, currency, true)}
                                </TableCell>
                              ))}
                            </TableRow>
                          </>
                        )}

                        {/* 3.8 BDI — linha final em destaque esmeralda */}
                        <TableRow
                          data-dre-group="bdi"
                          className={cn(
                            'border-t border-border',
                            bdiIsPositive
                              ? 'bg-emerald-50/80 hover:bg-emerald-50 dark:bg-emerald-500/[0.16] dark:hover:bg-emerald-500/[0.20]'
                              : 'bg-rose-50/80 hover:bg-rose-50 dark:bg-rose-500/[0.15] dark:hover:bg-rose-500/[0.19]'
                          )}
                        >
                          <TableCell
                            className={cn(
                              'sticky left-0 z-10 bg-card py-2.5 pr-4 pl-4',
                              bdiIsPositive
                                ? 'border-l-4 border-l-emerald-600 bg-linear-to-r from-emerald-50/80 to-emerald-50/80 dark:border-l-emerald-500 dark:from-emerald-500/[0.16] dark:to-emerald-500/[0.16]'
                                : 'border-l-4 border-l-rose-600 bg-linear-to-r from-rose-50/80 to-rose-50/80 dark:border-l-rose-500 dark:from-rose-500/[0.15] dark:to-rose-500/[0.15]'
                            )}
                          >
                            <div className="flex items-center gap-2">
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon-xs"
                                onClick={() => toggleKey('bdiDetail')}
                                aria-expanded={state.bdiDetail}
                                aria-label={`${state.bdiDetail ? 'Recolher' : 'Expandir'} detalhes Rem. Capital e Impostos de BDI`}
                                className={cn(
                                  'size-5 shrink-0 rounded-md border bg-card hover:bg-muted',
                                  bdiIsPositive
                                    ? 'border-emerald-300 text-emerald-800 dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-300'
                                    : 'border-rose-300 text-rose-800 dark:border-rose-500/40 dark:bg-rose-500/15 dark:text-rose-300'
                                )}
                              >
                                {state.bdiDetail ? (
                                  <Minus className="size-3" />
                                ) : (
                                  <Plus className="size-3" />
                                )}
                              </Button>
                              <span
                                className={cn(
                                  'truncate font-bold',
                                  bdiIsPositive
                                    ? 'text-emerald-900 dark:text-emerald-300'
                                    : 'text-rose-900 dark:text-rose-300'
                                )}
                              >
                                BDI
                              </span>
                              <span className="hidden text-[11px] font-medium text-muted-foreground sm:inline">
                                · Lucro Líquido
                              </span>
                            </div>
                          </TableCell>
                          <TableCell
                            className={cn(
                              'border-r border-border px-4 text-right font-numeric font-bold tabular-nums',
                              bdiIsPositive
                                ? 'bg-emerald-100/70 dark:bg-emerald-500/[0.23]'
                                : 'bg-rose-100/70 dark:bg-rose-500/[0.21]',
                              getSignedFlowClass(totals.bdi, 'bdi')
                            )}
                          >
                            {formatDreCurrency(totals.bdi, currency)}
                          </TableCell>
                          {annual.map((col) => (
                            <TableCell
                              key={col.year}
                              className={cn(
                                'text-right font-numeric font-bold tabular-nums',
                                getSignedFlowClass(col.bdi, 'bdi')
                              )}
                            >
                              {formatDreCurrency(col.bdi, currency)}
                            </TableCell>
                          ))}
                        </TableRow>
                      </>
                    )}
                  </>
                )}
              </TableBody>
            </Table>
          </div>
          <ScrollBar orientation="horizontal" />
        </ScrollArea>
      </CardContent>
    </Card>
  );
}
