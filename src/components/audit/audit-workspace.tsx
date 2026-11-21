"use client";

import * as React from "react";
import {
  Activity,
  CheckCircle2,
  Coins,
  Database,
  FileSpreadsheet,
  Info,
  Layers,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
} from "lucide-react";

import oracleData from "@/data/oracle-tables.json";
import {
  CREDIT_PRODUCTS,
  formatCurrency,
  formatPercent,
} from "@/components/simulator/types";
import {
  runGoldenMasterAudit,
  type AuditCheckCategory,
  type OracleAuditReport,
} from "@/components/audit/golden-runner";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

const CREDIT_PRODUCT_SET = new Set(CREDIT_PRODUCTS);
const CREDIT_PRODUCT_ROWS = oracleData.products.filter((p) =>
  CREDIT_PRODUCT_SET.has(p.name)
);

function formatSci(value: number): string {
  if (!Number.isFinite(value)) return "—";
  if (value === 0) return "0.00e+0";
  return value.toExponential(2);
}

function formatNumberPt(value: number, digits = 6): string {
  if (!Number.isFinite(value)) return "—";
  return value.toLocaleString("pt-BR", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

function getCategoryBadgeClass(category: AuditCheckCategory): string {
  switch (category) {
    case "Oracle Golden Master":
      return "border-blue-500/30 bg-blue-500/10 text-blue-700 dark:text-blue-300";
    case "Motor Live & Portfólio":
      return "border-violet-500/30 bg-violet-500/10 text-violet-700 dark:text-violet-300";
    case "Invariantes Contábeis":
      return "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300";
    case "Basileia IRB":
      return "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300";
    case "SA-CCR & Garantias":
      return "border-cyan-500/30 bg-cyan-500/10 text-cyan-700 dark:text-cyan-300";
  }
}

export function AuditWorkspace() {
  const [report, setReport] = React.useState<OracleAuditReport>(() =>
    runGoldenMasterAudit()
  );
  const [runSequence, setRunSequence] = React.useState<number>(1);
  const [lastRunClock, setLastRunClock] = React.useState<string | null>(null);
  const [ratingQuery, setRatingQuery] = React.useState<string>("");
  const [productQuery, setProductQuery] = React.useState<string>("");

  const handleRerunAudit = React.useCallback(() => {
    const fresh = runGoldenMasterAudit();
    setReport(fresh);
    setRunSequence((prev) => prev + 1);
    setLastRunClock(
      new Date().toLocaleTimeString("pt-BR", {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      })
    );
  }, []);

  const filteredRatings = React.useMemo(() => {
    const q = ratingQuery.trim().toLowerCase().replace(",", ".");
    if (!q) return oracleData.ratings;
    return oracleData.ratings.filter((row) => {
      const ratingStr = row.rating.toFixed(1);
      const statusStr = row.rating <= 9.3 ? "ativo" : "soberano";
      return ratingStr.includes(q) || statusStr.includes(q);
    });
  }, [ratingQuery]);

  const filteredProducts = React.useMemo(() => {
    const q = productQuery.trim().toLowerCase();
    if (!q) return CREDIT_PRODUCT_ROWS;
    return CREDIT_PRODUCT_ROWS.filter((prod) =>
      prod.name.toLowerCase().includes(q)
    );
  }, [productQuery]);

  const segmentEntries = React.useMemo(
    () => Object.entries(oracleData.segments),
    []
  );

  const saccrEntries = React.useMemo(
    () => Object.entries(oracleData.saccr_factors),
    []
  );

  const currencyEntries = React.useMemo(
    () => Object.entries(oracleData.currencies),
    []
  );

  const { constants } = oracleData;

  const constantCards = [
    {
      label: "Capital Regulatório",
      value: formatPercent(constants.capital_reg_pct, 2),
      detail: "CapReg = 15,00% × RWA Total (ROAE = RoRWA / 0,15)",
    },
    {
      label: "RemK (Alocação)",
      value: formatPercent(constants.remk_pct, 2),
      detail: "Base de remuneração sobre RWA Total (12,90%)",
    },
    {
      label: "CoE Anual",
      value: formatPercent(constants.coe_annual, 2),
      detail: "Custo de Capital Próprio anual (hurdle de EVA)",
    },
    {
      label: "CoE Mensal",
      value: formatPercent(constants.coe_monthly, 4),
      detail: "Equivalente composto: (1 + 14,70%)^(1/12) - 1",
    },
    {
      label: "Taxa Recursos Livres",
      value: formatPercent(constants.taxa_rem_recursos_livres_annual, 2),
      detail: "Taxa anual aplicada sobre RemK (1,90% a.a.)",
    },
    {
      label: "Haircut Cambial (FX)",
      value: `+${formatPercent(constants.currency_mismatch_haircut, 2)}`,
      detail: "Adicional obrigatório em garantia com moeda descasada",
    },
    {
      label: "Large Corporate F-IRB",
      value: `> ${(constants.turnover_large_corp_eur / 1_000_000).toLocaleString("pt-BR")}M EUR`,
      detail: `LGD regulatória F-IRB ${formatPercent(constants.lgd_large_corp_firb, 2)} · CCF revolving = 0`,
    },
    {
      label: "Fator Pymes (SME)",
      value: `${formatPercent(constants.sme_factor_low, 2)} / ${formatPercent(constants.sme_factor_high, 2)}`,
      detail: `Limiar de exposição: ${formatCurrency(constants.sme_factor_threshold_brl)}`,
    },
  ];

  return (
    <div className="flex flex-1 flex-col gap-6">
      {/* Banner Superior de Status da Auditoria */}
      <Card className="border-border/80">
        <CardContent className="flex flex-col gap-4 pt-1 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-xl font-semibold tracking-tight text-foreground">
                Auditoria &amp; Oracle Excel
              </h1>
              {report.allPassed ? (
                <Badge className="gap-1.5 border border-emerald-500/30 bg-emerald-600 text-white dark:bg-emerald-500/20 dark:text-emerald-300 font-numeric tabular-nums">
                  <CheckCircle2 className="size-3.5" />
                  100% APROVADO · ε &lt; 1e-6
                </Badge>
              ) : (
                <Badge
                  variant="destructive"
                  className="gap-1.5 font-numeric tabular-nums"
                >
                  <ShieldAlert className="size-3.5" />
                  FALHA DETECTADA · {report.passedCount}/{report.totalCount}
                </Badge>
              )}
              <Badge
                variant="outline"
                className="gap-1.5 font-mono text-[11px] font-numeric tabular-nums"
              >
                <FileSpreadsheet className="size-3.5 text-muted-foreground" />
                CalcRent_Corporate_V20250507_1600.xlsx
              </Badge>
            </div>
            <p className="max-w-3xl text-sm text-muted-foreground">
              Validação ao vivo do motor puro{" "}
              <span className="font-mono text-xs text-foreground">
                src/engine/
              </span>{" "}
              contra o Ground-Truth Oracle (
              <span className="font-mono text-xs text-foreground">
                src/data/oracle-tables.json
              </span>
              ). Execução #{runSequence}
              {lastRunClock ? ` às ${lastRunClock}` : " (carga inicial)"} com{" "}
              <span className="font-medium text-foreground font-numeric tabular-nums">
                {report.passedCount}/{report.totalCount}
              </span>{" "}
              verificações aprovadas e desvio máximo observado de{" "}
              <span className="font-mono text-xs font-semibold text-foreground font-numeric tabular-nums">
                {formatSci(report.maxDeviation)}
              </span>
              .
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="default"
              onClick={handleRerunAudit}
              className="gap-2"
            >
              <RefreshCw className="size-4" />
              Reexecutar Auditoria
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Abas Institucionais */}
      <Tabs defaultValue="golden" className="gap-4">
        <TabsList className="h-auto w-full flex-wrap justify-start gap-1 p-1 sm:w-fit">
          <TabsTrigger value="golden" className="gap-1.5 px-3 py-1.5">
            <ShieldCheck className="size-3.5" />
            Validação Golden Master
          </TabsTrigger>
          <TabsTrigger value="constants" className="gap-1.5 px-3 py-1.5">
            <SlidersHorizontal className="size-3.5" />
            Constantes &amp; Segmentos
          </TabsTrigger>
          <TabsTrigger value="ratings-products" className="gap-1.5 px-3 py-1.5">
            <Layers className="size-3.5" />
            Curva de Ratings &amp; Produtos
          </TabsTrigger>
          <TabsTrigger value="guarantees-ptax" className="gap-1.5 px-3 py-1.5">
            <Coins className="size-3.5" />
            Garantias &amp; PTAX
          </TabsTrigger>
        </TabsList>

        {/* ── ABA 1: VALIDAÇÃO GOLDEN MASTER ─────────────────────────────── */}
        <TabsContent value="golden" className="space-y-6">
          {/* Cards Resumo */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <Card size="sm">
              <CardHeader>
                <CardDescription className="text-xs font-medium">
                  Integridade do Motor
                </CardDescription>
                <CardTitle className="flex items-center gap-2 text-2xl font-semibold tracking-tight font-numeric tabular-nums">
                  {report.allPassed ? (
                    <span className="text-emerald-600 dark:text-emerald-400">
                      100,00%
                    </span>
                  ) : (
                    <span className="text-destructive">
                      {formatPercent(report.passedCount / report.totalCount, 2)}
                    </span>
                  )}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-xs text-muted-foreground font-numeric tabular-nums">
                  Tolerância alvo ε = {formatSci(report.tolerance)}
                </p>
              </CardContent>
            </Card>

            <Card size="sm">
              <CardHeader>
                <CardDescription className="text-xs font-medium">
                  Checks Ao Vivo Aprovados
                </CardDescription>
                <CardTitle className="font-mono text-2xl font-semibold tracking-tight font-numeric tabular-nums">
                  {report.passedCount} / {report.totalCount}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-xs text-muted-foreground">
                  Oracle, DRE, PDD, Basileia IRB, SA-CCR e FX
                </p>
              </CardContent>
            </Card>

            <Card size="sm">
              <CardHeader>
                <CardDescription className="text-xs font-medium">
                  Desvio Máximo Absoluto
                </CardDescription>
                <CardTitle className="font-mono text-2xl font-semibold tracking-tight font-numeric tabular-nums">
                  {formatSci(report.maxDeviation)}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-xs text-muted-foreground font-numeric tabular-nums">
                  Precisão Decimal.js (40 dígitos significativos)
                </p>
              </CardContent>
            </Card>

            <Card size="sm">
              <CardHeader>
                <CardDescription className="text-xs font-medium">
                  Casos Golden Master
                </CardDescription>
                <CardTitle className="font-mono text-2xl font-semibold tracking-tight font-numeric tabular-nums">
                  {report.goldenCases.filter((g) => g.passed).length} /{" "}
                  {report.goldenCases.length}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-xs text-muted-foreground">
                  CASE-01-SCIB · CASE-02-CORP · CASE-03-PORTFOLIO
                </p>
              </CardContent>
            </Card>
          </div>

          {/* Tabela de Checks Ao Vivo */}
          <Card>
            <CardHeader className="border-b border-border">
              <CardTitle className="flex items-center gap-2 text-sm font-semibold">
                <Activity className="size-4 text-muted-foreground" />
                Verificações Determinísticas &amp; Invariantes ao Vivo
              </CardTitle>
              <CardDescription>
                Execução em tempo real das identidades matemáticas do Oracle e
                dos invariantes contábeis/regulatórios sobre{" "}
                <span className="font-mono text-xs">calculateOperation</span>,{" "}
                <span className="font-mono text-xs">calculatePortfolio</span> e{" "}
                <span className="font-mono text-xs">
                  calculatePortfolioReturns
                </span>
                .
              </CardDescription>
            </CardHeader>
            <CardContent className="pt-2">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Nome do Check</TableHead>
                    <TableHead>Categoria</TableHead>
                    <TableHead>Valor Calculado</TableHead>
                    <TableHead>Valor Referência / Limite</TableHead>
                    <TableHead className="text-right">
                      Desvio Absoluto
                    </TableHead>
                    <TableHead className="text-right">Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {report.checks.map((check) => (
                    <TableRow key={check.id}>
                      <TableCell className="max-w-md whitespace-normal">
                        <div className="font-medium text-foreground">
                          {check.name}
                        </div>
                        <div className="text-xs text-muted-foreground">
                          {check.description}
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant="outline"
                          className={getCategoryBadgeClass(check.category)}
                        >
                          {check.category}
                        </Badge>
                      </TableCell>
                      <TableCell className="font-mono text-xs font-numeric tabular-nums">
                        {check.calculatedValue}
                      </TableCell>
                      <TableCell className="font-mono text-xs text-muted-foreground font-numeric tabular-nums">
                        {check.referenceValue}
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs font-semibold font-numeric tabular-nums">
                        {formatSci(check.deviation)}
                      </TableCell>
                      <TableCell className="text-right">
                        {check.passed ? (
                          <Badge className="border border-emerald-500/30 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                            PASS
                          </Badge>
                        ) : (
                          <Badge variant="destructive">FAIL</Badge>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>

          {/* Tabela dos 3 Casos Golden Master */}
          <Card>
            <CardHeader className="border-b border-border">
              <CardTitle className="flex items-center gap-2 text-sm font-semibold">
                <Database className="size-4 text-muted-foreground" />
                Casos Golden Master do Oracle (Aba Portfolio)
              </CardTitle>
              <CardDescription>
                Comparação estruturada entre os outputs extraídos do Excel
                Oracle e a execução ao vivo do motor CalcRent Corporate.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4 pt-2">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>ID do Caso</TableHead>
                    <TableHead>Segmento / Produto</TableHead>
                    <TableHead className="text-right">
                      RWA Médio (Oracle)
                    </TableHead>
                    <TableHead className="text-right">
                      BDI Ano 1 (Oracle)
                    </TableHead>
                    <TableHead className="text-right">RoRWA (Oracle)</TableHead>
                    <TableHead className="text-right">ROAE (Oracle)</TableHead>
                    <TableHead className="text-right">
                      RWA Médio (Motor Live)
                    </TableHead>
                    <TableHead className="text-right">
                      RoRWA (Motor Live)
                    </TableHead>
                    <TableHead className="text-right">
                      Desvio Identidade
                    </TableHead>
                    <TableHead className="text-right">Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {report.goldenCases.map((gc) => (
                    <TableRow key={gc.id}>
                      <TableCell>
                        <div className="font-mono text-xs font-semibold text-foreground">
                          {gc.id}
                        </div>
                        <div className="text-xs text-muted-foreground">
                          {gc.label}
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="text-xs font-medium text-foreground">
                          {gc.segment}
                        </div>
                        <div className="text-xs text-muted-foreground font-numeric tabular-nums">
                          {gc.product} · Rating {gc.rating} ·{" "}
                          {formatCurrency(gc.principal)}
                        </div>
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs font-numeric tabular-nums">
                        {formatCurrency(gc.oracleRwaMean)}
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs font-numeric tabular-nums">
                        {formatCurrency(gc.oracleBdiYear1)}
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs font-numeric tabular-nums">
                        {formatPercent(gc.oracleRorwa, 4)}
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs font-numeric tabular-nums">
                        {formatPercent(gc.oracleRoae, 4)}
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs font-numeric tabular-nums">
                        {formatCurrency(gc.engineRwaMean)}
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs font-numeric tabular-nums">
                        {formatPercent(gc.engineRorwa, 4)}
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs font-semibold font-numeric tabular-nums">
                        {formatSci(gc.identityDeviation)}
                      </TableCell>
                      <TableCell className="text-right">
                        {gc.passed ? (
                          <Badge className="border border-emerald-500/30 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                            PASS
                          </Badge>
                        ) : (
                          <Badge variant="destructive">FAIL</Badge>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>

              <Accordion>
                <AccordionItem value="forensic-reconciliation">
                  <AccordionTrigger className="px-2 text-xs text-muted-foreground hover:text-foreground">
                    Nota de Auditoria Forense: Reconciliação FLUXO!T15 vs. Piso
                    Regulatório Basileia [1,0; 5,0]
                  </AccordionTrigger>
                  <AccordionContent className="px-2">
                    <Alert>
                      <Info className="size-4" />
                      <AlertTitle>
                        Reconciliação de Nível (&lt; 0,8% sob regra FLUXO!T15)
                      </AlertTitle>
                      <AlertDescription className="space-y-1.5 text-xs">
                        <p>
                          Por padrão, o motor CalcRent aplica o piso regulatório
                          de Basileia{" "}
                          <span className="font-mono">M_t ∈ [1, 5]</span> e
                          conservação estrita de principal (
                          <span className="font-mono">
                            SaldoFim_t = SaldoIni_t - Amort_t
                          </span>
                          ). Na planilha original,{" "}
                          <span className="font-mono">FLUXO!T15</span> utiliza
                          maturidade decrescente{" "}
                          <span className="font-mono">(N - t + 1) / 12</span>{" "}
                          sem piso para Comex ≤ 12m.
                        </p>
                        <p className="font-mono font-numeric tabular-nums">
                          Com useScibMaturityRule=true:{" "}
                          {report.goldenCases
                            .map(
                              (g) =>
                                `${g.id} = ${formatCurrency(g.reconciledRwaMean)} (Δ rel. ${formatPercent(g.reconciledRelDiff, 2)})`
                            )
                            .join(" · ")}
                          .
                        </p>
                      </AlertDescription>
                    </Alert>
                  </AccordionContent>
                </AccordionItem>
              </Accordion>
            </CardContent>
          </Card>
        </TabsContent>

        {/* ── ABA 2: CONSTANTES & SEGMENTOS ──────────────────────────────── */}
        <TabsContent value="constants" className="space-y-6">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {constantCards.map((card) => (
              <Card key={card.label} size="sm">
                <CardHeader>
                  <CardDescription className="text-xs font-medium">
                    {card.label}
                  </CardDescription>
                  <CardTitle className="font-mono text-xl font-semibold tracking-tight font-numeric tabular-nums">
                    {card.value}
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-xs text-muted-foreground font-numeric tabular-nums">
                    {card.detail}
                  </p>
                </CardContent>
              </Card>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* Tabela dos 6 Segmentos */}
            <Card>
              <CardHeader className="border-b border-border">
                <CardTitle className="text-sm font-semibold">
                  Parâmetros por Segmento ({segmentEntries.length})
                </CardTitle>
                <CardDescription>
                  Cost-to-Income (COI), alíquota efetiva de IR/CSLL e abordagem
                  regulatória padrão (BASE_FINAL).
                </CardDescription>
              </CardHeader>
              <CardContent className="pt-2">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Segmento</TableHead>
                      <TableHead className="text-right">COI</TableHead>
                      <TableHead className="text-right">
                        Alíquota Impostos
                      </TableHead>
                      <TableHead className="text-right">
                        Modelo Padrão
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {segmentEntries.map(([segmentName, params]) => (
                      <TableRow key={segmentName}>
                        <TableCell className="font-medium text-foreground">
                          {segmentName}
                        </TableCell>
                        <TableCell className="text-right font-mono text-xs font-numeric tabular-nums">
                          {formatPercent(params.coi, 2)}
                        </TableCell>
                        <TableCell className="text-right font-mono text-xs font-numeric tabular-nums">
                          {formatPercent(params.tax_rate, 2)}
                        </TableCell>
                        <TableCell className="text-right">
                          <Badge
                            variant={
                              params.default_model === "IRB"
                                ? "default"
                                : "secondary"
                            }
                            className="font-mono text-[11px]"
                          >
                            {params.default_model}
                          </Badge>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>

            {/* Tabela dos 5 Fatores Supervisórios SA-CCR */}
            <Card>
              <CardHeader className="border-b border-border">
                <CardTitle className="text-sm font-semibold">
                  Fatores Supervisórios SA-CCR ({saccrEntries.length})
                </CardTitle>
                <CardDescription>
                  Fatores regulatórios (SF) aplicados ao PFE de derivativos com
                  multiplicador α = 1,40.
                </CardDescription>
              </CardHeader>
              <CardContent className="pt-2">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Classe de Ativo</TableHead>
                      <TableHead>Referência Basileia</TableHead>
                      <TableHead className="text-right">
                        Fator Supervisório (SF)
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {saccrEntries.map(([assetClass, info]) => (
                      <TableRow key={assetClass}>
                        <TableCell className="font-medium text-foreground">
                          {assetClass}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {info.name_en}
                        </TableCell>
                        <TableCell className="text-right font-mono text-xs font-semibold font-numeric tabular-nums">
                          {formatPercent(info.sf, 2)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* ── ABA 3: CURVA DE RATINGS & PRODUTOS ─────────────────────────── */}
        <TabsContent value="ratings-products" className="space-y-6">
          {/* Curva de Ratings (101 ratings: 0.0 a 9.3 + 9.4 a 10.0) */}
          <Card>
            <CardHeader className="border-b border-border">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <CardTitle className="text-sm font-semibold">
                    Curva de Ratings Internos ({oracleData.ratings.length}{" "}
                    níveis · Escala Ativa 0.0 a 9.3)
                  </CardTitle>
                  <CardDescription>
                    Probabilidades de Default (PD IFRS 9, PD Econômica, PD RWA
                    SCIB e PD RWA Corporate) extraídas de BASE_PD_LGD.
                  </CardDescription>
                </div>
                <div className="relative w-full sm:w-64">
                  <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={ratingQuery}
                    onChange={(e) => setRatingQuery(e.target.value)}
                    placeholder="Filtrar rating (ex: 6.0, 5.5)..."
                    className="pl-8 font-numeric tabular-nums"
                    aria-label="Filtrar curva de ratings"
                  />
                </div>
              </div>
            </CardHeader>
            <CardContent className="pt-2">
              <div className="mb-2 flex items-center justify-between text-xs text-muted-foreground font-numeric tabular-nums">
                <span>
                  Exibindo {filteredRatings.length} de{" "}
                  {oracleData.ratings.length} ratings
                </span>
                <span>0.0–9.3: PD ativa · 9.4–10.0: PD 0,00%</span>
              </div>
              <ScrollArea className="h-[400px] rounded-md border border-border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Rating</TableHead>
                      <TableHead>Faixa</TableHead>
                      <TableHead className="text-right">PD IFRS 9</TableHead>
                      <TableHead className="text-right">PD Econômica</TableHead>
                      <TableHead className="text-right">PD RWA SCIB</TableHead>
                      <TableHead className="text-right">
                        PD RWA Corporate
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredRatings.length === 0 ? (
                      <TableRow>
                        <TableCell
                          colSpan={6}
                          className="h-24 text-center text-xs text-muted-foreground"
                        >
                          Nenhum rating encontrado para &ldquo;{ratingQuery}
                          &rdquo;.
                        </TableCell>
                      </TableRow>
                    ) : (
                      filteredRatings.map((row) => (
                        <TableRow key={row.rating.toFixed(1)}>
                          <TableCell className="font-mono text-xs font-semibold font-numeric tabular-nums">
                            {row.rating.toFixed(1)}
                          </TableCell>
                          <TableCell>
                            {row.rating <= 9.3 ? (
                              <Badge
                                variant="secondary"
                                className="text-[10px]"
                              >
                                Ativo
                              </Badge>
                            ) : (
                              <Badge variant="outline" className="text-[10px]">
                                Soberano / 0%
                              </Badge>
                            )}
                          </TableCell>
                          <TableCell className="text-right font-mono text-xs font-numeric tabular-nums">
                            {formatPercent(row.pd_ifrs9, 4)}
                          </TableCell>
                          <TableCell className="text-right font-mono text-xs font-numeric tabular-nums">
                            {formatPercent(row.pd_econ, 4)}
                          </TableCell>
                          <TableCell className="text-right font-mono text-xs font-numeric tabular-nums">
                            {formatPercent(row.pd_rwa_scib, 4)}
                          </TableCell>
                          <TableCell className="text-right font-mono text-xs font-numeric tabular-nums">
                            {formatPercent(row.pd_rwa_corporate, 4)}
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </ScrollArea>
            </CardContent>
          </Card>

          {/* Tabela dos 40 Produtos de Crédito */}
          <Card>
            <CardHeader className="border-b border-border">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <CardTitle className="text-sm font-semibold">
                    Catálogo de Produtos de Crédito (
                    {CREDIT_PRODUCT_ROWS.length} produtos)
                  </CardTitle>
                  <CardDescription>
                    Regra de maturidade, CCF (K2) e LGDs regulatória, econômica
                    (CER) e IFRS 9 (Corporate e CIB) de BASE_PRODUTO.
                  </CardDescription>
                </div>
                <div className="relative w-full sm:w-72">
                  <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={productQuery}
                    onChange={(e) => setProductQuery(e.target.value)}
                    placeholder="Buscar produto (ex: Comex, Fiança)..."
                    className="pl-8"
                    aria-label="Buscar produtos de crédito"
                  />
                </div>
              </div>
            </CardHeader>
            <CardContent className="pt-2">
              <div className="mb-2 text-xs text-muted-foreground font-numeric tabular-nums">
                Exibindo {filteredProducts.length} de{" "}
                {CREDIT_PRODUCT_ROWS.length} produtos de crédito
              </div>
              <ScrollArea className="h-[420px] rounded-md border border-border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Produto</TableHead>
                      <TableHead className="text-center">Maturidade</TableHead>
                      <TableHead className="text-right">CCF (K2)</TableHead>
                      <TableHead className="text-right">LGD IRB</TableHead>
                      <TableHead className="text-right">LGD CER</TableHead>
                      <TableHead className="text-right">LGD IFRS 9</TableHead>
                      <TableHead className="text-right">
                        LGD IFRS 9 CIB
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredProducts.length === 0 ? (
                      <TableRow>
                        <TableCell
                          colSpan={7}
                          className="h-24 text-center text-xs text-muted-foreground"
                        >
                          Nenhum produto encontrado para &ldquo;{productQuery}
                          &rdquo;.
                        </TableCell>
                      </TableRow>
                    ) : (
                      filteredProducts.map((prod) => (
                        <TableRow key={prod.name}>
                          <TableCell className="max-w-sm whitespace-normal text-xs font-medium text-foreground">
                            {prod.name}
                          </TableCell>
                          <TableCell className="text-center">
                            <Badge
                              variant={prod.maturity ? "default" : "outline"}
                              className="text-[10px]"
                            >
                              {prod.maturity ? "Sim" : "Não"}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-right font-mono text-xs font-numeric tabular-nums">
                            {formatPercent(prod.k2, 2)}
                          </TableCell>
                          <TableCell className="text-right font-mono text-xs font-numeric tabular-nums">
                            {formatPercent(prod.lgd_irb, 2)}
                          </TableCell>
                          <TableCell className="text-right font-mono text-xs font-numeric tabular-nums">
                            {formatPercent(prod.lgd_cer, 2)}
                          </TableCell>
                          <TableCell className="text-right font-mono text-xs font-numeric tabular-nums">
                            {formatPercent(prod.lgd_ifrs9, 2)}
                          </TableCell>
                          <TableCell className="text-right font-mono text-xs font-numeric tabular-nums">
                            {formatPercent(prod.lgd_ifrs9_cib, 2)}
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </ScrollArea>
            </CardContent>
          </Card>
        </TabsContent>

        {/* ── ABA 4: GARANTIAS & PTAX ────────────────────────────────────── */}
        <TabsContent value="guarantees-ptax" className="space-y-6">
          {/* 13 Garantias Financeiras */}
          <Card>
            <CardHeader className="border-b border-border">
              <CardTitle className="text-sm font-semibold">
                Garantias Financeiras Elegíveis (
                {oracleData.financial_guarantees.length})
              </CardTitle>
              <CardDescription>
                Percentual de mitigação, haircut regulatório base e haircut
                efetivo sob descasamento cambial (+
                {formatPercent(constants.currency_mismatch_haircut, 2)}).
              </CardDescription>
            </CardHeader>
            <CardContent className="pt-2">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Garantia Financeira</TableHead>
                    <TableHead className="text-right">Mitigação</TableHead>
                    <TableHead className="text-right">Haircut Base</TableHead>
                    <TableHead className="text-right">
                      Haircut c/ Descasamento FX
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {oracleData.financial_guarantees.map((g) => {
                    const fxHaircut = Math.min(
                      1,
                      g.haircut + constants.currency_mismatch_haircut
                    );
                    return (
                      <TableRow key={g.name}>
                        <TableCell className="text-xs font-medium text-foreground">
                          {g.name}
                        </TableCell>
                        <TableCell className="text-right font-mono text-xs font-numeric tabular-nums">
                          {formatPercent(g.mitigation, 2)}
                        </TableCell>
                        <TableCell className="text-right font-mono text-xs font-numeric tabular-nums">
                          {formatPercent(g.haircut, 2)}
                        </TableCell>
                        <TableCell className="text-right font-mono text-xs font-semibold text-amber-700 dark:text-amber-300 font-numeric tabular-nums">
                          {formatPercent(fxHaircut, 2)}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </CardContent>
          </Card>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* Garantias Não Financeiras */}
            <Card>
              <CardHeader className="border-b border-border">
                <CardTitle className="text-sm font-semibold">
                  Garantias Não Financeiras (
                  {oracleData.non_financial_guarantees.length})
                </CardTitle>
                <CardDescription>
                  Garantias reais e recebíveis com parâmetros de mitigação,
                  haircut e LGD mitigada.
                </CardDescription>
              </CardHeader>
              <CardContent className="pt-2">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Garantia Não Financeira</TableHead>
                      <TableHead className="text-right">Mitigação</TableHead>
                      <TableHead className="text-right">Haircut</TableHead>
                      <TableHead className="text-right">LGD</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {oracleData.non_financial_guarantees.map((g) => (
                      <TableRow key={g.name}>
                        <TableCell className="text-xs font-medium text-foreground">
                          {g.name}
                        </TableCell>
                        <TableCell className="text-right font-mono text-xs font-numeric tabular-nums">
                          {formatPercent(g.mitigation, 2)}
                        </TableCell>
                        <TableCell className="text-right font-mono text-xs font-numeric tabular-nums">
                          {formatPercent(g.haircut, 2)}
                        </TableCell>
                        <TableCell className="text-right font-mono text-xs font-numeric tabular-nums">
                          {formatPercent(g.lgd, 2)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>

            {/* 10 Cotações PTAX */}
            <Card>
              <CardHeader className="border-b border-border">
                <CardTitle className="text-sm font-semibold">
                  Tabela de Cotações PTAX ({currencyEntries.length})
                </CardTitle>
                <CardDescription>
                  Taxas PTAX extraídas da aba PTAX_COE_PROXY com validação de
                  paridade inversa.
                </CardDescription>
              </CardHeader>
              <CardContent className="pt-2">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>#</TableHead>
                      <TableHead className="text-right">
                        Taxa Inversa (1 / PTAX)
                      </TableHead>
                      <TableHead className="text-right">
                        Cotação PTAX (BRL)
                      </TableHead>
                      <TableHead className="text-right">
                        Paridade (Inv × PTAX)
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {currencyEntries.map(([inverseKey, ptaxRate], index) => {
                      const invNum = Number(inverseKey);
                      const parity = invNum * ptaxRate;
                      return (
                        <TableRow key={inverseKey}>
                          <TableCell className="font-mono text-xs text-muted-foreground font-numeric tabular-nums">
                            {String(index + 1).padStart(2, "0")}
                          </TableCell>
                          <TableCell className="text-right font-mono text-xs font-numeric tabular-nums">
                            {formatNumberPt(invNum, 6)}
                          </TableCell>
                          <TableCell className="text-right font-mono text-xs font-semibold font-numeric tabular-nums">
                            {formatNumberPt(ptaxRate, 6)}
                          </TableCell>
                          <TableCell className="text-right font-mono text-xs text-emerald-700 dark:text-emerald-300 font-numeric tabular-nums">
                            {formatNumberPt(parity, 6)}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
