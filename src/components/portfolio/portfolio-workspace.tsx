'use client';

import * as React from 'react';
import { cn } from 'cn';
import {
  Activity,
  BadgeDollarSign,
  Briefcase,
  CheckCircle2,
  Copy,
  Landmark,
  Layers,
  Percent,
  Plus,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Trash2,
  TrendingDown,
  TrendingUp,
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
  calculatePortfolio,
  type OperationInput,
  type OperationResult,
} from '@/engine/calculator';
import type { AmortizationSystem } from '@/engine/schedule';
import type { SegmentName } from '@/engine/types';
import {
  AMORTIZATION_OPTIONS,
  CREDIT_PRODUCTS,
  RATING_OPTIONS,
  SEGMENT_OPTIONS,
  SIMULATOR_PRESETS,
  formStateToOperationInput,
  formatCompactCurrency,
  formatCurrency,
  formatPercent,
  getRorwaSemaphore,
  type SemaphoreStatus,
} from '@/components/simulator/types';
import { consumeQueuedPortfolioOperation } from '@/components/simulator/operation-bridge';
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
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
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
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

// ─────────────────────────────────────────────────────────────────────────────
// Tipos e Presets do Portfólio
// ─────────────────────────────────────────────────────────────────────────────

export interface PortfolioItem {
  id: string;
  name: string;
  input: OperationInput;
}

interface CustomOperationDraft {
  name: string;
  segment: SegmentName;
  rating: number;
  product: string;
  principal: number;
  termMonths: number;
  spreadAnnualPct: number;
  amortization: AmortizationSystem;
  isLargeCorporate: boolean;
  upfrontFee: number;
}

const COE_ANNUAL = oracleData.constants.coe_annual;

const DIALOG_AMORTIZATION_OPTIONS: AmortizationSystem[] =
  AMORTIZATION_OPTIONS.filter((opt) => opt !== 'Irregular');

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

const RWA_BDI_CHART_CONFIG = {
  averageRwa: {
    label: 'RWA Médio',
    color: 'var(--chart-2)',
  },
  annualizedBdi: {
    label: 'BDI Anualizado',
    color: 'var(--chart-1)',
  },
} satisfies ChartConfig;

const RORWA_CHART_CONFIG = {
  rorwaPct: {
    label: 'RoRWA (%)',
    color: 'var(--chart-1)',
  },
} satisfies ChartConfig;

function buildOraclePortfolioItems(): PortfolioItem[] {
  return [
    {
      id: 'oracle-scib-comex',
      name: 'SCIB Comex 1MM',
      input: {
        segment: 'SCIB',
        rating: 6.0,
        product: 'Comex',
        currency: 'BRL',
        principal: 1_000_000,
        totalLimit: 1_000_000,
        termMonths: 12,
        graceMonths: 0,
        spreadAnnual: 0.015,
        amortization: 'Bullet',
        interestFrequency: 'Bullet',
        upfrontFee: 0,
        monthlyFee: 0,
        isLargeCorporate: true,
        applySmeFactor: false,
      },
    },
    {
      id: 'oracle-corp-comex',
      name: 'Corporate Comex 1MM',
      input: {
        segment: 'Corporate',
        rating: 6.0,
        product: 'Comex',
        currency: 'BRL',
        principal: 1_000_000,
        totalLimit: 1_000_000,
        termMonths: 12,
        graceMonths: 0,
        spreadAnnual: 0.015,
        amortization: 'Bullet',
        interestFrequency: 'Bullet',
        upfrontFee: 0,
        monthlyFee: 0,
        isLargeCorporate: true,
        applySmeFactor: false,
      },
    },
  ];
}

function buildDiversifiedPortfolioItems(): PortfolioItem[] {
  return SIMULATOR_PRESETS.slice(0, 4).map((preset) => ({
    id: `preset-${preset.id}`,
    name: preset.label,
    input: formStateToOperationInput(preset.state),
  }));
}

interface QuickPresetOption {
  id: string;
  label: string;
  badge: string;
  buildInput: () => OperationInput;
}

const QUICK_PRESET_OPTIONS: QuickPresetOption[] = [
  ...SIMULATOR_PRESETS.map((preset) => ({
    id: preset.id,
    label: preset.label,
    badge: preset.badge,
    buildInput: () => formStateToOperationInput(preset.state),
  })),
  {
    id: 'golden-corp-comex',
    label: 'Corporate Comex 1MM (Oracle)',
    badge: 'Golden',
    buildInput: () => ({
      segment: 'Corporate',
      rating: 6.0,
      product: 'Comex',
      currency: 'BRL',
      principal: 1_000_000,
      totalLimit: 1_000_000,
      termMonths: 12,
      graceMonths: 0,
      spreadAnnual: 0.015,
      amortization: 'Bullet',
      interestFrequency: 'Bullet',
      upfrontFee: 0,
      monthlyFee: 0,
      isLargeCorporate: true,
      applySmeFactor: false,
    }),
  },
];

const DEFAULT_DRAFT: CustomOperationDraft = {
  name: 'Capital de Giro 5MM',
  segment: 'Corporate',
  rating: 6.0,
  product: 'Capital de Giro / Resolução 63 / FGI',
  principal: 5_000_000,
  termMonths: 24,
  spreadAnnualPct: 3.1,
  amortization: 'Trimestral',
  isLargeCorporate: false,
  upfrontFee: 25_000,
};

function getRoaeSemaphore(
  roae: number,
  coeAnnual: number
): { status: SemaphoreStatus; label: string } {
  if (roae >= coeAnnual) return { status: 'positive', label: 'Acima do CoE' };
  if (roae >= coeAnnual * 0.7 && roae > 0) {
    return { status: 'warning', label: 'Atenção CoE' };
  }
  return { status: 'negative', label: 'Abaixo do CoE' };
}

function formatSpreadBps(diffRatio: number): string {
  if (!Number.isFinite(diffRatio)) return '—';
  const bps = Math.round(diffRatio * 10_000);
  const sign = bps >= 0 ? '+' : '';
  return `${sign}${bps.toLocaleString('pt-BR')} bps`;
}

function truncateLabel(label: string, maxLen = 18): string {
  return label.length > maxLen ? `${label.slice(0, maxLen - 1)}…` : label;
}

// ─────────────────────────────────────────────────────────────────────────────
// Componente Principal: PortfolioWorkspace
// ─────────────────────────────────────────────────────────────────────────────

export function PortfolioWorkspace() {
  const [items, setItems] = React.useState<PortfolioItem[]>(() =>
    buildOraclePortfolioItems()
  );
  const [selectedQuickPreset, setSelectedQuickPreset] = React.useState<string>(
    QUICK_PRESET_OPTIONS[0].id
  );
  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [draft, setDraft] = React.useState<CustomOperationDraft>(DEFAULT_DRAFT);
  const [importedOpName, setImportedOpName] = React.useState<string | null>(null);
  const nextIdRef = React.useRef(10);

  React.useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      const staged = consumeQueuedPortfolioOperation();
      if (!staged) return;
      const opInput = formStateToOperationInput(staged);
      const opName =
        staged.operationName?.trim() || `${staged.segment} · ${staged.product}`;
      nextIdRef.current += 1;
      const importedItem: PortfolioItem = {
        id: `sim-${nextIdRef.current}`,
        name: `${opName} (Simulador)`,
        input: opInput,
      };
      setItems((prev) => [...prev, importedItem]);
      setImportedOpName(opName);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const portfolio = React.useMemo(
    () => calculatePortfolio(items.map((item) => item.input)),
    [items]
  );

  const { summary, operations } = portfolio;

  const totalPrincipal = React.useMemo(
    () => items.reduce((acc, item) => acc + item.input.principal, 0),
    [items]
  );

  const rorwaSemaphore = getRorwaSemaphore(summary.rorwa);
  const rorwaStyles = SEMAPHORE_STYLES[rorwaSemaphore.status];

  const roaeSemaphore = getRoaeSemaphore(summary.roae, COE_ANNUAL);
  const roaeStyles = SEMAPHORE_STYLES[roaeSemaphore.status];
  const roaeSpread = summary.roae - COE_ANNUAL;

  const roracStatus: SemaphoreStatus =
    summary.rorac >= COE_ANNUAL
      ? 'positive'
      : summary.rorac > 0
        ? 'warning'
        : 'negative';
  const roracStyles = SEMAPHORE_STYLES[roracStatus];

  const evaStatus: SemaphoreStatus =
    summary.totalEconomicProfit >= 0 ? 'positive' : 'negative';
  const evaStyles = SEMAPHORE_STYLES[evaStatus];

  const chartData = React.useMemo(() => {
    return items.map((item, idx) => {
      const res = operations[idx];
      const months = Math.max(1, res.monthly.length);
      const annualizedBdi = (res.totals.bdi * 12) / months;
      return {
        id: item.id,
        name: item.name,
        shortName: truncateLabel(item.name, 16),
        averageRwa: res.totals.averageRwa,
        annualizedBdi,
        rorwaPct: Number((res.totals.rorwa * 100).toFixed(4)),
      };
    });
  }, [items, operations]);

  const activeQuickPreset = QUICK_PRESET_OPTIONS.find(
    (p) => p.id === selectedQuickPreset
  );

  function createNextId(prefix: string): string {
    nextIdRef.current += 1;
    return `${prefix}-${nextIdRef.current}`;
  }

  function handleRestoreOracle() {
    setItems(buildOraclePortfolioItems());
  }

  function handleLoadDiversified() {
    setItems(buildDiversifiedPortfolioItems());
  }

  function handleAddQuickPreset() {
    if (!activeQuickPreset) return;
    const newItem: PortfolioItem = {
      id: createNextId('op'),
      name: activeQuickPreset.label,
      input: activeQuickPreset.buildInput(),
    };
    setItems((prev) => [...prev, newItem]);
  }

  function handleAddCustomOperation(event: React.FormEvent) {
    event.preventDefault();
    const safePrincipal = Math.max(
      1_000,
      Number.isFinite(draft.principal) ? draft.principal : 1_000_000
    );
    const safeTerm = Math.min(
      180,
      Math.max(1, Math.round(draft.termMonths || 12))
    );
    const safeSpread = Math.max(0, (draft.spreadAnnualPct || 0) / 100);
    const safeUpfrontFee = Math.max(0, draft.upfrontFee || 0);
    const isDeriv =
      draft.product === 'Derivativo' || draft.product.includes('+ Derivativo');

    const newInput: OperationInput = {
      segment: draft.segment,
      rating: draft.rating,
      product: draft.product,
      currency: 'BRL',
      principal: safePrincipal,
      totalLimit: safePrincipal,
      termMonths: safeTerm,
      graceMonths: 0,
      spreadAnnual: safeSpread,
      amortization: draft.amortization,
      interestFrequency: draft.amortization === 'Bullet' ? 'Bullet' : 'Mensal',
      upfrontFee: safeUpfrontFee,
      monthlyFee: 0,
      isLargeCorporate: draft.isLargeCorporate,
      applySmeFactor: false,
      derivative: isDeriv
        ? {
            assetClass: 'Juros',
            isPureDerivative: draft.product === 'Derivativo',
            derivativeType: 'REC',
            notional: safePrincipal,
          }
        : undefined,
    };

    const newItem: PortfolioItem = {
      id: createNextId('custom'),
      name: draft.name.trim() || `${draft.segment} ${draft.product}`,
      input: newInput,
    };

    setItems((prev) => [...prev, newItem]);
    setDialogOpen(false);
    setDraft({
      ...DEFAULT_DRAFT,
      name: `Operação #${items.length + 2}`,
    });
  }

  function handleInlinePrincipalChange(id: string, rawValue: string) {
    const parsed = Number(rawValue);
    if (!Number.isFinite(parsed) || parsed <= 0) return;
    setItems((prev) =>
      prev.map((item) =>
        item.id === id
          ? {
              ...item,
              input: {
                ...item.input,
                principal: parsed,
                totalLimit: Math.max(parsed, item.input.totalLimit ?? parsed),
                derivative: item.input.derivative
                  ? { ...item.input.derivative, notional: parsed }
                  : undefined,
              },
            }
          : item
      )
    );
  }

  function handleInlineSpreadChange(id: string, rawPctValue: string) {
    const parsedPct = Number(rawPctValue);
    if (!Number.isFinite(parsedPct) || parsedPct < 0) return;
    setItems((prev) =>
      prev.map((item) =>
        item.id === id
          ? {
              ...item,
              input: {
                ...item.input,
                spreadAnnual: parsedPct / 100,
              },
            }
          : item
      )
    );
  }

  function handleDuplicateItem(item: PortfolioItem) {
    const duplicated: PortfolioItem = {
      id: createNextId('dup'),
      name: `${item.name} (Cópia)`,
      input: {
        ...item.input,
        derivative: item.input.derivative
          ? { ...item.input.derivative }
          : undefined,
        financialGuarantees: item.input.financialGuarantees
          ? item.input.financialGuarantees.map((g) => ({ ...g }))
          : undefined,
        personalGuarantee: item.input.personalGuarantee
          ? { ...item.input.personalGuarantee }
          : undefined,
      },
    };
    setItems((prev) => [...prev, duplicated]);
  }

  function handleRemoveItem(id: string) {
    setItems((prev) => prev.filter((item) => item.id !== id));
  }

  return (
    <div className="flex flex-1 flex-col gap-6">
      {importedOpName && (
        <Alert className="items-center border-emerald-500/40 bg-emerald-500/8 py-2.5 text-emerald-800 dark:text-emerald-300">
          <CheckCircle2 className="size-4" />
          <div className="col-start-2 flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <AlertTitle className="text-xs font-semibold">
                Operação importada do Simulador adicionada ao Portfólio
              </AlertTitle>
              <AlertDescription className="text-xs text-current/85">
                &ldquo;{importedOpName}&rdquo; foi incluída na cesta e já compõe a
                consolidação ponderada pelo RWA.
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

      {/* Cabeçalho Institucional + Controles de Lote */}
      <section className="flex flex-col gap-3 xl:flex-row xl:items-end xl:justify-between">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-semibold tracking-tight text-foreground">
              Portfólio Multi-Operação
            </h1>
            <Badge
              variant="secondary"
              className="font-mono text-[11px] tabular-nums"
            >
              {items.length} {items.length === 1 ? 'operação' : 'operações'}
            </Badge>
            <Badge
              variant="outline"
              className="font-mono text-[11px] tabular-nums"
            >
              CoE Ref.: {formatPercent(COE_ANNUAL)}
            </Badge>
          </div>
          <p className="text-sm text-muted-foreground">
            Simulação em lote equivalente à aba Portfolio do Excel com
            consolidação ponderada pelo RWA Regulatório em alta precisão.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleRestoreOracle}
          >
            <RotateCcw className="size-3.5" />
            Restaurar Oracle (2)
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleLoadDiversified}
          >
            <Sparkles className="size-3.5" />
            Carregar Presets (4)
          </Button>

          {/* Seletor Rápido de Preset */}
          <div className="flex items-center gap-1.5">
            <Select
              value={selectedQuickPreset}
              onValueChange={(next) => {
                if (next) setSelectedQuickPreset(next);
              }}
            >
              <SelectTrigger size="sm" className="w-52">
                <SelectValue placeholder="Preset rápido...">
                  {activeQuickPreset?.label ?? 'Preset rápido'}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                {QUICK_PRESET_OPTIONS.map((opt) => (
                  <SelectItem key={opt.id} value={opt.id}>
                    <span className="flex items-center gap-2">
                      <span>{opt.label}</span>
                      <Badge variant="outline" className="h-4 px-1 text-[10px]">
                        {opt.badge}
                      </Badge>
                    </span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={handleAddQuickPreset}
            >
              <Plus className="size-3.5" />
              Incluir Preset
            </Button>
          </div>

          {/* Dialog: Nova Operação Customizada */}
          <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
            <DialogTrigger
              render={
                <Button type="button" size="sm">
                  <Plus className="size-3.5" />
                  Nova Operação
                </Button>
              }
            />
            <DialogContent className="sm:max-w-lg">
              <DialogHeader>
                <DialogTitle>Adicionar Operação ao Portfólio</DialogTitle>
                <DialogDescription>
                  Defina os parâmetros estruturais da operação. O motor calcula
                  RWA, BDI anualizado e ponderação instantaneamente.
                </DialogDescription>
              </DialogHeader>

              <form
                onSubmit={handleAddCustomOperation}
                className="grid gap-4 py-1"
              >
                <div className="grid gap-1.5">
                  <Label htmlFor="op-name">Nome da Operação</Label>
                  <Input
                    id="op-name"
                    value={draft.name}
                    onChange={(e) =>
                      setDraft((prev) => ({ ...prev, name: e.target.value }))
                    }
                    placeholder="Ex.: ACC Exportação 12m"
                  />
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="grid gap-1.5">
                    <Label htmlFor="op-segment">Segmento</Label>
                    <Select
                      value={draft.segment}
                      onValueChange={(next) => {
                        if (next) {
                          setDraft((prev) => ({
                            ...prev,
                            segment: next as SegmentName,
                          }));
                        }
                      }}
                    >
                      <SelectTrigger id="op-segment" className="w-full">
                        <SelectValue>{draft.segment}</SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        {SEGMENT_OPTIONS.map((seg) => (
                          <SelectItem key={seg} value={seg}>
                            {seg} ({oracleData.segments[seg].default_model})
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="grid gap-1.5">
                    <Label htmlFor="op-rating">Rating Interno</Label>
                    <Select
                      value={draft.rating.toFixed(1)}
                      onValueChange={(next) => {
                        if (next) {
                          setDraft((prev) => ({
                            ...prev,
                            rating: Number(next),
                          }));
                        }
                      }}
                    >
                      <SelectTrigger
                        id="op-rating"
                        className="w-full font-numeric tabular-nums"
                      >
                        <SelectValue>{draft.rating.toFixed(1)}</SelectValue>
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
                  <Label htmlFor="op-product">Produto de Crédito</Label>
                  <Select
                    value={draft.product}
                    onValueChange={(next) => {
                      if (next) {
                        setDraft((prev) => ({ ...prev, product: next }));
                      }
                    }}
                  >
                    <SelectTrigger id="op-product" className="w-full">
                      <SelectValue>{draft.product}</SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      {CREDIT_PRODUCTS.map((prod) => (
                        <SelectItem key={prod} value={prod}>
                          {prod}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="grid gap-1.5">
                    <Label htmlFor="op-principal">Principal (R$)</Label>
                    <Input
                      id="op-principal"
                      type="number"
                      min={1000}
                      step={50000}
                      className="font-numeric tabular-nums"
                      value={draft.principal}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          principal: Number(e.target.value),
                        }))
                      }
                    />
                  </div>

                  <div className="grid gap-1.5">
                    <Label htmlFor="op-term">Prazo (meses)</Label>
                    <Input
                      id="op-term"
                      type="number"
                      min={1}
                      max={180}
                      step={1}
                      className="font-numeric tabular-nums"
                      value={draft.termMonths}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          termMonths: Number(e.target.value),
                        }))
                      }
                    />
                  </div>

                  <div className="grid gap-1.5">
                    <Label htmlFor="op-spread">Spread (% a.a.)</Label>
                    <Input
                      id="op-spread"
                      type="number"
                      min={0}
                      max={50}
                      step={0.05}
                      className="font-numeric tabular-nums"
                      value={draft.spreadAnnualPct}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          spreadAnnualPct: Number(e.target.value),
                        }))
                      }
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="grid gap-1.5">
                    <Label htmlFor="op-amort">Amortização</Label>
                    <Select
                      value={draft.amortization}
                      onValueChange={(next) => {
                        if (next) {
                          setDraft((prev) => ({
                            ...prev,
                            amortization: next as AmortizationSystem,
                          }));
                        }
                      }}
                    >
                      <SelectTrigger id="op-amort" className="w-full">
                        <SelectValue>{draft.amortization}</SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        {DIALOG_AMORTIZATION_OPTIONS.map((amort) => (
                          <SelectItem key={amort} value={amort}>
                            {amort}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="grid gap-1.5">
                    <Label htmlFor="op-upfront">Tarifa Upfront (R$)</Label>
                    <Input
                      id="op-upfront"
                      type="number"
                      min={0}
                      step={5000}
                      className="font-numeric tabular-nums"
                      value={draft.upfrontFee}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          upfrontFee: Number(e.target.value),
                        }))
                      }
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between rounded-lg border border-border bg-muted/30 px-3 py-2.5">
                  <div className="space-y-0.5">
                    <Label
                      htmlFor="op-large-corp"
                      className="text-xs font-medium"
                    >
                      Large Corporate (&gt; 500 MM EUR)
                    </Label>
                    <p className="text-[11px] text-muted-foreground">
                      Aplica LGD F-IRB regulatória de 40,0% conforme Basileia.
                    </p>
                  </div>
                  <Switch
                    id="op-large-corp"
                    checked={draft.isLargeCorporate}
                    onCheckedChange={(checked) =>
                      setDraft((prev) => ({
                        ...prev,
                        isLargeCorporate: checked,
                      }))
                    }
                  />
                </div>

                <DialogFooter>
                  <DialogClose
                    render={
                      <Button type="button" variant="outline">
                        Cancelar
                      </Button>
                    }
                  />
                  <Button type="submit">
                    <Plus className="size-3.5" />
                    Adicionar ao Portfólio
                  </Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        </div>
      </section>

      {/* KPI Cards Consolidados Ponderados pelo RWA */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {/* 1. RoRWA do Portfólio */}
        <Card size="sm" className={cn('border-l-2', rorwaStyles.accentBorder)}>
          <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0">
            <div className="flex items-center gap-1.5">
              <Activity className="size-3.5 text-muted-foreground" />
              <CardTitle className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                RoRWA do Portfólio
              </CardTitle>
            </div>
            <Badge
              variant="outline"
              className={cn('text-[10px] font-medium', rorwaStyles.badge)}
            >
              <span
                className={cn('mr-1 size-1.5 rounded-full', rorwaStyles.dot)}
              />
              {rorwaSemaphore.label}
            </Badge>
          </CardHeader>
          <CardContent className="space-y-1">
            <div
              className={cn(
                'font-numeric text-2xl font-semibold tracking-tight tabular-nums',
                rorwaStyles.value
              )}
            >
              {formatPercent(summary.rorwa)}
            </div>
            <p className="text-[11px] text-muted-foreground">
              Ponderado pelo RWA: ∑ BDI Anual / ∑ RWA Médio (meta ≥ 2,20%)
            </p>
          </CardContent>
        </Card>

        {/* 2. ROAE do Portfólio vs CoE */}
        <Card size="sm" className={cn('border-l-2', roaeStyles.accentBorder)}>
          <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0">
            <div className="flex items-center gap-1.5">
              <Percent className="size-3.5 text-muted-foreground" />
              <CardTitle className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                ROAE do Portfólio
              </CardTitle>
            </div>
            <Badge
              variant="outline"
              className={cn('text-[10px] font-medium', roaeStyles.badge)}
            >
              {roaeSemaphore.label}
            </Badge>
          </CardHeader>
          <CardContent className="space-y-1">
            <div className="flex items-baseline justify-between gap-2">
              <span
                className={cn(
                  'font-numeric text-2xl font-semibold tracking-tight tabular-nums',
                  roaeStyles.value
                )}
              >
                {formatPercent(summary.roae)}
              </span>
              <span className="font-numeric text-xs font-medium text-muted-foreground tabular-nums">
                {formatSpreadBps(roaeSpread)} vs. CoE
              </span>
            </div>
            <p className="text-[11px] text-muted-foreground">
              Sobre Cap. Regulatório 15% · Benchmark CoE{' '}
              <span className="font-numeric tabular-nums">
                {formatPercent(COE_ANNUAL)}
              </span>
            </p>
          </CardContent>
        </Card>

        {/* 3. RORAC do Portfólio */}
        <Card size="sm" className={cn('border-l-2', roracStyles.accentBorder)}>
          <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0">
            <div className="flex items-center gap-1.5">
              <ShieldCheck className="size-3.5 text-muted-foreground" />
              <CardTitle className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                RORAC do Portfólio
              </CardTitle>
            </div>
            <Badge variant="outline" className="font-mono text-[10px]">
              CER 8%
            </Badge>
          </CardHeader>
          <CardContent className="space-y-1">
            <div
              className={cn(
                'font-numeric text-2xl font-semibold tracking-tight tabular-nums',
                roracStyles.value
              )}
            >
              {formatPercent(summary.rorac)}
            </div>
            <p className="text-[11px] text-muted-foreground">
              CER Médio Total:{' '}
              <span className="font-numeric font-medium text-foreground tabular-nums">
                {formatCompactCurrency(summary.totalAverageCer)}
              </span>
            </p>
          </CardContent>
        </Card>

        {/* 4. RWA Médio Total */}
        <Card size="sm">
          <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0">
            <div className="flex items-center gap-1.5">
              <Landmark className="size-3.5 text-muted-foreground" />
              <CardTitle className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                RWA Médio Total
              </CardTitle>
            </div>
            <Badge
              variant="secondary"
              className="font-numeric text-[10px] tabular-nums"
            >
              Cap. Reg.: {formatCompactCurrency(summary.totalAverageRegCapital)}
            </Badge>
          </CardHeader>
          <CardContent className="space-y-1">
            <div className="font-numeric text-2xl font-semibold tracking-tight text-foreground tabular-nums">
              {formatCurrency(summary.totalAverageRwa)}
            </div>
            <p className="text-[11px] text-muted-foreground">
              Principal Contratado:{' '}
              <span className="font-numeric font-medium text-foreground tabular-nums">
                {formatCurrency(totalPrincipal)}
              </span>
            </p>
          </CardContent>
        </Card>

        {/* 5. BDI Anualizado Total */}
        <Card size="sm">
          <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0">
            <div className="flex items-center gap-1.5">
              <BadgeDollarSign className="size-3.5 text-muted-foreground" />
              <CardTitle className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                BDI Anualizado Total
              </CardTitle>
            </div>
            <Badge
              variant="secondary"
              className="font-numeric text-[10px] tabular-nums"
            >
              Base 12m
            </Badge>
          </CardHeader>
          <CardContent className="space-y-1">
            <div className="font-numeric text-2xl font-semibold tracking-tight text-foreground tabular-nums">
              {formatCurrency(summary.totalAnnualizedBdi)}
            </div>
            <p className="text-[11px] text-muted-foreground">
              BDI Acumulado:{' '}
              <span className="font-numeric font-medium text-foreground tabular-nums">
                {formatCurrency(summary.totalBdi)}
              </span>{' '}
              · MOB:{' '}
              <span className="font-numeric font-medium text-foreground tabular-nums">
                {formatCompactCurrency(summary.totalMob)}
              </span>
            </p>
          </CardContent>
        </Card>

        {/* 6. Lucro Econômico (EVA) Total */}
        <Card size="sm" className={cn('border-l-2', evaStyles.accentBorder)}>
          <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0">
            <div className="flex items-center gap-1.5">
              {summary.totalEconomicProfit >= 0 ? (
                <TrendingUp className="size-3.5 text-emerald-600 dark:text-emerald-400" />
              ) : (
                <TrendingDown className="size-3.5 text-rose-600 dark:text-rose-400" />
              )}
              <CardTitle className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                Lucro Econômico (EVA)
              </CardTitle>
            </div>
            <Badge
              variant="outline"
              className={cn('text-[10px] font-medium', evaStyles.badge)}
            >
              {summary.totalEconomicProfit >= 0
                ? 'Geração de Valor'
                : 'Abaixo do CoE'}
            </Badge>
          </CardHeader>
          <CardContent className="space-y-1">
            <div
              className={cn(
                'font-numeric text-2xl font-semibold tracking-tight tabular-nums',
                evaStyles.value
              )}
            >
              {formatCurrency(summary.totalEconomicProfit)}
            </div>
            <p className="text-[11px] text-muted-foreground">
              Soma do valor econômico líquido após custo de capital ({formatPercent(COE_ANNUAL)})
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Gráficos Recharts do Portfólio */}
      {items.length > 0 && (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          {/* Gráfico 1: RWA Médio vs. BDI Anualizado */}
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-semibold">
                RWA Médio vs. BDI Anualizado por Operação
              </CardTitle>
              <CardDescription className="text-xs">
                Consumo de capital regulatório (eixo esquerdo) comparado ao
                retorno anualizado líquido (eixo direito).
              </CardDescription>
            </CardHeader>
            <CardContent>
              <ChartContainer
                config={RWA_BDI_CHART_CONFIG}
                className="h-[270px] w-full aspect-auto"
              >
                <BarChart
                  data={chartData}
                  margin={{ top: 10, right: 12, left: 4, bottom: 4 }}
                >
                  <CartesianGrid vertical={false} strokeDasharray="3 3" />
                  <XAxis
                    dataKey="shortName"
                    tickLine={false}
                    axisLine={false}
                    tickMargin={8}
                    fontSize={11}
                  />
                  <YAxis
                    yAxisId="left"
                    tickLine={false}
                    axisLine={false}
                    width={64}
                    fontSize={11}
                    tickFormatter={(v) => formatCompactCurrency(Number(v))}
                  />
                  <YAxis
                    yAxisId="right"
                    orientation="right"
                    tickLine={false}
                    axisLine={false}
                    width={60}
                    fontSize={11}
                    tickFormatter={(v) => formatCompactCurrency(Number(v))}
                  />
                  <ChartTooltip
                    content={
                      <ChartTooltipContent
                        formatter={(value, name) => {
                          const key = String(name ?? '');
                          const label =
                            key === 'averageRwa'
                              ? 'RWA Médio'
                              : 'BDI Anualizado';
                          const color =
                            key === 'averageRwa'
                              ? 'var(--chart-2)'
                              : 'var(--chart-1)';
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
                                {formatCurrency(Number(value))}
                              </span>
                            </div>
                          );
                        }}
                      />
                    }
                  />
                  <ChartLegend content={<ChartLegendContent />} />
                  <Bar
                    yAxisId="left"
                    dataKey="averageRwa"
                    fill="var(--color-averageRwa)"
                    radius={[4, 4, 0, 0]}
                    maxBarSize={44}
                  />
                  <Bar
                    yAxisId="right"
                    dataKey="annualizedBdi"
                    fill="var(--color-annualizedBdi)"
                    radius={[4, 4, 0, 0]}
                    maxBarSize={44}
                  />
                </BarChart>
              </ChartContainer>
            </CardContent>
          </Card>

          {/* Gráfico 2: RoRWA (%) por Operação vs. Média Ponderada */}
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-semibold">
                RoRWA (%) por Operação vs. Portfólio Consolidado
              </CardTitle>
              <CardDescription className="text-xs">
                Rentabilidade ajustada ao risco individual frente à linha de
                referência ponderada do portfólio (
                <span className="font-numeric font-medium text-foreground tabular-nums">
                  {formatPercent(summary.rorwa)}
                </span>
                ).
              </CardDescription>
            </CardHeader>
            <CardContent>
              <ChartContainer
                config={RORWA_CHART_CONFIG}
                className="h-[270px] w-full aspect-auto"
              >
                <BarChart
                  data={chartData}
                  margin={{ top: 14, right: 12, left: 4, bottom: 4 }}
                >
                  <CartesianGrid vertical={false} strokeDasharray="3 3" />
                  <XAxis
                    dataKey="shortName"
                    tickLine={false}
                    axisLine={false}
                    tickMargin={8}
                    fontSize={11}
                  />
                  <YAxis
                    tickLine={false}
                    axisLine={false}
                    width={52}
                    fontSize={11}
                    tickFormatter={(v) => `${Number(v).toFixed(1)}%`}
                  />
                  <ChartTooltip
                    content={
                      <ChartTooltipContent
                        formatter={(value) => (
                          <div className="flex w-full items-center justify-between gap-4">
                            <div className="flex items-center gap-1.5">
                              <span
                                aria-hidden="true"
                                className="size-2.5 shrink-0 rounded-[2px]"
                                style={{ backgroundColor: 'var(--chart-1)' }}
                              />
                              <span className="text-muted-foreground">
                                RoRWA
                              </span>
                            </div>
                            <span className="font-numeric font-medium text-foreground tabular-nums">
                              {formatPercent(Number(value) / 100)}
                            </span>
                          </div>
                        )}
                      />
                    }
                  />
                  <ReferenceLine
                    y={Number((summary.rorwa * 100).toFixed(4))}
                    stroke="var(--chart-3)"
                    strokeWidth={2}
                    strokeDasharray="4 4"
                    label={{
                      value: `Portfólio ${formatPercent(summary.rorwa)}`,
                      position: 'insideTopRight',
                      fill: 'var(--foreground)',
                      fontSize: 11,
                    }}
                  />
                  <Bar
                    dataKey="rorwaPct"
                    fill="var(--color-rorwaPct)"
                    radius={[4, 4, 0, 0]}
                    maxBarSize={48}
                  />
                </BarChart>
              </ChartContainer>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Tabela de Operações do Portfólio */}
      <Card>
        <CardHeader className="border-b border-border">
          <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="flex items-center gap-2 text-sm font-semibold">
                <Layers className="size-4 text-muted-foreground" />
                Grade de Operações do Portfólio
              </CardTitle>
              <CardDescription className="text-xs">
                Edite Principal e Spread (% a.a.) diretamente na tabela para
                simular sensibilidade em tempo real no portfólio consolidado.
              </CardDescription>
            </div>
            <Badge
              variant="outline"
              className="w-fit font-numeric text-[11px] tabular-nums"
            >
              RWA Total: {formatCompactCurrency(summary.totalAverageRwa)}
            </Badge>
          </div>
        </CardHeader>

        <CardContent className="pt-4">
          {items.length === 0 ? (
            <div className="flex min-h-44 flex-col items-center justify-center gap-3 rounded-lg border border-dashed border-border bg-muted/20 p-8 text-center">
              <Briefcase className="size-6 text-muted-foreground/60" />
              <div className="space-y-1">
                <p className="text-sm font-medium text-foreground">
                  Nenhuma operação no portfólio
                </p>
                <p className="max-w-md text-xs text-muted-foreground">
                  Adicione uma nova operação customizada ou restaure os casos
                  Golden Master do Excel Oracle para iniciar a consolidação.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={handleRestoreOracle}
                >
                  <RotateCcw className="size-3.5" />
                  Restaurar Oracle
                </Button>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => setDialogOpen(true)}
                >
                  <Plus className="size-3.5" />
                  Nova Operação
                </Button>
              </div>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Operação</TableHead>
                  <TableHead>Segmento</TableHead>
                  <TableHead>Produto</TableHead>
                  <TableHead className="text-right">Rating</TableHead>
                  <TableHead className="text-right">Principal (R$)</TableHead>
                  <TableHead className="text-right">Prazo</TableHead>
                  <TableHead className="text-right">Spread (% a.a.)</TableHead>
                  <TableHead className="text-right">RWA Médio</TableHead>
                  <TableHead className="text-right">Part. RWA</TableHead>
                  <TableHead className="text-right">BDI Anualizado</TableHead>
                  <TableHead className="text-right">RoRWA</TableHead>
                  <TableHead className="text-right">ROAE</TableHead>
                  <TableHead className="text-right">EVA</TableHead>
                  <TableHead className="text-right">Ações</TableHead>
                </TableRow>
              </TableHeader>

              <TableBody>
                {items.map((item, idx) => {
                  const res = operations[idx];
                  const months = Math.max(1, res.monthly.length);
                  const annualizedBdi = (res.totals.bdi * 12) / months;
                  const rwaShare =
                    summary.totalAverageRwa > 0
                      ? res.totals.averageRwa / summary.totalAverageRwa
                      : 0;
                  const opSem = getRorwaSemaphore(res.totals.rorwa);
                  const opSemStyle = SEMAPHORE_STYLES[opSem.status];

                  return (
                    <TableRow key={item.id}>
                      <TableCell>
                        <div className="flex flex-col gap-0.5">
                          <span className="font-medium text-foreground">
                            {item.name}
                          </span>
                          <div className="flex items-center gap-1">
                            <Badge
                              variant="outline"
                              className={cn(
                                'h-4 px-1.5 font-mono text-[10px]',
                                APPROACH_BADGE_STYLES[
                                  res.resolvedParams.approach
                                ]
                              )}
                            >
                              {res.resolvedParams.approach}
                            </Badge>
                            {item.input.isLargeCorporate && (
                              <Badge
                                variant="secondary"
                                className="h-4 px-1.5 text-[10px]"
                              >
                                Large Corp
                              </Badge>
                            )}
                          </div>
                        </div>
                      </TableCell>

                      <TableCell className="text-xs text-muted-foreground">
                        {item.input.segment}
                      </TableCell>

                      <TableCell
                        className="max-w-[160px] truncate text-xs"
                        title={item.input.product}
                      >
                        {item.input.product}
                      </TableCell>

                      <TableCell className="text-right font-numeric text-xs tabular-nums">
                        {item.input.rating.toFixed(1)}
                      </TableCell>

                      <TableCell className="text-right">
                        <Input
                          aria-label={`Principal de ${item.name}`}
                          type="number"
                          min={1000}
                          step={100000}
                          className="ml-auto h-7 w-28 text-right font-numeric text-xs tabular-nums"
                          value={item.input.principal}
                          onChange={(e) =>
                            handleInlinePrincipalChange(item.id, e.target.value)
                          }
                        />
                      </TableCell>

                      <TableCell className="text-right font-numeric text-xs tabular-nums">
                        {item.input.termMonths}m
                      </TableCell>

                      <TableCell className="text-right">
                        <Input
                          aria-label={`Spread de ${item.name}`}
                          type="number"
                          min={0}
                          max={50}
                          step={0.05}
                          className="ml-auto h-7 w-20 text-right font-numeric text-xs tabular-nums"
                          value={Number(
                            (item.input.spreadAnnual * 100).toFixed(2)
                          )}
                          onChange={(e) =>
                            handleInlineSpreadChange(item.id, e.target.value)
                          }
                        />
                      </TableCell>

                      <TableCell className="text-right font-numeric text-xs tabular-nums">
                        {formatCurrency(res.totals.averageRwa)}
                      </TableCell>

                      <TableCell className="text-right font-numeric text-xs tabular-nums">
                        <div className="flex flex-col items-end gap-1">
                          <span>{formatPercent(rwaShare, 1)}</span>
                          <div className="h-1 w-14 overflow-hidden rounded-full bg-muted">
                            <div
                              className="h-full rounded-full bg-primary/70"
                              style={{
                                width: `${Math.min(100, Math.max(0, rwaShare * 100))}%`,
                              }}
                            />
                          </div>
                        </div>
                      </TableCell>

                      <TableCell className="text-right font-numeric text-xs tabular-nums">
                        {formatCurrency(annualizedBdi)}
                      </TableCell>

                      <TableCell className="text-right">
                        <Badge
                          variant="outline"
                          className={cn(
                            'font-numeric text-[11px] tabular-nums',
                            opSemStyle.badge
                          )}
                        >
                          {formatPercent(res.totals.rorwa)}
                        </Badge>
                      </TableCell>

                      <TableCell className="text-right font-numeric text-xs tabular-nums">
                        {formatPercent(res.totals.roae)}
                      </TableCell>

                      <TableCell
                        className={cn(
                          'text-right font-numeric text-xs font-medium tabular-nums',
                          res.totals.economicProfit >= 0
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-rose-700 dark:text-rose-400'
                        )}
                      >
                        {formatCurrency(res.totals.economicProfit)}
                      </TableCell>

                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-1">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-xs"
                            title="Duplicar operação"
                            onClick={() => handleDuplicateItem(item)}
                          >
                            <Copy className="size-3.5" />
                            <span className="sr-only">Duplicar</span>
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-xs"
                            title="Remover operação"
                            className="text-muted-foreground hover:text-destructive"
                            onClick={() => handleRemoveItem(item.id)}
                          >
                            <Trash2 className="size-3.5" />
                            <span className="sr-only">Remover</span>
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>

              <TableFooter>
                <TableRow>
                  <TableCell colSpan={4} className="font-semibold">
                    Portfólio Consolidado (Ponderado pelo RWA)
                  </TableCell>
                  <TableCell className="text-right font-numeric text-xs font-semibold tabular-nums">
                    {formatCurrency(totalPrincipal)}
                  </TableCell>
                  <TableCell className="text-right font-numeric text-xs text-muted-foreground tabular-nums">
                    —
                  </TableCell>
                  <TableCell className="text-right font-numeric text-xs text-muted-foreground tabular-nums">
                    —
                  </TableCell>
                  <TableCell className="text-right font-numeric text-xs font-semibold tabular-nums">
                    {formatCurrency(summary.totalAverageRwa)}
                  </TableCell>
                  <TableCell className="text-right font-numeric text-xs font-semibold tabular-nums">
                    100,0%
                  </TableCell>
                  <TableCell className="text-right font-numeric text-xs font-semibold tabular-nums">
                    {formatCurrency(summary.totalAnnualizedBdi)}
                  </TableCell>
                  <TableCell className="text-right">
                    <Badge
                      variant="outline"
                      className={cn(
                        'font-numeric text-[11px] font-semibold tabular-nums',
                        rorwaStyles.badge
                      )}
                    >
                      {formatPercent(summary.rorwa)}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right font-numeric text-xs font-semibold tabular-nums">
                    {formatPercent(summary.roae)}
                  </TableCell>
                  <TableCell
                    className={cn(
                      'text-right font-numeric text-xs font-semibold tabular-nums',
                      summary.totalEconomicProfit >= 0
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-rose-700 dark:text-rose-400'
                    )}
                  >
                    {formatCurrency(summary.totalEconomicProfit)}
                  </TableCell>
                  <TableCell />
                </TableRow>
              </TableFooter>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
