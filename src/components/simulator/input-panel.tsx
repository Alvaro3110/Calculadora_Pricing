"use client";

import * as React from "react";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  RotateCcw,
  Shield,
  SlidersHorizontal,
  Sparkles,
  Wallet,
} from "lucide-react";

import oracleData from "@/data/oracle-tables.json";
import { UI_VISIBILITY, formatProductLabel } from "@/lib/ui-visibility";
import { resolveRwaApproach } from "@/engine/calculator";
import {
  calculateDerivativeEAD,
  type DerivativeAssetClass,
} from "@/engine/risk-and-capital";
import type { AmortizationSystem, InterestFrequency } from "@/engine/schedule";
import type { SegmentName } from "@/engine/types";
import {
  AccountingInput,
  formatAccountingCurrency,
} from "@/components/simulator/accounting-input";
import { IrregularAmortizationDialog } from "@/components/simulator/irregular-amortization-dialog";
import {
  SearchableSelect,
  type SearchableSelectOption,
} from "@/components/simulator/searchable-select";
import {
  AMORTIZATION_OPTIONS,
  VISIBLE_CREDIT_PRODUCTS,
  CURRENCY_OPTIONS,
  DERIVATIVE_ASSET_CLASSES,
  FINANCIAL_GUARANTEE_OPTIONS,
  INTEREST_FREQUENCY_OPTIONS,
  RATING_OPTIONS,
  VISIBLE_SEGMENT_OPTIONS,
  VISIBLE_SIMULATOR_PRESETS,
  formStateToOperationInput,
  formatCompactCurrency,
  formatPercent,
  type FinancialGuaranteeFormSlot,
  type SimulatorFormState,
} from "@/components/simulator/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Switch } from "@/components/ui/switch";

export interface SimulatorInputPanelProps {
  value: SimulatorFormState;
  onChange: (next: SimulatorFormState) => void;
  onReset?: () => void;
  onCalculate?: () => void;
}

const RATING_BY_KEY = new Map(
  oracleData.ratings.map((row) => [row.rating.toFixed(1), row])
);

const NON_FINANCIAL_GUARANTEES = oracleData.non_financial_guarantees;

const CURRENCY_LABELS: Record<string, string> = {
  BRL: "BRL · Real",
  USD: "USD · Dólar",
  EUR: "EUR · Euro",
  GBP: "GBP · Libra",
  CHF: "CHF · Franco Suíço",
  JPY: "JPY · Iene",
};

const PRODUCT_GROUP_ORDER = [
  "Crédito & Capital de Giro",
  "Comex & Mercado de Capitais",
  "Fianças",
  "Derivativos & Estruturados",
  "Longo Prazo, Agro & Imobiliário",
  "Outros Produtos",
] as const;

function getProductGroup(name: string): string {
  if (
    name === "Derivativo" ||
    name.includes("+ Derivativo") ||
    name.includes("Estruturad")
  ) {
    return "Derivativos & Estruturados";
  }
  if (name.startsWith("Fiança")) {
    return "Fianças";
  }
  if (
    [
      "ACC",
      "Comex",
      "Carta de Crédito (Créditos documentários)",
      "Debentures / Nota Promissória",
      "FRN",
      "Internegócio Uruguai",
    ].includes(name)
  ) {
    return "Comex & Mercado de Capitais";
  }
  if (
    [
      "BNDES",
      "FINAME Materiais",
      "CPR",
      "NCE",
      "Leasing",
      "Plano Empresário / Imobiliário",
      "Rural",
      "Ciclo Estendido (Negócios Imobiliário)",
    ].includes(name)
  ) {
    return "Longo Prazo, Agro & Imobiliário";
  }
  return "Crédito & Capital de Giro";
}

const PRODUCT_SELECT_OPTIONS: SearchableSelectOption[] = [...VISIBLE_CREDIT_PRODUCTS]
  .sort((a, b) => {
    const ga = PRODUCT_GROUP_ORDER.indexOf(
      getProductGroup(a) as (typeof PRODUCT_GROUP_ORDER)[number]
    );
    const gb = PRODUCT_GROUP_ORDER.indexOf(
      getProductGroup(b) as (typeof PRODUCT_GROUP_ORDER)[number]
    );
    if (ga !== gb) return ga - gb;
    return a.localeCompare(b, "pt-BR");
  })
  .map((prod) => ({
    value: prod,
    label: formatProductLabel(prod),
    searchText: prod,
    group: getProductGroup(prod),
  }));

const FINANCIAL_GUARANTEE_SELECT_OPTIONS: SearchableSelectOption[] =
  FINANCIAL_GUARANTEE_OPTIONS.map((opt) => ({
    value: opt.name,
    label: opt.name,
    badge: `HC ${(opt.haircut * 100).toLocaleString("pt-BR", {
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    })}%`,
  }));

const NON_FINANCIAL_GUARANTEE_SELECT_OPTIONS: SearchableSelectOption[] = [
  { value: "Nenhuma", label: "Nenhuma" },
  ...NON_FINANCIAL_GUARANTEES.map((g) => ({
    value: g.name,
    label: g.name,
    badge: `LGD ${(g.lgd * 100).toLocaleString("pt-BR", {
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    })}%`,
  })),
];

// PTAX EUR extraído da aba PTAX_COE_PROXY (2ª entrada da tabela currencies do Oracle: 6,437672 BRL/EUR)
const PTAX_EUR_BRL = Object.values(oracleData.currencies)[1] ?? 6.437672;

const MISMATCH_HAIRCUT = oracleData.constants.currency_mismatch_haircut;

const MISMATCH_HAIRCUT_LABEL = `+${(MISMATCH_HAIRCUT * 100).toLocaleString(
  "pt-BR",
  {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }
)}% FX`;

const RC_TYPE_LABELS: Record<"REC" | "FULL" | "ZERO", string> = {
  REC: "REC/EPE (35,5%)",
  FULL: "FULL (100%)",
  ZERO: "ZERO (0%)",
};

// Classes padronizadas do Grid Financeiro (Etapa 1 em 2 colunas largas)
const SECTION_HEADER_CLS =
  "flex items-center justify-between rounded-md bg-muted/60 px-3 py-1.5 text-xs font-semibold uppercase tracking-wide text-foreground";

const KV_ROW_CLS =
  "grid grid-cols-1 items-center gap-1.5 border-b border-border/40 py-2 @sm:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] @sm:gap-3";

const EDITABLE_INPUT_CLS =
  "h-9 w-full border-input bg-background text-right font-mono text-xs tabular-nums shadow-2xs transition-colors hover:border-foreground/30 focus-visible:border-[#CC092F] focus-visible:ring-[#CC092F]/15 dark:bg-card";

const EDITABLE_SELECT_CLS =
  "h-9 data-[size=default]:h-9 w-full border-input bg-background text-xs shadow-2xs transition-colors hover:border-foreground/30 focus-visible:border-[#CC092F] focus-visible:ring-[#CC092F]/15 dark:bg-card";

const DERIVED_VALUE_CLS =
  "truncate text-right text-xs font-medium tabular-nums text-muted-foreground";

function getRatingPd(rating: number, segment: SegmentName): number {
  const row = RATING_BY_KEY.get(rating.toFixed(1));
  if (!row) return 0;
  return segment === "SCIB" ? row.pd_rwa_scib : row.pd_rwa_corporate;
}

function getSaccrFactor(assetClass: DerivativeAssetClass): number {
  return oracleData.saccr_factors[assetClass].sf;
}

function parseOptionalOverride(raw: string): number | null {
  if (raw.trim() === "") return null;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : null;
}

function formatEurCompact(eurAmount: number): string {
  if (!Number.isFinite(eurAmount) || eurAmount <= 0) return "€ 0";
  if (eurAmount >= 1_000_000) {
    return `€ ${(eurAmount / 1_000_000).toLocaleString("pt-BR", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })} MM`;
  }
  if (eurAmount >= 1_000) {
    return `€ ${(eurAmount / 1_000).toLocaleString("pt-BR", {
      minimumFractionDigits: 1,
      maximumFractionDigits: 1,
    })}k`;
  }
  return `€ ${eurAmount.toLocaleString("pt-BR", {
    maximumFractionDigits: 0,
  })}`;
}

function SectionHeader({
  icon,
  title,
  badge,
}: {
  icon?: React.ReactNode;
  title: string;
  badge?: React.ReactNode;
}) {
  return (
    <div className={SECTION_HEADER_CLS}>
      <span className="flex items-center gap-1.5">
        {icon}
        <span>{title}</span>
      </span>
      {badge}
    </div>
  );
}

function KvRow({
  label,
  htmlFor,
  hint,
  rangeHint,
  children,
}: {
  label: string;
  htmlFor?: string;
  hint?: string;
  rangeHint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={KV_ROW_CLS}>
      <div className="flex min-w-0 items-center gap-1.5">
        {htmlFor ? (
          <Label
            htmlFor={htmlFor}
            className="block truncate text-xs font-normal text-foreground"
            title={hint ?? label}
          >
            {label}
          </Label>
        ) : (
          <span
            className="block truncate text-xs text-muted-foreground"
            title={hint ?? label}
          >
            {label}
          </span>
        )}
        {rangeHint && (
          <span className="shrink-0 font-mono text-[10px] tabular-nums text-muted-foreground">
            {rangeHint}
          </span>
        )}
      </div>
      <div className="flex min-w-0 items-center justify-end">{children}</div>
    </div>
  );
}

export function SimulatorInputPanel({
  value,
  onChange,
  onReset,
  onCalculate,
}: SimulatorInputPanelProps) {
  const [nonFinGuaranteeName, setNonFinGuaranteeName] =
    React.useState<string>("Nenhuma");

  const segmentConfig = oracleData.segments[value.segment];
  const guarantorPd = getRatingPd(
    value.personalGuarantee.guarantorRating,
    value.segment
  );

  // Campos derivados calculados exclusivamente a partir do Oracle e motor
  const opInputPreview = React.useMemo(
    () => formStateToOperationInput(value),
    [value]
  );

  const resolvedApproach = React.useMemo(
    () => resolveRwaApproach(opInputPreview, segmentConfig.default_model),
    [opInputPreview, segmentConfig.default_model]
  );

  const derivedTurnoverEur =
    value.turnoverBrl > 0 ? value.turnoverBrl / PTAX_EUR_BRL : 0;

  const derivedPorte = value.isLargeCorporate
    ? "Large Corporate"
    : value.applySmeFactor
      ? "SME (Pymes)"
      : "Padrão";

  const isMrg = value.segment === "SCIB" || value.isLargeCorporate;

  const smeFactorPreview =
    value.turnoverBrl <= oracleData.constants.sme_factor_threshold_brl
      ? oracleData.constants.sme_factor_low
      : oracleData.constants.sme_factor_high;

  const maxGrace = Math.max(0, value.termMonths - 1);
  const clampedGrace = Math.min(maxGrace, Math.max(0, value.graceMonths));

  // Exibição estritamente condicional para produtos derivativos
  const isDerivProduct =
    value.product === "Derivativo" || value.product.includes("+ Derivativo");
  const isPureDerivProduct = value.product === "Derivativo";

  const derivPreview = React.useMemo(() => {
    if (!isDerivProduct) return null;
    const rcParsed = parseOptionalOverride(
      value.derivative.replacementCostOverride
    );
    const notionalParsed = parseOptionalOverride(
      value.derivative.notionalOverride
    );

    return calculateDerivativeEAD({
      notional:
        notionalParsed !== null && notionalParsed >= 0
          ? notionalParsed
          : Math.max(1, value.principal),
      assetClass: value.derivative.assetClass,
      month: 1,
      termMonths: Math.max(1, value.termMonths),
      replacementCost: rcParsed !== null ? rcParsed : undefined,
      derivativeType: value.derivative.derivativeType,
    });
  }, [isDerivProduct, value.derivative, value.principal, value.termMonths]);

  // Cálculos derivados de garantias para badges e linhas read-only
  const financialGuaranteeDetails = React.useMemo(() => {
    return value.financialGuarantees.map((slot) => {
      const opt = FINANCIAL_GUARANTEE_OPTIONS.find((o) => o.name === slot.name);
      const baseHaircut = opt?.haircut ?? 0;
      const fxMismatch = slot.enabled && slot.currency !== value.currency;
      const totalHaircut = Math.min(
        1,
        baseHaircut + (fxMismatch ? MISMATCH_HAIRCUT : 0)
      );
      const mitigationValue =
        slot.enabled && slot.value > 0
          ? slot.value * Math.max(0, 1 - totalHaircut)
          : 0;
      return {
        baseHaircut,
        fxMismatch,
        totalHaircut,
        mitigationValue,
      };
    });
  }, [value.financialGuarantees, value.currency]);

  const activeFinancialCount = value.financialGuarantees.filter(
    (g) => g.enabled && g.value > 0
  ).length;
  const activePersonalCount =
    value.personalGuarantee.enabled &&
    value.personalGuarantee.guaranteedValue > 0
      ? 1
      : 0;
  const totalActiveGuarantees = activeFinancialCount + activePersonalCount;

  const totalFinancialMitigation = financialGuaranteeDetails.reduce(
    (acc, item) => acc + item.mitigationValue,
    0
  );
  const hasFxMismatch = financialGuaranteeDetails.some((d) => d.fxMismatch);

  const selectedNonFinGuarantee = NON_FINANCIAL_GUARANTEES.find(
    (g) => g.name === nonFinGuaranteeName
  );

  const totalFees =
    Math.max(0, value.upfrontFee) +
    Math.max(0, value.monthlyFee) * Math.max(1, value.termMonths);

  // Resumo da alocação irregular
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
    const found = VISIBLE_SIMULATOR_PRESETS.find((p) => p.id === presetId);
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

  function handlePrincipalChange(nextPrincipalRaw: number) {
    const nextPrincipal = Math.max(1, nextPrincipalRaw);
    const shouldSyncLimit =
      value.totalLimit <= value.principal || value.totalLimit < nextPrincipal;
    patch({
      principal: nextPrincipal,
      totalLimit: shouldSyncLimit ? nextPrincipal : value.totalLimit,
    });
  }

  function handleTurnoverBrlChange(nextTurnoverBrlRaw: number) {
    const nextTurnoverBrl = Math.max(0, nextTurnoverBrlRaw);
    const nextTurnoverEurMm = Number(
      (nextTurnoverBrl / PTAX_EUR_BRL / 1_000_000).toFixed(2)
    );
    patch({
      turnoverBrl: nextTurnoverBrl,
      turnoverEur: nextTurnoverEurMm,
    });
  }

  function handleTermChange(nextTermRaw: number) {
    const nextTerm = Math.min(180, Math.max(1, Math.round(nextTermRaw || 1)));
    const nextMaxGrace = Math.max(0, nextTerm - 1);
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
    const nextIsDeriv = nextIsPure || nextProduct.includes("+ Derivativo");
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
        : {
            ...value.derivative,
            enabled: false,
            isPureDerivative: false,
          },
    });
  }

  const guaranteesSummaryLabel =
    totalActiveGuarantees > 0
      ? totalFinancialMitigation > 0
        ? `${totalActiveGuarantees} ${
            totalActiveGuarantees === 1 ? "ativa" : "ativas"
          } · Mitigação ${formatCompactCurrency(totalFinancialMitigation)}`
        : `${totalActiveGuarantees} ${
            totalActiveGuarantees === 1 ? "ativa" : "ativas"
          }`
      : "Nenhuma";

  const spreadFormatted = `${value.spreadAnnualPct.toLocaleString("pt-BR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}% a.a.`;

  return (
    <div className="space-y-5">
      {/* ─────────────────────────────────────────────────────────────────── */}
      {/* CABEÇALHO & CENÁRIOS RÁPIDOS (5 BOTÕES EM LINHA HORIZONTAL)         */}
      {/* ─────────────────────────────────────────────────────────────────── */}
      {UI_VISIBILITY.showQuickScenarios && (
      <Card className="gap-0 py-0">
        <CardContent className="space-y-3 px-4 py-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <SlidersHorizontal className="size-4 text-primary" />
              <h2 className="text-sm font-semibold tracking-tight text-foreground">
                Parâmetros da Operação
              </h2>
              <Badge
                variant="secondary"
                className="h-5 px-2 font-mono text-[11px] tabular-nums uppercase"
              >
                {resolvedApproach}
              </Badge>
            </div>

            <div className="flex items-center gap-3">
              {onReset && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={onReset}
                  title="Restaurar padrão"
                  className="h-7 gap-1 px-2 text-xs text-muted-foreground hover:text-foreground"
                >
                  <RotateCcw className="size-3.5" />
                  Reset
                </Button>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="flex items-center gap-1 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
              <Sparkles className="size-3 text-primary" />
              Cenários Rápidos:
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              {VISIBLE_SIMULATOR_PRESETS.map((preset) => {
                const isSelected = value.presetId === preset.id;
                return (
                  <Button
                    key={preset.id}
                    type="button"
                    size="xs"
                    variant={isSelected ? "default" : "outline"}
                    aria-pressed={isSelected}
                    onClick={() => handleSelectPreset(preset.id)}
                    className={
                      isSelected
                        ? "h-7 border-[#CC092F] bg-[#CC092F] px-2.5 text-xs font-medium text-white hover:bg-[#B8082A]"
                        : "h-7 px-2.5 text-xs font-medium"
                    }
                    title={preset.description}
                  >
                    {preset.label}
                  </Button>
                );
              })}
            </div>
          </div>
        </CardContent>
      </Card>
      )}

      {/* ─────────────────────────────────────────────────────────────────── */}
      {/* GRID 2 COLUNAS LARGAS NO DESKTOP                                    */}
      {/* ─────────────────────────────────────────────────────────────────── */}
      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-2">
        {/* ═══════════════════════════════════════════════════════════════ */}
        {/* COLUNA ESQUERDA: CADASTRO → PRECIFICAÇÃO → FLUXO                */}
        {/* ═══════════════════════════════════════════════════════════════ */}
        <Card className="min-w-0 gap-0 py-0">
          <CardContent className="@container space-y-5 p-4">
            {/* SEÇÃO 1: CADASTRO */}
            <section className="space-y-0.5" aria-label="Cadastro">
              <SectionHeader title="Cadastro" />

              <KvRow label="Segmento" htmlFor="segment-select">
                <Select
                  value={value.segment}
                  onValueChange={(next) => {
                    if (next) patch({ segment: next as SegmentName });
                  }}
                >
                  <SelectTrigger
                    id="segment-select"
                    className={EDITABLE_SELECT_CLS}
                  >
                    <SelectValue>{value.segment}</SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {VISIBLE_SEGMENT_OPTIONS.map((seg) => (
                      <SelectItem key={seg} value={seg} className="text-xs">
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
              </KvRow>

              <KvRow label="Rating Interno" htmlFor="rating-select">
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
                    className={`${EDITABLE_SELECT_CLS} font-mono tabular-nums`}
                  >
                    <SelectValue>{value.rating.toFixed(1)}</SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {RATING_OPTIONS.map((r) => {
                      const key = r.toFixed(1);
                      return (
                        <SelectItem
                          key={key}
                          value={key}
                          className="font-mono text-xs tabular-nums"
                        >
                          {key}
                        </SelectItem>
                      );
                    })}
                  </SelectContent>
                </Select>
              </KvRow>

              <KvRow label="Produto" htmlFor="product-select">
                <SearchableSelect
                  id="product-select"
                  layout="list"
                  value={value.product}
                  options={PRODUCT_SELECT_OPTIONS}
                  searchPlaceholder="Buscar produto (ex: Giro, Fiança, Debenture)..."
                  emptyText="Nenhum produto encontrado"
                  onValueChange={handleProductChange}
                />
              </KvRow>

              <KvRow label="Faturamento (BRL)" htmlFor="turnover-brl-input">
                <AccountingInput
                  id="turnover-brl-input"
                  mode="currency"
                  currency="BRL"
                  min={0}
                  value={value.turnoverBrl}
                  onValueChange={handleTurnoverBrlChange}
                  className={EDITABLE_INPUT_CLS}
                />
              </KvRow>

              {UI_VISIBILITY.showAdvancedRegistration && (
                <>
              <KvRow
                label="Large Corporate (> 500M EUR)"
                htmlFor="large-corp-switch"
                hint="Aplica LGD F-IRB 40% e zera CCF revolving"
              >
                <Switch
                  id="large-corp-switch"
                  checked={value.isLargeCorporate}
                  onCheckedChange={(checked) =>
                    patch({ isLargeCorporate: checked })
                  }
                />
              </KvRow>

              <KvRow
                label="Elegível Pymes (SME)"
                htmlFor="sme-switch"
                hint="Fator redutor de RWA (≤ 2,5MM BRL: 76,19% | > 2,5MM: 85,00%)"
              >
                <div className="flex items-center gap-1.5">
                  {value.applySmeFactor && (
                    <Badge
                      variant="outline"
                      className="h-4 border-emerald-500/40 bg-emerald-500/10 px-1 font-mono text-[10px] tabular-nums text-emerald-600 dark:text-emerald-400"
                    >
                      {formatPercent(smeFactorPreview, 2)}
                    </Badge>
                  )}
                  <Switch
                    id="sme-switch"
                    checked={value.applySmeFactor}
                    onCheckedChange={(checked) =>
                      patch({ applySmeFactor: checked })
                    }
                  />
                </div>
              </KvRow>

              {/* Campos Derivados / Automáticos (Read-Only) */}
              <KvRow label="Porte">
                <span className={DERIVED_VALUE_CLS}>{derivedPorte}</span>
              </KvRow>

              <KvRow label="Classificação">
                <span className={DERIVED_VALUE_CLS}>{resolvedApproach}</span>
              </KvRow>

              <KvRow label="é MRG?">
                <span className={DERIVED_VALUE_CLS}>
                  {isMrg ? "Sim" : "Não"}
                </span>
              </KvRow>

              <KvRow
                label="Faturamento em EUR"
                hint={`Calculado via PTAX EUR (${PTAX_EUR_BRL.toLocaleString(
                  "pt-BR",
                  { minimumFractionDigits: 4, maximumFractionDigits: 4 }
                )} BRL/EUR)`}
              >
                <span className={DERIVED_VALUE_CLS}>
                  {formatEurCompact(derivedTurnoverEur)}
                </span>
              </KvRow>
                </>
              )}
            </section>

            {/* SEÇÃO 2: PRECIFICAÇÃO */}
            <section className="space-y-0.5" aria-label="Precificação">
              <SectionHeader title="Precificação" />

              <KvRow label="Moeda" htmlFor="currency-select">
                <Select
                  value={value.currency}
                  onValueChange={(next) => {
                    if (next) patch({ currency: next });
                  }}
                >
                  <SelectTrigger
                    id="currency-select"
                    className={`${EDITABLE_SELECT_CLS} font-mono`}
                  >
                    <SelectValue>{value.currency}</SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {CURRENCY_OPTIONS.map((cur) => (
                      <SelectItem
                        key={cur}
                        value={cur}
                        className="font-mono text-xs"
                      >
                        {CURRENCY_LABELS[cur] ?? cur}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </KvRow>

              <KvRow
                label={`Principal (${value.currency})`}
                htmlFor="principal-input"
              >
                <AccountingInput
                  id="principal-input"
                  mode="currency"
                  currency={value.currency}
                  min={1}
                  value={value.principal}
                  onValueChange={handlePrincipalChange}
                  className={EDITABLE_INPUT_CLS}
                />
              </KvRow>

              <KvRow
                label={`Limite Total (${value.currency})`}
                htmlFor="limit-input"
              >
                <AccountingInput
                  id="limit-input"
                  mode="currency"
                  currency={value.currency}
                  min={value.principal}
                  value={value.totalLimit}
                  onValueChange={(next) =>
                    patch({
                      totalLimit: Math.max(value.principal, next),
                    })
                  }
                  className={EDITABLE_INPUT_CLS}
                />
              </KvRow>

              <KvRow label="Spread All-in (% a.a.)" htmlFor="spread-input">
                <AccountingInput
                  id="spread-input"
                  mode="percent"
                  min={0}
                  max={100}
                  value={value.spreadAnnualPct}
                  onValueChange={(next) =>
                    patch({
                      spreadAnnualPct: Math.max(0, next),
                    })
                  }
                  className={EDITABLE_INPUT_CLS}
                />
              </KvRow>
            </section>

            {/* SEÇÃO 3: FLUXO */}
            <section className="space-y-0.5" aria-label="Fluxo">
              <SectionHeader title="Fluxo" />

              <KvRow
                label="Prazo Total (meses)"
                htmlFor="term-input"
                rangeHint="1–180m"
              >
                <AccountingInput
                  id="term-input"
                  mode="integer"
                  min={1}
                  max={180}
                  value={value.termMonths}
                  onValueChange={handleTermChange}
                  className={EDITABLE_INPUT_CLS}
                />
              </KvRow>

              <KvRow
                label="Carência (meses)"
                htmlFor="grace-input"
                rangeHint={`0–${maxGrace}m`}
              >
                <AccountingInput
                  id="grace-input"
                  mode="integer"
                  min={0}
                  max={maxGrace}
                  disabled={maxGrace === 0}
                  value={clampedGrace}
                  onValueChange={handleGraceChange}
                  className={EDITABLE_INPUT_CLS}
                />
              </KvRow>

              <KvRow label="Amortização" htmlFor="amortization-select">
                <Select
                  value={value.amortization}
                  onValueChange={(next) => {
                    if (next)
                      patch({ amortization: next as AmortizationSystem });
                  }}
                >
                  <SelectTrigger
                    id="amortization-select"
                    className={EDITABLE_SELECT_CLS}
                  >
                    <SelectValue>{value.amortization}</SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {AMORTIZATION_OPTIONS.map((opt) => (
                      <SelectItem key={opt} value={opt} className="text-xs">
                        {opt}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </KvRow>

              <KvRow label="Frequência de Juros" htmlFor="interest-freq-select">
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
                    className={EDITABLE_SELECT_CLS}
                  >
                    <SelectValue>{value.interestFrequency}</SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {INTEREST_FREQUENCY_OPTIONS.map((opt) => (
                      <SelectItem key={opt} value={opt} className="text-xs">
                        {opt}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </KvRow>

              {/* Editor Irregular (condicional) */}
              {value.amortization === "Irregular" && (
                <div className="mt-2 space-y-2 rounded-md border border-dashed p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium">
                      Alocação Irregular
                    </span>
                    {irregularBalanced ? (
                      <Badge
                        variant="outline"
                        className="h-4 border-emerald-500/40 bg-emerald-500/10 px-1.5 text-[10px] tabular-nums text-emerald-600 dark:text-emerald-400"
                      >
                        {irregularEntries.length} parcelas · 100%
                      </Badge>
                    ) : (
                      <Badge
                        variant="outline"
                        className="h-4 border-amber-500/40 bg-amber-500/10 px-1.5 text-[10px] tabular-nums text-amber-600 dark:text-amber-400"
                      >
                        Fallback M{value.termMonths}
                      </Badge>
                    )}
                  </div>

                  <p className="font-mono text-[11px] tabular-nums text-muted-foreground">
                    Alocado:{" "}
                    {formatAccountingCurrency(
                      irregularBalanced ? irregularSum : value.principal,
                      value.currency
                    )}{" "}
                    / {formatAccountingCurrency(value.principal, value.currency)}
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
            </section>
          </CardContent>
        </Card>

        {/* ═══════════════════════════════════════════════════════════════ */}
        {/* COLUNA DIREITA: GARANTIAS → RECEITA LIVRE DE RISCO → SA-CCR     */}
        {/* ═══════════════════════════════════════════════════════════════ */}
        <Card className="min-w-0 gap-0 py-0">
          <CardContent className="@container space-y-5 p-4">
            {/* SEÇÃO 4: GARANTIAS */}
            <section className="space-y-3" aria-label="Garantias">
              <SectionHeader
                icon={<Shield className="size-3.5 text-primary" />}
                title="Garantias"
                badge={
                  <div className="flex items-center gap-1.5">
                    <Badge
                      variant={
                        totalActiveGuarantees > 0 ? "secondary" : "outline"
                      }
                      className="h-4 px-1.5 font-mono text-[10px] tabular-nums"
                    >
                      {guaranteesSummaryLabel}
                    </Badge>
                    {hasFxMismatch && (
                      <Badge
                        variant="outline"
                        className="h-4 gap-0.5 border-amber-500/50 bg-amber-500/15 px-1 font-mono text-[10px] tabular-nums text-amber-700 dark:text-amber-300"
                      >
                        <AlertTriangle className="size-2.5" />
                        {MISMATCH_HAIRCUT_LABEL}
                      </Badge>
                    )}
                  </div>
                }
              />

              {/* Garantias Financeiras 1-3 */}
              <div className="space-y-2">
                <div className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                  Financeiras (1–3)
                </div>

                {value.financialGuarantees.map((slot, idx) => {
                  const slotIndex = idx as 0 | 1 | 2;
                  const detail = financialGuaranteeDetails[slotIndex];

                  return (
                    <div
                      key={slotIndex}
                      className="rounded-md border border-border/50 bg-muted/20 px-3 py-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-1.5">
                          <Label
                            htmlFor={`fg-enable-${slotIndex}`}
                            className="text-xs font-medium"
                          >
                            Financeira #{slotIndex + 1}
                          </Label>
                          {slot.enabled && slot.value > 0 && (
                            <Badge
                              variant="secondary"
                              className="h-4 px-1.5 font-mono text-[10px] tabular-nums"
                            >
                              {formatAccountingCurrency(
                                slot.value,
                                slot.currency
                              )}
                            </Badge>
                          )}
                          {detail.fxMismatch && (
                            <Badge
                              variant="outline"
                              className="h-4 gap-0.5 border-amber-500/50 bg-amber-500/15 px-1 font-mono text-[10px] tabular-nums text-amber-700 dark:text-amber-300"
                            >
                              <AlertTriangle className="size-2.5" />
                              {MISMATCH_HAIRCUT_LABEL}
                            </Badge>
                          )}
                        </div>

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

                      {slot.enabled && (
                        <div className="mt-2 space-y-0.5">
                          <KvRow label="Tipo" htmlFor={`fg-type-${slotIndex}`}>
                            <SearchableSelect
                              id={`fg-type-${slotIndex}`}
                              layout="list"
                              value={slot.name}
                              options={FINANCIAL_GUARANTEE_SELECT_OPTIONS}
                              searchPlaceholder="Buscar tipo de garantia..."
                              emptyText="Nenhuma garantia encontrada"
                              onValueChange={(next) =>
                                updateGuaranteeSlot(slotIndex, { name: next })
                              }
                            />
                          </KvRow>

                          <KvRow
                            label="Valor Nominal"
                            htmlFor={`fg-val-${slotIndex}`}
                          >
                            <AccountingInput
                              id={`fg-val-${slotIndex}`}
                              mode="currency"
                              currency={slot.currency}
                              min={0}
                              value={slot.value}
                              onValueChange={(next) =>
                                updateGuaranteeSlot(slotIndex, {
                                  value: Math.max(0, next),
                                })
                              }
                              className={EDITABLE_INPUT_CLS}
                            />
                          </KvRow>

                          <KvRow label="Moeda" htmlFor={`fg-cur-${slotIndex}`}>
                            <Select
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
                                className={`${EDITABLE_SELECT_CLS} font-mono`}
                              >
                                <SelectValue>{slot.currency}</SelectValue>
                              </SelectTrigger>
                              <SelectContent>
                                {CURRENCY_OPTIONS.map((cur) => (
                                  <SelectItem
                                    key={cur}
                                    value={cur}
                                    className="font-mono text-xs"
                                  >
                                    {CURRENCY_LABELS[cur] ?? cur}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </KvRow>

                          {/* Linhas read-only internas */}
                          <KvRow
                            label="Haircut capital"
                            hint={
                              detail.fxMismatch
                                ? `Base ${formatPercent(
                                    detail.baseHaircut,
                                    2
                                  )} + ${MISMATCH_HAIRCUT_LABEL} (descasamento ${
                                    slot.currency
                                  } vs. ${value.currency})`
                                : "Haircut regulatório base"
                            }
                          >
                            <span className={DERIVED_VALUE_CLS}>
                              {formatPercent(detail.totalHaircut, 2)}
                            </span>
                          </KvRow>

                          <KvRow label="Valor da Mitigação">
                            <span className={DERIVED_VALUE_CLS}>
                              {formatAccountingCurrency(
                                detail.mitigationValue,
                                slot.currency
                              )}
                            </span>
                          </KvRow>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              <Separator />

              {/* Garantia Pessoal (Aval / Fiança) */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <Label
                    htmlFor="personal-guarantee-switch"
                    className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground"
                  >
                    Pessoal (Aval / Fiança)
                  </Label>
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
                  <div className="space-y-0.5">
                    <KvRow
                      label={`Valor Garantido (${value.currency})`}
                      htmlFor="pg-value-input"
                    >
                      <AccountingInput
                        id="pg-value-input"
                        mode="currency"
                        currency={value.currency}
                        min={0}
                        value={value.personalGuarantee.guaranteedValue}
                        onValueChange={(next) =>
                          patch({
                            personalGuarantee: {
                              ...value.personalGuarantee,
                              guaranteedValue: Math.max(0, next),
                            },
                          })
                        }
                        className={EDITABLE_INPUT_CLS}
                      />
                    </KvRow>

                    <KvRow label="Rating Garantidor" htmlFor="pg-rating-select">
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
                          className={`${EDITABLE_SELECT_CLS} font-mono tabular-nums`}
                        >
                          <SelectValue>
                            {value.personalGuarantee.guarantorRating.toFixed(1)}
                          </SelectValue>
                        </SelectTrigger>
                        <SelectContent>
                          {RATING_OPTIONS.map((r) => {
                            const key = r.toFixed(1);
                            return (
                              <SelectItem
                                key={key}
                                value={key}
                                className="font-mono text-xs tabular-nums"
                              >
                                {key}
                              </SelectItem>
                            );
                          })}
                        </SelectContent>
                      </Select>
                    </KvRow>

                    <KvRow label="PD do Garantidor">
                      <span className={DERIVED_VALUE_CLS}>
                        {formatPercent(guarantorPd, 2)}
                      </span>
                    </KvRow>
                  </div>
                )}
              </div>

              <Separator />

              {/* Garantia Não Financeira (Consulta Oracle) */}
              <div className="space-y-0.5">
                <div className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                  Não Financeira (Oracle)
                </div>

                <KvRow
                  label="Tipo Não Financeira"
                  htmlFor="non-fin-guarantee-select"
                >
                  <SearchableSelect
                    id="non-fin-guarantee-select"
                    layout="list"
                    value={nonFinGuaranteeName}
                    options={NON_FINANCIAL_GUARANTEE_SELECT_OPTIONS}
                    searchPlaceholder="Buscar garantia não financeira..."
                    emptyText="Nenhuma garantia encontrada"
                    onValueChange={setNonFinGuaranteeName}
                  />
                </KvRow>

                {selectedNonFinGuarantee && (
                  <>
                    <KvRow label="Haircut capital">
                      <span className={DERIVED_VALUE_CLS}>
                        {formatPercent(selectedNonFinGuarantee.haircut, 2)}
                      </span>
                    </KvRow>
                    <KvRow label="Valor da Mitigação (Fator)">
                      <span className={DERIVED_VALUE_CLS}>
                        {formatPercent(selectedNonFinGuarantee.mitigation, 2)}
                      </span>
                    </KvRow>
                    <KvRow label="LGD de Referência">
                      <span className={DERIVED_VALUE_CLS}>
                        {formatPercent(selectedNonFinGuarantee.lgd, 2)}
                      </span>
                    </KvRow>
                  </>
                )}
              </div>
            </section>

            {/* SEÇÃO 5: RECEITA LIVRE DE RISCO & FEES */}
            <section
              className="space-y-0.5"
              aria-label="Receita Livre de Risco"
            >
              <SectionHeader
                icon={<Wallet className="size-3.5 text-primary" />}
                title="Receita Livre de Risco"
                badge={
                  <Badge
                    variant={totalFees > 0 ? "secondary" : "outline"}
                    className="h-4 px-1.5 font-mono text-[10px] tabular-nums"
                  >
                    {totalFees > 0
                      ? `Fees ${formatCompactCurrency(totalFees)}`
                      : `Sem fees · RemK ${formatPercent(
                          oracleData.constants.taxa_rem_recursos_livres_annual,
                          2
                        )}`}
                  </Badge>
                }
              />

              <KvRow
                label={`Fee Upfront (${value.currency})`}
                htmlFor="upfront-fee-input"
              >
                <AccountingInput
                  id="upfront-fee-input"
                  mode="currency"
                  currency={value.currency}
                  min={0}
                  allowEmpty
                  placeholder="Sem fee"
                  value={value.upfrontFee > 0 ? value.upfrontFee : null}
                  onValueChange={(next) =>
                    patch({ upfrontFee: next !== null ? Math.max(0, next) : 0 })
                  }
                  className={EDITABLE_INPUT_CLS}
                />
              </KvRow>

              <KvRow
                label={`Fee Mensal (${value.currency})`}
                htmlFor="monthly-fee-input"
              >
                <AccountingInput
                  id="monthly-fee-input"
                  mode="currency"
                  currency={value.currency}
                  min={0}
                  allowEmpty
                  placeholder="Sem fee"
                  value={value.monthlyFee > 0 ? value.monthlyFee : null}
                  onValueChange={(next) =>
                    patch({ monthlyFee: next !== null ? Math.max(0, next) : 0 })
                  }
                  className={EDITABLE_INPUT_CLS}
                />
              </KvRow>

              <KvRow label="Taxa Livre de Risco (RemK)">
                <span className={DERIVED_VALUE_CLS}>
                  {formatPercent(
                    oracleData.constants.taxa_rem_recursos_livres_annual,
                    2
                  )}{" "}
                  a.a.
                </span>
              </KvRow>

              <KvRow label="Total Fees no Prazo">
                <span className={DERIVED_VALUE_CLS}>
                  {formatAccountingCurrency(totalFees, value.currency)}
                </span>
              </KvRow>
            </section>

            {/* SEÇÃO CONDICIONAL: DERIVATIVOS (SA-CCR) */}
            {isDerivProduct && (
              <section
                className="space-y-0.5"
                aria-label="Derivativos SA-CCR"
              >
                <SectionHeader
                  icon={<Activity className="size-3.5 text-primary" />}
                  title="Derivativos (SA-CCR)"
                  badge={
                    <Badge
                      variant="secondary"
                      className="h-4 gap-1 px-1.5 font-mono text-[10px] tabular-nums"
                    >
                      SF{" "}
                      {formatPercent(
                        getSaccrFactor(value.derivative.assetClass),
                        2
                      )}
                    </Badge>
                  }
                />

                <KvRow label="Classe de Risco" htmlFor="deriv-asset-select">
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
                      className={EDITABLE_SELECT_CLS}
                    >
                      <SelectValue>{value.derivative.assetClass}</SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      {DERIVATIVE_ASSET_CLASSES.map((cls) => (
                        <SelectItem key={cls} value={cls} className="text-xs">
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
                </KvRow>

                <KvRow label="REC / EPE (Tipo RC)" htmlFor="rc-type-select">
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
                      className={EDITABLE_SELECT_CLS}
                    >
                      <SelectValue>
                        {RC_TYPE_LABELS[value.derivative.derivativeType]}
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="REC" className="text-xs">
                        {RC_TYPE_LABELS.REC}
                      </SelectItem>
                      <SelectItem value="FULL" className="text-xs">
                        {RC_TYPE_LABELS.FULL}
                      </SelectItem>
                      <SelectItem value="ZERO" className="text-xs">
                        {RC_TYPE_LABELS.ZERO}
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </KvRow>

                <KvRow
                  label="Derivativo Puro"
                  htmlFor="pure-deriv-switch"
                  hint="Zera a parcela de RWA Operacional na simulação"
                >
                  <Switch
                    id="pure-deriv-switch"
                    checked={
                      isPureDerivProduct || value.derivative.isPureDerivative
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
                </KvRow>

                <KvRow label="MtM / RC (opcional)" htmlFor="rc-override-input">
                  <AccountingInput
                    id="rc-override-input"
                    mode="currency"
                    currency={value.currency}
                    min={0}
                    allowEmpty
                    placeholder="Automático"
                    value={parseOptionalOverride(
                      value.derivative.replacementCostOverride
                    )}
                    onValueChange={(next) =>
                      patch({
                        derivative: {
                          ...value.derivative,
                          replacementCostOverride:
                            next === null ? "" : String(next),
                        },
                      })
                    }
                    className={EDITABLE_INPUT_CLS}
                  />
                </KvRow>

                <KvRow
                  label="Notional (opcional)"
                  htmlFor="notional-override-input"
                >
                  <AccountingInput
                    id="notional-override-input"
                    mode="currency"
                    currency={value.currency}
                    min={0}
                    allowEmpty
                    placeholder="Saldo"
                    value={parseOptionalOverride(
                      value.derivative.notionalOverride
                    )}
                    onValueChange={(next) =>
                      patch({
                        derivative: {
                          ...value.derivative,
                          notionalOverride: next === null ? "" : String(next),
                        },
                      })
                    }
                    className={EDITABLE_INPUT_CLS}
                  />
                </KvRow>

                {derivPreview && (
                  <>
                    <KvRow label="REC / RC (M1)">
                      <span className={DERIVED_VALUE_CLS}>
                        {formatAccountingCurrency(
                          derivPreview.rc,
                          value.currency
                        )}
                      </span>
                    </KvRow>
                    <KvRow label="Add-On SA-CCR (M1)">
                      <span className={DERIVED_VALUE_CLS}>
                        {formatAccountingCurrency(
                          derivPreview.addOn,
                          value.currency
                        )}
                      </span>
                    </KvRow>
                    <KvRow label="EAD SA-CCR (M1)">
                      <span className={DERIVED_VALUE_CLS}>
                        {formatAccountingCurrency(
                          derivPreview.ead,
                          value.currency
                        )}
                      </span>
                    </KvRow>
                  </>
                )}
              </section>
            )}
          </CardContent>
        </Card>
      </div>

      {/* ─────────────────────────────────────────────────────────────────── */}
      {/* RODAPÉ FIXO DA ETAPA 1 (RESUMO DOS DADOS + CTA CALCULAR — SEM KPIS) */}
      {/* ─────────────────────────────────────────────────────────────────── */}
      <div className="sticky bottom-3 z-20">
        <Card className="border-border/80 bg-background/95 shadow-lg backdrop-blur-md">
          <CardContent className="flex flex-col items-start justify-between gap-3 px-4 py-3 sm:flex-row sm:items-center">
            <div className="min-w-0 space-y-0.5">
              <div className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                Resumo da Operação
              </div>
              <p className="truncate text-xs font-medium tabular-nums text-foreground sm:text-sm">
                <span>{value.segment}</span>
                <span className="mx-1.5 text-muted-foreground">·</span>
                <span>{formatProductLabel(value.product)}</span>
                <span className="mx-1.5 text-muted-foreground">·</span>
                <span className="font-mono">
                  {formatAccountingCurrency(value.principal, value.currency)}
                </span>
                <span className="mx-1.5 text-muted-foreground">·</span>
                <span className="font-mono">
                  {value.termMonths}m {value.amortization}
                </span>
                <span className="mx-1.5 text-muted-foreground">·</span>
                <span className="font-mono">Spread {spreadFormatted}</span>
              </p>
            </div>

            <div className="flex w-full shrink-0 items-center gap-2 sm:w-auto">
              {onReset && (
                <Button
                  type="button"
                  variant="ghost"
                  size="default"
                  onClick={onReset}
                  title="Restaurar padrão"
                  className="gap-1.5 text-muted-foreground hover:text-foreground"
                >
                  <RotateCcw className="size-3.5" />
                  Reset
                </Button>
              )}
              <Button
                type="button"
                size="default"
                onClick={onCalculate}
                className="flex-1 shrink-0 gap-2 font-semibold sm:flex-none"
              >
                Calcular Rentabilidade
                <ArrowRight className="size-4" />
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
