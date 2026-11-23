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

export interface DreAnnualTableProps {
  result: OperationResult;
}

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
        ? 'text-rose-600 dark:text-rose-400'
        : 'text-foreground';
    case 'remK':
      return 'text-indigo-600 dark:text-indigo-400';
    case 'taxes':
      return clean < 0
        ? 'text-rose-600 dark:text-rose-400'
        : 'text-emerald-700 dark:text-emerald-400';
    case 'eva':
      return clean >= 0
        ? 'text-emerald-700 dark:text-emerald-400'
        : 'text-rose-700 dark:text-rose-400';
    case 'bdi':
      return clean >= 0
        ? 'text-emerald-700 dark:text-emerald-300'
        : 'text-rose-700 dark:text-rose-400';
  }
}

export function DreAnnualTable({ result }: DreAnnualTableProps) {
  const { annual, totals, monthly, resolvedParams } = result;
  const currency = resolvedParams.currency || 'BRL';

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
      state.capitalSection ||
      state.revenueSection ||
      state.pnlSection,
    [state.capitalSection, state.revenueSection, state.pnlSection]
  );

  const toggleKey = React.useCallback((key: keyof ExpandState) => {
    setState((prev) => ({ ...prev, [key]: !prev[key] }));
  }, []);

  const handleToggleAll = React.useCallback(() => {
    setState((prev) => {
      const anyOpen =
        prev.capitalSection || prev.revenueSection || prev.pnlSection;
      return anyOpen ? ALL_COLLAPSED : ALL_EXPANDED;
    });
  }, []);

  const evaIsPositive = totals.economicProfit >= -ZERO_EPS;
  const bdiIsPositive = totals.bdi >= -ZERO_EPS;

  return (
    <Card>
      <CardHeader className="pb-2">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-0.5">
            <CardTitle className="text-sm font-semibold">
              DRE Anual Gerencial &amp; Retorno sobre Capital
            </CardTitle>
            <CardDescription className="text-xs">
              Visão anual fiel ao demonstrativo executivo: Retorno sobre Capital, Retornos de
              Receita e P&amp;L (MOB → MOL → BAI → BDI) em {currency}.
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge
              variant="outline"
              className="font-numeric text-[11px] tabular-nums"
            >
              {monthly.length}m · {annual.length}{' '}
              {annual.length === 1 ? 'ano' : 'anos'}
            </Badge>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleToggleAll}
              className="whitespace-nowrap text-xs"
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
        <ScrollArea className="w-full">
          <div className="[&_[data-slot=table-container]]:overflow-visible">
            <Table className="text-xs">
              <TableHeader>
                <TableRow className="bg-muted/50 hover:bg-muted/50">
                  <TableHead className="sticky left-0 z-10 min-w-[275px] bg-card bg-linear-to-r from-muted/50 to-muted/50 px-4 text-xs font-semibold">
                    Linha / Indicador
                  </TableHead>
                  <TableHead className="min-w-[140px] border-r border-border bg-muted/75 px-4 text-right font-numeric text-xs font-bold text-foreground uppercase tabular-nums">
                    TOTAL
                  </TableHead>
                  {annual.map((col) => (
                    <TableHead
                      key={col.year}
                      className="min-w-[124px] text-right font-numeric text-xs font-semibold tabular-nums"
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
                <TableRow
                  data-dre-section="capital"
                  className="bg-rose-700/[0.11] hover:bg-rose-700/[0.15] dark:bg-rose-500/[0.16] dark:hover:bg-rose-500/[0.20]"
                >
                  <TableCell className="sticky left-0 z-10 border-l-4 border-l-rose-600 bg-card bg-linear-to-r from-rose-700/[0.11] to-rose-700/[0.11] px-3 py-2 dark:border-l-rose-500 dark:from-rose-500/[0.16] dark:to-rose-500/[0.16]">
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-xs"
                        onClick={() => toggleKey('capitalSection')}
                        aria-expanded={state.capitalSection}
                        aria-label={`${state.capitalSection ? 'Recolher' : 'Expandir'} Retorno sobre Capital - Operação`}
                        className="size-5 shrink-0 rounded-md border border-rose-600/35 bg-rose-600/12 text-rose-800 hover:bg-rose-600/22 dark:border-rose-400/40 dark:bg-rose-500/20 dark:text-rose-200"
                      >
                        {state.capitalSection ? (
                          <Minus className="size-3" />
                        ) : (
                          <Plus className="size-3" />
                        )}
                      </Button>
                      <span className="truncate text-xs font-bold tracking-tight text-rose-900 dark:text-rose-200">
                        Retorno sobre Capital - Operação
                      </span>
                    </div>
                  </TableCell>
                  <TableCell className="border-r border-border bg-rose-700/[0.15] px-4 text-right font-numeric font-bold tabular-nums dark:bg-rose-500/[0.22]">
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
                    {/* 1.1 RWA Operação (BRL) — expansível em Crédito + Operacional */}
                    <TableRow
                      data-dre-group="rwa"
                      className="bg-sky-500/[0.05] hover:bg-sky-500/[0.09] dark:bg-sky-500/[0.08] dark:hover:bg-sky-500/[0.12]"
                    >
                      <TableCell className="sticky left-0 z-10 border-l-[3px] border-l-sky-500 bg-card bg-linear-to-r from-sky-500/[0.05] to-sky-500/[0.05] py-2 pr-4 pl-4 dark:from-sky-500/[0.08] dark:to-sky-500/[0.08]">
                        <div className="flex items-center gap-2">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-xs"
                            onClick={() => toggleKey('rwaBreakdown')}
                            aria-expanded={state.rwaBreakdown}
                            aria-label={`${state.rwaBreakdown ? 'Recolher' : 'Expandir'} RWA Operação`}
                            className="size-5 shrink-0 rounded-md border border-sky-500/35 bg-sky-500/10 text-sky-700 hover:bg-sky-500/20 dark:text-sky-300"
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
                      <TableCell className="border-r border-border bg-sky-500/[0.09] px-4 text-right font-numeric font-bold text-foreground tabular-nums dark:bg-sky-500/[0.13]">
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
                          className="bg-background/40 hover:bg-muted/35"
                        >
                          <TableCell className="sticky left-0 z-10 border-l-2 border-l-sky-500/35 bg-card py-1.5 pr-4 pl-10">
                            <div className="flex items-center gap-2 text-muted-foreground">
                              <span
                                aria-hidden="true"
                                className="size-1.5 shrink-0 rounded-full bg-sky-500/65"
                              />
                              <span className="truncate font-normal text-foreground/80">
                                Crédito
                              </span>
                            </div>
                          </TableCell>
                          <TableCell className="border-r border-border bg-muted/35 px-4 py-1.5 text-right font-numeric font-medium text-muted-foreground tabular-nums">
                            {formatDreCurrency(totals.averageRwaCredit, currency)}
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
                          className="bg-background/40 hover:bg-muted/35"
                        >
                          <TableCell className="sticky left-0 z-10 border-l-2 border-l-sky-500/35 bg-card py-1.5 pr-4 pl-10">
                            <div className="flex items-center gap-2 text-muted-foreground">
                              <span
                                aria-hidden="true"
                                className="size-1.5 shrink-0 rounded-full bg-sky-500/65"
                              />
                              <span className="truncate font-normal text-foreground/80">
                                Operacional
                              </span>
                            </div>
                          </TableCell>
                          <TableCell className="border-r border-border bg-muted/35 px-4 py-1.5 text-right font-numeric font-medium text-muted-foreground tabular-nums">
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
                      className="hover:bg-muted/35"
                    >
                      <TableCell className="sticky left-0 z-10 border-l-[3px] border-l-rose-600/25 bg-card py-2 pr-4 pl-6 font-medium text-foreground">
                        Capital Médio
                      </TableCell>
                      <TableCell className="border-r border-border bg-muted/40 px-4 text-right font-numeric font-semibold text-foreground tabular-nums">
                        {formatDreCurrency(totals.averageRegCapital, currency)}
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
                      className="bg-muted/25 hover:bg-muted/40"
                    >
                      <TableCell className="sticky left-0 z-10 border-l-[3px] border-l-rose-600/40 bg-card bg-linear-to-r from-muted/25 to-muted/25 py-2 pr-4 pl-6 font-bold text-foreground">
                        RoRWA Operação
                      </TableCell>
                      <TableCell
                        className={cn(
                          'border-r border-border bg-muted/55 px-4 text-right font-numeric font-bold tabular-nums',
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
                        evaIsPositive
                          ? 'bg-emerald-500/[0.08] hover:bg-emerald-500/[0.12] dark:bg-emerald-500/[0.11] dark:hover:bg-emerald-500/[0.15]'
                          : 'bg-rose-500/[0.08] hover:bg-rose-500/[0.12] dark:bg-rose-500/[0.11] dark:hover:bg-rose-500/[0.15]'
                      )}
                    >
                      <TableCell
                        className={cn(
                          'sticky left-0 z-10 bg-card py-2 pr-4 pl-6 font-bold',
                          evaIsPositive
                            ? 'border-l-[3px] border-l-emerald-500 bg-linear-to-r from-emerald-500/[0.08] to-emerald-500/[0.08] text-emerald-800 dark:from-emerald-500/[0.11] dark:to-emerald-500/[0.11] dark:text-emerald-300'
                            : 'border-l-[3px] border-l-rose-500 bg-linear-to-r from-rose-500/[0.08] to-rose-500/[0.08] text-rose-800 dark:from-rose-500/[0.11] dark:to-rose-500/[0.11] dark:text-rose-300'
                        )}
                      >
                        Lucro Econômico
                      </TableCell>
                      <TableCell
                        className={cn(
                          'border-r border-border px-4 text-right font-numeric font-bold tabular-nums',
                          evaIsPositive
                            ? 'bg-emerald-500/[0.13] dark:bg-emerald-500/[0.17]'
                            : 'bg-rose-500/[0.13] dark:bg-rose-500/[0.17]',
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
                      className="bg-muted/25 hover:bg-muted/40"
                    >
                      <TableCell className="sticky left-0 z-10 border-l-[3px] border-l-rose-600/40 bg-card bg-linear-to-r from-muted/25 to-muted/25 py-2 pr-4 pl-6 font-bold text-foreground">
                        ROAE
                      </TableCell>
                      <TableCell
                        className={cn(
                          'border-r border-border bg-muted/55 px-4 text-right font-numeric font-bold tabular-nums',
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

                {/* ═══════════════════════════════════════════════════════════════
                    BLOCO 2 — RETORNOS RECEITA
                   ═══════════════════════════════════════════════════════════════ */}
                <TableRow
                  data-dre-section="revenue"
                  className="border-t-2 border-border bg-sky-500/[0.09] hover:bg-sky-500/[0.13] dark:bg-sky-500/[0.12] dark:hover:bg-sky-500/[0.16]"
                >
                  <TableCell className="sticky left-0 z-10 border-l-4 border-l-sky-600 bg-card bg-linear-to-r from-sky-500/[0.09] to-sky-500/[0.09] px-3 py-2 dark:border-l-sky-500 dark:from-sky-500/[0.12] dark:to-sky-500/[0.12]">
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-xs"
                        onClick={() => toggleKey('revenueSection')}
                        aria-expanded={state.revenueSection}
                        aria-label={`${state.revenueSection ? 'Recolher' : 'Expandir'} Retornos Receita`}
                        className="size-5 shrink-0 rounded-md border border-sky-600/35 bg-sky-500/15 text-sky-800 hover:bg-sky-500/25 dark:border-sky-400/40 dark:text-sky-200"
                      >
                        {state.revenueSection ? (
                          <Minus className="size-3" />
                        ) : (
                          <Plus className="size-3" />
                        )}
                      </Button>
                      <span className="truncate font-bold text-sky-900 dark:text-sky-200">
                        Retornos Receita
                      </span>
                      <span className="hidden text-[11px] font-medium text-sky-700/80 sm:inline dark:text-sky-300/80">
                        · Total Receita (MOB)
                      </span>
                    </div>
                  </TableCell>
                  <TableCell className="border-r border-border bg-sky-500/[0.14] px-4 text-right font-numeric font-bold text-sky-800 tabular-nums dark:bg-sky-500/[0.18] dark:text-sky-300">
                    {formatDreCurrency(totals.mob, currency)}
                  </TableCell>
                  {annual.map((col) => (
                    <TableCell
                      key={col.year}
                      className="text-right font-numeric font-semibold text-sky-700 tabular-nums dark:text-sky-300"
                    >
                      {formatDreCurrency(col.mob, currency)}
                    </TableCell>
                  ))}
                </TableRow>

                {state.revenueSection && (
                  <>
                    <TableRow
                      data-dre-child-of="revenue"
                      className="bg-background/40 hover:bg-muted/35"
                    >
                      <TableCell className="sticky left-0 z-10 border-l-2 border-l-sky-500/35 bg-card py-1.5 pr-4 pl-9">
                        <div className="flex items-center gap-2">
                          <span
                            aria-hidden="true"
                            className="size-1.5 shrink-0 rounded-full bg-sky-500/65"
                          />
                          <span className="truncate text-foreground/85">
                            Accrual
                          </span>
                        </div>
                      </TableCell>
                      <TableCell className="border-r border-border bg-muted/35 px-4 py-1.5 text-right font-numeric font-medium text-sky-700 tabular-nums dark:text-sky-400">
                        {formatDreCurrency(totals.totalInterest, currency)}
                      </TableCell>
                      {annual.map((col) => {
                        const brk = annualBreakdown.get(col.year);
                        return (
                          <TableCell
                            key={col.year}
                            className="py-1.5 text-right font-numeric text-sky-700 tabular-nums dark:text-sky-400"
                          >
                            {formatDreCurrency(brk?.interestSum ?? 0, currency)}
                          </TableCell>
                        );
                      })}
                    </TableRow>

                    <TableRow
                      data-dre-child-of="revenue"
                      className="bg-background/40 hover:bg-muted/35"
                    >
                      <TableCell className="sticky left-0 z-10 border-l-2 border-l-sky-500/35 bg-card py-1.5 pr-4 pl-9">
                        <div className="flex items-center gap-2">
                          <span
                            aria-hidden="true"
                            className="size-1.5 shrink-0 rounded-full bg-indigo-500/65"
                          />
                          <span className="truncate text-foreground/85">
                            Risk Free
                          </span>
                        </div>
                      </TableCell>
                      <TableCell
                        className={cn(
                          'border-r border-border bg-muted/35 px-4 py-1.5 text-right font-numeric font-medium tabular-nums',
                          normalizeZero(totals.totalFees) === 0
                            ? 'text-muted-foreground'
                            : 'text-indigo-600 dark:text-indigo-400'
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
                                : 'text-indigo-600 dark:text-indigo-400'
                            )}
                          >
                            {formatDreCurrency(val, currency)}
                          </TableCell>
                        );
                      })}
                    </TableRow>
                  </>
                )}

                {/* ═══════════════════════════════════════════════════════════════
                    BLOCO 3 — P&L (SEQUÊNCIA EXATA DO EXCEL: MOB → PDD → MOL → Gastos → BAI → Rem. Capital → Impostos → BDI)
                   ═══════════════════════════════════════════════════════════════ */}
                <TableRow
                  data-dre-section="pnl"
                  className="border-t-2 border-border bg-slate-500/[0.10] hover:bg-slate-500/[0.14] dark:bg-slate-400/[0.12] dark:hover:bg-slate-400/[0.16]"
                >
                  <TableCell className="sticky left-0 z-10 border-l-4 border-l-slate-600 bg-card bg-linear-to-r from-slate-500/[0.10] to-slate-500/[0.10] px-3 py-2 dark:border-l-slate-400 dark:from-slate-400/[0.12] dark:to-slate-400/[0.12]">
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-xs"
                        onClick={() => toggleKey('pnlSection')}
                        aria-expanded={state.pnlSection}
                        aria-label={`${state.pnlSection ? 'Recolher' : 'Expandir'} P&L`}
                        className="size-5 shrink-0 rounded-md border border-slate-500/35 bg-slate-500/12 text-foreground hover:bg-slate-500/20"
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
                  <TableCell className="border-r border-border bg-slate-500/[0.14] px-4 text-right font-numeric font-bold tabular-nums dark:bg-slate-400/[0.17]">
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
                      className="bg-sky-500/[0.05] hover:bg-sky-500/[0.09] dark:bg-sky-500/[0.08] dark:hover:bg-sky-500/[0.12]"
                    >
                      <TableCell className="sticky left-0 z-10 border-l-[3px] border-l-sky-500 bg-card bg-linear-to-r from-sky-500/[0.05] to-sky-500/[0.05] py-2 pr-4 pl-6 font-semibold text-sky-800 dark:from-sky-500/[0.08] dark:to-sky-500/[0.08] dark:text-sky-300">
                        MOB
                      </TableCell>
                      <TableCell className="border-r border-border bg-sky-500/[0.09] px-4 text-right font-numeric font-bold text-sky-700 tabular-nums dark:bg-sky-500/[0.13] dark:text-sky-300">
                        {formatDreCurrency(totals.mob, currency)}
                      </TableCell>
                      {annual.map((col) => (
                        <TableCell
                          key={col.year}
                          className="text-right font-numeric font-semibold text-sky-700 tabular-nums dark:text-sky-400"
                        >
                          {formatDreCurrency(col.mob, currency)}
                        </TableCell>
                      ))}
                    </TableRow>

                    {/* 3.2 PDD (recolhível sob MOL, mantendo ordem exata MOB → PDD → MOL) */}
                    {state.molDetail && (
                      <TableRow
                        data-dre-child-of="mol"
                        className="bg-background/40 hover:bg-muted/35"
                      >
                        <TableCell className="sticky left-0 z-10 border-l-2 border-l-cyan-500/35 bg-card py-1.5 pr-4 pl-9">
                          <div className="flex items-center gap-2">
                            <span
                              aria-hidden="true"
                              className="size-1.5 shrink-0 rounded-full bg-amber-500/70"
                            />
                            <span className="truncate text-foreground/85">
                              PDD
                            </span>
                            <span className="text-[10px] text-muted-foreground">
                              (IFRS 9)
                            </span>
                          </div>
                        </TableCell>
                        <TableCell
                          className={cn(
                            'border-r border-border bg-muted/35 px-4 py-1.5 text-right font-numeric font-medium tabular-nums',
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
                      className="bg-cyan-500/[0.07] hover:bg-cyan-500/[0.11] dark:bg-cyan-500/[0.10] dark:hover:bg-cyan-500/[0.14]"
                    >
                      <TableCell className="sticky left-0 z-10 border-l-[3px] border-l-cyan-500 bg-card bg-linear-to-r from-cyan-500/[0.07] to-cyan-500/[0.07] py-2 pr-4 pl-4 dark:from-cyan-500/[0.10] dark:to-cyan-500/[0.10]">
                        <div className="flex items-center gap-2">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-xs"
                            onClick={() => toggleKey('molDetail')}
                            aria-expanded={state.molDetail}
                            aria-label={`${state.molDetail ? 'Recolher' : 'Expandir'} detalhe PDD de MOL`}
                            className="size-5 shrink-0 rounded-md border border-cyan-500/35 bg-cyan-500/10 text-cyan-700 hover:bg-cyan-500/20 dark:text-cyan-300"
                          >
                            {state.molDetail ? (
                              <Minus className="size-3" />
                            ) : (
                              <Plus className="size-3" />
                            )}
                          </Button>
                          <span className="truncate font-semibold text-cyan-800 dark:text-cyan-300">
                            MOL
                          </span>
                        </div>
                      </TableCell>
                      <TableCell className="border-r border-border bg-cyan-500/[0.11] px-4 text-right font-numeric font-bold text-cyan-800 tabular-nums dark:bg-cyan-500/[0.15] dark:text-cyan-300">
                        {formatDreCurrency(totals.mol, currency)}
                      </TableCell>
                      {annual.map((col) => (
                        <TableCell
                          key={col.year}
                          className="text-right font-numeric font-semibold text-cyan-700 tabular-nums dark:text-cyan-300"
                        >
                          {formatDreCurrency(col.mol, currency)}
                        </TableCell>
                      ))}
                    </TableRow>

                    {/* 3.4 Gastos (COI — recolhível sob BAI, mantendo ordem exata MOL → Gastos → BAI) */}
                    {state.baiDetail && (
                      <TableRow
                        data-dre-child-of="bai"
                        className="bg-background/40 hover:bg-muted/35"
                      >
                        <TableCell className="sticky left-0 z-10 border-l-2 border-l-indigo-500/35 bg-card py-1.5 pr-4 pl-9">
                          <div className="flex items-center gap-2">
                            <span
                              aria-hidden="true"
                              className="size-1.5 shrink-0 rounded-full bg-rose-500/70"
                            />
                            <span className="truncate text-foreground/85">
                              Gastos
                            </span>
                            <span className="text-[10px] text-muted-foreground">
                              (COI)
                            </span>
                          </div>
                        </TableCell>
                        <TableCell
                          className={cn(
                            'border-r border-border bg-muted/35 px-4 py-1.5 text-right font-numeric font-medium tabular-nums',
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
                      className="bg-indigo-500/[0.07] hover:bg-indigo-500/[0.11] dark:bg-indigo-500/[0.10] dark:hover:bg-indigo-500/[0.14]"
                    >
                      <TableCell className="sticky left-0 z-10 border-l-[3px] border-l-indigo-500 bg-card bg-linear-to-r from-indigo-500/[0.07] to-indigo-500/[0.07] py-2 pr-4 pl-4 dark:from-indigo-500/[0.10] dark:to-indigo-500/[0.10]">
                        <div className="flex items-center gap-2">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-xs"
                            onClick={() => toggleKey('baiDetail')}
                            aria-expanded={state.baiDetail}
                            aria-label={`${state.baiDetail ? 'Recolher' : 'Expandir'} detalhe Gastos de BAI`}
                            className="size-5 shrink-0 rounded-md border border-indigo-500/35 bg-indigo-500/10 text-indigo-700 hover:bg-indigo-500/20 dark:text-indigo-300"
                          >
                            {state.baiDetail ? (
                              <Minus className="size-3" />
                            ) : (
                              <Plus className="size-3" />
                            )}
                          </Button>
                          <span className="truncate font-semibold text-indigo-800 dark:text-indigo-300">
                            BAI
                          </span>
                        </div>
                      </TableCell>
                      <TableCell className="border-r border-border bg-indigo-500/[0.11] px-4 text-right font-numeric font-bold text-indigo-800 tabular-nums dark:bg-indigo-500/[0.15] dark:text-indigo-300">
                        {formatDreCurrency(totals.bai, currency)}
                      </TableCell>
                      {annual.map((col) => (
                        <TableCell
                          key={col.year}
                          className="text-right font-numeric font-semibold text-indigo-700 tabular-nums dark:text-indigo-300"
                        >
                          {formatDreCurrency(col.bai, currency)}
                        </TableCell>
                      ))}
                    </TableRow>

                    {/* 3.6 Rem. Capital & 3.7 Impostos (recolhíveis sob BDI, mantendo ordem exata BAI → Rem. Capital → Impostos → BDI) */}
                    {state.bdiDetail && (
                      <>
                        <TableRow
                          data-dre-child-of="bdi"
                          className="bg-background/40 hover:bg-muted/35"
                        >
                          <TableCell className="sticky left-0 z-10 border-l-2 border-l-emerald-500/35 bg-card py-1.5 pr-4 pl-9">
                            <div className="flex items-center gap-2">
                              <span
                                aria-hidden="true"
                                className="size-1.5 shrink-0 rounded-full bg-indigo-500/70"
                              />
                              <span className="truncate text-foreground/85">
                                Rem. Capital
                              </span>
                            </div>
                          </TableCell>
                          <TableCell
                            className={cn(
                              'border-r border-border bg-muted/35 px-4 py-1.5 text-right font-numeric font-medium tabular-nums',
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
                          className="bg-background/40 hover:bg-muted/35"
                        >
                          <TableCell className="sticky left-0 z-10 border-l-2 border-l-emerald-500/35 bg-card py-1.5 pr-4 pl-9">
                            <div className="flex items-center gap-2">
                              <span
                                aria-hidden="true"
                                className="size-1.5 shrink-0 rounded-full bg-rose-500/70"
                              />
                              <span className="truncate text-foreground/85">
                                Impostos
                              </span>
                              <span className="text-[10px] text-muted-foreground">
                                (IR / CSLL)
                              </span>
                            </div>
                          </TableCell>
                          <TableCell
                            className={cn(
                              'border-r border-border bg-muted/35 px-4 py-1.5 text-right font-numeric font-medium tabular-nums',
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
                          ? 'bg-emerald-500/[0.13] hover:bg-emerald-500/[0.17] dark:bg-emerald-500/[0.16] dark:hover:bg-emerald-500/[0.20]'
                          : 'bg-rose-500/[0.12] hover:bg-rose-500/[0.16] dark:bg-rose-500/[0.15] dark:hover:bg-rose-500/[0.19]'
                      )}
                    >
                      <TableCell
                        className={cn(
                          'sticky left-0 z-10 bg-card py-2.5 pr-4 pl-4',
                          bdiIsPositive
                            ? 'border-l-4 border-l-emerald-500 bg-linear-to-r from-emerald-500/[0.13] to-emerald-500/[0.13] dark:from-emerald-500/[0.16] dark:to-emerald-500/[0.16]'
                            : 'border-l-4 border-l-rose-500 bg-linear-to-r from-rose-500/[0.12] to-rose-500/[0.12] dark:from-rose-500/[0.15] dark:to-rose-500/[0.15]'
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
                              'size-5 shrink-0 rounded-md',
                              bdiIsPositive
                                ? 'border border-emerald-500/40 bg-emerald-500/15 text-emerald-800 hover:bg-emerald-500/25 dark:text-emerald-300'
                                : 'border border-rose-500/40 bg-rose-500/15 text-rose-800 hover:bg-rose-500/25 dark:text-rose-300'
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
                                ? 'text-emerald-800 dark:text-emerald-300'
                                : 'text-rose-800 dark:text-rose-300'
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
                            ? 'bg-emerald-500/[0.18] dark:bg-emerald-500/[0.23]'
                            : 'bg-rose-500/[0.16] dark:bg-rose-500/[0.21]',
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
              </TableBody>
            </Table>
          </div>
          <ScrollBar orientation="horizontal" />
        </ScrollArea>
      </CardContent>
    </Card>
  );
}
