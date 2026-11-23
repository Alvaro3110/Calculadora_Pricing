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
  Wallet,
} from 'lucide-react';

import { calculateOperation } from '@/engine/calculator';
import { cn } from '@/lib/utils';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

import { CapitalView } from './capital-view';
import { downloadMonthlyFlowCsv } from './csv-export';
import { DecisionSummaryStrip } from './decision-summary-strip';
import { MonthlyFlowTable } from './monthly-flow-table';
import { PnlView } from './pnl-view';
import { RevenueReturnView } from './revenue-view';
import {
  formatCompactCurrency,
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

  const guaranteesSummary = React.useMemo(() => {
    const finSlots = (result.input.financialGuarantees ?? []).filter(
      (g) => g.value > 0
    );
    const finTotal = finSlots.reduce((acc, g) => acc + g.value, 0);
    const hasPersonal =
      result.input.personalGuarantee !== undefined &&
      result.input.personalGuarantee.guaranteedValue > 0;
    const totalCount = finSlots.length + (hasPersonal ? 1 : 0);

    if (totalCount === 0) return 'Nenhuma';
    if (finSlots.length > 0 && hasPersonal) {
      return `${totalCount} ativas (${finSlots.length} Fin. + Aval)`;
    }
    if (finSlots.length > 0) {
      return `${finSlots.length} ${finSlots.length === 1 ? 'ativa' : 'ativas'} · ${formatCompactCurrency(finTotal)}`;
    }
    return `1 ativa (Aval · ${formatCompactCurrency(result.input.personalGuarantee!.guaranteedValue)})`;
  }, [result.input.financialGuarantees, result.input.personalGuarantee]);

  const graceMonths = result.input.graceMonths ?? 0;
  const graceSuffix = graceMonths > 0 ? ` · Car. ${graceMonths}m` : '';

  return (
    <div className="flex min-w-0 flex-col gap-4">
      {/* 1. Header da Operação + Ações + Faixa Completa de Contexto */}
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

          {/* Contexto Comercial da Operação + Parâmetros Regulatórios */}
          <div className="grid grid-cols-2 gap-x-5 gap-y-2.5 text-xs sm:grid-cols-5 lg:grid-cols-10">
            <div className="flex min-w-0 flex-col whitespace-nowrap">
              <span className="whitespace-nowrap text-[10px] font-medium tracking-wide text-muted-foreground uppercase">
                Principal
              </span>
              <span className="whitespace-nowrap font-numeric font-semibold text-foreground tabular-nums">
                {formatCurrency(result.input.principal, currency)}
              </span>
            </div>
            <div className="flex min-w-0 flex-col whitespace-nowrap">
              <span className="whitespace-nowrap text-[10px] font-medium tracking-wide text-muted-foreground uppercase">
                Spread
              </span>
              <span className="whitespace-nowrap font-numeric font-semibold text-foreground tabular-nums">
                {formatPercent(result.input.spreadAnnual, 2)} a.a.
              </span>
            </div>
            <div className="flex min-w-0 flex-col whitespace-nowrap">
              <span className="whitespace-nowrap text-[10px] font-medium tracking-wide text-muted-foreground uppercase">
                Garantias
              </span>
              <span className="truncate whitespace-nowrap font-numeric font-semibold text-foreground tabular-nums">
                {guaranteesSummary}
              </span>
            </div>
            <div className="flex min-w-0 flex-col whitespace-nowrap">
              <span className="whitespace-nowrap text-[10px] font-medium tracking-wide text-muted-foreground uppercase">
                Rec. Livre (Fees)
              </span>
              <span className="whitespace-nowrap font-numeric font-semibold text-foreground tabular-nums">
                {totals.totalFees > 0
                  ? formatCurrency(totals.totalFees, currency)
                  : 'Sem fees'}
              </span>
            </div>
            <div className="flex min-w-0 flex-col whitespace-nowrap">
              <span className="whitespace-nowrap text-[10px] font-medium tracking-wide text-muted-foreground uppercase">
                PD RWA
              </span>
              <span className="whitespace-nowrap font-numeric font-semibold text-foreground tabular-nums">
                {formatPercent(resolvedParams.pdRwa, 2)}
              </span>
            </div>
            <div className="flex min-w-0 flex-col whitespace-nowrap">
              <span className="whitespace-nowrap text-[10px] font-medium tracking-wide text-muted-foreground uppercase">
                LGD Base
              </span>
              <span className="whitespace-nowrap font-numeric font-semibold text-foreground tabular-nums">
                {formatPercent(resolvedParams.lgdIrbBase, 2)}
              </span>
            </div>
            <div className="flex min-w-0 flex-col whitespace-nowrap">
              <span className="whitespace-nowrap text-[10px] font-medium tracking-wide text-muted-foreground uppercase">
                COI
              </span>
              <span className="whitespace-nowrap font-numeric font-semibold text-foreground tabular-nums">
                {formatPercent(resolvedParams.coi, 2)}
              </span>
            </div>
            <div className="flex min-w-0 flex-col whitespace-nowrap">
              <span className="whitespace-nowrap text-[10px] font-medium tracking-wide text-muted-foreground uppercase">
                Impostos
              </span>
              <span className="whitespace-nowrap font-numeric font-semibold text-foreground tabular-nums">
                {formatPercent(resolvedParams.taxRate, 2)}
              </span>
            </div>
            <div className="flex min-w-0 flex-col whitespace-nowrap">
              <span className="whitespace-nowrap text-[10px] font-medium tracking-wide text-muted-foreground uppercase">
                CoE
              </span>
              <span className="whitespace-nowrap font-numeric font-semibold text-foreground tabular-nums">
                {formatPercent(resolvedParams.coeAnnual, 2)}
              </span>
            </div>
            <div className="flex min-w-0 flex-col whitespace-nowrap">
              <span className="whitespace-nowrap text-[10px] font-medium tracking-wide text-muted-foreground uppercase">
                Prazo / Amort.
              </span>
              <span className="whitespace-nowrap font-numeric font-semibold text-foreground tabular-nums">
                {monthly.length}m · {result.input.amortization}
                {graceSuffix}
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

      {/* 4. Controle Segmentado Único: Retorno sobre Capital | Retorno Receita | P&L (DRE) | Fluxo Mensal */}
      <Tabs defaultValue="capital" className="w-full gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <TabsList className="h-auto flex-wrap rounded-xl border border-border bg-card p-1 shadow-none group-data-horizontal/tabs:min-h-10">
            <TabsTrigger
              value="capital"
              className="rounded-lg px-3.5 py-1.5 text-xs font-medium text-muted-foreground transition-all hover:text-foreground data-active:bg-[#CC092F] data-active:!text-white data-active:hover:!text-white data-active:shadow-xs sm:text-sm dark:data-active:border-transparent dark:data-active:bg-[#CC092F] dark:data-active:!text-white"
            >
              <Activity className="size-3.5" />
              Retorno sobre Capital
            </TabsTrigger>
            <TabsTrigger
              value="revenue"
              className="rounded-lg px-3.5 py-1.5 text-xs font-medium text-muted-foreground transition-all hover:text-foreground data-active:bg-[#CC092F] data-active:!text-white data-active:hover:!text-white data-active:shadow-xs sm:text-sm dark:data-active:border-transparent dark:data-active:bg-[#CC092F] dark:data-active:!text-white"
            >
              <Wallet className="size-3.5" />
              Retorno Receita
            </TabsTrigger>
            <TabsTrigger
              value="pnl"
              className="rounded-lg px-3.5 py-1.5 text-xs font-medium text-muted-foreground transition-all hover:text-foreground data-active:bg-[#CC092F] data-active:!text-white data-active:hover:!text-white data-active:shadow-xs sm:text-sm dark:data-active:border-transparent dark:data-active:bg-[#CC092F] dark:data-active:!text-white"
            >
              <BarChart3 className="size-3.5" />
              P&amp;L (DRE)
            </TabsTrigger>
            <TabsTrigger
              value="monthly"
              className="rounded-lg px-3.5 py-1.5 font-numeric text-xs font-medium text-muted-foreground tabular-nums transition-all hover:text-foreground data-active:bg-[#CC092F] data-active:!text-white data-active:hover:!text-white data-active:shadow-xs sm:text-sm dark:data-active:border-transparent dark:data-active:bg-[#CC092F] dark:data-active:!text-white"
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

        <TabsContent value="revenue" className="mt-0">
          <RevenueReturnView result={result} />
        </TabsContent>

        <TabsContent value="pnl" className="mt-0">
          <PnlView result={result} />
        </TabsContent>

        <TabsContent value="monthly" className="mt-0">
          <MonthlyFlowTable result={result} onExportCsv={handleExportCsv} />
        </TabsContent>
      </Tabs>
    </div>
  );
}
