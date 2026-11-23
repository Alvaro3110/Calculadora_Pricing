'use client';

import * as React from 'react';
import { cn } from 'cn';
import {
  ArrowDownRight,
  ArrowRightLeft,
  ArrowUpRight,
  Building2,
  CheckCircle2,
  GitCompareArrows,
  Minus,
  RotateCcw,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ReferenceLine,
  XAxis,
  YAxis,
} from 'recharts';

import oracleData from '@/data/oracle-tables.json';
import {
  calculateOperation,
  type OperationInput,
} from '@/engine/calculator';
import {
  calculatePortfolioReturns,
  type PortfolioOperationSummaryInput,
} from '@/engine/pnl-and-returns';
import type { AmortizationSystem } from '@/engine/schedule';
import type { SegmentName } from '@/engine/types';
import { UI_VISIBILITY, formatProductLabel } from '@/lib/ui-visibility';
import {
  AMORTIZATION_OPTIONS,
  VISIBLE_CREDIT_PRODUCTS,
  RATING_OPTIONS,
  VISIBLE_SEGMENT_OPTIONS,
  formatCompactCurrency,
  formatCurrency,
  formatPercent,
  getRorwaSemaphore,
  type SemaphoreStatus,
} from '@/components/simulator/types';
import { consumeStagedRelationshipOperation } from '@/components/simulator/operation-bridge';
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
import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from '@/components/ui/chart';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

// ─────────────────────────────────────────────────────────────────────────────
// Tipos e Presets Institucionais de Clientes
// ─────────────────────────────────────────────────────────────────────────────

interface ClientPortfolioState {
  presetId: string;
  clientName: string;
  segmentLabel: SegmentName;
  averageRwa12m: number;
  bdi12m: number;
  averageCer12m: number;
  averageSpreadPct: number;
}

interface NewOperationFormState {
  segment: SegmentName;
  rating: number;
  product: string;
  principal: number;
  termMonths: number;
  spreadAnnualPct: number;
  amortization: AmortizationSystem;
  isLargeCorporate: boolean;
}

interface ClientPreset {
  id: string;
  label: string;
  badge: string;
  portfolio: ClientPortfolioState;
  suggestedNewOp: NewOperationFormState;
}

const CAPITAL_REG_PCT = oracleData.constants.capital_reg_pct; // 0.15
const COE_ANNUAL = oracleData.constants.coe_annual; // 0.147
const COE_MONTHLY = oracleData.constants.coe_monthly;

const FORM_AMORTIZATION_OPTIONS: AmortizationSystem[] =
  AMORTIZATION_OPTIONS.filter((opt) => opt !== 'Irregular');

const CLIENT_PRESETS: ClientPreset[] = [
  {
    id: 'alpha-corporate',
    label: 'Grupo Industrial Alpha — Corporate',
    badge: 'Corporate',
    portfolio: {
      presetId: 'alpha-corporate',
      clientName: 'Grupo Industrial Alpha',
      segmentLabel: 'Corporate',
      averageRwa12m: 18_000_000,
      bdi12m: 342_000, // RoRWA 1,90%
      averageCer12m: 1_440_000,
      averageSpreadPct: 2.15,
    },
    suggestedNewOp: {
      segment: 'Corporate',
      rating: 6.0,
      product: 'Capital de Giro / Resolução 63 / FGI',
      principal: 8_000_000,
      termMonths: 24,
      spreadAnnualPct: 3.4,
      amortization: 'Trimestral',
      isLargeCorporate: false,
    },
  },
  {
    id: 'beta-scib',
    label: 'Exportadora Beta — SCIB',
    badge: 'SCIB',
    portfolio: {
      presetId: 'beta-scib',
      clientName: 'Exportadora Beta S.A.',
      segmentLabel: 'SCIB',
      averageRwa12m: 42_000_000,
      bdi12m: 1_134_000, // RoRWA 2,70%
      averageCer12m: 3_360_000,
      averageSpreadPct: 1.85,
    },
    suggestedNewOp: {
      segment: 'SCIB',
      rating: 6.0,
      product: 'Comex',
      principal: 15_000_000,
      termMonths: 12,
      spreadAnnualPct: 1.6,
      amortization: 'Bullet',
      isLargeCorporate: true,
    },
  },
  {
    id: 'gamma-universidades',
    label: 'Rede Educacional Gamma — Universidades',
    badge: 'Universidades',
    portfolio: {
      presetId: 'gamma-universidades',
      clientName: 'Rede Educacional Gamma',
      segmentLabel: 'Universidades',
      averageRwa12m: 12_500_000,
      bdi12m: 162_500, // RoRWA 1,30%
      averageCer12m: 1_000_000,
      averageSpreadPct: 2.6,
    },
    suggestedNewOp: {
      segment: 'Universidades',
      rating: 6.5,
      product: 'Capital de Giro / Resolução 63 / FGI',
      principal: 5_000_000,
      termMonths: 36,
      spreadAnnualPct: 4.2,
      amortization: 'Mensal',
      isLargeCorporate: false,
    },
  },
];

const SEMAPHORE_STYLES: Record<
  SemaphoreStatus,
  {
    badge: string;
    value: string;
    accentBorder: string;
  }
> = {
  positive: {
    badge:
      'border-emerald-500/30 bg-emerald-500/12 text-emerald-700 dark:text-emerald-400',
    value: 'text-emerald-700 dark:text-emerald-400',
    accentBorder: 'border-l-emerald-500',
  },
  warning: {
    badge:
      'border-amber-500/30 bg-amber-500/12 text-amber-700 dark:text-amber-400',
    value: 'text-amber-700 dark:text-amber-400',
    accentBorder: 'border-l-amber-500',
  },
  negative: {
    badge: 'border-rose-500/30 bg-rose-500/12 text-rose-700 dark:text-rose-400',
    value: 'text-rose-700 dark:text-rose-400',
    accentBorder: 'border-l-rose-500',
  },
};

const COMPARISON_CHART_CONFIG = {
  rorwaPct: {
    label: 'RoRWA (%)',
    color: 'var(--chart-1)',
  },
  roaePct: {
    label: 'ROAE (%)',
    color: 'var(--chart-2)',
  },
} satisfies ChartConfig;

function formatDeltaBps(deltaRatio: number): string {
  if (!Number.isFinite(deltaRatio)) return '—';
  const bps = Math.round(deltaRatio * 10_000);
  if (bps === 0) return '0 bps';
  const sign = bps > 0 ? '+' : '';
  return `${sign}${bps.toLocaleString('pt-BR')} bps`;
}

function formatSignedCurrency(value: number): string {
  if (!Number.isFinite(value)) return '—';
  const sign = value > 0 ? '+' : '';
  return `${sign}${formatCurrency(value)}`;
}

function getDeltaTone(value: number, invert = false): 'positive' | 'negative' | 'neutral' {
  if (Math.abs(value) < 1e-7) return 'neutral';
  const isGood = invert ? value < 0 : value > 0;
  return isGood ? 'positive' : 'negative';
}

function DeltaBadge({
  label,
  tone,
}: {
  label: string;
  tone: 'positive' | 'negative' | 'neutral';
}) {
  return (
    <Badge
      variant="outline"
      className={cn(
        'font-numeric text-[11px] font-medium tabular-nums',
        tone === 'positive' &&
          'border-emerald-500/30 bg-emerald-500/12 text-emerald-700 dark:text-emerald-400',
        tone === 'negative' &&
          'border-rose-500/30 bg-rose-500/12 text-rose-700 dark:text-rose-400',
        tone === 'neutral' && 'border-border bg-muted/50 text-muted-foreground'
      )}
    >
      {tone === 'positive' && <ArrowUpRight className="size-3" />}
      {tone === 'negative' && <ArrowDownRight className="size-3" />}
      {tone === 'neutral' && <Minus className="size-3" />}
      {label}
    </Badge>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Componente Principal: RelationshipWorkspace
// ─────────────────────────────────────────────────────────────────────────────

export function RelationshipWorkspace() {
  const [clientPortfolio, setClientPortfolio] =
    React.useState<ClientPortfolioState>(() => ({
      ...CLIENT_PRESETS[0].portfolio,
    }));
  const [newOpForm, setNewOpForm] = React.useState<NewOperationFormState>(
    () => ({
      ...CLIENT_PRESETS[0].suggestedNewOp,
    })
  );
  const [importedOpName, setImportedOpName] = React.useState<string | null>(
    null
  );

  React.useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      const staged = consumeStagedRelationshipOperation();
      if (!staged) return;
      setNewOpForm({
        segment: staged.segment,
        rating: staged.rating,
        product: staged.product,
        principal: staged.principal,
        termMonths: staged.termMonths,
        spreadAnnualPct: staged.spreadAnnualPct,
        amortization:
          staged.amortization === 'Irregular' ? 'Bullet' : staged.amortization,
        isLargeCorporate: staged.isLargeCorporate,
      });
      setImportedOpName(
        staged.operationName?.trim() || `${staged.segment} · ${formatProductLabel(staged.product)}`
      );
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // 1. Entrada normalizada da Carteira Atual (12 meses) para calculatePortfolioReturns
  const currentPortfolioInput = React.useMemo<PortfolioOperationSummaryInput>(() => {
    const safeRwa = Math.max(
      0,
      Number.isFinite(clientPortfolio.averageRwa12m)
        ? clientPortfolio.averageRwa12m
        : 0
    );
    const safeBdi = Number.isFinite(clientPortfolio.bdi12m)
      ? clientPortfolio.bdi12m
      : 0;
    const safeCer = Math.max(
      0,
      Number.isFinite(clientPortfolio.averageCer12m)
        ? clientPortfolio.averageCer12m
        : 0
    );
    const avgRegCapital = safeRwa * CAPITAL_REG_PCT;
    // Custo de capital 12m alinhado ao motor (12 * CapReg * CoE_mensal)
    const costOfCapital12m = avgRegCapital * COE_MONTHLY * 12;
    const eva12m = safeBdi - costOfCapital12m;

    return {
      bdi: safeBdi,
      monthsCount: 12,
      averageRwa: safeRwa,
      averageRegCapital: avgRegCapital,
      averageCer: safeCer,
      economicProfit: eva12m,
    };
  }, [clientPortfolio]);

  // 2. Cálculo ao vivo da Operação Nova Proposta via motor puro calculateOperation
  const newOpResult = React.useMemo(() => {
    const safePrincipal = Math.max(
      1_000,
      Number.isFinite(newOpForm.principal) ? newOpForm.principal : 1_000_000
    );
    const safeTerm = Math.min(
      180,
      Math.max(1, Math.round(newOpForm.termMonths || 12))
    );
    const safeSpread = Math.max(0, (newOpForm.spreadAnnualPct || 0) / 100);
    const isDeriv =
      newOpForm.product === 'Derivativo' ||
      newOpForm.product.includes('+ Derivativo');

    const input: OperationInput = {
      segment: newOpForm.segment,
      rating: newOpForm.rating,
      product: newOpForm.product,
      currency: 'BRL',
      principal: safePrincipal,
      totalLimit: safePrincipal,
      termMonths: safeTerm,
      graceMonths: 0,
      spreadAnnual: safeSpread,
      amortization: newOpForm.amortization,
      interestFrequency:
        newOpForm.amortization === 'Bullet' ? 'Bullet' : 'Mensal',
      upfrontFee: 0,
      monthlyFee: 0,
      isLargeCorporate: newOpForm.isLargeCorporate,
      applySmeFactor: false,
      derivative: isDeriv
        ? {
            assetClass: 'Juros',
            isPureDerivative: newOpForm.product === 'Derivativo',
            derivativeType: 'REC',
            notional: safePrincipal,
          }
        : undefined,
    };

    return calculateOperation(input);
  }, [newOpForm]);

  // 3. Consolidação Ponderada pelo RWA via calculatePortfolioReturns
  const beforeSummary = React.useMemo(
    () => calculatePortfolioReturns([currentPortfolioInput]),
    [currentPortfolioInput]
  );

  const newOpSummary = React.useMemo(
    () => calculatePortfolioReturns([newOpResult.returns]),
    [newOpResult]
  );

  const combinedSummary = React.useMemo(
    () => calculatePortfolioReturns([currentPortfolioInput, newOpResult.returns]),
    [currentPortfolioInput, newOpResult]
  );

  // Deltas marginais (Depois - Antes)
  const deltaRorwa = combinedSummary.rorwa - beforeSummary.rorwa;
  const deltaRoae = combinedSummary.roae - beforeSummary.roae;
  const deltaRorac = combinedSummary.rorac - beforeSummary.rorac;
  const deltaBdiAnnual =
    combinedSummary.totalAnnualizedBdi - beforeSummary.totalAnnualizedBdi;
  const deltaRwa =
    combinedSummary.totalAverageRwa - beforeSummary.totalAverageRwa;
  const deltaRegCap =
    combinedSummary.totalAverageRegCapital -
    beforeSummary.totalAverageRegCapital;
  const deltaCer =
    combinedSummary.totalAverageCer - beforeSummary.totalAverageCer;
  const deltaEva =
    combinedSummary.totalEconomicProfit - beforeSummary.totalEconomicProfit;

  const isAccretive = deltaRorwa >= 0;

  const beforeSem = getRorwaSemaphore(beforeSummary.rorwa);
  const newOpSem = getRorwaSemaphore(newOpSummary.rorwa);
  const combinedSem = getRorwaSemaphore(combinedSummary.rorwa);

  const chartData = React.useMemo(
    () => [
      {
        stage: 'Carteira Atual',
        rorwaPct: Number((beforeSummary.rorwa * 100).toFixed(4)),
        roaePct: Number((beforeSummary.roae * 100).toFixed(4)),
      },
      {
        stage: 'Operação Nova',
        rorwaPct: Number((newOpSummary.rorwa * 100).toFixed(4)),
        roaePct: Number((newOpSummary.roae * 100).toFixed(4)),
      },
      {
        stage: 'Relacionamento',
        rorwaPct: Number((combinedSummary.rorwa * 100).toFixed(4)),
        roaePct: Number((combinedSummary.roae * 100).toFixed(4)),
      },
    ],
    [beforeSummary, newOpSummary, combinedSummary]
  );

  function handleSelectClientPreset(presetId: string) {
    const preset = CLIENT_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setClientPortfolio({ ...preset.portfolio });
    setNewOpForm({ ...preset.suggestedNewOp });
  }

  function handleResetDefault() {
    handleSelectClientPreset(CLIENT_PRESETS[0].id);
  }

  return (
    <div className="flex flex-1 flex-col gap-6">
      {importedOpName && (
        <Alert className="items-center border-emerald-500/40 bg-emerald-500/8 py-2.5 text-emerald-800 dark:text-emerald-300">
          <CheckCircle2 className="size-4" />
          <div className="col-start-2 flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <AlertTitle className="text-xs font-semibold">
                Operação importada do Simulador carregada como Nova Operação
              </AlertTitle>
              <AlertDescription className="font-numeric text-xs text-current/85 tabular-nums">
                &ldquo;{importedOpName}&rdquo; preenchida automaticamente ·
                Impacto marginal imediato: {formatDeltaBps(deltaRorwa)} em RoRWA
                ({formatDeltaBps(deltaRoae)} em ROAE).
              </AlertDescription>
            </div>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => setImportedOpName(null)}
              className="h-7 shrink-0 whitespace-nowrap text-xs text-foreground"
            >
              <X className="size-3.5" />
              Dispensar
            </Button>
          </div>
        </Alert>
      )}

      {/* Cabeçalho Institucional + Seletor de Cliente Preset */}
      <section className="flex flex-col gap-3 xl:flex-row xl:items-end xl:justify-between">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-semibold tracking-tight text-foreground">
              Visão Relacionamento
            </h1>
            <Badge
              variant="outline"
              className={cn(
                'font-numeric text-[11px] font-medium tabular-nums',
                isAccretive
                  ? 'border-emerald-500/30 bg-emerald-500/12 text-emerald-700 dark:text-emerald-400'
                  : 'border-rose-500/30 bg-rose-500/12 text-rose-700 dark:text-rose-400'
              )}
            >
              {isAccretive ? 'Operação Acretiva' : 'Operação Dilutiva'} (
              {formatDeltaBps(deltaRorwa)} RoRWA)
            </Badge>
          </div>
          <p className="text-sm text-muted-foreground">
            Análise do impacto marginal de uma nova estrutura sobre a carteira
            atual (12m) do cliente, consolidada pela ponderação de RWA.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(UI_VISIBILITY.corporateOnly
            ? CLIENT_PRESETS.filter(
                (p) => p.portfolio.segmentLabel === 'Corporate'
              )
            : CLIENT_PRESETS
          ).map((preset) => {
            const active = clientPortfolio.presetId === preset.id;
            return (
              <Button
                key={preset.id}
                type="button"
                size="sm"
                variant={active ? 'default' : 'outline'}
                onClick={() => handleSelectClientPreset(preset.id)}
              >
                <Sparkles className="size-3.5" />
                {preset.portfolio.clientName}
              </Button>
            );
          })}
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={handleResetDefault}
            title="Restaurar padrão"
          >
            <RotateCcw className="size-3.5" />
          </Button>
        </div>
      </section>

      {/* Cards Comparativos: Antes vs. Operação Nova vs. Depois + Impacto Marginal */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* Card 1: Antes (Carteira Atual) */}
        <Card
          size="sm"
          className={cn(
            'border-l-2',
            SEMAPHORE_STYLES[beforeSem.status].accentBorder
          )}
        >
          <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0">
            <div className="flex items-center gap-1.5">
              <Users className="size-3.5 text-muted-foreground" />
              <CardTitle className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                Antes · Carteira Atual (12m)
              </CardTitle>
            </div>
            <Badge
              variant="outline"
              className={cn(
                'text-[10px]',
                SEMAPHORE_STYLES[beforeSem.status].badge
              )}
            >
              {beforeSem.label}
            </Badge>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex items-baseline justify-between gap-3">
              <div>
                <p className="text-[11px] text-muted-foreground">RoRWA Atual</p>
                <p
                  className={cn(
                    'font-numeric text-2xl font-semibold tabular-nums',
                    SEMAPHORE_STYLES[beforeSem.status].value
                  )}
                >
                  {formatPercent(beforeSummary.rorwa)}
                </p>
              </div>
              <div className="text-right">
                <p className="text-[11px] text-muted-foreground">ROAE Atual</p>
                <p className="font-numeric text-lg font-semibold text-foreground tabular-nums">
                  {formatPercent(beforeSummary.roae)}
                </p>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2 border-t border-border pt-2 text-xs">
              <div>
                <span className="text-muted-foreground">RWA Médio</span>
                <p className="font-numeric font-medium tabular-nums">
                  {formatCompactCurrency(beforeSummary.totalAverageRwa)}
                </p>
              </div>
              <div className="text-right">
                <span className="text-muted-foreground">BDI 12m</span>
                <p className="font-numeric font-medium tabular-nums">
                  {formatCompactCurrency(beforeSummary.totalAnnualizedBdi)}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Card 2: Operação Nova (Standalone) */}
        <Card
          size="sm"
          className={cn(
            'border-l-2',
            SEMAPHORE_STYLES[newOpSem.status].accentBorder
          )}
        >
          <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0">
            <div className="flex items-center gap-1.5">
              <ArrowRightLeft className="size-3.5 text-muted-foreground" />
              <CardTitle className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                Operação Nova (Standalone)
              </CardTitle>
            </div>
            <Badge variant="secondary" className="font-mono text-[10px]">
              {newOpResult.resolvedParams.approach}
            </Badge>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex items-baseline justify-between gap-3">
              <div>
                <p className="text-[11px] text-muted-foreground">
                  RoRWA Standalone
                </p>
                <p
                  className={cn(
                    'font-numeric text-2xl font-semibold tabular-nums',
                    SEMAPHORE_STYLES[newOpSem.status].value
                  )}
                >
                  {formatPercent(newOpSummary.rorwa)}
                </p>
              </div>
              <div className="text-right">
                <p className="text-[11px] text-muted-foreground">
                  ROAE Standalone
                </p>
                <p className="font-numeric text-lg font-semibold text-foreground tabular-nums">
                  {formatPercent(newOpSummary.roae)}
                </p>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2 border-t border-border pt-2 text-xs">
              <div>
                <span className="text-muted-foreground">RWA Médio</span>
                <p className="font-numeric font-medium tabular-nums">
                  {formatCompactCurrency(newOpSummary.totalAverageRwa)}
                </p>
              </div>
              <div className="text-right">
                <span className="text-muted-foreground">BDI Anualizado</span>
                <p className="font-numeric font-medium tabular-nums">
                  {formatCompactCurrency(newOpSummary.totalAnnualizedBdi)}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Card 3: Depois (Relacionamento Combinado) + Badges de Impacto Marginal */}
        <Card
          size="sm"
          className={cn(
            'border-l-2 bg-muted/20',
            SEMAPHORE_STYLES[combinedSem.status].accentBorder
          )}
        >
          <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0">
            <div className="flex items-center gap-1.5">
              <GitCompareArrows className="size-3.5 text-primary" />
              <CardTitle className="text-xs font-medium tracking-wide text-foreground uppercase">
                Depois · Relacionamento Combinado
              </CardTitle>
            </div>
            <DeltaBadge
              label={`Δ ${formatDeltaBps(deltaRorwa)}`}
              tone={getDeltaTone(deltaRorwa)}
            />
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex items-baseline justify-between gap-3">
              <div>
                <p className="text-[11px] text-muted-foreground">
                  RoRWA Combinado
                </p>
                <p
                  className={cn(
                    'font-numeric text-2xl font-semibold tabular-nums',
                    SEMAPHORE_STYLES[combinedSem.status].value
                  )}
                >
                  {formatPercent(combinedSummary.rorwa)}
                </p>
              </div>
              <div className="text-right">
                <p className="text-[11px] text-muted-foreground">
                  ROAE Combinado
                </p>
                <p className="font-numeric text-lg font-semibold text-foreground tabular-nums">
                  {formatPercent(combinedSummary.roae)}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5 border-t border-border pt-2">
              <DeltaBadge
                label={`ROAE ${formatDeltaBps(deltaRoae)}`}
                tone={getDeltaTone(deltaRoae)}
              />
              <DeltaBadge
                label={`BDI ${formatSignedCurrency(deltaBdiAnnual)}`}
                tone={getDeltaTone(deltaBdiAnnual)}
              />
              <DeltaBadge
                label={`RWA +${formatCompactCurrency(deltaRwa)}`}
                tone="neutral"
              />
              <DeltaBadge
                label={`EVA ${formatSignedCurrency(deltaEva)}`}
                tone={getDeltaTone(deltaEva)}
              />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Formulários Lado a Lado: Carteira Atual (12m) + Operação Nova Proposta */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        {/* Painel A: Carteira Atual do Cliente (12 meses) */}
        <Card>
          <CardHeader className="border-b border-border">
            <div className="flex items-center justify-between gap-2">
              <div>
                <CardTitle className="flex items-center gap-2 text-sm font-semibold">
                  <Building2 className="size-4 text-muted-foreground" />
                  Carteira Atual do Cliente (12 meses)
                </CardTitle>
                <CardDescription className="text-xs">
                  Posição vigente usada como baseline antes da nova contratação.
                </CardDescription>
              </div>
              <Badge variant="outline" className="font-mono text-[10px]">
                {clientPortfolio.segmentLabel}
              </Badge>
            </div>
          </CardHeader>

          <CardContent className="grid gap-4 pt-4">
            <div className="grid gap-1.5">
              <Label htmlFor="client-name">Grupo Econômico / Cliente</Label>
              <Input
                id="client-name"
                value={clientPortfolio.clientName}
                onChange={(e) =>
                  setClientPortfolio((prev) => ({
                    ...prev,
                    clientName: e.target.value,
                  }))
                }
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="grid gap-1.5">
                <Label htmlFor="cur-rwa">RWA Médio 12m (R$)</Label>
                <Input
                  id="cur-rwa"
                  type="number"
                  min={0}
                  step={500000}
                  className="font-numeric tabular-nums"
                  value={clientPortfolio.averageRwa12m}
                  onChange={(e) =>
                    setClientPortfolio((prev) => ({
                      ...prev,
                      averageRwa12m: Math.max(0, Number(e.target.value) || 0),
                    }))
                  }
                />
              </div>

              <div className="grid gap-1.5">
                <Label htmlFor="cur-bdi">BDI 12m (R$)</Label>
                <Input
                  id="cur-bdi"
                  type="number"
                  step={10000}
                  className="font-numeric tabular-nums"
                  value={clientPortfolio.bdi12m}
                  onChange={(e) =>
                    setClientPortfolio((prev) => ({
                      ...prev,
                      bdi12m: Number(e.target.value) || 0,
                    }))
                  }
                />
              </div>

              <div className="grid gap-1.5">
                <Label htmlFor="cur-cer">CER Médio 12m (R$)</Label>
                <Input
                  id="cur-cer"
                  type="number"
                  min={0}
                  step={50000}
                  className="font-numeric tabular-nums"
                  value={clientPortfolio.averageCer12m}
                  onChange={(e) =>
                    setClientPortfolio((prev) => ({
                      ...prev,
                      averageCer12m: Math.max(0, Number(e.target.value) || 0),
                    }))
                  }
                />
              </div>

              <div className="grid gap-1.5">
                <Label htmlFor="cur-spread">Receita / Spread Médio (% a.a.)</Label>
                <Input
                  id="cur-spread"
                  type="number"
                  min={0}
                  max={50}
                  step={0.05}
                  className="font-numeric tabular-nums"
                  value={clientPortfolio.averageSpreadPct}
                  onChange={(e) =>
                    setClientPortfolio((prev) => ({
                      ...prev,
                      averageSpreadPct: Math.max(0, Number(e.target.value) || 0),
                    }))
                  }
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2 rounded-lg border border-border bg-muted/30 p-3 text-xs">
              <div>
                <span className="text-muted-foreground">Cap. Reg. (15%)</span>
                <p className="font-numeric font-semibold tabular-nums">
                  {formatCompactCurrency(beforeSummary.totalAverageRegCapital)}
                </p>
              </div>
              <div>
                <span className="text-muted-foreground">RORAC Atual</span>
                <p className="font-numeric font-semibold tabular-nums">
                  {formatPercent(beforeSummary.rorac)}
                </p>
              </div>
              <div className="text-right">
                <span className="text-muted-foreground">EVA 12m</span>
                <p
                  className={cn(
                    'font-numeric font-semibold tabular-nums',
                    beforeSummary.totalEconomicProfit >= 0
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-rose-700 dark:text-rose-400'
                  )}
                >
                  {formatCompactCurrency(beforeSummary.totalEconomicProfit)}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Painel B: Operação Nova Proposta */}
        <Card>
          <CardHeader className="border-b border-border">
            <div className="flex items-center justify-between gap-2">
              <div>
                <CardTitle className="flex items-center gap-2 text-sm font-semibold">
                  <ArrowRightLeft className="size-4 text-muted-foreground" />
                  Operação Nova Proposta
                </CardTitle>
                <CardDescription className="text-xs">
                  Calculada ao vivo pelo motor CalcRent (PD, LGD, RWA e DRE).
                </CardDescription>
              </div>
              <Badge variant="outline" className="font-mono text-[10px]">
                PD RWA: {formatPercent(newOpResult.resolvedParams.pdRwa)}
              </Badge>
            </div>
          </CardHeader>

          <CardContent className="grid gap-4 pt-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="grid gap-1.5">
                <Label htmlFor="new-segment">Segmento</Label>
                <Select
                  value={newOpForm.segment}
                  onValueChange={(next) => {
                    if (next) {
                      setNewOpForm((prev) => ({
                        ...prev,
                        segment: next as SegmentName,
                      }));
                    }
                  }}
                >
                  <SelectTrigger id="new-segment" className="w-full">
                    <SelectValue>{newOpForm.segment}</SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {VISIBLE_SEGMENT_OPTIONS.map((seg) => (
                      <SelectItem key={seg} value={seg}>
                        {seg} ({oracleData.segments[seg].default_model})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="grid gap-1.5">
                <Label htmlFor="new-rating">Rating Interno</Label>
                <Select
                  value={newOpForm.rating.toFixed(1)}
                  onValueChange={(next) => {
                    if (next) {
                      setNewOpForm((prev) => ({
                        ...prev,
                        rating: Number(next),
                      }));
                    }
                  }}
                >
                  <SelectTrigger
                    id="new-rating"
                    className="w-full font-numeric tabular-nums"
                  >
                    <SelectValue>{newOpForm.rating.toFixed(1)}</SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {RATING_OPTIONS.map((r) => (
                      <SelectItem key={r} value={r.toFixed(1)}>
                        Rating {r.toFixed(1)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid gap-1.5">
              <Label htmlFor="new-product">Produto</Label>
              <Select
                value={newOpForm.product}
                onValueChange={(next) => {
                  if (next) {
                    setNewOpForm((prev) => ({ ...prev, product: next }));
                  }
                }}
              >
                <SelectTrigger id="new-product" className="w-full">
                  <SelectValue>{formatProductLabel(newOpForm.product)}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {VISIBLE_CREDIT_PRODUCTS.map((prod) => (
                    <SelectItem key={prod} value={prod}>
                      {formatProductLabel(prod)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="grid gap-1.5">
                <Label htmlFor="new-principal">Principal (R$)</Label>
                <Input
                  id="new-principal"
                  type="number"
                  min={1000}
                  step={250000}
                  className="font-numeric tabular-nums"
                  value={newOpForm.principal}
                  onChange={(e) =>
                    setNewOpForm((prev) => ({
                      ...prev,
                      principal: Math.max(1000, Number(e.target.value) || 1000),
                    }))
                  }
                />
              </div>

              <div className="grid gap-1.5">
                <Label htmlFor="new-term">Prazo (meses)</Label>
                <Input
                  id="new-term"
                  type="number"
                  min={1}
                  max={180}
                  step={1}
                  className="font-numeric tabular-nums"
                  value={newOpForm.termMonths}
                  onChange={(e) =>
                    setNewOpForm((prev) => ({
                      ...prev,
                      termMonths: Math.min(
                        180,
                        Math.max(1, Math.round(Number(e.target.value) || 1))
                      ),
                    }))
                  }
                />
              </div>

              <div className="grid gap-1.5">
                <Label htmlFor="new-spread">Spread (% a.a.)</Label>
                <Input
                  id="new-spread"
                  type="number"
                  min={0}
                  max={50}
                  step={0.05}
                  className="font-numeric tabular-nums"
                  value={newOpForm.spreadAnnualPct}
                  onChange={(e) =>
                    setNewOpForm((prev) => ({
                      ...prev,
                      spreadAnnualPct: Math.max(0, Number(e.target.value) || 0),
                    }))
                  }
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="grid gap-1.5">
                <Label htmlFor="new-amort">Amortização</Label>
                <Select
                  value={newOpForm.amortization}
                  onValueChange={(next) => {
                    if (next) {
                      setNewOpForm((prev) => ({
                        ...prev,
                        amortization: next as AmortizationSystem,
                      }));
                    }
                  }}
                >
                  <SelectTrigger id="new-amort" className="w-full">
                    <SelectValue>{newOpForm.amortization}</SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {FORM_AMORTIZATION_OPTIONS.map((amort) => (
                      <SelectItem key={amort} value={amort}>
                        {amort}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="flex items-center justify-between rounded-lg border border-border bg-muted/30 px-3 py-2">
                <div className="space-y-0.5">
                  <Label
                    htmlFor="new-large-corp"
                    className="text-xs font-medium"
                  >
                    Large Corporate
                  </Label>
                  <p className="text-[11px] text-muted-foreground">
                    LGD F-IRB 40%
                  </p>
                </div>
                <Switch
                  id="new-large-corp"
                  checked={newOpForm.isLargeCorporate}
                  onCheckedChange={(checked) =>
                    setNewOpForm((prev) => ({
                      ...prev,
                      isLargeCorporate: checked,
                    }))
                  }
                />
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Gráfico Recharts + Tabela Executiva Comparativa */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        {/* Gráfico RoRWA (%) vs ROAE (%) */}
        <Card className="xl:col-span-5">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold">
              RoRWA (%) e ROAE (%) · Comparativo de Relacionamento
            </CardTitle>
            <CardDescription className="text-xs">
              Evolução das taxas de retorno entre Carteira Atual, Operação Nova
              e Relacionamento Combinado (linha tracejada: CoE{' '}
              <span className="font-numeric tabular-nums">
                {formatPercent(COE_ANNUAL)}
              </span>
              ).
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ChartContainer
              config={COMPARISON_CHART_CONFIG}
              className="h-[310px] w-full aspect-auto"
            >
              <BarChart
                data={chartData}
                margin={{ top: 14, right: 12, left: 0, bottom: 4 }}
              >
                <CartesianGrid vertical={false} strokeDasharray="3 3" />
                <XAxis
                  dataKey="stage"
                  tickLine={false}
                  axisLine={false}
                  tickMargin={8}
                  fontSize={11}
                />
                <YAxis
                  tickLine={false}
                  axisLine={false}
                  width={48}
                  fontSize={11}
                  tickFormatter={(v) => `${Number(v).toFixed(0)}%`}
                />
                <ChartTooltip
                  content={
                    <ChartTooltipContent
                      formatter={(value, name) => {
                        const key = String(name ?? '');
                        const label =
                          key === 'rorwaPct' ? 'RoRWA (%)' : 'ROAE (%)';
                        const color =
                          key === 'rorwaPct'
                            ? 'var(--chart-1)'
                            : 'var(--chart-2)';
                        return (
                          <div className="flex w-full items-center justify-between gap-4">
                            <div className="flex items-center gap-1.5">
                              <span
                                aria-hidden="true"
                                className="size-2.5 shrink-0 rounded-[2px]"
                                style={{ backgroundColor: color }}
                              />
                              <span className="text-muted-foreground">
                                {label}
                              </span>
                            </div>
                            <span className="font-numeric font-medium text-foreground tabular-nums">
                              {formatPercent(Number(value) / 100)}
                            </span>
                          </div>
                        );
                      }}
                    />
                  }
                />
                <ChartLegend content={<ChartLegendContent />} />
                <ReferenceLine
                  y={Number((COE_ANNUAL * 100).toFixed(2))}
                  stroke="var(--chart-5)"
                  strokeWidth={1.5}
                  strokeDasharray="4 4"
                  label={{
                    value: `CoE ${formatPercent(COE_ANNUAL)}`,
                    position: 'insideTopRight',
                    fill: 'var(--foreground)',
                    fontSize: 10,
                  }}
                />
                <Bar
                  dataKey="rorwaPct"
                  fill="var(--color-rorwaPct)"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={42}
                />
                <Bar
                  dataKey="roaePct"
                  fill="var(--color-roaePct)"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={42}
                />
              </BarChart>
            </ChartContainer>
          </CardContent>
        </Card>

        {/* Tabela Comparativa Executiva */}
        <Card className="xl:col-span-7">
          <CardHeader className="border-b border-border">
            <CardTitle className="flex items-center gap-2 text-sm font-semibold">
              <GitCompareArrows className="size-4 text-muted-foreground" />
              Tabela Executiva de Impacto Marginal
            </CardTitle>
            <CardDescription className="text-xs">
              Consolidação de {clientPortfolio.clientName} combinando a carteira
              vigente e a nova proposta de {formatCompactCurrency(newOpForm.principal)}.
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-4">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Métrica</TableHead>
                  <TableHead className="text-right">Carteira Atual</TableHead>
                  <TableHead className="text-right">Operação Nova</TableHead>
                  <TableHead className="text-right">Combinado</TableHead>
                  <TableHead className="text-right">Impacto Marginal (Δ)</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                <TableRow>
                  <TableCell className="font-medium">RWA Médio</TableCell>
                  <TableCell className="text-right font-numeric text-xs tabular-nums">
                    {formatCurrency(beforeSummary.totalAverageRwa)}
                  </TableCell>
                  <TableCell className="text-right font-numeric text-xs tabular-nums">
                    {formatCurrency(newOpSummary.totalAverageRwa)}
                  </TableCell>
                  <TableCell className="text-right font-numeric text-xs font-semibold tabular-nums">
                    {formatCurrency(combinedSummary.totalAverageRwa)}
                  </TableCell>
                  <TableCell className="text-right font-numeric text-xs text-muted-foreground tabular-nums">
                    {formatSignedCurrency(deltaRwa)}
                  </TableCell>
                </TableRow>

                <TableRow>
                  <TableCell className="font-medium">
                    Cap. Regulatório (15%)
                  </TableCell>
                  <TableCell className="text-right font-numeric text-xs tabular-nums">
                    {formatCurrency(beforeSummary.totalAverageRegCapital)}
                  </TableCell>
                  <TableCell className="text-right font-numeric text-xs tabular-nums">
                    {formatCurrency(newOpSummary.totalAverageRegCapital)}
                  </TableCell>
                  <TableCell className="text-right font-numeric text-xs font-semibold tabular-nums">
                    {formatCurrency(combinedSummary.totalAverageRegCapital)}
                  </TableCell>
                  <TableCell className="text-right font-numeric text-xs text-muted-foreground tabular-nums">
                    {formatSignedCurrency(deltaRegCap)}
                  </TableCell>
                </TableRow>

                <TableRow>
                  <TableCell className="font-medium">CER Médio</TableCell>
                  <TableCell className="text-right font-numeric text-xs tabular-nums">
                    {formatCurrency(beforeSummary.totalAverageCer)}
                  </TableCell>
                  <TableCell className="text-right font-numeric text-xs tabular-nums">
                    {formatCurrency(newOpSummary.totalAverageCer)}
                  </TableCell>
                  <TableCell className="text-right font-numeric text-xs font-semibold tabular-nums">
                    {formatCurrency(combinedSummary.totalAverageCer)}
                  </TableCell>
                  <TableCell className="text-right font-numeric text-xs text-muted-foreground tabular-nums">
                    {formatSignedCurrency(deltaCer)}
                  </TableCell>
                </TableRow>

                <TableRow>
                  <TableCell className="font-medium">BDI Anualizado</TableCell>
                  <TableCell className="text-right font-numeric text-xs tabular-nums">
                    {formatCurrency(beforeSummary.totalAnnualizedBdi)}
                  </TableCell>
                  <TableCell className="text-right font-numeric text-xs tabular-nums">
                    {formatCurrency(newOpSummary.totalAnnualizedBdi)}
                  </TableCell>
                  <TableCell className="text-right font-numeric text-xs font-semibold tabular-nums">
                    {formatCurrency(combinedSummary.totalAnnualizedBdi)}
                  </TableCell>
                  <TableCell className="text-right">
                    <DeltaBadge
                      label={formatSignedCurrency(deltaBdiAnnual)}
                      tone={getDeltaTone(deltaBdiAnnual)}
                    />
                  </TableCell>
                </TableRow>

                <TableRow>
                  <TableCell className="font-medium">
                    Lucro Econômico (EVA)
                  </TableCell>
                  <TableCell className="text-right font-numeric text-xs tabular-nums">
                    {formatCurrency(beforeSummary.totalEconomicProfit)}
                  </TableCell>
                  <TableCell className="text-right font-numeric text-xs tabular-nums">
                    {formatCurrency(newOpSummary.totalEconomicProfit)}
                  </TableCell>
                  <TableCell className="text-right font-numeric text-xs font-semibold tabular-nums">
                    {formatCurrency(combinedSummary.totalEconomicProfit)}
                  </TableCell>
                  <TableCell className="text-right">
                    <DeltaBadge
                      label={formatSignedCurrency(deltaEva)}
                      tone={getDeltaTone(deltaEva)}
                    />
                  </TableCell>
                </TableRow>

                <TableRow className="bg-muted/20">
                  <TableCell className="font-semibold">RoRWA (%)</TableCell>
                  <TableCell className="text-right font-numeric text-xs tabular-nums">
                    {formatPercent(beforeSummary.rorwa)}
                  </TableCell>
                  <TableCell className="text-right font-numeric text-xs tabular-nums">
                    {formatPercent(newOpSummary.rorwa)}
                  </TableCell>
                  <TableCell className="text-right font-numeric text-xs font-semibold tabular-nums">
                    {formatPercent(combinedSummary.rorwa)}
                  </TableCell>
                  <TableCell className="text-right">
                    <DeltaBadge
                      label={formatDeltaBps(deltaRorwa)}
                      tone={getDeltaTone(deltaRorwa)}
                    />
                  </TableCell>
                </TableRow>

                <TableRow className="bg-muted/20">
                  <TableCell className="font-semibold">
                    ROAE (%) · CoE {formatPercent(COE_ANNUAL)}
                  </TableCell>
                  <TableCell className="text-right font-numeric text-xs tabular-nums">
                    {formatPercent(beforeSummary.roae)}
                  </TableCell>
                  <TableCell className="text-right font-numeric text-xs tabular-nums">
                    {formatPercent(newOpSummary.roae)}
                  </TableCell>
                  <TableCell className="text-right font-numeric text-xs font-semibold tabular-nums">
                    {formatPercent(combinedSummary.roae)}
                  </TableCell>
                  <TableCell className="text-right">
                    <DeltaBadge
                      label={formatDeltaBps(deltaRoae)}
                      tone={getDeltaTone(deltaRoae)}
                    />
                  </TableCell>
                </TableRow>

                <TableRow>
                  <TableCell className="font-semibold">RORAC (%)</TableCell>
                  <TableCell className="text-right font-numeric text-xs tabular-nums">
                    {formatPercent(beforeSummary.rorac)}
                  </TableCell>
                  <TableCell className="text-right font-numeric text-xs tabular-nums">
                    {formatPercent(newOpSummary.rorac)}
                  </TableCell>
                  <TableCell className="text-right font-numeric text-xs font-semibold tabular-nums">
                    {formatPercent(combinedSummary.rorac)}
                  </TableCell>
                  <TableCell className="text-right">
                    <DeltaBadge
                      label={formatDeltaBps(deltaRorac)}
                      tone={getDeltaTone(deltaRorac)}
                    />
                  </TableCell>
                </TableRow>
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
