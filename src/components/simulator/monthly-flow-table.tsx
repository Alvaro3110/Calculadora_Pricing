'use client';

import * as React from 'react';
import { Columns3, Download, Maximize2 } from 'lucide-react';

import { formatProductLabel } from '@/lib/ui-visibility';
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { ScrollArea, ScrollBar } from '@/components/ui/scroll-area';
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

import { formatCurrency, formatPercent, type OperationResult } from './types';

export type MonthlyColumnKey =
  | 'year'
  | 'beginningBalance'
  | 'amortization'
  | 'interest'
  | 'fee'
  | 'endingBalance'
  | 'ead'
  | 'lgdMitigated'
  | 'rwaCredit'
  | 'rwaOperational'
  | 'rwaTotal'
  | 'mob'
  | 'pdd'
  | 'mol'
  | 'expenses'
  | 'bai'
  | 'remK'
  | 'taxes'
  | 'bdi'
  | 'regCapital'
  | 'cer'
  | 'economicProfit';

type ColumnGroup = 'Cronograma' | 'Risco & Capital' | 'DRE & EVA';

interface ColumnDef {
  key: MonthlyColumnKey;
  label: string;
  group: ColumnGroup;
  minWidth: string;
  renderRow: (row: OperationResult['monthly'][number], currency: string) => React.ReactNode;
  rowClassName?: (row: OperationResult['monthly'][number]) => string;
  renderBlockSubtotal: (block: MonthlyYearBlock, currency: string) => React.ReactNode;
  blockClassName?: (block: MonthlyYearBlock) => string;
  renderTotal: (totals: OperationResult['totals'], annualCount: number, currency: string) => React.ReactNode;
  totalClassName?: (totals: OperationResult['totals']) => string;
}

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
    rowBg: 'bg-sky-500/[0.04]',
    rowHover: 'hover:bg-sky-500/[0.09]',
    rowGroupHover: 'group-hover/year-row:bg-sky-500/[0.09]',
    rowBorder: 'border-l-2 border-l-sky-500',
    headerBg: 'bg-sky-500/15',
    headerHover: 'hover:bg-sky-500/15',
    headerText: 'text-sky-700 dark:text-sky-300',
    headerBorder: 'border-l-2 border-l-sky-500',
    dotClass: 'bg-sky-500',
    pillClass: 'border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300',
  },
  {
    rowBg: 'bg-emerald-500/[0.04]',
    rowHover: 'hover:bg-emerald-500/[0.09]',
    rowGroupHover: 'group-hover/year-row:bg-emerald-500/[0.09]',
    rowBorder: 'border-l-2 border-l-emerald-500',
    headerBg: 'bg-emerald-500/15',
    headerHover: 'hover:bg-emerald-500/15',
    headerText: 'text-emerald-700 dark:text-emerald-300',
    headerBorder: 'border-l-2 border-l-emerald-500',
    dotClass: 'bg-emerald-500',
    pillClass:
      'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
  },
  {
    rowBg: 'bg-amber-500/[0.04]',
    rowHover: 'hover:bg-amber-500/[0.09]',
    rowGroupHover: 'group-hover/year-row:bg-amber-500/[0.09]',
    rowBorder: 'border-l-2 border-l-amber-500',
    headerBg: 'bg-amber-500/15',
    headerHover: 'hover:bg-amber-500/15',
    headerText: 'text-amber-700 dark:text-amber-300',
    headerBorder: 'border-l-2 border-l-amber-500',
    dotClass: 'bg-amber-500',
    pillClass:
      'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300',
  },
  {
    rowBg: 'bg-violet-500/[0.04]',
    rowHover: 'hover:bg-violet-500/[0.09]',
    rowGroupHover: 'group-hover/year-row:bg-violet-500/[0.09]',
    rowBorder: 'border-l-2 border-l-violet-500',
    headerBg: 'bg-violet-500/15',
    headerHover: 'hover:bg-violet-500/15',
    headerText: 'text-violet-700 dark:text-violet-300',
    headerBorder: 'border-l-2 border-l-violet-500',
    dotClass: 'bg-violet-500',
    pillClass:
      'border-violet-500/30 bg-violet-500/10 text-violet-700 dark:text-violet-300',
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

const COLUMNS: readonly ColumnDef[] = [
  {
    key: 'year',
    label: 'Ano',
    group: 'Cronograma',
    minWidth: 'min-w-[52px]',
    renderRow: (row) => row.year,
    rowClassName: () => 'text-muted-foreground',
    renderBlockSubtotal: (block) => (
      <span className="text-[11px] font-semibold">A{block.year}</span>
    ),
    renderTotal: (_totals, annualCount) => `${annualCount}a`,
    totalClassName: () => 'text-muted-foreground',
  },
  {
    key: 'beginningBalance',
    label: 'Saldo Ini.',
    group: 'Cronograma',
    minWidth: 'min-w-[120px]',
    renderRow: (row, currency) => formatCurrency(row.beginningBalance, currency),
    renderBlockSubtotal: (block) => {
      const range =
        block.startMonth === block.endMonth
          ? `M${block.startMonth}`
          : `M${block.startMonth}–M${block.endMonth}`;
      return (
        <span className="text-[11px] font-semibold">
          Ano {block.year} ({range})
        </span>
      );
    },
    renderTotal: (totals, _a, currency) => (
      <>
        <span className="mr-1 text-[10px] font-normal text-muted-foreground">
          Méd.
        </span>
        {formatCurrency(totals.averageBalance, currency)}
      </>
    ),
  },
  {
    key: 'amortization',
    label: 'Amortização',
    group: 'Cronograma',
    minWidth: 'min-w-[116px]',
    renderRow: (row, currency) => formatCurrency(row.amortization, currency),
    renderBlockSubtotal: (block, currency) =>
      formatCurrency(block.totalAmortization, currency),
    renderTotal: (totals, _a, currency) =>
      formatCurrency(totals.totalAmortization, currency),
  },
  {
    key: 'interest',
    label: 'Juros',
    group: 'Cronograma',
    minWidth: 'min-w-[108px]',
    renderRow: (row, currency) => formatCurrency(row.interest, currency),
    renderBlockSubtotal: (block, currency) =>
      formatCurrency(block.totalInterest, currency),
    renderTotal: (totals, _a, currency) =>
      formatCurrency(totals.totalInterest, currency),
  },
  {
    key: 'fee',
    label: 'Fees',
    group: 'Cronograma',
    minWidth: 'min-w-[96px]',
    renderRow: (row, currency) => formatCurrency(row.fee, currency),
    renderBlockSubtotal: (block, currency) =>
      formatCurrency(block.totalFees, currency),
    renderTotal: (totals, _a, currency) =>
      formatCurrency(totals.totalFees, currency),
  },
  {
    key: 'endingBalance',
    label: 'Saldo Fim',
    group: 'Cronograma',
    minWidth: 'min-w-[120px]',
    renderRow: (row, currency) => formatCurrency(row.endingBalance, currency),
    renderBlockSubtotal: (block, currency) =>
      formatCurrency(block.endingBalance, currency),
    renderTotal: (totals, _a, currency) =>
      formatCurrency(totals.finalBalance, currency),
  },
  {
    key: 'ead',
    label: 'EAD',
    group: 'Risco & Capital',
    minWidth: 'min-w-[120px]',
    renderRow: (row, currency) => formatCurrency(row.ead, currency),
    renderBlockSubtotal: () => <span className="opacity-50">—</span>,
    renderTotal: () => <span className="text-muted-foreground">—</span>,
  },
  {
    key: 'lgdMitigated',
    label: 'LGD Mit.',
    group: 'Risco & Capital',
    minWidth: 'min-w-[84px]',
    renderRow: (row) => formatPercent(row.lgdMitigated, 2),
    renderBlockSubtotal: () => <span className="opacity-50">—</span>,
    renderTotal: () => <span className="text-muted-foreground">—</span>,
  },
  {
    key: 'rwaCredit',
    label: 'RWA Créd.',
    group: 'Risco & Capital',
    minWidth: 'min-w-[120px]',
    renderRow: (row, currency) => formatCurrency(row.rwaCredit, currency),
    renderBlockSubtotal: (block, currency) => (
      <>
        <span className="mr-1 text-[10px] font-normal opacity-75">Méd.</span>
        {formatCurrency(block.avgRwaCredit, currency)}
      </>
    ),
    renderTotal: (totals, _a, currency) => (
      <>
        <span className="mr-1 text-[10px] font-normal text-muted-foreground">
          Méd.
        </span>
        {formatCurrency(totals.averageRwaCredit, currency)}
      </>
    ),
  },
  {
    key: 'rwaOperational',
    label: 'RWA Op.',
    group: 'Risco & Capital',
    minWidth: 'min-w-[112px]',
    renderRow: (row, currency) => formatCurrency(row.rwaOperational, currency),
    renderBlockSubtotal: (block, currency) => (
      <>
        <span className="mr-1 text-[10px] font-normal opacity-75">Méd.</span>
        {formatCurrency(block.avgRwaOperational, currency)}
      </>
    ),
    renderTotal: (totals, _a, currency) => (
      <>
        <span className="mr-1 text-[10px] font-normal text-muted-foreground">
          Méd.
        </span>
        {formatCurrency(totals.averageRwaOperational, currency)}
      </>
    ),
  },
  {
    key: 'rwaTotal',
    label: 'RWA Total',
    group: 'Risco & Capital',
    minWidth: 'min-w-[120px]',
    renderRow: (row, currency) => formatCurrency(row.rwaTotal, currency),
    rowClassName: () => 'font-medium',
    renderBlockSubtotal: (block, currency) => (
      <>
        <span className="mr-1 text-[10px] font-normal opacity-75">Méd.</span>
        {formatCurrency(block.avgRwaTotal, currency)}
      </>
    ),
    renderTotal: (totals, _a, currency) => (
      <>
        <span className="mr-1 text-[10px] font-normal text-muted-foreground">
          Méd.
        </span>
        {formatCurrency(totals.averageRwa, currency)}
      </>
    ),
  },
  {
    key: 'regCapital',
    label: 'Cap. Reg.',
    group: 'Risco & Capital',
    minWidth: 'min-w-[116px]',
    renderRow: (row, currency) => formatCurrency(row.regCapital, currency),
    renderBlockSubtotal: (block, currency) => (
      <>
        <span className="mr-1 text-[10px] font-normal opacity-75">Méd.</span>
        {formatCurrency(block.avgRegCapital, currency)}
      </>
    ),
    renderTotal: (totals, _a, currency) => (
      <>
        <span className="mr-1 text-[10px] font-normal text-muted-foreground">
          Méd.
        </span>
        {formatCurrency(totals.averageRegCapital, currency)}
      </>
    ),
  },
  {
    key: 'cer',
    label: 'CER',
    group: 'Risco & Capital',
    minWidth: 'min-w-[112px]',
    renderRow: (row, currency) => formatCurrency(row.cer, currency),
    renderBlockSubtotal: (block, currency) => (
      <>
        <span className="mr-1 text-[10px] font-normal opacity-75">Méd.</span>
        {formatCurrency(block.avgCer, currency)}
      </>
    ),
    renderTotal: (totals, _a, currency) => (
      <>
        <span className="mr-1 text-[10px] font-normal text-muted-foreground">
          Méd.
        </span>
        {formatCurrency(totals.averageCer, currency)}
      </>
    ),
  },
  {
    key: 'mob',
    label: 'MOB',
    group: 'DRE & EVA',
    minWidth: 'min-w-[108px]',
    renderRow: (row, currency) => formatCurrency(row.mob, currency),
    renderBlockSubtotal: (block, currency) => formatCurrency(block.mob, currency),
    renderTotal: (totals, _a, currency) => formatCurrency(totals.mob, currency),
  },
  {
    key: 'pdd',
    label: 'PDD',
    group: 'DRE & EVA',
    minWidth: 'min-w-[104px]',
    renderRow: (row, currency) => formatCurrency(row.pdd, currency),
    rowClassName: () => 'text-muted-foreground',
    renderBlockSubtotal: (block, currency) => formatCurrency(block.pdd, currency),
    renderTotal: (totals, _a, currency) => formatCurrency(totals.pdd, currency),
  },
  {
    key: 'mol',
    label: 'MOL',
    group: 'DRE & EVA',
    minWidth: 'min-w-[108px]',
    renderRow: (row, currency) => formatCurrency(row.mol, currency),
    renderBlockSubtotal: (block, currency) => formatCurrency(block.mol, currency),
    renderTotal: (totals, _a, currency) => formatCurrency(totals.mol, currency),
  },
  {
    key: 'expenses',
    label: 'Gastos',
    group: 'DRE & EVA',
    minWidth: 'min-w-[104px]',
    renderRow: (row, currency) => formatCurrency(row.expenses, currency),
    rowClassName: () => 'text-muted-foreground',
    renderBlockSubtotal: (block, currency) =>
      formatCurrency(block.expenses, currency),
    renderTotal: (totals, _a, currency) =>
      formatCurrency(totals.expenses, currency),
  },
  {
    key: 'bai',
    label: 'BAI',
    group: 'DRE & EVA',
    minWidth: 'min-w-[108px]',
    renderRow: (row, currency) => formatCurrency(row.bai, currency),
    renderBlockSubtotal: (block, currency) => formatCurrency(block.bai, currency),
    renderTotal: (totals, _a, currency) => formatCurrency(totals.bai, currency),
  },
  {
    key: 'remK',
    label: 'RemK',
    group: 'DRE & EVA',
    minWidth: 'min-w-[104px]',
    renderRow: (row, currency) => formatCurrency(row.remK, currency),
    rowClassName: () => 'text-muted-foreground',
    renderBlockSubtotal: (block, currency) => formatCurrency(block.remK, currency),
    renderTotal: (totals, _a, currency) => formatCurrency(totals.remK, currency),
  },
  {
    key: 'taxes',
    label: 'Impostos',
    group: 'DRE & EVA',
    minWidth: 'min-w-[104px]',
    renderRow: (row, currency) => formatCurrency(row.taxes, currency),
    rowClassName: () => 'text-muted-foreground',
    renderBlockSubtotal: (block, currency) => formatCurrency(block.taxes, currency),
    renderTotal: (totals, _a, currency) => formatCurrency(totals.taxes, currency),
  },
  {
    key: 'bdi',
    label: 'BDI',
    group: 'DRE & EVA',
    minWidth: 'min-w-[108px]',
    renderRow: (row, currency) => formatCurrency(row.bdi, currency),
    rowClassName: () => 'font-medium',
    renderBlockSubtotal: (block, currency) => formatCurrency(block.bdi, currency),
    renderTotal: (totals, _a, currency) => formatCurrency(totals.bdi, currency),
  },
  {
    key: 'economicProfit',
    label: 'EVA',
    group: 'DRE & EVA',
    minWidth: 'min-w-[116px]',
    renderRow: (row, currency) => formatCurrency(row.economicProfit, currency),
    rowClassName: (row) =>
      cn(
        'px-3 font-medium',
        row.economicProfit >= 0
          ? 'text-emerald-700 dark:text-emerald-400'
          : 'text-rose-700 dark:text-rose-400'
      ),
    renderBlockSubtotal: (block, currency) =>
      formatCurrency(block.economicProfit, currency),
    blockClassName: (block) =>
      cn(
        'px-3',
        block.economicProfit >= 0
          ? 'text-emerald-700 dark:text-emerald-400'
          : 'text-rose-700 dark:text-rose-400'
      ),
    renderTotal: (totals, _a, currency) =>
      formatCurrency(totals.economicProfit, currency),
    totalClassName: (totals) =>
      cn(
        'px-3',
        totals.economicProfit >= 0
          ? 'text-emerald-700 dark:text-emerald-400'
          : 'text-rose-700 dark:text-rose-400'
      ),
  },
];

const ALL_COLUMN_KEYS: MonthlyColumnKey[] = COLUMNS.map((c) => c.key);

const PRESET_SCHEDULE_RISK: readonly MonthlyColumnKey[] = [
  'year',
  'beginningBalance',
  'amortization',
  'interest',
  'fee',
  'endingBalance',
  'ead',
  'lgdMitigated',
  'rwaTotal',
  'regCapital',
];

const PRESET_DRE_RENTABILITY: readonly MonthlyColumnKey[] = [
  'year',
  'mob',
  'pdd',
  'mol',
  'expenses',
  'bai',
  'remK',
  'taxes',
  'bdi',
  'economicProfit',
];

const COLUMN_GROUPS: readonly ColumnGroup[] = [
  'Cronograma',
  'Risco & Capital',
  'DRE & EVA',
];

interface MonthlyFlowTableProps {
  result: OperationResult;
  onExportCsv: () => void;
}

export function MonthlyFlowTable({
  result,
  onExportCsv,
}: MonthlyFlowTableProps) {
  const { monthly, annual, totals, resolvedParams } = result;
  const currency = resolvedParams.currency || 'BRL';

  const yearBlocks = React.useMemo(
    () => groupMonthlyByYear(monthly),
    [monthly]
  );

  const [visibleKeys, setVisibleKeys] = React.useState<Set<MonthlyColumnKey>>(
    () => new Set(ALL_COLUMN_KEYS)
  );
  const [isFullscreen, setIsFullscreen] = React.useState(false);

  const visibleColumns = React.useMemo(
    () => COLUMNS.filter((col) => visibleKeys.has(col.key)),
    [visibleKeys]
  );

  const toggleColumn = React.useCallback((key: MonthlyColumnKey) => {
    setVisibleKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) {
        if (next.size <= 1) return prev;
        next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });
  }, []);

  const applyPreset = React.useCallback((keys: readonly MonthlyColumnKey[]) => {
    setVisibleKeys(new Set(keys));
  }, []);

  const renderControls = (insideFullscreen: boolean) => (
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

      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="whitespace-nowrap border-border bg-card font-numeric text-xs text-foreground tabular-nums hover:bg-muted"
            />
          }
        >
          <Columns3 className="size-3.5" />
          Colunas ({visibleColumns.length}/{COLUMNS.length})
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="end"
          className="max-h-96 w-64 overflow-y-auto"
        >
          <DropdownMenuGroup>
            <DropdownMenuLabel>Visões Rápidas</DropdownMenuLabel>
            <DropdownMenuItem onClick={() => applyPreset(ALL_COLUMN_KEYS)}>
              Todas as colunas ({COLUMNS.length})
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => applyPreset(PRESET_SCHEDULE_RISK)}>
              Cronograma &amp; Risco
            </DropdownMenuItem>
            <DropdownMenuItem
              onClick={() => applyPreset(PRESET_DRE_RENTABILITY)}
            >
              DRE &amp; Rentabilidade (EVA)
            </DropdownMenuItem>
          </DropdownMenuGroup>

          {COLUMN_GROUPS.map((groupName) => (
            <React.Fragment key={groupName}>
              <DropdownMenuSeparator />
              <DropdownMenuGroup>
                <DropdownMenuLabel>{groupName}</DropdownMenuLabel>
                {COLUMNS.filter((c) => c.group === groupName).map((col) => (
                  <DropdownMenuCheckboxItem
                    key={col.key}
                    checked={visibleKeys.has(col.key)}
                    onCheckedChange={() => toggleColumn(col.key)}
                  >
                    {col.label}
                  </DropdownMenuCheckboxItem>
                ))}
              </DropdownMenuGroup>
            </React.Fragment>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>

      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={onExportCsv}
        className="whitespace-nowrap border-border bg-card text-foreground hover:bg-muted"
      >
        <Download className="size-3.5" />
        Exportar .csv
      </Button>

      {!insideFullscreen && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => setIsFullscreen(true)}
          className="whitespace-nowrap border-border bg-card text-foreground hover:bg-muted"
        >
          <Maximize2 className="size-3.5" />
          Tela Cheia
        </Button>
      )}
    </div>
  );

  const renderTableGrid = (heightClass: string) => (
    <ScrollArea className={cn(heightClass, 'w-full border-t border-border')}>
      <div className="[&_[data-slot=table-container]]:overflow-visible">
        <Table className="text-xs">
          <TableHeader className="sticky top-0 z-20 bg-card shadow-[0_1px_0_0_var(--border)]">
            <TableRow className="bg-muted/60 hover:bg-muted/60">
              <TableHead className="sticky left-0 z-30 min-w-[56px] border-r border-border/60 bg-card bg-linear-to-r from-muted/60 to-muted/60 px-3 text-right font-numeric text-foreground tabular-nums">
                Mês
              </TableHead>
              {visibleColumns.map((col) => (
                <TableHead
                  key={col.key}
                  className={cn(col.minWidth, 'text-right')}
                >
                  {col.label}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>

          <TableBody>
            {yearBlocks.map((block, blockIdx) => {
              const style = YEAR_BLOCK_PALETTE[block.yearIndex % 4];
              return (
                <React.Fragment key={block.year}>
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
                    {visibleColumns.map((col) => (
                      <TableCell
                        key={col.key}
                        className={cn(
                          'text-right font-numeric tabular-nums',
                          col.blockClassName?.(block)
                        )}
                      >
                        {col.renderBlockSubtotal(block, currency)}
                      </TableCell>
                    ))}
                  </TableRow>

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
                      {visibleColumns.map((col) => (
                        <TableCell
                          key={col.key}
                          className={cn(
                            'text-right font-numeric tabular-nums',
                            col.rowClassName?.(row)
                          )}
                        >
                          {col.renderRow(row, currency)}
                        </TableCell>
                      ))}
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
              {visibleColumns.map((col) => (
                <TableCell
                  key={col.key}
                  className={cn(
                    'text-right font-numeric tabular-nums',
                    col.totalClassName?.(totals)
                  )}
                >
                  {col.renderTotal(totals, annual.length, currency)}
                </TableCell>
              ))}
            </TableRow>
          </TableFooter>
        </Table>
      </div>
      <ScrollBar orientation="horizontal" />
    </ScrollArea>
  );

  return (
    <>
      <Card className="border border-border bg-card shadow-none ring-0">
        <CardHeader className="pb-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="space-y-0.5">
              <CardTitle className="text-sm font-semibold text-foreground">
                Fluxo Mensal Completo (1 a {monthly.length})
              </CardTitle>
              <CardDescription className="text-xs">
                Cronograma financeiro, mitigação de risco, RWA, DRE IFRS 9 e
                Lucro Econômico mês a mês, agrupado em blocos anuais de 12
                meses.
              </CardDescription>
            </div>
            {renderControls(false)}
          </div>
        </CardHeader>
        <CardContent className="px-0 pb-0">
          {renderTableGrid('h-[540px]')}
        </CardContent>
      </Card>

      <Dialog open={isFullscreen} onOpenChange={setIsFullscreen}>
        <DialogContent className="flex h-[92vh] w-[96vw] max-w-[96vw] flex-col gap-3 p-4 sm:max-w-[96vw]">
          <DialogHeader className="pr-8">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-0.5">
                <DialogTitle className="text-base font-semibold text-foreground">
                  Fluxo Mensal em Tela Cheia (1 a {monthly.length})
                </DialogTitle>
                <DialogDescription className="text-xs">
                  {resolvedParams.segment} · {formatProductLabel(resolvedParams.product)} ·{' '}
                  {visibleColumns.length} de {COLUMNS.length} colunas visíveis ({currency}).
                </DialogDescription>
              </div>
              {renderControls(true)}
            </div>
          </DialogHeader>
          <div className="min-h-0 flex-1 overflow-hidden rounded-lg border border-border">
            {renderTableGrid('h-full')}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
