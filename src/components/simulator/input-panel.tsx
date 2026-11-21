"use client";

import * as React from "react";
import {
  Activity,
  AlertTriangle,
  Building2,
  CalendarClock,
  Layers,
  RotateCcw,
  Shield,
  SlidersHorizontal,
  Sparkles,
} from "lucide-react";

import oracleData from "@/data/oracle-tables.json";
import type { DerivativeAssetClass } from "@/engine/risk-and-capital";
import type { AmortizationSystem, InterestFrequency } from "@/engine/schedule";
import type { SegmentName } from "@/engine/types";
import {
  AMORTIZATION_OPTIONS,
  CREDIT_PRODUCTS,
  CURRENCY_OPTIONS,
  DERIVATIVE_ASSET_CLASSES,
  FINANCIAL_GUARANTEE_OPTIONS,
  INTEREST_FREQUENCY_OPTIONS,
  RATING_OPTIONS,
  SEGMENT_OPTIONS,
  SIMULATOR_PRESETS,
  formatCurrency,
  formatPercent,
  type FinancialGuaranteeFormSlot,
  type SimulatorFormState,
} from "@/components/simulator/types";
import { IrregularAmortizationDialog } from "@/components/simulator/irregular-amortization-dialog";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

export interface SimulatorInputPanelProps {
  value: SimulatorFormState;
  onChange: (next: SimulatorFormState) => void;
  onReset?: () => void;
}

const RATING_BY_KEY = new Map(
  oracleData.ratings.map((row) => [row.rating.toFixed(1), row])
);

const RC_TYPE_LABELS: Record<"REC" | "FULL" | "ZERO", string> = {
  REC: "REC (35,5% Notional)",
  FULL: "FULL (100% Notional)",
  ZERO: "ZERO (0% — MtM Nulo)",
};

const MISMATCH_HAIRCUT_LABEL = `+${(
  oracleData.constants.currency_mismatch_haircut * 100
).toLocaleString("pt-BR", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})}% Haircut Cambial`;

function getRatingPd(rating: number, segment: SegmentName): number {
  const row = RATING_BY_KEY.get(rating.toFixed(1));
  if (!row) return 0;
  return segment === "SCIB" ? row.pd_rwa_scib : row.pd_rwa_corporate;
}

function parseNumericInput(raw: string, fallback = 0): number {
  if (raw.trim() === "") return 0;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function getSaccrFactor(assetClass: DerivativeAssetClass): number {
  return oracleData.saccr_factors[assetClass].sf;
}

export function SimulatorInputPanel({
  value,
  onChange,
  onReset,
}: SimulatorInputPanelProps) {
  const segmentConfig = oracleData.segments[value.segment];
  const activePreset = SIMULATOR_PRESETS.find((p) => p.id === value.presetId);
  const currentRatingPd = getRatingPd(value.rating, value.segment);
  const guarantorPd = getRatingPd(
    value.personalGuarantee.guarantorRating,
    value.segment
  );

  const smeFactorPreview =
    value.turnoverBrl <= oracleData.constants.sme_factor_threshold_brl
      ? oracleData.constants.sme_factor_low
      : oracleData.constants.sme_factor_high;

  const maxGrace = Math.min(60, Math.max(0, value.termMonths - 1));
  const clampedGrace = Math.min(maxGrace, Math.max(0, value.graceMonths));

  const isDerivProduct =
    value.product === "Derivativo" || value.product.includes("+ Derivativo");
  const isPureDerivProduct = value.product === "Derivativo";
  const isDerivativeActive = isDerivProduct || value.derivative.enabled;

  const activeGuaranteesCount = value.financialGuarantees.filter(
    (g) => g.enabled && g.value > 0
  ).length;
  const hasFxMismatch = value.financialGuarantees.some(
    (g) => g.enabled && g.currency !== value.currency
  );

  // Resumo da alocação irregular para exibição na Aba Fluxo
  const irregularEntries = Object.entries(value.customAmortizations)
    .map(([m, v]) => [Number(m), Number(v)] as const)
    .filter(
      ([m, v]) =>
        Number.isInteger(m) && m >= 1 && m <= value.termMonths && v > 0
    );
  const irregularSum = irregularEntries.reduce((acc, [, v]) => acc + v, 0);
  const irregularBalanced =
    irregularEntries.length > 0 &&
    Math.abs(irregularSum - value.principal) < 0.01;

  function patch(partial: Partial<SimulatorFormState>) {
    onChange({
      ...value,
      ...partial,
    });
  }

  function handleSelectPreset(presetId: string) {
    const found = SIMULATOR_PRESETS.find((p) => p.id === presetId);
    if (!found) return;
    onChange({
      ...found.state,
      customAmortizations: { ...found.state.customAmortizations },
      financialGuarantees: [
        { ...found.state.financialGuarantees[0] },
        { ...found.state.financialGuarantees[1] },
        { ...found.state.financialGuarantees[2] },
      ],
      personalGuarantee: { ...found.state.personalGuarantee },
      derivative: { ...found.state.derivative },
    });
  }

  function handlePrincipalChange(raw: string) {
    const nextPrincipal = Math.max(0, parseNumericInput(raw, value.principal));
    const shouldSyncLimit =
      value.totalLimit <= value.principal || value.totalLimit < nextPrincipal;
    patch({
      principal: nextPrincipal,
      totalLimit: shouldSyncLimit ? nextPrincipal : value.totalLimit,
    });
  }

  function handleTermChange(nextTermRaw: number) {
    const nextTerm = Math.min(180, Math.max(1, Math.round(nextTermRaw || 1)));
    const nextMaxGrace = Math.min(60, Math.max(0, nextTerm - 1));
    const nextGrace = Math.min(value.graceMonths, nextMaxGrace);
    patch({
      termMonths: nextTerm,
      graceMonths: nextGrace,
    });
  }

  function handleGraceChange(nextGraceRaw: number) {
    const nextGrace = Math.min(
      maxGrace,
      Math.max(0, Math.round(nextGraceRaw || 0))
    );
    patch({ graceMonths: nextGrace });
  }

  function updateGuaranteeSlot(
    index: 0 | 1 | 2,
    partial: Partial<FinancialGuaranteeFormSlot>
  ) {
    const nextSlots: [
      FinancialGuaranteeFormSlot,
      FinancialGuaranteeFormSlot,
      FinancialGuaranteeFormSlot,
    ] = [
      { ...value.financialGuarantees[0] },
      { ...value.financialGuarantees[1] },
      { ...value.financialGuarantees[2] },
    ];
    nextSlots[index] = {
      ...nextSlots[index],
      ...partial,
    };
    patch({ financialGuarantees: nextSlots });
  }

  function handleProductChange(nextProduct: string) {
    const nextIsPure = nextProduct === "Derivativo";
    const nextIsDeriv =
      nextIsPure || nextProduct.includes("+ Derivativo");
    patch({
      product: nextProduct,
      derivative: nextIsDeriv
        ? {
            ...value.derivative,
            enabled: true,
            isPureDerivative: nextIsPure
              ? true
              : value.derivative.isPureDerivative,
          }
        : value.derivative,
    });
  }

  return (
    <Card className="flex h-full flex-col gap-0 py-0">
      {/* Cabeçalho & Presets Rápidos */}
      <CardHeader className="border-b px-4 py-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="size-4 text-primary" />
            <CardTitle className="text-sm font-semibold tracking-tight">
              Parâmetros (INPUT)
            </CardTitle>
            <Badge
              variant="secondary"
              className="font-mono text-[10px] uppercase"
            >
              {segmentConfig.default_model}
            </Badge>
          </div>

          {onReset && (
            <Button
              type="button"
              variant="ghost"
              size="xs"
              onClick={onReset}
              title="Restaurar padrão"
              className="text-muted-foreground hover:text-foreground"
            >
              <RotateCcw className="size-3" />
              Reset
            </Button>
          )}
        </div>

        {/* Select de Presets */}
        <div className="mt-2 space-y-2">
          <div className="space-y-1">
            <Label
              htmlFor="preset-select"
              className="flex items-center gap-1.5 text-[11px] uppercase tracking-wider text-muted-foreground"
            >
              <Sparkles className="size-3 text-primary" />
              Presets Rápidos
            </Label>
            <Select
              value={value.presetId}
              onValueChange={(next) => {
                if (next) handleSelectPreset(next);
              }}
            >
              <SelectTrigger id="preset-select" size="sm" className="w-full">
                <SelectValue placeholder="Selecione um cenário...">
                  {activePreset ? activePreset.label : value.operationName}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                {SIMULATOR_PRESETS.map((preset) => (
                  <SelectItem key={preset.id} value={preset.id}>
                    <span className="flex items-center gap-2">
                      <span className="font-medium">{preset.label}</span>
                      <Badge variant="outline" className="h-4 px-1.5 text-[10px]">
                        {preset.badge}
                      </Badge>
                    </span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Chips / Botões rápidos de 1 clique */}
          <div className="flex flex-wrap gap-1">
            {SIMULATOR_PRESETS.map((preset) => {
              const isSelected = value.presetId === preset.id;
              return (
                <Button
                  key={preset.id}
                  type="button"
                  size="sm"
                  variant={isSelected ? "secondary" : "outline"}
                  onClick={() => handleSelectPreset(preset.id)}
                  className="h-6 px-2 text-[11px] font-medium"
                  title={preset.description}
                >
                  {preset.label}
                </Button>
              );
            })}
          </div>
        </div>
      </CardHeader>

      {/* Abas de Entrada */}
      <CardContent className="flex flex-1 flex-col overflow-hidden p-0">
        <Tabs defaultValue="cadastro" className="flex flex-1 flex-col gap-0">
          <div className="border-b px-4 py-2">
            <TabsList className="grid w-full grid-cols-3">
              <TabsTrigger value="cadastro" className="text-xs">
                <Building2 className="size-3.5" />
                Cadastro
              </TabsTrigger>
              <TabsTrigger value="fluxo" className="text-xs">
                <CalendarClock className="size-3.5" />
                Fluxo
              </TabsTrigger>
              <TabsTrigger value="garantias" className="text-xs">
                <Shield className="size-3.5" />
                Garantias
                {(activeGuaranteesCount > 0 ||
                  value.personalGuarantee.enabled ||
                  isDerivativeActive) && (
                  <Badge
                    variant="secondary"
                    className="ml-0.5 h-4 min-w-4 px-1 text-[10px]"
                  >
                    {activeGuaranteesCount +
                      (value.personalGuarantee.enabled ? 1 : 0) +
                      (isDerivativeActive ? 1 : 0)}
                  </Badge>
                )}
              </TabsTrigger>
            </TabsList>
          </div>

          <ScrollArea className="flex-1">
            <div className="p-4">
              {/* ─────────────────────────────────────────────────────────────── */}
              {/* ABA 1: CADASTRO & PREÇO                                         */}
              {/* ─────────────────────────────────────────────────────────────── */}
              <TabsContent value="cadastro" className="mt-0 space-y-4">
                {/* Segmento e Rating */}
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="segment-select" className="text-xs">
                      Segmento
                    </Label>
                    <Select
                      value={value.segment}
                      onValueChange={(next) => {
                        if (next) patch({ segment: next as SegmentName });
                      }}
                    >
                      <SelectTrigger
                        id="segment-select"
                        size="sm"
                        className="w-full"
                      >
                        <SelectValue>{value.segment}</SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        {SEGMENT_OPTIONS.map((seg) => (
                          <SelectItem key={seg} value={seg}>
                            <span className="flex w-full items-center justify-between gap-2">
                              <span>{seg}</span>
                              <span className="font-mono text-[10px] text-muted-foreground">
                                {oracleData.segments[seg].default_model}
                              </span>
                            </span>
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <Label htmlFor="rating-select" className="text-xs">
                        Rating Interno
                      </Label>
                      <span className="font-mono text-[10px] tabular-nums text-muted-foreground">
                        PD {formatPercent(currentRatingPd, 2)}
                      </span>
                    </div>
                    <Select
                      value={value.rating.toFixed(1)}
                      onValueChange={(next) => {
                        if (!next) return;
                        const parsed = Number.parseFloat(next);
                        if (Number.isFinite(parsed)) {
                          patch({ rating: parsed });
                        }
                      }}
                    >
                      <SelectTrigger
                        id="rating-select"
                        size="sm"
                        className="w-full font-mono tabular-nums"
                      >
                        <SelectValue>
                          {value.rating.toFixed(1)} · PD{" "}
                          {formatPercent(currentRatingPd, 2)}
                        </SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        {RATING_OPTIONS.map((r) => {
                          const key = r.toFixed(1);
                          const pd = getRatingPd(r, value.segment);
                          return (
                            <SelectItem
                              key={key}
                              value={key}
                              className="font-mono text-xs tabular-nums"
                            >
                              {key} — PD {formatPercent(pd, 2)}
                            </SelectItem>
                          );
                        })}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                {/* Produto */}
                <div className="space-y-1.5">
                  <Label htmlFor="product-select" className="text-xs">
                    Produto
                  </Label>
                  <Select
                    value={value.product}
                    onValueChange={(next) => {
                      if (next) handleProductChange(next);
                    }}
                  >
                    <SelectTrigger
                      id="product-select"
                      size="sm"
                      className="w-full"
                    >
                      <SelectValue>{value.product}</SelectValue>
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

                {/* Moeda e Spread All-in */}
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="currency-select" className="text-xs">
                      Moeda
                    </Label>
                    <Select
                      value={value.currency}
                      onValueChange={(next) => {
                        if (next) patch({ currency: next });
                      }}
                    >
                      <SelectTrigger
                        id="currency-select"
                        size="sm"
                        className="w-full font-mono"
                      >
                        <SelectValue>{value.currency}</SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        {CURRENCY_OPTIONS.map((cur) => (
                          <SelectItem
                            key={cur}
                            value={cur}
                            className="font-mono"
                          >
                            {cur}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="spread-input" className="text-xs">
                      Spread All-in (% a.a.)
                    </Label>
                    <Input
                      id="spread-input"
                      type="number"
                      min={0}
                      max={100}
                      step="0.05"
                      value={value.spreadAnnualPct}
                      onChange={(e) =>
                        patch({
                          spreadAnnualPct: Math.max(
                            0,
                            parseNumericInput(e.target.value, 0)
                          ),
                        })
                      }
                      className="font-mono tabular-nums"
                    />
                  </div>
                </div>

                {/* Principal & Limite Total */}
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="principal-input" className="text-xs">
                      Principal ({value.currency})
                    </Label>
                    <Input
                      id="principal-input"
                      type="number"
                      min={1}
                      step="100000"
                      value={value.principal}
                      onChange={(e) => handlePrincipalChange(e.target.value)}
                      className="font-mono tabular-nums"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="limit-input" className="text-xs">
                      Limite Total ({value.currency})
                    </Label>
                    <Input
                      id="limit-input"
                      type="number"
                      min={value.principal}
                      step="100000"
                      value={value.totalLimit}
                      onChange={(e) =>
                        patch({
                          totalLimit: Math.max(
                            value.principal,
                            parseNumericInput(e.target.value, value.principal)
                          ),
                        })
                      }
                      className="font-mono tabular-nums"
                    />
                  </div>
                </div>

                {/* Fees (Upfront e Mensal) */}
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="upfront-fee-input" className="text-xs">
                      Fee Upfront ({value.currency})
                    </Label>
                    <Input
                      id="upfront-fee-input"
                      type="number"
                      min={0}
                      step="1000"
                      value={value.upfrontFee}
                      onChange={(e) =>
                        patch({
                          upfrontFee: Math.max(
                            0,
                            parseNumericInput(e.target.value, 0)
                          ),
                        })
                      }
                      className="font-mono tabular-nums"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="monthly-fee-input" className="text-xs">
                      Fee Mensal ({value.currency})
                    </Label>
                    <Input
                      id="monthly-fee-input"
                      type="number"
                      min={0}
                      step="500"
                      value={value.monthlyFee}
                      onChange={(e) =>
                        patch({
                          monthlyFee: Math.max(
                            0,
                            parseNumericInput(e.target.value, 0)
                          ),
                        })
                      }
                      className="font-mono tabular-nums"
                    />
                  </div>
                </div>

                <Separator />

                {/* Enquadramento Regulatório: Large Corporate & Elegível Pymes */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-3 rounded-lg border bg-muted/20 px-3 py-2.5">
                    <div className="space-y-0.5">
                      <Label
                        htmlFor="large-corp-switch"
                        className="text-xs font-medium"
                      >
                        Large Corporate (&gt; 500M EUR)
                      </Label>
                      <p className="text-[11px] text-muted-foreground">
                        Aplica LGD F-IRB 40% e zera CCF revolving
                      </p>
                    </div>
                    <Switch
                      id="large-corp-switch"
                      checked={value.isLargeCorporate}
                      onCheckedChange={(checked) =>
                        patch({ isLargeCorporate: checked })
                      }
                    />
                  </div>

                  <div className="space-y-2.5 rounded-lg border bg-muted/20 px-3 py-2.5">
                    <div className="flex items-center justify-between gap-3">
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-1.5">
                          <Label
                            htmlFor="sme-switch"
                            className="text-xs font-medium"
                          >
                            Elegível Pymes (SME)
                          </Label>
                          {value.applySmeFactor && (
                            <Badge
                              variant="outline"
                              className="border-emerald-500/40 bg-emerald-500/10 font-mono text-[10px] tabular-nums text-emerald-600 dark:text-emerald-400"
                            >
                              Fator {formatPercent(smeFactorPreview, 2)}
                            </Badge>
                          )}
                        </div>
                        <p className="text-[11px] text-muted-foreground">
                          Fator redutor de RWA (≤ 2,5MM BRL: 76,19% | &gt; 2,5MM: 85,00%)
                        </p>
                      </div>
                      <Switch
                        id="sme-switch"
                        checked={value.applySmeFactor}
                        onCheckedChange={(checked) =>
                          patch({ applySmeFactor: checked })
                        }
                      />
                    </div>

                    {value.applySmeFactor && (
                      <div className="grid grid-cols-2 gap-2.5 pt-1">
                        <div className="space-y-1">
                          <Label
                            htmlFor="turnover-brl-input"
                            className="text-[11px] text-muted-foreground"
                          >
                            Faturamento (BRL)
                          </Label>
                          <Input
                            id="turnover-brl-input"
                            type="number"
                            min={0}
                            step="100000"
                            value={value.turnoverBrl}
                            onChange={(e) =>
                              patch({
                                turnoverBrl: Math.max(
                                  0,
                                  parseNumericInput(e.target.value, 0)
                                ),
                              })
                            }
                            className="h-7 font-mono text-xs tabular-nums"
                          />
                        </div>
                        <div className="space-y-1">
                          <Label
                            htmlFor="turnover-eur-input"
                            className="text-[11px] text-muted-foreground"
                          >
                            Faturamento (MM EUR)
                          </Label>
                          <Input
                            id="turnover-eur-input"
                            type="number"
                            min={0}
                            step="1"
                            value={value.turnoverEur}
                            onChange={(e) =>
                              patch({
                                turnoverEur: Math.max(
                                  0,
                                  parseNumericInput(e.target.value, 0)
                                ),
                              })
                            }
                            className="h-7 font-mono text-xs tabular-nums"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </TabsContent>

              {/* ─────────────────────────────────────────────────────────────── */}
              {/* ABA 2: FLUXO                                                    */}
              {/* ─────────────────────────────────────────────────────────────── */}
              <TabsContent value="fluxo" className="mt-0 space-y-4">
                {/* Prazo (Slider + Input) */}
                <div className="space-y-2 rounded-lg border bg-muted/20 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <Label htmlFor="term-input" className="text-xs font-medium">
                      Prazo Total (meses)
                    </Label>
                    <div className="flex items-center gap-1.5">
                      <Input
                        id="term-input"
                        type="number"
                        min={1}
                        max={180}
                        step={1}
                        value={value.termMonths}
                        onChange={(e) =>
                          handleTermChange(
                            parseNumericInput(e.target.value, value.termMonths)
                          )
                        }
                        className="h-7 w-20 text-right font-mono text-xs tabular-nums"
                      />
                      <span className="text-xs text-muted-foreground">m</span>
                    </div>
                  </div>
                  <Slider
                    min={1}
                    max={180}
                    step={1}
                    value={[value.termMonths]}
                    onValueChange={(next) => {
                      const v = Array.isArray(next) ? next[0] : next;
                      if (typeof v === "number") handleTermChange(v);
                    }}
                  />
                  <div className="flex justify-between font-mono text-[10px] tabular-nums text-muted-foreground">
                    <span>1m</span>
                    <span>36m (3a)</span>
                    <span>60m (5a)</span>
                    <span>120m (10a)</span>
                    <span>180m</span>
                  </div>
                </div>

                {/* Carência (Slider + Input) */}
                <div className="space-y-2 rounded-lg border bg-muted/20 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <Label htmlFor="grace-input" className="text-xs font-medium">
                      Carência de Principal (meses)
                    </Label>
                    <div className="flex items-center gap-1.5">
                      <Input
                        id="grace-input"
                        type="number"
                        min={0}
                        max={maxGrace}
                        step={1}
                        disabled={maxGrace === 0}
                        value={clampedGrace}
                        onChange={(e) =>
                          handleGraceChange(
                            parseNumericInput(e.target.value, 0)
                          )
                        }
                        className="h-7 w-20 text-right font-mono text-xs tabular-nums"
                      />
                      <span className="text-xs text-muted-foreground">m</span>
                    </div>
                  </div>
                  <Slider
                    min={0}
                    max={maxGrace > 0 ? maxGrace : 1}
                    step={1}
                    disabled={maxGrace === 0}
                    value={[clampedGrace]}
                    onValueChange={(next) => {
                      const v = Array.isArray(next) ? next[0] : next;
                      if (typeof v === "number") handleGraceChange(v);
                    }}
                  />
                  <div className="flex justify-between font-mono text-[10px] tabular-nums text-muted-foreground">
                    <span>0m</span>
                    <span>Máx. {maxGrace}m</span>
                  </div>
                </div>

                {/* Sistema de Amortização & Frequência de Juros */}
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="amortization-select" className="text-xs">
                      Sistema de Amortização
                    </Label>
                    <Select
                      value={value.amortization}
                      onValueChange={(next) => {
                        if (next)
                          patch({ amortization: next as AmortizationSystem });
                      }}
                    >
                      <SelectTrigger
                        id="amortization-select"
                        size="sm"
                        className="w-full"
                      >
                        <SelectValue>{value.amortization}</SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        {AMORTIZATION_OPTIONS.map((opt) => (
                          <SelectItem key={opt} value={opt}>
                            {opt}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="interest-freq-select" className="text-xs">
                      Frequência de Juros
                    </Label>
                    <Select
                      value={value.interestFrequency}
                      onValueChange={(next) => {
                        if (next)
                          patch({
                            interestFrequency: next as InterestFrequency,
                          });
                      }}
                    >
                      <SelectTrigger
                        id="interest-freq-select"
                        size="sm"
                        className="w-full"
                      >
                        <SelectValue>{value.interestFrequency}</SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        {INTEREST_FREQUENCY_OPTIONS.map((opt) => (
                          <SelectItem key={opt} value={opt}>
                            {opt}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                {/* Editor Irregular */}
                {value.amortization === "Irregular" && (
                  <div className="space-y-2.5 rounded-lg border border-dashed p-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium">
                        Alocação Irregular
                      </span>
                      {irregularBalanced ? (
                        <Badge
                          variant="outline"
                          className="border-emerald-500/40 bg-emerald-500/10 text-[10px] text-emerald-600 dark:text-emerald-400"
                        >
                          {irregularEntries.length} parcelas · 100%
                        </Badge>
                      ) : (
                        <Badge
                          variant="outline"
                          className="border-amber-500/40 bg-amber-500/10 text-[10px] text-amber-600 dark:text-amber-400"
                        >
                          Fallback M{value.termMonths}
                        </Badge>
                      )}
                    </div>

                    <p className="font-mono text-[11px] tabular-nums text-muted-foreground">
                      Alocado:{" "}
                      {formatCurrency(
                        irregularBalanced ? irregularSum : value.principal,
                        value.currency
                      )}{" "}
                      / {formatCurrency(value.principal, value.currency)}
                    </p>

                    <IrregularAmortizationDialog
                      principal={value.principal}
                      termMonths={value.termMonths}
                      currency={value.currency}
                      customAmortizations={value.customAmortizations}
                      onSave={(nextMap) =>
                        patch({ customAmortizations: nextMap })
                      }
                    />
                  </div>
                )}
              </TabsContent>

              {/* ─────────────────────────────────────────────────────────────── */}
              {/* ABA 3: GARANTIAS & DERIVATIVOS                                  */}
              {/* ─────────────────────────────────────────────────────────────── */}
              <TabsContent value="garantias" className="mt-0 space-y-4">
                {/* Garantias Financeiras (3 slots em Accordion) */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs font-semibold">
                      <Layers className="size-3.5 text-primary" />
                      Garantias Financeiras (até 3)
                    </div>
                    {hasFxMismatch && (
                      <Badge
                        variant="outline"
                        className="border-amber-500/50 bg-amber-500/15 text-[10px] font-semibold text-amber-600 dark:text-amber-300"
                      >
                        <AlertTriangle className="size-3" />
                        {MISMATCH_HAIRCUT_LABEL}
                      </Badge>
                    )}
                  </div>

                  <Accordion
                    multiple
                    defaultValue={["guarantee-0"]}
                    className="rounded-lg border px-3"
                  >
                    {value.financialGuarantees.map((slot, idx) => {
                      const slotIndex = idx as 0 | 1 | 2;
                      const slotFxMismatch =
                        slot.enabled && slot.currency !== value.currency;
                      const selectedOption = FINANCIAL_GUARANTEE_OPTIONS.find(
                        (opt) => opt.name === slot.name
                      );

                      return (
                        <AccordionItem
                          key={slotIndex}
                          value={`guarantee-${slotIndex}`}
                        >
                          <AccordionTrigger className="py-2 text-xs hover:no-underline">
                            <div className="flex flex-wrap items-center gap-1.5 pr-2">
                              <span className="font-medium">
                                Garantia #{slotIndex + 1}
                              </span>
                              {slot.enabled ? (
                                <Badge
                                  variant="secondary"
                                  className="h-4 px-1.5 font-mono text-[10px] tabular-nums"
                                >
                                  {slot.currency}{" "}
                                  {slot.value.toLocaleString("pt-BR", {
                                    maximumFractionDigits: 0,
                                  })}
                                </Badge>
                              ) : (
                                <span className="text-[11px] font-normal text-muted-foreground">
                                  Inativa
                                </span>
                              )}
                              {slotFxMismatch && (
                                <Badge
                                  variant="outline"
                                  className="h-4 border-amber-500/50 bg-amber-500/15 px-1.5 text-[10px] font-semibold text-amber-600 dark:text-amber-300"
                                >
                                  {MISMATCH_HAIRCUT_LABEL}
                                </Badge>
                              )}
                            </div>
                          </AccordionTrigger>

                          <AccordionContent className="space-y-3 pb-3">
                            <div className="flex items-center justify-between">
                              <Label
                                htmlFor={`fg-enable-${slotIndex}`}
                                className="text-xs"
                              >
                                Habilitar Garantia #{slotIndex + 1}
                              </Label>
                              <Switch
                                id={`fg-enable-${slotIndex}`}
                                checked={slot.enabled}
                                onCheckedChange={(checked) =>
                                  updateGuaranteeSlot(slotIndex, {
                                    enabled: checked,
                                  })
                                }
                              />
                            </div>

                            <div className="space-y-1.5">
                              <div className="flex items-center justify-between">
                                <Label
                                  htmlFor={`fg-type-${slotIndex}`}
                                  className="text-xs"
                                >
                                  Tipo de Garantia
                                </Label>
                                {selectedOption && (
                                  <span className="font-mono text-[10px] tabular-nums text-muted-foreground">
                                    Haircut base{" "}
                                    {formatPercent(selectedOption.haircut, 1)}
                                  </span>
                                )}
                              </div>
                              <Select
                                disabled={!slot.enabled}
                                value={slot.name}
                                onValueChange={(next) => {
                                  if (next)
                                    updateGuaranteeSlot(slotIndex, {
                                      name: next,
                                    });
                                }}
                              >
                                <SelectTrigger
                                  id={`fg-type-${slotIndex}`}
                                  size="sm"
                                  className="w-full"
                                >
                                  <SelectValue>{slot.name}</SelectValue>
                                </SelectTrigger>
                                <SelectContent>
                                  {FINANCIAL_GUARANTEE_OPTIONS.map((opt) => (
                                    <SelectItem key={opt.name} value={opt.name}>
                                      <span className="flex w-full items-center justify-between gap-2">
                                        <span>{opt.name}</span>
                                        <span className="font-mono text-[10px] text-muted-foreground">
                                          HC {formatPercent(opt.haircut, 0)}
                                        </span>
                                      </span>
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </div>

                            <div className="grid grid-cols-3 gap-2">
                              <div className="col-span-2 space-y-1.5">
                                <Label
                                  htmlFor={`fg-val-${slotIndex}`}
                                  className="text-xs"
                                >
                                  Valor Nominal
                                </Label>
                                <Input
                                  id={`fg-val-${slotIndex}`}
                                  type="number"
                                  min={0}
                                  step="50000"
                                  disabled={!slot.enabled}
                                  value={slot.value}
                                  onChange={(e) =>
                                    updateGuaranteeSlot(slotIndex, {
                                      value: Math.max(
                                        0,
                                        parseNumericInput(e.target.value, 0)
                                      ),
                                    })
                                  }
                                  className="h-7 font-mono text-xs tabular-nums"
                                />
                              </div>

                              <div className="space-y-1.5">
                                <Label
                                  htmlFor={`fg-cur-${slotIndex}`}
                                  className="text-xs"
                                >
                                  Moeda
                                </Label>
                                <Select
                                  disabled={!slot.enabled}
                                  value={slot.currency}
                                  onValueChange={(next) => {
                                    if (next)
                                      updateGuaranteeSlot(slotIndex, {
                                        currency: next,
                                      });
                                  }}
                                >
                                  <SelectTrigger
                                    id={`fg-cur-${slotIndex}`}
                                    size="sm"
                                    className="w-full font-mono"
                                  >
                                    <SelectValue>{slot.currency}</SelectValue>
                                  </SelectTrigger>
                                  <SelectContent>
                                    {CURRENCY_OPTIONS.map((cur) => (
                                      <SelectItem
                                        key={cur}
                                        value={cur}
                                        className="font-mono"
                                      >
                                        {cur}
                                      </SelectItem>
                                    ))}
                                  </SelectContent>
                                </Select>
                              </div>
                            </div>

                            {slotFxMismatch && (
                              <div className="flex items-center justify-between gap-2 rounded-md border border-amber-500/40 bg-amber-500/10 px-2.5 py-1.5 text-[11px] text-amber-700 dark:text-amber-300">
                                <span>
                                  Descasamento {slot.currency} vs.{" "}
                                  {value.currency}
                                </span>
                                <Badge
                                  variant="outline"
                                  className="border-amber-500/50 bg-amber-500/15 font-mono text-[10px] font-semibold text-amber-700 dark:text-amber-200"
                                >
                                  {MISMATCH_HAIRCUT_LABEL}
                                </Badge>
                              </div>
                            )}
                          </AccordionContent>
                        </AccordionItem>
                      );
                    })}
                  </Accordion>
                </div>

                <Separator />

                {/* Garantia Pessoal (Aval / Fiança) */}
                <div className="space-y-3 rounded-lg border bg-muted/20 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="space-y-0.5">
                      <Label
                        htmlFor="personal-guarantee-switch"
                        className="text-xs font-semibold"
                      >
                        Garantia Pessoal (Aval / Fiança)
                      </Label>
                      <p className="text-[11px] text-muted-foreground">
                        Substituição de PD por tranches quando PD garantidor &lt;
                        tomador
                      </p>
                    </div>
                    <Switch
                      id="personal-guarantee-switch"
                      checked={value.personalGuarantee.enabled}
                      onCheckedChange={(checked) =>
                        patch({
                          personalGuarantee: {
                            ...value.personalGuarantee,
                            enabled: checked,
                          },
                        })
                      }
                    />
                  </div>

                  {value.personalGuarantee.enabled && (
                    <div className="grid grid-cols-2 gap-2.5 pt-1">
                      <div className="space-y-1.5">
                        <Label
                          htmlFor="pg-value-input"
                          className="text-[11px] text-muted-foreground"
                        >
                          Valor Garantido ({value.currency})
                        </Label>
                        <Input
                          id="pg-value-input"
                          type="number"
                          min={0}
                          step="100000"
                          value={value.personalGuarantee.guaranteedValue}
                          onChange={(e) =>
                            patch({
                              personalGuarantee: {
                                ...value.personalGuarantee,
                                guaranteedValue: Math.max(
                                  0,
                                  parseNumericInput(e.target.value, 0)
                                ),
                              },
                            })
                          }
                          className="h-7 font-mono text-xs tabular-nums"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between">
                          <Label
                            htmlFor="pg-rating-select"
                            className="text-[11px] text-muted-foreground"
                          >
                            Rating Garantidor
                          </Label>
                          <span className="font-mono text-[10px] tabular-nums text-muted-foreground">
                            PD {formatPercent(guarantorPd, 2)}
                          </span>
                        </div>
                        <Select
                          value={value.personalGuarantee.guarantorRating.toFixed(
                            1
                          )}
                          onValueChange={(next) => {
                            if (!next) return;
                            const parsed = Number.parseFloat(next);
                            if (Number.isFinite(parsed)) {
                              patch({
                                personalGuarantee: {
                                  ...value.personalGuarantee,
                                  guarantorRating: parsed,
                                },
                              });
                            }
                          }}
                        >
                          <SelectTrigger
                            id="pg-rating-select"
                            size="sm"
                            className="w-full font-mono text-xs tabular-nums"
                          >
                            <SelectValue>
                              {value.personalGuarantee.guarantorRating.toFixed(
                                1
                              )}{" "}
                              · {formatPercent(guarantorPd, 2)}
                            </SelectValue>
                          </SelectTrigger>
                          <SelectContent>
                            {RATING_OPTIONS.map((r) => {
                              const key = r.toFixed(1);
                              const pd = getRatingPd(r, value.segment);
                              return (
                                <SelectItem
                                  key={key}
                                  value={key}
                                  className="font-mono text-xs tabular-nums"
                                >
                                  {key} — PD {formatPercent(pd, 2)}
                                </SelectItem>
                              );
                            })}
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                  )}
                </div>

                <Separator />

                {/* Derivativos SA-CCR */}
                <div className="space-y-3 rounded-lg border bg-muted/20 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-1.5">
                        <Activity className="size-3.5 text-primary" />
                        <Label
                          htmlFor="derivative-switch"
                          className="text-xs font-semibold"
                        >
                          Derivativos SA-CCR
                        </Label>
                        {isDerivProduct && (
                          <Badge
                            variant="secondary"
                            className="h-4 px-1.5 text-[10px]"
                          >
                            Automático
                          </Badge>
                        )}
                      </div>
                      <p className="text-[11px] text-muted-foreground">
                        EAD = 1,4 × (RC + Add-On supervisório)
                      </p>
                    </div>
                    <Switch
                      id="derivative-switch"
                      checked={isDerivativeActive}
                      disabled={isDerivProduct}
                      onCheckedChange={(checked) =>
                        patch({
                          derivative: {
                            ...value.derivative,
                            enabled: checked,
                          },
                        })
                      }
                    />
                  </div>

                  {isDerivativeActive && (
                    <div className="space-y-3 pt-1">
                      <div className="space-y-1.5">
                        <Label
                          htmlFor="deriv-asset-select"
                          className="text-xs"
                        >
                          Classe de Ativo (SF Regulatório)
                        </Label>
                        <Select
                          value={value.derivative.assetClass}
                          onValueChange={(next) => {
                            if (next)
                              patch({
                                derivative: {
                                  ...value.derivative,
                                  assetClass: next as DerivativeAssetClass,
                                },
                              });
                          }}
                        >
                          <SelectTrigger
                            id="deriv-asset-select"
                            size="sm"
                            className="w-full"
                          >
                            <SelectValue>
                              {value.derivative.assetClass} — SF{" "}
                              {formatPercent(
                                getSaccrFactor(value.derivative.assetClass),
                                2
                              )}
                            </SelectValue>
                          </SelectTrigger>
                          <SelectContent>
                            {DERIVATIVE_ASSET_CLASSES.map((cls) => (
                              <SelectItem key={cls} value={cls}>
                                <span className="flex w-full items-center justify-between gap-2">
                                  <span>{cls}</span>
                                  <span className="font-mono text-[10px] tabular-nums text-muted-foreground">
                                    SF {formatPercent(getSaccrFactor(cls), 2)}
                                  </span>
                                </span>
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>

                      <div className="flex items-center justify-between gap-2 rounded-md border bg-background/60 px-2.5 py-2">
                        <div className="space-y-0.5">
                          <Label
                            htmlFor="pure-deriv-switch"
                            className="text-xs"
                          >
                            Derivativo Puro (zera RWA Op.)
                          </Label>
                          <p className="text-[10px] text-muted-foreground">
                            Isenta a parcela de RWA Operacional na simulação
                          </p>
                        </div>
                        <Switch
                          id="pure-deriv-switch"
                          checked={
                            isPureDerivProduct ||
                            value.derivative.isPureDerivative
                          }
                          disabled={isPureDerivProduct}
                          onCheckedChange={(checked) =>
                            patch({
                              derivative: {
                                ...value.derivative,
                                isPureDerivative: checked,
                              },
                            })
                          }
                        />
                      </div>

                      <div className="space-y-1.5">
                        <Label htmlFor="rc-type-select" className="text-xs">
                          Tipo de Replacement Cost (RC)
                        </Label>
                        <Select
                          value={value.derivative.derivativeType}
                          onValueChange={(next) => {
                            if (
                              next === "REC" ||
                              next === "FULL" ||
                              next === "ZERO"
                            ) {
                              patch({
                                derivative: {
                                  ...value.derivative,
                                  derivativeType: next,
                                },
                              });
                            }
                          }}
                        >
                          <SelectTrigger
                            id="rc-type-select"
                            size="sm"
                            className="w-full"
                          >
                            <SelectValue>
                              {RC_TYPE_LABELS[value.derivative.derivativeType]}
                            </SelectValue>
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="REC">
                              {RC_TYPE_LABELS.REC}
                            </SelectItem>
                            <SelectItem value="FULL">
                              {RC_TYPE_LABELS.FULL}
                            </SelectItem>
                            <SelectItem value="ZERO">
                              {RC_TYPE_LABELS.ZERO}
                            </SelectItem>
                          </SelectContent>
                        </Select>
                      </div>

                      <div className="grid grid-cols-2 gap-2.5">
                        <div className="space-y-1">
                          <Label
                            htmlFor="rc-override-input"
                            className="text-[11px] text-muted-foreground"
                          >
                            RC / MtM (opcional)
                          </Label>
                          <Input
                            id="rc-override-input"
                            type="number"
                            min={0}
                            step="10000"
                            placeholder="Automático"
                            value={value.derivative.replacementCostOverride}
                            onChange={(e) =>
                              patch({
                                derivative: {
                                  ...value.derivative,
                                  replacementCostOverride: e.target.value,
                                },
                              })
                            }
                            className="h-7 font-mono text-xs tabular-nums"
                          />
                        </div>

                        <div className="space-y-1">
                          <Label
                            htmlFor="notional-override-input"
                            className="text-[11px] text-muted-foreground"
                          >
                            Notional (opcional)
                          </Label>
                          <Input
                            id="notional-override-input"
                            type="number"
                            min={0}
                            step="100000"
                            placeholder="Saldo Devedor"
                            value={value.derivative.notionalOverride}
                            onChange={(e) =>
                              patch({
                                derivative: {
                                  ...value.derivative,
                                  notionalOverride: e.target.value,
                                },
                              })
                            }
                            className="h-7 font-mono text-xs tabular-nums"
                          />
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </TabsContent>
            </div>
          </ScrollArea>
        </Tabs>
      </CardContent>
    </Card>
  );
}
