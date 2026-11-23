'use client';

import * as React from 'react';
import { ShieldCheck } from 'lucide-react';

import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';

import { MonthlyEvolutionChart } from './charts-view';
import { DreAnnualTable } from './dre-annual-table';
import {
  formatCurrency,
  formatPercent,
  type OperationResult,
} from './types';

interface CapitalViewProps {
  result: OperationResult;
}

const APPROACH_BADGE_STYLES: Record<
  OperationResult['resolvedParams']['approach'],
  string
> = {
  IRB: 'border-sky-200 bg-sky-50 text-sky-800 dark:border-sky-500/30 dark:bg-sky-500/12 dark:text-sky-400',
  STD: 'border-violet-200 bg-violet-50 text-violet-800 dark:border-violet-500/30 dark:bg-violet-500/12 dark:text-violet-400',
  LEASING:
    'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/12 dark:text-amber-400',
};

export function CapitalView({ result }: CapitalViewProps) {
  const { totals, resolvedParams, monthly } = result;
  const currency = resolvedParams.currency || 'BRL';

  const summary = React.useMemo(() => {
    const count = monthly.length || 1;
    let sumEad = 0;
    let sumEadCredit = 0;
    let sumEadDerivative = 0;
    let sumEadLeasing = 0;
    let sumLgdMitigated = 0;
    let sumFinancialCollateral = 0;
    let sumPersonalCoverage = 0;
    let sumEffectivePd = 0;

    for (const row of monthly) {
      sumEad += row.ead;
      sumEadCredit += row.eadCredit;
      sumEadDerivative += row.eadDerivative;
      sumEadLeasing += row.eadLeasing;
      sumLgdMitigated += row.lgdMitigated;
      sumFinancialCollateral += row.financialCollateralEffective;
      sumPersonalCoverage += row.personalGuaranteeCoveredRatio;
      sumEffectivePd += row.effectivePd;
    }

    return {
      avgEad: sumEad / count,
      avgEadCredit: sumEadCredit / count,
      avgEadDerivative: sumEadDerivative / count,
      avgEadLeasing: sumEadLeasing / count,
      avgLgdMitigated: sumLgdMitigated / count,
      avgFinancialCollateral: sumFinancialCollateral / count,
      avgPersonalCoverage: sumPersonalCoverage / count,
      avgEffectivePd: sumEffectivePd / count,
    };
  }, [monthly]);

  const rwaCreditShare =
    totals.averageRwa > 0 ? totals.averageRwaCredit / totals.averageRwa : 0;
  const rwaOperationalShare =
    totals.averageRwa > 0 ? totals.averageRwaOperational / totals.averageRwa : 0;
  const creditBarPct = Math.min(100, Math.max(0, rwaCreditShare * 100));
  const operationalBarPct = Math.max(0, 100 - creditBarPct);

  const lgdGainRatio = Math.max(
    0,
    resolvedParams.lgdIrbBase - summary.avgLgdMitigated
  );
  const hasLgdGain = lgdGainRatio > 1e-5;
  const hasPdChange =
    Math.abs(summary.avgEffectivePd - resolvedParams.pdRwa) > 1e-6;

  return (
    <div className="flex flex-col gap-4">
      {/* 1º Bloco: Tabela Retorno sobre Capital - Operação */}
      <DreAnnualTable
        result={result}
        sections={['capital']}
        title="Retorno sobre Capital - Operação (Anual)"
        description="RWA Médio (Crédito vs. Operacional), Capital Regulatório, RoRWA, EVA e ROAE em formato executivo."
      />

      {/* 2º Bloco: Gráfico de Evolução Mensal */}
      <MonthlyEvolutionChart result={result} />

      {/* 3º Bloco (por último): Composição de RWA, EAD & Mitigação de Garantias */}
      <Card className="border border-border bg-card shadow-none ring-0">
        <CardHeader className="pb-2">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="space-y-0.5">
              <div className="flex items-center gap-1.5">
                <ShieldCheck className="size-4 text-muted-foreground" />
                <CardTitle className="text-sm font-semibold text-foreground">
                  Composição de RWA, EAD &amp; Mitigação de Garantias
                </CardTitle>
              </div>
              <CardDescription className="text-xs">
                Médias mensais no horizonte de {monthly.length}{' '}
                {monthly.length === 1 ? 'mês' : 'meses'} ({currency}).
              </CardDescription>
            </div>
            <div className="flex items-center gap-1.5">
              <Badge
                variant="outline"
                className={cn(
                  'font-mono text-[10px] font-semibold tracking-wider',
                  APPROACH_BADGE_STYLES[resolvedParams.approach]
                )}
              >
                {resolvedParams.approach}
              </Badge>
              {resolvedParams.smeFactor < 1 && (
                <Badge
                  variant="outline"
                  className="border-emerald-200 bg-emerald-50 font-numeric text-[10px] text-emerald-800 tabular-nums dark:border-emerald-500/30 dark:bg-emerald-500/12 dark:text-emerald-300"
                >
                  Pymes {formatPercent(resolvedParams.smeFactor, 2)}
                </Badge>
              )}
            </div>
          </div>
        </CardHeader>

        <CardContent className="grid grid-cols-1 gap-4 text-xs lg:grid-cols-3">
          {/* Sub-coluna 1: RWA & Capital */}
          <div className="flex flex-col justify-between gap-2.5 rounded-lg border border-border/80 bg-muted/20 p-3">
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="whitespace-nowrap font-semibold text-foreground">
                  RWA Médio Total
                </span>
                <span className="whitespace-nowrap font-numeric font-bold text-foreground tabular-nums">
                  {formatCurrency(totals.averageRwa, currency)}
                </span>
              </div>

              <div className="flex h-2 w-full overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full bg-[var(--chart-2)] transition-all"
                  style={{ width: `${creditBarPct}%` }}
                  title={`RWA Crédito: ${formatPercent(rwaCreditShare, 1)}`}
                />
                <div
                  className="h-full bg-[var(--chart-3)] transition-all"
                  style={{ width: `${operationalBarPct}%` }}
                  title={`RWA Operacional: ${formatPercent(rwaOperationalShare, 1)}`}
                />
              </div>

              <div className="flex items-center justify-between gap-2 font-numeric text-[11px] tabular-nums">
                <span className="flex items-center gap-1.5 whitespace-nowrap text-muted-foreground">
                  <span
                    aria-hidden="true"
                    className="size-2 shrink-0 rounded-xs bg-[var(--chart-2)]"
                  />
                  RWA Crédito ({formatPercent(rwaCreditShare, 1)})
                </span>
                <span className="whitespace-nowrap font-medium text-foreground">
                  {formatCurrency(totals.averageRwaCredit, currency)}
                </span>
              </div>

              <div className="flex items-center justify-between gap-2 font-numeric text-[11px] tabular-nums">
                <span className="flex items-center gap-1.5 whitespace-nowrap text-muted-foreground">
                  <span
                    aria-hidden="true"
                    className="size-2 shrink-0 rounded-xs bg-[var(--chart-3)]"
                  />
                  RWA Operacional ({formatPercent(rwaOperationalShare, 1)})
                </span>
                <span className="whitespace-nowrap font-medium text-foreground">
                  {formatCurrency(totals.averageRwaOperational, currency)}
                </span>
              </div>
            </div>

            <div className="divide-y divide-border/60 border-t border-border/60 pt-1">
              <div className="flex items-center justify-between gap-3 py-1.5">
                <span className="whitespace-nowrap text-muted-foreground">
                  Cap. Reg. (15%)
                </span>
                <span className="whitespace-nowrap font-numeric font-semibold text-foreground tabular-nums">
                  {formatCurrency(totals.averageRegCapital, currency)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-3 pt-1.5">
                <span className="whitespace-nowrap text-muted-foreground">
                  CER Médio (8%)
                </span>
                <span className="whitespace-nowrap font-numeric font-semibold text-foreground tabular-nums">
                  {formatCurrency(totals.averageCer, currency)}
                </span>
              </div>
            </div>
          </div>

          {/* Sub-coluna 2: EAD & Exposição */}
          <div className="divide-y divide-border/60 rounded-lg border border-border/80 bg-muted/10 px-3 py-1.5">
            <div className="flex items-center justify-between gap-3 py-2">
              <span className="whitespace-nowrap font-semibold text-foreground">
                EAD Médio Total
              </span>
              <span className="whitespace-nowrap font-numeric font-bold text-foreground tabular-nums">
                {formatCurrency(summary.avgEad, currency)}
              </span>
            </div>

            <div className="flex items-center justify-between gap-3 py-2">
              <span className="whitespace-nowrap text-muted-foreground">
                EAD Crédito
              </span>
              <span className="whitespace-nowrap font-numeric font-medium text-foreground tabular-nums">
                {formatCurrency(summary.avgEadCredit, currency)}
              </span>
            </div>

            {summary.avgEadDerivative > 0.005 && (
              <div className="flex items-center justify-between gap-3 py-2">
                <span className="whitespace-nowrap text-muted-foreground">
                  EAD SA-CCR Derivativos
                </span>
                <span className="whitespace-nowrap font-numeric font-medium text-foreground tabular-nums">
                  {formatCurrency(summary.avgEadDerivative, currency)}
                </span>
              </div>
            )}

            {summary.avgEadLeasing > 0.005 && (
              <div className="flex items-center justify-between gap-3 py-2">
                <span className="whitespace-nowrap text-muted-foreground">
                  EAD Leasing
                </span>
                <span className="whitespace-nowrap font-numeric font-medium text-foreground tabular-nums">
                  {formatCurrency(summary.avgEadLeasing, currency)}
                </span>
              </div>
            )}

            <div className="flex items-center justify-between gap-3 py-2">
              <span className="whitespace-nowrap text-muted-foreground">
                Saldo Devedor Médio
              </span>
              <span className="whitespace-nowrap font-numeric font-medium text-foreground tabular-nums">
                {formatCurrency(totals.averageBalance, currency)}
              </span>
            </div>

            <div className="flex items-center justify-between gap-3 py-2">
              <span className="whitespace-nowrap text-muted-foreground">
                CCF Produto
              </span>
              <span className="whitespace-nowrap font-numeric font-medium text-foreground tabular-nums">
                {formatPercent(resolvedParams.ccf, 2)}
              </span>
            </div>
          </div>

          {/* Sub-coluna 3: Mitigação de Garantias */}
          <div className="divide-y divide-border/60 rounded-lg border border-border/80 bg-muted/10 px-3 py-1.5">
            <div className="flex items-center justify-between gap-3 py-2">
              <span className="whitespace-nowrap text-muted-foreground">
                LGD Base → Mitigada
              </span>
              <div className="flex items-center gap-1.5 whitespace-nowrap font-numeric font-semibold text-foreground tabular-nums">
                <span>
                  {formatPercent(resolvedParams.lgdIrbBase, 2)} →{' '}
                  <span
                    className={cn(
                      hasLgdGain
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-foreground'
                    )}
                  >
                    {formatPercent(summary.avgLgdMitigated, 2)}
                  </span>
                </span>
                {hasLgdGain && (
                  <Badge
                    variant="outline"
                    className="h-4 border-emerald-200 bg-emerald-50 px-1.5 py-0 font-numeric text-[10px] text-emerald-800 tabular-nums dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300"
                  >
                    -{(lgdGainRatio * 100).toLocaleString('pt-BR', {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}{' '}
                    p.p.
                  </Badge>
                )}
              </div>
            </div>

            <div className="flex items-center justify-between gap-3 py-2">
              <span className="whitespace-nowrap text-muted-foreground">
                Colateral Financeiro Efetivo
              </span>
              <span className="whitespace-nowrap font-numeric font-medium text-foreground tabular-nums">
                {formatCurrency(summary.avgFinancialCollateral, currency)}
              </span>
            </div>

            <div className="flex items-center justify-between gap-3 py-2">
              <span className="whitespace-nowrap text-muted-foreground">
                Cobertura Aval / Fiança
              </span>
              <span className="whitespace-nowrap font-numeric font-medium text-foreground tabular-nums">
                {formatPercent(summary.avgPersonalCoverage, 2)}
              </span>
            </div>

            <div className="flex items-center justify-between gap-3 py-2">
              <span className="whitespace-nowrap text-muted-foreground">
                PD Efetiva Média
              </span>
              <span className="whitespace-nowrap font-numeric font-semibold text-foreground tabular-nums">
                {formatPercent(summary.avgEffectivePd, 2)}
                {hasPdChange && (
                  <span className="ml-1.5 text-[11px] font-normal text-muted-foreground">
                    (Base {formatPercent(resolvedParams.pdRwa, 2)})
                  </span>
                )}
              </span>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
