'use client';

import * as React from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  BarChart3,
  Briefcase,
  CalendarRange,
  CheckCircle2,
  Download,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react';

import { calculateOperation } from '@/engine/calculator';
import { cn } from '@/lib/utils';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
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

import { CapitalView } from './capital-view';
import { downloadMonthlyFlowCsv } from './csv-export';
import { DecisionSummaryStrip } from './decision-summary-strip';
import { PnlView } from './pnl-view';
import {
  formatCurrency,
  formatPercent,
  formStateToOperationInput,
  type OperationResult,
  type SimulatorFormState,
} from './types';

interface SimulatorResultsPanelProps {
  result: OperationResult;
  operationName?: string;
  formState?: SimulatorFormState;
  onApplyInput?: (nextState: SimulatorFormState, actionLabel: string) => void;
  canUndo?: boolean;
  undoLabel?: string | null;
  onUndo?: () => void;
  onEditParameters?: () => void;
  onSendToPortfolio?: () => void;
  onSendToRelationship?: () => void;
}

const RORWA_TARGET = 0.022;
const ROAE_TARGET = 0.147;
const RORWA_BREAKEVEN_TARGET = 0.02205;

function findBreakevenSpreadPct(formState: SimulatorFormState): number | null {
  const meetsTarget = (spreadPct: number): boolean => {
    try {
      const candidateInput = formStateToOperationInput({
        ...formState,
        spreadAnnualPct: spreadPct,
      });
      const candidate = calculateOperation(candidateInput);
      return (
        Number.isFinite(candidate.totals.rorwa) &&
        candidate.totals.rorwa >= RORWA_BREAKEVEN_TARGET &&
        candidate.totals.economicProfit >= 0
      );
    } catch {
      return false;
    }
  };

  let low = Math.max(
    0,
    Number.isFinite(formState.spreadAnnualPct) ? formState.spreadAnnualPct : 0
  );
  if (meetsTarget(low)) {
    return Math.round(low * 100) / 100;
  }

  let high = Math.max(low + 2, 5);
  while (high < 100 && !meetsTarget(high)) {
    high = Math.min(100, high * 2);
  }
  if (!meetsTarget(high)) {
    return null;
  }

  for (let i = 0; i < 22; i += 1) {
    const mid = (low + high) / 2;
    if (meetsTarget(mid)) {
      high = mid;
    } else {
      low = mid;
    }
  }

  const roundedUp = Math.ceil(high * 100) / 100;
  return meetsTarget(roundedUp) ? roundedUp : Math.ceil((high + 0.01) * 100) / 100;
}

function buildCdiGuaranteeState(formState: SimulatorFormState): SimulatorFormState {
  const guaranteeValue = Math.round(Math.max(1, formState.principal) * 0.5);
  const nextSlots: SimulatorFormState['financialGuarantees'] = [
    { ...formState.financialGuarantees[0] },
    { ...formState.financialGuarantees[1] },
    { ...formState.financialGuarantees[2] },
  ];

  let targetIdx = nextSlots.findIndex(
    (s) => s.enabled && s.name === 'CDI' && s.currency === formState.currency
  );
  if (targetIdx === -1) {
    targetIdx = nextSlots.findIndex((s) => !s.enabled);
  }
  if (targetIdx === -1) {
    targetIdx = 0;
  }

  nextSlots[targetIdx] = {
    enabled: true,
    name: 'CDI',
    value: guaranteeValue,
    currency: formState.currency,
  };

  return {
    ...formState,
    financialGuarantees: nextSlots,
  };
}

const APPROACH_BADGE_CLASSES: Record<
  OperationResult['resolvedParams']['approach'],
  string
> = {
  IRB: 'border-sky-200 bg-sky-50 text-sky-800 dark:border-sky-500/30 dark:bg-sky-500/12 dark:text-sky-400',
  STD: 'border-violet-200 bg-violet-50 text-violet-800 dark:border-violet-500/30 dark:bg-violet-500/12 dark:text-violet-400',
  LEASING:
    'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/12 dark:text-amber-400',
};

interface YearBlockPalette {
  rowBg: string;
  rowHover: string;
  rowGroupHover: string;
  rowBorder: string;
  headerBg: string;
  headerHover: string;
  headerText: string;
  headerBorder: string;
  dotClass: string;
  pillClass: string;
}

const YEAR_BLOCK_PALETTE: readonly YearBlockPalette[] = [
  {
    rowBg: 'bg-sky-500/[0.03] dark:bg-sky-500/[0.04]',
    rowHover: 'hover:bg-sky-500/[0.08] dark:hover:bg-sky-500/[0.09]',
    rowGroupHover: 'group-hover/year-row:bg-sky-500/[0.08] dark:group-hover/year-row:bg-sky-500/[0.09]',
    rowBorder: 'border-l-2 border-l-sky-600 dark:border-l-sky-500',
    headerBg: 'bg-sky-500/12 dark:bg-sky-500/15',
    headerHover: 'hover:bg-sky-500/15',
    headerText: 'text-sky-900 dark:text-sky-300',
    headerBorder: 'border-l-2 border-l-sky-600 dark:border-l-sky-500',
    dotClass: 'bg-sky-600 dark:bg-sky-500',
    pillClass: 'border-sky-200 bg-sky-50 text-sky-800 dark:border-sky-500/30 dark:bg-sky-500/10 dark:text-sky-300',
  },
  {
    rowBg: 'bg-emerald-500/[0.03] dark:bg-emerald-500/[0.04]',
    rowHover: 'hover:bg-emerald-500/[0.08] dark:hover:bg-emerald-500/[0.09]',
    rowGroupHover: 'group-hover/year-row:bg-emerald-500/[0.08] dark:group-hover/year-row:bg-emerald-500/[0.09]',
    rowBorder: 'border-l-2 border-l-emerald-600 dark:border-l-emerald-500',
    headerBg: 'bg-emerald-500/12 dark:bg-emerald-500/15',
    headerHover: 'hover:bg-emerald-500/15',
    headerText: 'text-emerald-900 dark:text-emerald-300',
    headerBorder: 'border-l-2 border-l-emerald-600 dark:border-l-emerald-500',
    dotClass: 'bg-emerald-600 dark:bg-emerald-500',
    pillClass:
      'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300',
  },
  {
    rowBg: 'bg-amber-500/[0.03] dark:bg-amber-500/[0.04]',
    rowHover: 'hover:bg-amber-500/[0.08] dark:hover:bg-amber-500/[0.09]',
    rowGroupHover: 'group-hover/year-row:bg-amber-500/[0.08] dark:group-hover/year-row:bg-amber-500/[0.09]',
    rowBorder: 'border-l-2 border-l-amber-600 dark:border-l-amber-500',
    headerBg: 'bg-amber-500/12 dark:bg-amber-500/15',
    headerHover: 'hover:bg-amber-500/15',
    headerText: 'text-amber-900 dark:text-amber-300',
    headerBorder: 'border-l-2 border-l-amber-600 dark:border-l-amber-500',
    dotClass: 'bg-amber-600 dark:bg-amber-500',
    pillClass:
      'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300',
  },
  {
    rowBg: 'bg-violet-500/[0.03] dark:bg-violet-500/[0.04]',
    rowHover: 'hover:bg-violet-500/[0.08] dark:hover:bg-violet-500/[0.09]',
    rowGroupHover: 'group-hover/year-row:bg-violet-500/[0.08] dark:group-hover/year-row:bg-violet-500/[0.09]',
    rowBorder: 'border-l-2 border-l-violet-600 dark:border-l-violet-500',
    headerBg: 'bg-violet-500/12 dark:bg-violet-500/15',
    headerHover: 'hover:bg-violet-500/15',
    headerText: 'text-violet-900 dark:text-violet-300',
    headerBorder: 'border-l-2 border-l-violet-600 dark:border-l-violet-500',
    dotClass: 'bg-violet-600 dark:bg-violet-500',
    pillClass:
      'border-violet-200 bg-violet-50 text-violet-800 dark:border-violet-500/30 dark:bg-violet-500/10 dark:text-violet-300',
  },
];

interface MonthlyYearBlock {
  year: number;
  yearIndex: number;
  startMonth: number;
  endMonth: number;
  rows: OperationResult['monthly'];
  totalAmortization: number;
  totalInterest: number;
  totalFees: number;
  endingBalance: number;
  avgRwaCredit: number;
  avgRwaOperational: number;
  avgRwaTotal: number;
  mob: number;
  pdd: number;
  mol: number;
  expenses: number;
  bai: number;
  remK: number;
  taxes: number;
  bdi: number;
  avgRegCapital: number;
  avgCer: number;
  economicProfit: number;
}

function groupMonthlyByYear(
  monthly: OperationResult['monthly']
): MonthlyYearBlock[] {
  const buckets = new Map<number, OperationResult['monthly']>();
  for (const row of monthly) {
    const year = row.year || Math.ceil(row.month / 12);
    const existing = buckets.get(year);
    if (existing) {
      existing.push(row);
    } else {
      buckets.set(year, [row]);
    }
  }

  const blocks: MonthlyYearBlock[] = [];
  for (const [year, rows] of buckets.entries()) {
    const count = rows.length || 1;
    let totalAmortization = 0;
    let totalInterest = 0;
    let totalFees = 0;
    let sumRwaCredit = 0;
    let sumRwaOperational = 0;
    let sumRwaTotal = 0;
    let mob = 0;
    let pdd = 0;
    let mol = 0;
    let expenses = 0;
    let bai = 0;
    let remK = 0;
    let taxes = 0;
    let bdi = 0;
    let sumRegCapital = 0;
    let sumCer = 0;
    let economicProfit = 0;

    for (const r of rows) {
      totalAmortization += r.amortization;
      totalInterest += r.interest;
      totalFees += r.fee;
      sumRwaCredit += r.rwaCredit;
      sumRwaOperational += r.rwaOperational;
      sumRwaTotal += r.rwaTotal;
      mob += r.mob;
      pdd += r.pdd;
      mol += r.mol;
      expenses += r.expenses;
      bai += r.bai;
      remK += r.remK;
      taxes += r.taxes;
      bdi += r.bdi;
      sumRegCapital += r.regCapital;
      sumCer += r.cer;
      economicProfit += r.economicProfit;
    }

    blocks.push({
      year,
      yearIndex: Math.max(0, year - 1),
      startMonth: rows[0]?.month ?? (year - 1) * 12 + 1,
      endMonth: rows[rows.length - 1]?.month ?? year * 12,
      rows,
      totalAmortization,
      totalInterest,
      totalFees,
      endingBalance: rows[rows.length - 1]?.endingBalance ?? 0,
      avgRwaCredit: sumRwaCredit / count,
      avgRwaOperational: sumRwaOperational / count,
      avgRwaTotal: sumRwaTotal / count,
      mob,
      pdd,
      mol,
      expenses,
      bai,
      remK,
      taxes,
      bdi,
      avgRegCapital: sumRegCapital / count,
      avgCer: sumCer / count,
      economicProfit,
    });
  }

  return blocks;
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
  formState,
  onApplyInput,
  canUndo = false,
  undoLabel = null,
  onUndo,
  onEditParameters,
  onSendToPortfolio,
  onSendToRelationship,
}: SimulatorResultsPanelProps) {
  const { resolvedParams, totals, monthly, annual } = result;
  const currency = resolvedParams.currency || 'BRL';

  const yearBlocks = React.useMemo(
    () => groupMonthlyByYear(monthly),
    [monthly]
  );

  const handleExportCsv = React.useCallback(() => {
    downloadMonthlyFlowCsv(result, buildCsvFilename(operationName, result));
  }, [operationName, result]);

  const isBelowRorwaTarget = totals.rorwa < RORWA_TARGET;
  const isBelowRoaeTarget = totals.roae < ROAE_TARGET;
  const isBelowTarget = isBelowRorwaTarget || isBelowRoaeTarget;
  const isCritical = totals.rorwa < 0.015 || totals.roae < 0;

  const rorwaGapBps = Math.max(
    0,
    Math.round((RORWA_TARGET - totals.rorwa) * 10_000)
  );
  const roaeGapBps = Math.max(
    0,
    Math.round((ROAE_TARGET - totals.roae) * 10_000)
  );

  const breakevenSpreadPct = React.useMemo(() => {
    if (!isBelowTarget || !formState) return null;
    return findBreakevenSpreadPct(formState);
  }, [isBelowTarget, formState]);

  const handleApplyBreakeven = React.useCallback(() => {
    if (!formState || !onApplyInput || breakevenSpreadPct === null) return;
    onApplyInput(
      {
        ...formState,
        spreadAnnualPct: breakevenSpreadPct,
      },
      `Spread de Breakeven (${breakevenSpreadPct.toLocaleString('pt-BR', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })}% a.a.)`
    );
  }, [formState, onApplyInput, breakevenSpreadPct]);

  const handleApplyCdiGuarantee = React.useCallback(() => {
    if (!formState || !onApplyInput) return;
    const nextState = buildCdiGuaranteeState(formState);
    onApplyInput(nextState, `Garantia 50% CDI (${formState.currency})`);
  }, [formState, onApplyInput]);

  const ratingLabel = resolvedParams.rating.toLocaleString('pt-BR', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });

  const monthlyFlowContent = (
    <Card className="border border-border bg-card shadow-none ring-0">
      <CardHeader className="pb-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="space-y-0.5">
            <CardTitle className="text-sm font-semibold text-foreground">
              Fluxo Mensal Completo (1 a {monthly.length})
            </CardTitle>
            <CardDescription className="text-xs">
              Cronograma financeiro, mitigação de risco, RWA, DRE IFRS 9 e
              Lucro Econômico mês a mês, agrupado em blocos anuais de 12 meses.
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {yearBlocks.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                {yearBlocks.slice(0, 4).map((block) => {
                  const palette = YEAR_BLOCK_PALETTE[block.yearIndex % 4];
                  const hasSecond = block.year + 4 <= yearBlocks.length;
                  const hasThird = block.year + 8 <= yearBlocks.length;
                  const pillLabel = hasSecond
                    ? `Ano ${block.year}, ${block.year + 4}${hasThird ? '…' : ''}`
                    : `Ano ${block.year}`;
                  return (
                    <Badge
                      key={block.year}
                      variant="outline"
                      className={cn(
                        'gap-1.5 font-numeric text-[10px] font-medium tabular-nums',
                        palette.pillClass
                      )}
                    >
                      <span
                        aria-hidden="true"
                        className={cn(
                          'size-1.5 shrink-0 rounded-full',
                          palette.dotClass
                        )}
                      />
                      {pillLabel}
                    </Badge>
                  );
                })}
              </div>
            )}
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleExportCsv}
              className="whitespace-nowrap border-border bg-card text-foreground hover:bg-muted"
            >
              <Download className="size-3.5" />
              Exportar .csv
            </Button>
          </div>
        </div>
      </CardHeader>
      <CardContent className="px-0 pb-0">
        <ScrollArea className="h-[540px] w-full border-t border-border">
          <div className="[&_[data-slot=table-container]]:overflow-visible">
            <Table className="text-xs">
              <TableHeader className="sticky top-0 z-20 bg-card shadow-[0_1px_0_0_var(--border)]">
                <TableRow className="bg-muted/60 hover:bg-muted/60">
                  <TableHead className="sticky left-0 z-30 min-w-[56px] border-r border-border/60 bg-card bg-linear-to-r from-muted/60 to-muted/60 px-3 text-right font-numeric text-foreground tabular-nums">
                    Mês
                  </TableHead>
                  <TableHead className="min-w-[52px] text-right font-numeric text-foreground tabular-nums">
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
                      {yearBlocks.map((block, blockIdx) => {
                        const style = YEAR_BLOCK_PALETTE[block.yearIndex % 4];
                        const rangeLabel =
                          block.startMonth === block.endMonth
                            ? `M${block.startMonth}`
                            : `M${block.startMonth}–M${block.endMonth}`;

                        return (
                          <React.Fragment key={block.year}>
                            {/* Linha Divisória de Cabeçalho Anual com Subtotais */}
                            <TableRow
                              data-year-header={block.year}
                              className={cn(
                                'font-semibold',
                                blockIdx > 0 && 'border-t-2 border-t-border',
                                style.headerBg,
                                style.headerHover,
                                style.headerText
                              )}
                            >
                              <TableCell className="sticky left-0 z-10 border-r border-border/50 bg-card p-0 text-right">
                                <div
                                  className={cn(
                                    'flex h-full items-center justify-end gap-1.5 px-2.5 py-2',
                                    style.headerBorder,
                                    style.headerBg,
                                    style.headerText
                                  )}
                                >
                                  <span
                                    aria-hidden="true"
                                    className={cn(
                                      'size-1.5 shrink-0 rounded-full',
                                      style.dotClass
                                    )}
                                  />
                                  <span className="font-numeric font-semibold tracking-tight tabular-nums">
                                    A{block.year}
                                  </span>
                                </div>
                              </TableCell>
                              <TableCell
                                colSpan={2}
                                className="px-3 text-left font-numeric font-semibold tracking-tight tabular-nums"
                              >
                                <span>
                                  Ano {block.year} ({rangeLabel})
                                </span>
                                <span className="ml-1.5 text-[10px] font-medium opacity-75">
                                  · {block.rows.length}m
                                </span>
                              </TableCell>
                              <TableCell className="text-right font-numeric tabular-nums">
                                {formatCurrency(
                                  block.totalAmortization,
                                  currency
                                )}
                              </TableCell>
                              <TableCell className="text-right font-numeric tabular-nums">
                                {formatCurrency(block.totalInterest, currency)}
                              </TableCell>
                              <TableCell className="text-right font-numeric tabular-nums">
                                {formatCurrency(block.totalFees, currency)}
                              </TableCell>
                              <TableCell className="text-right font-numeric tabular-nums">
                                {formatCurrency(block.endingBalance, currency)}
                              </TableCell>
                              <TableCell className="text-right opacity-50">
                                —
                              </TableCell>
                              <TableCell className="text-right opacity-50">
                                —
                              </TableCell>
                              <TableCell className="text-right font-numeric tabular-nums">
                                <span className="mr-1 text-[10px] font-normal opacity-75">
                                  Méd.
                                </span>
                                {formatCurrency(block.avgRwaCredit, currency)}
                              </TableCell>
                              <TableCell className="text-right font-numeric tabular-nums">
                                <span className="mr-1 text-[10px] font-normal opacity-75">
                                  Méd.
                                </span>
                                {formatCurrency(
                                  block.avgRwaOperational,
                                  currency
                                )}
                              </TableCell>
                              <TableCell className="text-right font-numeric tabular-nums">
                                <span className="mr-1 text-[10px] font-normal opacity-75">
                                  Méd.
                                </span>
                                {formatCurrency(block.avgRwaTotal, currency)}
                              </TableCell>
                              <TableCell className="text-right font-numeric tabular-nums">
                                {formatCurrency(block.mob, currency)}
                              </TableCell>
                              <TableCell className="text-right font-numeric tabular-nums">
                                {formatCurrency(block.pdd, currency)}
                              </TableCell>
                              <TableCell className="text-right font-numeric tabular-nums">
                                {formatCurrency(block.mol, currency)}
                              </TableCell>
                              <TableCell className="text-right font-numeric tabular-nums">
                                {formatCurrency(block.expenses, currency)}
                              </TableCell>
                              <TableCell className="text-right font-numeric tabular-nums">
                                {formatCurrency(block.bai, currency)}
                              </TableCell>
                              <TableCell className="text-right font-numeric tabular-nums">
                                {formatCurrency(block.remK, currency)}
                              </TableCell>
                              <TableCell className="text-right font-numeric tabular-nums">
                                {formatCurrency(block.taxes, currency)}
                              </TableCell>
                              <TableCell className="text-right font-numeric tabular-nums">
                                {formatCurrency(block.bdi, currency)}
                              </TableCell>
                              <TableCell className="text-right font-numeric tabular-nums">
                                <span className="mr-1 text-[10px] font-normal opacity-75">
                                  Méd.
                                </span>
                                {formatCurrency(block.avgRegCapital, currency)}
                              </TableCell>
                              <TableCell className="text-right font-numeric tabular-nums">
                                <span className="mr-1 text-[10px] font-normal opacity-75">
                                  Méd.
                                </span>
                                {formatCurrency(block.avgCer, currency)}
                              </TableCell>
                              <TableCell
                                className={cn(
                                  'px-3 text-right font-numeric tabular-nums',
                                  block.economicProfit >= 0
                                    ? 'text-emerald-700 dark:text-emerald-400'
                                    : 'text-rose-700 dark:text-rose-400'
                                )}
                              >
                                {formatCurrency(block.economicProfit, currency)}
                              </TableCell>
                            </TableRow>

                            {/* Linhas Mensais do Bloco Anual */}
                            {block.rows.map((row) => (
                              <TableRow
                                key={row.month}
                                data-year-block={block.year}
                                className={cn(
                                  'group/year-row',
                                  style.rowBg,
                                  style.rowHover
                                )}
                              >
                                <TableCell className="sticky left-0 z-10 border-r border-border/40 bg-card p-0 text-right font-numeric font-medium tabular-nums">
                                  <div
                                    className={cn(
                                      'h-full px-3 py-2 transition-colors',
                                      style.rowBorder,
                                      style.rowBg,
                                      style.rowGroupHover
                                    )}
                                  >
                                    {row.month}
                                  </div>
                                </TableCell>
                                <TableCell className="text-right font-numeric text-muted-foreground tabular-nums">
                                  {row.year}
                                </TableCell>
                                <TableCell className="text-right font-numeric tabular-nums">
                                  {formatCurrency(
                                    row.beginningBalance,
                                    currency
                                  )}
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
                          </React.Fragment>
                        );
                      })}
                    </TableBody>
                    <TableFooter className="sticky bottom-0 z-20 bg-muted/95 backdrop-blur">
                      <TableRow className="font-semibold hover:bg-muted/95">
                        <TableCell className="sticky left-0 z-30 border-r border-border/50 bg-muted px-3 text-right">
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
                          {formatCurrency(
                            totals.averageRwaOperational,
                            currency
                          )}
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
  );

  return (
    <div className="flex min-w-0 flex-col gap-4">
      {/* 1. Header da Operação + Ações + Faixa de Parâmetros */}
      <Card size="sm" className="border border-border bg-card shadow-none ring-0">
        <CardContent className="flex flex-col gap-3">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
            <div className="min-w-0 flex-1 space-y-1.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <h2 className="truncate text-sm font-semibold tracking-tight text-foreground">
                  {operationName?.trim() || resolvedParams.product}
                </h2>
                <Badge
                  variant="outline"
                  className={cn(
                    'whitespace-nowrap font-mono text-[10px] font-semibold tracking-wider',
                    APPROACH_BADGE_CLASSES[resolvedParams.approach]
                  )}
                >
                  {resolvedParams.approach}
                </Badge>
                <Badge
                  variant="secondary"
                  className="whitespace-nowrap border border-border/60 bg-secondary text-[11px] text-secondary-foreground"
                >
                  {resolvedParams.segment}
                </Badge>
                <Badge
                  variant="outline"
                  className="whitespace-nowrap border-border font-numeric text-[11px] tabular-nums"
                >
                  Rating {ratingLabel}
                </Badge>
                <Badge
                  variant="outline"
                  className="max-w-[260px] truncate whitespace-nowrap border-border text-[11px]"
                >
                  {resolvedParams.product}
                </Badge>
                {resolvedParams.smeFactor < 1 && (
                  <Badge
                    variant="outline"
                    className="whitespace-nowrap border-emerald-200 bg-emerald-50 font-numeric text-[10px] text-emerald-800 tabular-nums dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-400"
                  >
                    Pymes {formatPercent(resolvedParams.smeFactor, 2)}
                  </Badge>
                )}
                {resolvedParams.isLargeCorporate && (
                  <Badge
                    variant="outline"
                    className="whitespace-nowrap border-border text-[10px]"
                  >
                    Large Corp
                  </Badge>
                )}
                {resolvedParams.isPureDerivative && (
                  <Badge
                    variant="outline"
                    className="whitespace-nowrap border-border text-[10px]"
                  >
                    Derivativo Puro
                  </Badge>
                )}
              </div>
            </div>

            <div className="flex shrink-0 flex-wrap items-center gap-2">
              {onEditParameters && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={onEditParameters}
                  className="whitespace-nowrap border-border bg-card text-foreground hover:bg-muted"
                >
                  <ArrowLeft className="size-3.5" />
                  Editar Parâmetros
                </Button>
              )}
              {onSendToPortfolio && (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={onSendToPortfolio}
                  className="whitespace-nowrap"
                >
                  <Briefcase className="size-3.5" />
                  Enviar para Portfólio
                </Button>
              )}
              {onSendToRelationship && (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={onSendToRelationship}
                  className="whitespace-nowrap"
                >
                  <Users className="size-3.5" />
                  Simular no Relacionamento
                </Button>
              )}
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleExportCsv}
                className="whitespace-nowrap border-border bg-card text-foreground hover:bg-muted"
              >
                <Download className="size-3.5" />
                Exportar CSV
              </Button>
            </div>
          </div>

          <Separator />

          <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-2 text-xs">
            <div className="flex shrink-0 flex-col whitespace-nowrap">
              <span className="whitespace-nowrap text-[10px] font-medium tracking-wide text-muted-foreground uppercase">
                PD RWA
              </span>
              <span className="whitespace-nowrap font-numeric font-semibold text-foreground tabular-nums">
                {formatPercent(resolvedParams.pdRwa, 2)}
              </span>
            </div>
            <div className="flex shrink-0 flex-col whitespace-nowrap">
              <span className="whitespace-nowrap text-[10px] font-medium tracking-wide text-muted-foreground uppercase">
                LGD Base
              </span>
              <span className="whitespace-nowrap font-numeric font-semibold text-foreground tabular-nums">
                {formatPercent(resolvedParams.lgdIrbBase, 2)}
              </span>
            </div>
            <div className="flex shrink-0 flex-col whitespace-nowrap">
              <span className="whitespace-nowrap text-[10px] font-medium tracking-wide text-muted-foreground uppercase">
                COI
              </span>
              <span className="whitespace-nowrap font-numeric font-semibold text-foreground tabular-nums">
                {formatPercent(resolvedParams.coi, 2)}
              </span>
            </div>
            <div className="flex shrink-0 flex-col whitespace-nowrap">
              <span className="whitespace-nowrap text-[10px] font-medium tracking-wide text-muted-foreground uppercase">
                Impostos
              </span>
              <span className="whitespace-nowrap font-numeric font-semibold text-foreground tabular-nums">
                {formatPercent(resolvedParams.taxRate, 2)}
              </span>
            </div>
            <div className="flex shrink-0 flex-col whitespace-nowrap">
              <span className="whitespace-nowrap text-[10px] font-medium tracking-wide text-muted-foreground uppercase">
                CoE
              </span>
              <span className="whitespace-nowrap font-numeric font-semibold text-foreground tabular-nums">
                {formatPercent(resolvedParams.coeAnnual, 2)}
              </span>
            </div>
            <div className="flex shrink-0 flex-col whitespace-nowrap">
              <span className="whitespace-nowrap text-[10px] font-medium tracking-wide text-muted-foreground uppercase">
                Prazo / Amort.
              </span>
              <span className="whitespace-nowrap font-numeric font-semibold text-foreground tabular-nums">
                {monthly.length}m · {result.input.amortization}
              </span>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* 2. Decision Summary Strip fixo acima do controle segmentado */}
      <DecisionSummaryStrip result={result} />

      {/* 3. Banner Acionável de Alavancas (Spread Breakeven, Garantia 50% CDI, Desfazer) */}
      {isBelowTarget ? (
        <Alert
          variant={isCritical ? 'destructive' : 'default'}
          className={cn(
            'items-start gap-y-2 py-2.5 shadow-none',
            isCritical
              ? 'border-rose-200 bg-rose-50/80 text-rose-900 dark:border-rose-500/40 dark:bg-rose-500/5 dark:text-rose-300'
              : 'border-amber-200 bg-amber-50/80 text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/8 dark:text-amber-300'
          )}
        >
          <AlertTriangle className="size-4" />
          <div className="col-start-2 flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
            <div className="min-w-0 space-y-0.5">
              <AlertTitle className="text-xs font-semibold">
                {isCritical
                  ? 'Rentabilidade crítica — abaixo do patamar mínimo'
                  : 'Rentabilidade em atenção — abaixo da meta institucional'}
              </AlertTitle>
              <AlertDescription className="text-xs text-current/85">
                <span className="font-numeric tabular-nums">
                  {isBelowRorwaTarget && isBelowRoaeTarget
                    ? `Distância para meta: -${rorwaGapBps.toLocaleString('pt-BR')} bps em RoRWA (meta 2,20%) e -${roaeGapBps.toLocaleString('pt-BR')} bps em ROAE (meta 14,70%).`
                    : isBelowRorwaTarget
                      ? `Distância para meta: -${rorwaGapBps.toLocaleString('pt-BR')} bps em RoRWA (meta 2,20%).`
                      : `Distância para meta: -${roaeGapBps.toLocaleString('pt-BR')} bps em ROAE (meta 14,70%).`}
                </span>
              </AlertDescription>
            </div>

            {onApplyInput && formState && (
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={handleApplyBreakeven}
                  disabled={breakevenSpreadPct === null}
                  className="h-7 whitespace-nowrap border-border bg-card text-xs text-foreground hover:bg-muted"
                >
                  <Sparkles className="size-3.5" />
                  <span>
                    Aplicar Spread de Breakeven
                    {breakevenSpreadPct !== null && (
                      <span className="ml-1 font-numeric tabular-nums">
                        ({breakevenSpreadPct.toLocaleString('pt-BR', {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}
                        %)
                      </span>
                    )}
                  </span>
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={handleApplyCdiGuarantee}
                  className="h-7 whitespace-nowrap border-border bg-card text-xs text-foreground hover:bg-muted"
                >
                  <ShieldCheck className="size-3.5" />
                  Simular Garantia 50% CDI ({formState.currency})
                </Button>
                {canUndo && onUndo && (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={onUndo}
                    className="h-7 whitespace-nowrap text-xs text-foreground"
                  >
                    <RotateCcw className="size-3.5" />
                    Desfazer simulação
                  </Button>
                )}
              </div>
            )}
          </div>
        </Alert>
      ) : (
        canUndo &&
        onUndo && (
          <Alert className="items-center border-emerald-200 bg-emerald-50/80 py-2.5 text-emerald-900 shadow-none dark:border-emerald-500/40 dark:bg-emerald-500/8 dark:text-emerald-300">
            <CheckCircle2 className="size-4" />
            <div className="col-start-2 flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <AlertTitle className="text-xs font-semibold">
                  Alavanca aplicada{undoLabel ? `: ${undoLabel}` : ''}
                </AlertTitle>
                <AlertDescription className="font-numeric text-xs text-current/85 tabular-nums">
                  Operação enquadrada acima da meta (RoRWA {formatPercent(totals.rorwa, 2)} · ROAE{' '}
                  {formatPercent(totals.roae, 2)}).
                </AlertDescription>
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={onUndo}
                className="h-7 shrink-0 whitespace-nowrap border-border bg-card text-xs text-foreground hover:bg-muted"
              >
                <RotateCcw className="size-3.5" />
                Desfazer simulação
              </Button>
            </div>
          </Alert>
        )
      )}

      {/* 4. Controle Segmentado Único: Retorno sobre Capital | P&L & DRE Anual | Fluxo Mensal */}
      <Tabs defaultValue="capital" className="w-full gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <TabsList className="h-auto flex-wrap rounded-xl border border-border bg-card p-1 shadow-none group-data-horizontal/tabs:min-h-10">
            <TabsTrigger
              value="capital"
              className="rounded-lg px-4 py-1.5 text-xs font-medium text-muted-foreground transition-all hover:text-foreground data-active:bg-[#CC092F] data-active:!text-white data-active:hover:!text-white data-active:shadow-xs sm:text-sm dark:data-active:border-transparent dark:data-active:bg-[#CC092F] dark:data-active:!text-white"
            >
              <Activity className="size-3.5" />
              Retorno sobre Capital
            </TabsTrigger>
            <TabsTrigger
              value="pnl"
              className="rounded-lg px-4 py-1.5 text-xs font-medium text-muted-foreground transition-all hover:text-foreground data-active:bg-[#CC092F] data-active:!text-white data-active:hover:!text-white data-active:shadow-xs sm:text-sm dark:data-active:border-transparent dark:data-active:bg-[#CC092F] dark:data-active:!text-white"
            >
              <BarChart3 className="size-3.5" />
              P&amp;L &amp; DRE Anual
            </TabsTrigger>
            <TabsTrigger
              value="monthly"
              className="rounded-lg px-4 py-1.5 font-numeric text-xs font-medium text-muted-foreground tabular-nums transition-all hover:text-foreground data-active:bg-[#CC092F] data-active:!text-white data-active:hover:!text-white data-active:shadow-xs sm:text-sm dark:data-active:border-transparent dark:data-active:bg-[#CC092F] dark:data-active:!text-white"
            >
              <CalendarRange className="size-3.5" />
              Fluxo Mensal ({monthly.length}m)
            </TabsTrigger>
          </TabsList>

          <span className="font-numeric text-xs text-muted-foreground tabular-nums">
            Horizonte: {monthly.length}{' '}
            {monthly.length === 1 ? 'mês' : 'meses'} · {annual.length}{' '}
            {annual.length === 1 ? 'ano' : 'anos'} ({currency})
          </span>
        </div>

        <TabsContent value="capital" className="mt-0">
          <CapitalView result={result} />
        </TabsContent>

        <TabsContent value="pnl" className="mt-0">
          <PnlView result={result} />
        </TabsContent>

        <TabsContent value="monthly" className="mt-0">
          {monthlyFlowContent}
        </TabsContent>
      </Tabs>
    </div>
  );
}
