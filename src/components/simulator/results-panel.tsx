'use client';

import * as React from 'react';
import { cn } from 'cn';
import {
  BarChart3,
  CalendarRange,
  Download,
  Table2,
} from 'lucide-react';

import type { AnnualPnlSummary } from '@/engine/types';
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
import { Separator } from '@/components/ui/separator';
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

import { SimulatorChartsView } from './charts-view';
import { downloadMonthlyFlowCsv } from './csv-export';
import { SimulatorKpiCards } from './kpi-cards';
import {
  formatCurrency,
  formatPercent,
  getRorwaSemaphore,
  type OperationResult,
} from './types';

interface SimulatorResultsPanelProps {
  result: OperationResult;
  operationName?: string;
}

type DreRowKind = 'currency' | 'percent' | 'rorwa' | 'roae' | 'eva';

interface DreRowSpec {
  id: string;
  label: string;
  kind: DreRowKind;
  emphasize?: boolean;
  muted?: boolean;
  borderTop?: boolean;
  getAnnualValue: (row: AnnualPnlSummary) => number;
  getTotalValue: (totals: OperationResult['totals']) => number;
}

const DRE_ROWS: readonly DreRowSpec[] = [
  {
    id: 'mob',
    label: 'MOB',
    kind: 'currency',
    emphasize: true,
    getAnnualValue: (r) => r.mob,
    getTotalValue: (t) => t.mob,
  },
  {
    id: 'pdd',
    label: 'PDD (IFRS 9)',
    kind: 'currency',
    muted: true,
    getAnnualValue: (r) => r.pdd,
    getTotalValue: (t) => t.pdd,
  },
  {
    id: 'mol',
    label: 'MOL',
    kind: 'currency',
    emphasize: true,
    getAnnualValue: (r) => r.mol,
    getTotalValue: (t) => t.mol,
  },
  {
    id: 'expenses',
    label: 'Gastos (COI)',
    kind: 'currency',
    muted: true,
    getAnnualValue: (r) => r.expenses,
    getTotalValue: (t) => t.expenses,
  },
  {
    id: 'bai',
    label: 'BAI',
    kind: 'currency',
    emphasize: true,
    getAnnualValue: (r) => r.bai,
    getTotalValue: (t) => t.bai,
  },
  {
    id: 'remK',
    label: 'Remuneração de Capital (RemK)',
    kind: 'currency',
    muted: true,
    getAnnualValue: (r) => r.remK,
    getTotalValue: (t) => t.remK,
  },
  {
    id: 'taxes',
    label: 'Impostos',
    kind: 'currency',
    muted: true,
    getAnnualValue: (r) => r.taxes,
    getTotalValue: (t) => t.taxes,
  },
  {
    id: 'bdi',
    label: 'BDI',
    kind: 'currency',
    emphasize: true,
    borderTop: true,
    getAnnualValue: (r) => r.bdi,
    getTotalValue: (t) => t.bdi,
  },
  {
    id: 'eva',
    label: 'Lucro Econômico (EVA)',
    kind: 'eva',
    emphasize: true,
    getAnnualValue: (r) => r.economicProfit,
    getTotalValue: (t) => t.economicProfit,
  },
  {
    id: 'rwa',
    label: 'RWA Médio',
    kind: 'currency',
    borderTop: true,
    getAnnualValue: (r) => r.averageRwa,
    getTotalValue: (t) => t.averageRwa,
  },
  {
    id: 'regCapital',
    label: 'Cap. Regulatório (15%)',
    kind: 'currency',
    getAnnualValue: (r) => r.averageRegCapital,
    getTotalValue: (t) => t.averageRegCapital,
  },
  {
    id: 'rorwa',
    label: 'RoRWA',
    kind: 'rorwa',
    emphasize: true,
    borderTop: true,
    getAnnualValue: (r) => r.rorwa,
    getTotalValue: (t) => t.rorwa,
  },
  {
    id: 'roae',
    label: 'ROAE',
    kind: 'roae',
    emphasize: true,
    getAnnualValue: (r) => r.roae,
    getTotalValue: (t) => t.roae,
  },
  {
    id: 'rorac',
    label: 'RORAC',
    kind: 'percent',
    emphasize: true,
    getAnnualValue: (r) => r.rorac,
    getTotalValue: (t) => t.rorac,
  },
];

const APPROACH_BADGE_CLASSES: Record<
  OperationResult['resolvedParams']['approach'],
  string
> = {
  IRB: 'border-sky-500/30 bg-sky-500/12 text-sky-700 dark:text-sky-400',
  STD: 'border-violet-500/30 bg-violet-500/12 text-violet-700 dark:text-violet-400',
  LEASING:
    'border-amber-500/30 bg-amber-500/12 text-amber-700 dark:text-amber-400',
};

function getDreCellColorClass(
  kind: DreRowKind,
  value: number,
  coeAnnual: number
): string {
  if (kind === 'rorwa') {
    const status = getRorwaSemaphore(value).status;
    if (status === 'positive') return 'text-emerald-700 dark:text-emerald-400';
    if (status === 'warning') return 'text-amber-700 dark:text-amber-400';
    return 'text-rose-700 dark:text-rose-400';
  }
  if (kind === 'roae') {
    if (value >= coeAnnual) return 'text-emerald-700 dark:text-emerald-400';
    if (value > 0) return 'text-amber-700 dark:text-amber-400';
    return 'text-rose-700 dark:text-rose-400';
  }
  if (kind === 'eva') {
    return value >= 0
      ? 'text-emerald-700 dark:text-emerald-400'
      : 'text-rose-700 dark:text-rose-400';
  }
  return '';
}

function formatDreCellValue(
  kind: DreRowKind,
  value: number,
  currency: string
): string {
  if (kind === 'percent' || kind === 'rorwa' || kind === 'roae') {
    return formatPercent(value, 2);
  }
  return formatCurrency(value, currency);
}

function buildCsvFilename(
  operationName: string | undefined,
  result: OperationResult
): string {
  const raw =
    operationName?.trim() ||
    `${result.resolvedParams.segment}-${result.resolvedParams.product}`;
  const slug = raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return `calcrent-${slug || 'operacao'}-${result.monthly.length}m.csv`;
}

export function SimulatorResultsPanel({
  result,
  operationName,
}: SimulatorResultsPanelProps) {
  const { resolvedParams, totals, monthly, annual } = result;
  const currency = resolvedParams.currency || 'BRL';

  const visibleAnnualColumns = React.useMemo(
    () => annual.slice(0, 10),
    [annual]
  );

  const hasMoreThanTenYears = annual.length > 10;

  const handleExportCsv = React.useCallback(() => {
    downloadMonthlyFlowCsv(result, buildCsvFilename(operationName, result));
  }, [operationName, result]);

  const ratingLabel = resolvedParams.rating.toLocaleString('pt-BR', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });

  return (
    <div className="flex min-w-0 flex-col gap-4">
      {/* Barra de Resumo Executivo */}
      <Card size="sm">
        <CardContent className="flex flex-col gap-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0 space-y-1.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <h2 className="truncate text-sm font-semibold tracking-tight text-foreground">
                  {operationName?.trim() || resolvedParams.product}
                </h2>
                <Badge
                  variant="outline"
                  className={cn(
                    'font-mono text-[10px] font-semibold tracking-wider',
                    APPROACH_BADGE_CLASSES[resolvedParams.approach]
                  )}
                >
                  {resolvedParams.approach}
                </Badge>
                <Badge variant="secondary" className="text-[11px]">
                  {resolvedParams.segment}
                </Badge>
                <Badge
                  variant="outline"
                  className="font-numeric text-[11px] tabular-nums"
                >
                  Rating {ratingLabel}
                </Badge>
                <Badge variant="outline" className="max-w-[260px] truncate text-[11px]">
                  {resolvedParams.product}
                </Badge>
                {resolvedParams.smeFactor < 1 && (
                  <Badge
                    variant="outline"
                    className="border-emerald-500/30 bg-emerald-500/10 font-numeric text-[10px] text-emerald-700 tabular-nums dark:text-emerald-400"
                  >
                    Pymes {formatPercent(resolvedParams.smeFactor, 2)}
                  </Badge>
                )}
                {resolvedParams.isLargeCorporate && (
                  <Badge variant="outline" className="text-[10px]">
                    Large Corp
                  </Badge>
                )}
                {resolvedParams.isPureDerivative && (
                  <Badge variant="outline" className="text-[10px]">
                    Derivativo Puro
                  </Badge>
                )}
              </div>
            </div>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleExportCsv}
              className="shrink-0"
            >
              <Download className="size-3.5" />
              Exportar CSV
            </Button>
          </div>

          <Separator />

          <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs sm:grid-cols-3 lg:grid-cols-6">
            <div className="flex flex-col">
              <span className="text-[10px] font-medium tracking-wide text-muted-foreground uppercase">
                PD RWA
              </span>
              <span className="font-numeric font-semibold text-foreground tabular-nums">
                {formatPercent(resolvedParams.pdRwa, 2)}
              </span>
            </div>
            <div className="flex flex-col">
              <span className="text-[10px] font-medium tracking-wide text-muted-foreground uppercase">
                LGD Base
              </span>
              <span className="font-numeric font-semibold text-foreground tabular-nums">
                {formatPercent(resolvedParams.lgdIrbBase, 2)}
              </span>
            </div>
            <div className="flex flex-col">
              <span className="text-[10px] font-medium tracking-wide text-muted-foreground uppercase">
                COI
              </span>
              <span className="font-numeric font-semibold text-foreground tabular-nums">
                {formatPercent(resolvedParams.coi, 2)}
              </span>
            </div>
            <div className="flex flex-col">
              <span className="text-[10px] font-medium tracking-wide text-muted-foreground uppercase">
                Impostos
              </span>
              <span className="font-numeric font-semibold text-foreground tabular-nums">
                {formatPercent(resolvedParams.taxRate, 2)}
              </span>
            </div>
            <div className="flex flex-col">
              <span className="text-[10px] font-medium tracking-wide text-muted-foreground uppercase">
                CoE Anual
              </span>
              <span className="font-numeric font-semibold text-foreground tabular-nums">
                {formatPercent(resolvedParams.coeAnnual, 2)}
              </span>
            </div>
            <div className="flex flex-col">
              <span className="text-[10px] font-medium tracking-wide text-muted-foreground uppercase">
                Prazo · Amort.
              </span>
              <span className="font-numeric font-semibold text-foreground tabular-nums">
                {monthly.length}m · {result.input.amortization}
              </span>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Linha 1: 6 KPI Cards */}
      <SimulatorKpiCards result={result} />

      {/* Linha 2: Abas Analíticas */}
      <Tabs defaultValue="charts" className="w-full gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <TabsList>
            <TabsTrigger value="charts" className="px-3">
              <BarChart3 className="size-3.5" />
              Visão Gráfica
            </TabsTrigger>
            <TabsTrigger value="dre" className="px-3">
              <Table2 className="size-3.5" />
              DRE Anual
            </TabsTrigger>
            <TabsTrigger value="flow" className="px-3">
              <CalendarRange className="size-3.5" />
              Fluxo Mensal ({monthly.length}m)
            </TabsTrigger>
          </TabsList>
        </div>

        {/* Aba 1: Visão Gráfica */}
        <TabsContent value="charts" className="mt-0">
          <SimulatorChartsView result={result} />
        </TabsContent>

        {/* Aba 2: DRE Anual */}
        <TabsContent value="dre" className="mt-0">
          <Card>
            <CardHeader className="pb-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <CardTitle className="text-sm font-semibold">
                    DRE Gerencial &amp; Indicadores Anuais
                  </CardTitle>
                  <CardDescription className="text-xs">
                    Consolidação anual (Ano 1 a Ano {visibleAnnualColumns.length}
                    {hasMoreThanTenYears
                      ? ` de ${annual.length} — coluna Total agrega os ${monthly.length} meses`
                      : ''}
                    ) em {currency}.
                  </CardDescription>
                </div>
                <Badge variant="outline" className="font-numeric text-[11px] tabular-nums">
                  {monthly.length} meses · {annual.length}{' '}
                  {annual.length === 1 ? 'ano' : 'anos'}
                </Badge>
              </div>
            </CardHeader>
            <CardContent className="px-0 pb-2">
              <ScrollArea className="w-full">
                <div className="[&_[data-slot=table-container]]:overflow-visible">
                  <Table className="text-xs">
                    <TableHeader>
                      <TableRow className="bg-muted/40 hover:bg-muted/40">
                        <TableHead className="sticky left-0 z-10 min-w-[210px] bg-card px-4 text-xs font-semibold">
                          Rubrica
                        </TableHead>
                        {visibleAnnualColumns.map((col) => (
                          <TableHead
                            key={col.year}
                            className="min-w-[116px] text-right font-numeric text-xs font-semibold tabular-nums"
                          >
                            Ano {col.year}
                          </TableHead>
                        ))}
                        <TableHead className="min-w-[132px] bg-muted/60 px-4 text-right font-numeric text-xs font-bold tabular-nums">
                          Total
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {DRE_ROWS.map((spec) => {
                        const totalVal = spec.getTotalValue(totals);
                        const totalColor = getDreCellColorClass(
                          spec.kind,
                          totalVal,
                          resolvedParams.coeAnnual
                        );

                        return (
                          <TableRow
                            key={spec.id}
                            className={cn(
                              spec.borderTop && 'border-t-2 border-border',
                              spec.emphasize && 'bg-muted/20'
                            )}
                          >
                            <TableCell
                              className={cn(
                                'sticky left-0 z-10 bg-card px-4',
                                spec.emphasize
                                  ? 'font-semibold text-foreground'
                                  : spec.muted
                                    ? 'text-muted-foreground'
                                    : 'font-medium text-foreground'
                              )}
                            >
                              {spec.label}
                            </TableCell>
                            {visibleAnnualColumns.map((col) => {
                              const cellVal = spec.getAnnualValue(col);
                              const cellColor = getDreCellColorClass(
                                spec.kind,
                                cellVal,
                                resolvedParams.coeAnnual
                              );
                              return (
                                <TableCell
                                  key={col.year}
                                  className={cn(
                                    'text-right font-numeric tabular-nums',
                                    spec.emphasize && 'font-semibold',
                                    spec.muted && !cellColor && 'text-muted-foreground',
                                    cellColor
                                  )}
                                >
                                  {formatDreCellValue(spec.kind, cellVal, currency)}
                                </TableCell>
                              );
                            })}
                            <TableCell
                              className={cn(
                                'bg-muted/35 px-4 text-right font-numeric font-semibold tabular-nums',
                                totalColor
                              )}
                            >
                              {formatDreCellValue(spec.kind, totalVal, currency)}
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>
                <ScrollBar orientation="horizontal" />
              </ScrollArea>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Aba 3: Fluxo Mensal */}
        <TabsContent value="flow" className="mt-0">
          <Card>
            <CardHeader className="pb-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <CardTitle className="text-sm font-semibold">
                    Fluxo Mensal Completo (1 a {monthly.length})
                  </CardTitle>
                  <CardDescription className="text-xs">
                    Cronograma financeiro, mitigação de risco, RWA, DRE IFRS 9 e Lucro
                    Econômico mês a mês.
                  </CardDescription>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleExportCsv}
                >
                  <Download className="size-3.5" />
                  Exportar .csv
                </Button>
              </div>
            </CardHeader>
            <CardContent className="px-0 pb-0">
              <ScrollArea className="h-[520px] w-full border-t border-border">
                <div className="[&_[data-slot=table-container]]:overflow-visible">
                  <Table className="text-xs">
                    <TableHeader className="sticky top-0 z-20 bg-card shadow-[0_1px_0_0_var(--border)]">
                      <TableRow className="bg-muted/50 hover:bg-muted/50">
                        <TableHead className="sticky left-0 z-30 min-w-[56px] bg-card px-3 text-right font-numeric tabular-nums">
                          Mês
                        </TableHead>
                        <TableHead className="min-w-[52px] text-right font-numeric tabular-nums">
                          Ano
                        </TableHead>
                        <TableHead className="min-w-[120px] text-right">
                          Saldo Ini.
                        </TableHead>
                        <TableHead className="min-w-[116px] text-right">
                          Amortização
                        </TableHead>
                        <TableHead className="min-w-[108px] text-right">
                          Juros
                        </TableHead>
                        <TableHead className="min-w-[96px] text-right">
                          Fees
                        </TableHead>
                        <TableHead className="min-w-[120px] text-right">
                          Saldo Fim
                        </TableHead>
                        <TableHead className="min-w-[120px] text-right">
                          EAD
                        </TableHead>
                        <TableHead className="min-w-[84px] text-right">
                          LGD Mit.
                        </TableHead>
                        <TableHead className="min-w-[120px] text-right">
                          RWA Créd.
                        </TableHead>
                        <TableHead className="min-w-[112px] text-right">
                          RWA Op.
                        </TableHead>
                        <TableHead className="min-w-[120px] text-right">
                          RWA Total
                        </TableHead>
                        <TableHead className="min-w-[108px] text-right">
                          MOB
                        </TableHead>
                        <TableHead className="min-w-[104px] text-right">
                          PDD
                        </TableHead>
                        <TableHead className="min-w-[108px] text-right">
                          MOL
                        </TableHead>
                        <TableHead className="min-w-[104px] text-right">
                          Gastos
                        </TableHead>
                        <TableHead className="min-w-[108px] text-right">
                          BAI
                        </TableHead>
                        <TableHead className="min-w-[104px] text-right">
                          RemK
                        </TableHead>
                        <TableHead className="min-w-[104px] text-right">
                          Impostos
                        </TableHead>
                        <TableHead className="min-w-[108px] text-right">
                          BDI
                        </TableHead>
                        <TableHead className="min-w-[116px] text-right">
                          Cap. Reg.
                        </TableHead>
                        <TableHead className="min-w-[112px] text-right">
                          CER
                        </TableHead>
                        <TableHead className="min-w-[116px] px-3 text-right">
                          EVA
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {monthly.map((row) => (
                        <TableRow
                          key={row.month}
                          className={cn(row.isGracePeriod && 'bg-muted/15')}
                        >
                          <TableCell className="sticky left-0 z-10 bg-card px-3 text-right font-numeric font-medium tabular-nums">
                            {row.month}
                          </TableCell>
                          <TableCell className="text-right font-numeric text-muted-foreground tabular-nums">
                            {row.year}
                          </TableCell>
                          <TableCell className="text-right font-numeric tabular-nums">
                            {formatCurrency(row.beginningBalance, currency)}
                          </TableCell>
                          <TableCell className="text-right font-numeric tabular-nums">
                            {formatCurrency(row.amortization, currency)}
                          </TableCell>
                          <TableCell className="text-right font-numeric tabular-nums">
                            {formatCurrency(row.interest, currency)}
                          </TableCell>
                          <TableCell className="text-right font-numeric tabular-nums">
                            {formatCurrency(row.fee, currency)}
                          </TableCell>
                          <TableCell className="text-right font-numeric tabular-nums">
                            {formatCurrency(row.endingBalance, currency)}
                          </TableCell>
                          <TableCell className="text-right font-numeric tabular-nums">
                            {formatCurrency(row.ead, currency)}
                          </TableCell>
                          <TableCell className="text-right font-numeric tabular-nums">
                            {formatPercent(row.lgdMitigated, 2)}
                          </TableCell>
                          <TableCell className="text-right font-numeric tabular-nums">
                            {formatCurrency(row.rwaCredit, currency)}
                          </TableCell>
                          <TableCell className="text-right font-numeric tabular-nums">
                            {formatCurrency(row.rwaOperational, currency)}
                          </TableCell>
                          <TableCell className="text-right font-numeric font-medium tabular-nums">
                            {formatCurrency(row.rwaTotal, currency)}
                          </TableCell>
                          <TableCell className="text-right font-numeric tabular-nums">
                            {formatCurrency(row.mob, currency)}
                          </TableCell>
                          <TableCell className="text-right font-numeric text-muted-foreground tabular-nums">
                            {formatCurrency(row.pdd, currency)}
                          </TableCell>
                          <TableCell className="text-right font-numeric tabular-nums">
                            {formatCurrency(row.mol, currency)}
                          </TableCell>
                          <TableCell className="text-right font-numeric text-muted-foreground tabular-nums">
                            {formatCurrency(row.expenses, currency)}
                          </TableCell>
                          <TableCell className="text-right font-numeric tabular-nums">
                            {formatCurrency(row.bai, currency)}
                          </TableCell>
                          <TableCell className="text-right font-numeric text-muted-foreground tabular-nums">
                            {formatCurrency(row.remK, currency)}
                          </TableCell>
                          <TableCell className="text-right font-numeric text-muted-foreground tabular-nums">
                            {formatCurrency(row.taxes, currency)}
                          </TableCell>
                          <TableCell className="text-right font-numeric font-medium tabular-nums">
                            {formatCurrency(row.bdi, currency)}
                          </TableCell>
                          <TableCell className="text-right font-numeric tabular-nums">
                            {formatCurrency(row.regCapital, currency)}
                          </TableCell>
                          <TableCell className="text-right font-numeric tabular-nums">
                            {formatCurrency(row.cer, currency)}
                          </TableCell>
                          <TableCell
                            className={cn(
                              'px-3 text-right font-numeric font-medium tabular-nums',
                              row.economicProfit >= 0
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-rose-700 dark:text-rose-400'
                            )}
                          >
                            {formatCurrency(row.economicProfit, currency)}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                    <TableFooter className="sticky bottom-0 z-20 bg-muted/95 backdrop-blur">
                      <TableRow className="font-semibold hover:bg-muted/95">
                        <TableCell className="sticky left-0 z-30 bg-muted px-3 text-right">
                          Total
                        </TableCell>
                        <TableCell className="text-right font-numeric text-muted-foreground tabular-nums">
                          {annual.length}a
                        </TableCell>
                        <TableCell className="text-right font-numeric tabular-nums">
                          <span className="mr-1 text-[10px] font-normal text-muted-foreground">
                            Méd.
                          </span>
                          {formatCurrency(totals.averageBalance, currency)}
                        </TableCell>
                        <TableCell className="text-right font-numeric tabular-nums">
                          {formatCurrency(totals.totalAmortization, currency)}
                        </TableCell>
                        <TableCell className="text-right font-numeric tabular-nums">
                          {formatCurrency(totals.totalInterest, currency)}
                        </TableCell>
                        <TableCell className="text-right font-numeric tabular-nums">
                          {formatCurrency(totals.totalFees, currency)}
                        </TableCell>
                        <TableCell className="text-right font-numeric tabular-nums">
                          {formatCurrency(totals.finalBalance, currency)}
                        </TableCell>
                        <TableCell className="text-right text-muted-foreground">
                          —
                        </TableCell>
                        <TableCell className="text-right text-muted-foreground">
                          —
                        </TableCell>
                        <TableCell className="text-right font-numeric tabular-nums">
                          <span className="mr-1 text-[10px] font-normal text-muted-foreground">
                            Méd.
                          </span>
                          {formatCurrency(totals.averageRwaCredit, currency)}
                        </TableCell>
                        <TableCell className="text-right font-numeric tabular-nums">
                          <span className="mr-1 text-[10px] font-normal text-muted-foreground">
                            Méd.
                          </span>
                          {formatCurrency(totals.averageRwaOperational, currency)}
                        </TableCell>
                        <TableCell className="text-right font-numeric tabular-nums">
                          <span className="mr-1 text-[10px] font-normal text-muted-foreground">
                            Méd.
                          </span>
                          {formatCurrency(totals.averageRwa, currency)}
                        </TableCell>
                        <TableCell className="text-right font-numeric tabular-nums">
                          {formatCurrency(totals.mob, currency)}
                        </TableCell>
                        <TableCell className="text-right font-numeric tabular-nums">
                          {formatCurrency(totals.pdd, currency)}
                        </TableCell>
                        <TableCell className="text-right font-numeric tabular-nums">
                          {formatCurrency(totals.mol, currency)}
                        </TableCell>
                        <TableCell className="text-right font-numeric tabular-nums">
                          {formatCurrency(totals.expenses, currency)}
                        </TableCell>
                        <TableCell className="text-right font-numeric tabular-nums">
                          {formatCurrency(totals.bai, currency)}
                        </TableCell>
                        <TableCell className="text-right font-numeric tabular-nums">
                          {formatCurrency(totals.remK, currency)}
                        </TableCell>
                        <TableCell className="text-right font-numeric tabular-nums">
                          {formatCurrency(totals.taxes, currency)}
                        </TableCell>
                        <TableCell className="text-right font-numeric tabular-nums">
                          {formatCurrency(totals.bdi, currency)}
                        </TableCell>
                        <TableCell className="text-right font-numeric tabular-nums">
                          <span className="mr-1 text-[10px] font-normal text-muted-foreground">
                            Méd.
                          </span>
                          {formatCurrency(totals.averageRegCapital, currency)}
                        </TableCell>
                        <TableCell className="text-right font-numeric tabular-nums">
                          <span className="mr-1 text-[10px] font-normal text-muted-foreground">
                            Méd.
                          </span>
                          {formatCurrency(totals.averageCer, currency)}
                        </TableCell>
                        <TableCell
                          className={cn(
                            'px-3 text-right font-numeric tabular-nums',
                            totals.economicProfit >= 0
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-rose-700 dark:text-rose-400'
                          )}
                        >
                          {formatCurrency(totals.economicProfit, currency)}
                        </TableCell>
                      </TableRow>
                    </TableFooter>
                  </Table>
                </div>
                <ScrollBar orientation="horizontal" />
              </ScrollArea>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
