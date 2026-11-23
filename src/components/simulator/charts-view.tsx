'use client';

import * as React from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ReferenceLine,
  XAxis,
  YAxis,
} from 'recharts';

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
  formatCompactCurrency,
  formatCurrency,
  type OperationResult,
} from './types';

interface SimulatorChartsViewProps {
  result: OperationResult;
}

const EVOLUTION_CHART_CONFIG = {
  beginningBalance: {
    label: 'Saldo Devedor',
    color: 'var(--chart-2)',
  },
  rwaTotal: {
    label: 'RWA Total',
    color: 'var(--chart-3)',
  },
  regCapital: {
    label: 'Cap. Regulatório (15%)',
    color: 'var(--chart-1)',
  },
} satisfies ChartConfig;

const ANNUAL_DRE_CHART_CONFIG = {
  mob: {
    label: 'MOB',
    color: 'var(--chart-2)',
  },
  bai: {
    label: 'BAI',
    color: 'var(--chart-4)',
  },
  bdi: {
    label: 'BDI',
    color: 'var(--chart-1)',
  },
  economicProfit: {
    label: 'Lucro Econômico (EVA)',
    color: 'var(--chart-3)',
  },
} satisfies ChartConfig;

const ANNUAL_DRE_LEGEND_ORDER = ['mob', 'bai', 'bdi', 'economicProfit'] as const;
const EVOLUTION_LEGEND_ORDER = ['beginningBalance', 'rwaTotal', 'regCapital'] as const;

function OrderedChartLegendContent({
  itemOrder,
  payload,
  ...props
}: React.ComponentProps<typeof ChartLegendContent> & {
  itemOrder: readonly string[];
}) {
  const sortedPayload = React.useMemo(() => {
    if (!payload?.length) return payload;
    const rank = (key: string) => {
      const idx = itemOrder.indexOf(key);
      return idx === -1 ? itemOrder.length : idx;
    };
    return [...payload].sort((a, b) => {
      const keyA = String(a.dataKey ?? a.value ?? '');
      const keyB = String(b.dataKey ?? b.value ?? '');
      return rank(keyA) - rank(keyB);
    });
  }, [itemOrder, payload]);

  return (
    <ChartLegendContent
      payload={sortedPayload}
      className="flex-wrap gap-x-4 gap-y-1 text-foreground/85"
      {...props}
    />
  );
}

function renderCurrencyTooltipRow(
  value: unknown,
  name: unknown,
  itemColor: string | undefined,
  config: ChartConfig,
  currency: string
): React.ReactNode {
  const key = String(name ?? '');
  const entry = config[key];
  const label = entry?.label ?? key;
  const numericValue =
    typeof value === 'number'
      ? value
      : typeof value === 'string'
        ? Number(value)
        : Number.NaN;

  return (
    <div className="flex w-full items-center justify-between gap-4">
      <div className="flex items-center gap-1.5">
        <span
          aria-hidden="true"
          className="h-2.5 w-2.5 shrink-0 rounded-[2px]"
          style={{ backgroundColor: itemColor ?? entry?.color ?? 'var(--chart-1)' }}
        />
        <span className="text-muted-foreground">{label}</span>
      </div>
      <span className="font-numeric font-medium text-foreground tabular-nums">
        {Number.isFinite(numericValue)
          ? formatCurrency(numericValue, currency)
          : String(value ?? '—')}
      </span>
    </div>
  );
}

export function MonthlyEvolutionChart({ result }: { result: OperationResult }) {
  const gradientPrefix = React.useId().replace(/:/g, '');
  const currency = result.resolvedParams.currency || 'BRL';

  const monthlySeries = React.useMemo(
    () =>
      result.monthly.map((row) => ({
        month: row.month,
        year: row.year,
        label: `M${row.month}`,
        beginningBalance: row.beginningBalance,
        rwaTotal: row.rwaTotal,
        regCapital: row.regCapital,
      })),
    [result.monthly]
  );

  const balGradId = `${gradientPrefix}-bal`;
  const rwaGradId = `${gradientPrefix}-rwa`;
  const capGradId = `${gradientPrefix}-cap`;

  return (
    <Card className="h-full justify-between border border-border bg-card shadow-none ring-0">
      <CardHeader className="pb-2">
        <CardTitle className="text-sm font-semibold text-foreground">
          Evolução Mensal · Saldo Devedor vs. RWA &amp; Capital
        </CardTitle>
        <CardDescription className="text-xs">
          Trajetória mensal de exposição, RWA Total ({result.resolvedParams.approach}) e
          Capital Regulatório (15%) ao longo de {result.monthly.length}{' '}
          {result.monthly.length === 1 ? 'mês' : 'meses'}.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <ChartContainer
          config={EVOLUTION_CHART_CONFIG}
          className="aspect-auto h-[310px] w-full"
        >
          <AreaChart
            data={monthlySeries}
            margin={{ top: 8, right: 12, left: 4, bottom: 0 }}
          >
            <defs>
              <linearGradient id={balGradId} x1="0" y1="0" x2="0" y2="1">
                <stop
                  offset="5%"
                  stopColor="var(--color-beginningBalance)"
                  stopOpacity={0.22}
                />
                <stop
                  offset="95%"
                  stopColor="var(--color-beginningBalance)"
                  stopOpacity={0.02}
                />
              </linearGradient>
              <linearGradient id={rwaGradId} x1="0" y1="0" x2="0" y2="1">
                <stop
                  offset="5%"
                  stopColor="var(--color-rwaTotal)"
                  stopOpacity={0.2}
                />
                <stop
                  offset="95%"
                  stopColor="var(--color-rwaTotal)"
                  stopOpacity={0.02}
                />
              </linearGradient>
              <linearGradient id={capGradId} x1="0" y1="0" x2="0" y2="1">
                <stop
                  offset="5%"
                  stopColor="var(--color-regCapital)"
                  stopOpacity={0.22}
                />
                <stop
                  offset="95%"
                  stopColor="var(--color-regCapital)"
                  stopOpacity={0.02}
                />
              </linearGradient>
            </defs>
            <CartesianGrid
              vertical={false}
              stroke="var(--border)"
              strokeDasharray="3 3"
              strokeOpacity={0.95}
            />
            <XAxis
              dataKey="label"
              tickLine={false}
              axisLine={false}
              tickMargin={8}
              minTickGap={24}
              tick={{ fill: 'var(--muted-foreground)', fontSize: 11 }}
            />
            <YAxis
              tickLine={false}
              axisLine={false}
              tickMargin={6}
              width={80}
              tick={{ fill: 'var(--muted-foreground)', fontSize: 11 }}
              tickFormatter={(val: number) => formatCompactCurrency(val)}
            />
            <ChartTooltip
              cursor={{
                stroke: 'var(--muted-foreground)',
                strokeDasharray: '3 3',
                strokeOpacity: 0.5,
              }}
              content={
                <ChartTooltipContent
                  className="border-border bg-card text-card-foreground shadow-md"
                  labelFormatter={(_label, payload) => {
                    const first = payload?.[0]?.payload as
                      | { month?: number; year?: number }
                      | undefined;
                    if (first?.month !== undefined && first?.year !== undefined) {
                      return (
                        <span className="font-numeric font-semibold text-foreground tabular-nums">
                          Mês {first.month} · Ano {first.year}
                        </span>
                      );
                    }
                    return String(_label ?? '');
                  }}
                  formatter={(value, name, item) =>
                    renderCurrencyTooltipRow(
                      value,
                      name,
                      item?.color,
                      EVOLUTION_CHART_CONFIG,
                      currency
                    )
                  }
                />
              }
            />
            <ChartLegend
              content={<OrderedChartLegendContent itemOrder={EVOLUTION_LEGEND_ORDER} />}
            />
            <Area
              type="monotone"
              dataKey="beginningBalance"
              stroke="var(--color-beginningBalance)"
              fill={`url(#${balGradId})`}
              strokeWidth={2}
              dot={false}
              activeDot={{ r: 4 }}
            />
            <Area
              type="monotone"
              dataKey="rwaTotal"
              stroke="var(--color-rwaTotal)"
              fill={`url(#${rwaGradId})`}
              strokeWidth={2}
              dot={false}
              activeDot={{ r: 4 }}
            />
            <Area
              type="monotone"
              dataKey="regCapital"
              stroke="var(--color-regCapital)"
              fill={`url(#${capGradId})`}
              strokeWidth={2}
              dot={false}
              activeDot={{ r: 4 }}
            />
          </AreaChart>
        </ChartContainer>
      </CardContent>
    </Card>
  );
}

export function AnnualDreChart({ result }: { result: OperationResult }) {
  const currency = result.resolvedParams.currency || 'BRL';

  const annualSeries = React.useMemo(
    () =>
      result.annual.map((row) => ({
        year: row.year,
        label: `Ano ${row.year}`,
        mob: row.mob,
        bai: row.bai,
        bdi: row.bdi,
        economicProfit: row.economicProfit,
      })),
    [result.annual]
  );

  return (
    <Card className="border border-border bg-card shadow-none ring-0">
      <CardHeader className="pb-2">
        <CardTitle className="text-sm font-semibold text-foreground">
          Cascata DRE Anual · MOB, BAI, BDI &amp; EVA
        </CardTitle>
        <CardDescription className="text-xs">
          Comparativo anual de receita gerencial, lucro líquido (BDI) e criação de
          valor econômico ({annualSeries.length}{' '}
          {annualSeries.length === 1 ? 'ano' : 'anos'}).
        </CardDescription>
      </CardHeader>
      <CardContent>
        <ChartContainer
          config={ANNUAL_DRE_CHART_CONFIG}
          className="aspect-auto h-[290px] w-full"
        >
          <BarChart
            data={annualSeries}
            margin={{ top: 8, right: 12, left: 4, bottom: 0 }}
          >
            <CartesianGrid
              vertical={false}
              stroke="var(--border)"
              strokeDasharray="3 3"
              strokeOpacity={0.95}
            />
            <ReferenceLine
              y={0}
              stroke="var(--muted-foreground)"
              strokeOpacity={0.45}
              strokeWidth={1.25}
            />
            <XAxis
              dataKey="label"
              tickLine={false}
              axisLine={false}
              tickMargin={8}
              tick={{ fill: 'var(--muted-foreground)', fontSize: 11 }}
            />
            <YAxis
              tickLine={false}
              axisLine={false}
              tickMargin={6}
              width={80}
              tick={{ fill: 'var(--muted-foreground)', fontSize: 11 }}
              tickFormatter={(val: number) => formatCompactCurrency(val)}
            />
            <ChartTooltip
              cursor={{ fill: 'var(--muted)', fillOpacity: 0.45 }}
              content={
                <ChartTooltipContent
                  className="border-border bg-card text-card-foreground shadow-md"
                  labelFormatter={(label) => (
                    <span className="font-numeric font-semibold text-foreground tabular-nums">
                      {String(label ?? '')}
                    </span>
                  )}
                  formatter={(value, name, item) =>
                    renderCurrencyTooltipRow(
                      value,
                      name,
                      item?.color,
                      ANNUAL_DRE_CHART_CONFIG,
                      currency
                    )
                  }
                />
              }
            />
            <ChartLegend
              content={<OrderedChartLegendContent itemOrder={ANNUAL_DRE_LEGEND_ORDER} />}
            />
            <Bar
              dataKey="mob"
              fill="var(--color-mob)"
              radius={[3, 3, 0, 0]}
              maxBarSize={28}
            />
            <Bar
              dataKey="bai"
              fill="var(--color-bai)"
              radius={[3, 3, 0, 0]}
              maxBarSize={28}
            />
            <Bar
              dataKey="bdi"
              fill="var(--color-bdi)"
              radius={[3, 3, 0, 0]}
              maxBarSize={28}
            />
            <Bar
              dataKey="economicProfit"
              fill="var(--color-economicProfit)"
              radius={[3, 3, 0, 0]}
              maxBarSize={28}
            />
          </BarChart>
        </ChartContainer>
      </CardContent>
    </Card>
  );
}

export function SimulatorChartsView({ result }: SimulatorChartsViewProps) {
  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
      <MonthlyEvolutionChart result={result} />
      <AnnualDreChart result={result} />
    </div>
  );
}
