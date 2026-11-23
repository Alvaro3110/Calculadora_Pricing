'use client';

import * as React from 'react';
import {
  AlertTriangle,
  ArrowRight,
  GitFork,
  Info,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';

import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';

import {
  formatCurrency,
  formatPercent,
  type OperationResult,
} from './types';

export interface DreSankeyProps {
  result: OperationResult;
}

const VIEW_W = 920;
const VIEW_H = 340;
const NODE_W = 14;
const HEADER_Y = 20;
const PLOT_TOP = 40;
const TARGET_BOTTOM = 326;
const MIN_BAR_H = 6;
const LABEL_H = 26;
const GAP_Y = 12;
const BOTTOM_LABEL_H = 30;

const STAGE_X = {
  s1: 154,
  s2: 382,
  s3: 590,
  s4: 758,
} as const;

const COLORS = {
  mob: '#2563EB',
  remK: '#4F46E5',
  coi: '#D97706',
  pdd: '#64748B',
  baiRemK: '#7C3AED',
  taxes: '#E11D48',
  bdi: '#059669',
  coe: '#DC2626',
  evaPos: '#10B981',
  evaNeg: '#DC2626',
} as const;

type SankeyNodeId =
  | 'mob'
  | 'remK'
  | 'pddIn'
  | 'coi'
  | 'pddOut'
  | 'baiRemK'
  | 'taxes'
  | 'bdi'
  | 'deficit'
  | 'coe'
  | 'eva';

type LabelPlacement = 'left' | 'right' | 'bottom-end';

interface SankeyNode {
  id: SankeyNodeId;
  stage: 1 | 2 | 3 | 4;
  label: string;
  fullLabel: string;
  formula: string;
  value: number;
  signedValue: number;
  shareOfRevenue: number;
  color: string;
  x: number;
  y: number;
  h: number;
  labelPlacement: LabelPlacement;
  dashed?: boolean;
  valuePrefix?: string;
}

interface SankeyLink {
  id: string;
  source: SankeyNodeId;
  target: SankeyNodeId;
  label: string;
  formula: string;
  value: number;
  signedValue: number;
  shareOfRevenue: number;
  sourceColor: string;
  targetColor: string;
  path: string;
  topEdgePath?: string;
  bottomEdgePath?: string;
  dashed?: boolean;
}

interface HoveredItem {
  kind: 'node' | 'link';
  id: string;
  title: string;
  formula: string;
  signedValue: number;
  shareOfRevenue: number;
  color: string;
  dashed?: boolean;
}

function formatSankeyCompact(value: number, currency: string): string {
  if (!Number.isFinite(value)) return '—';
  const symbol = currency === 'BRL' ? 'R$' : 'US$';
  const clean = Math.abs(value) < 0.005 ? 0 : value;
  const abs = Math.abs(clean);
  const sign = clean < 0 ? '-' : '';
  if (abs >= 1_000_000_000) {
    return `${sign}${symbol} ${(abs / 1_000_000_000).toLocaleString('pt-BR', {
      maximumFractionDigits: 2,
    })}B`;
  }
  if (abs >= 1_000_000) {
    return `${sign}${symbol} ${(abs / 1_000_000).toLocaleString('pt-BR', {
      maximumFractionDigits: 2,
    })}M`;
  }
  if (abs >= 1_000) {
    return `${sign}${symbol} ${(abs / 1_000).toLocaleString('pt-BR', {
      maximumFractionDigits: 1,
    })}k`;
  }
  return formatCurrency(clean, currency);
}

function buildRibbonPath(
  x0: number,
  y0Top: number,
  y0Bot: number,
  x1: number,
  y1Top: number,
  y1Bot: number
): string {
  const mx = (x0 + x1) / 2;
  return [
    `M ${x0.toFixed(1)} ${y0Top.toFixed(1)}`,
    `C ${mx.toFixed(1)} ${y0Top.toFixed(1)}, ${mx.toFixed(1)} ${y1Top.toFixed(1)}, ${x1.toFixed(1)} ${y1Top.toFixed(1)}`,
    `L ${x1.toFixed(1)} ${y1Bot.toFixed(1)}`,
    `C ${mx.toFixed(1)} ${y1Bot.toFixed(1)}, ${mx.toFixed(1)} ${y0Bot.toFixed(1)}, ${x0.toFixed(1)} ${y0Bot.toFixed(1)}`,
    'Z',
  ].join(' ');
}

function buildCubicEdge(
  x0: number,
  y0: number,
  x1: number,
  y1: number
): string {
  const mx = (x0 + x1) / 2;
  return `M ${x0.toFixed(1)} ${y0.toFixed(1)} C ${mx.toFixed(1)} ${y0.toFixed(1)}, ${mx.toFixed(1)} ${y1.toFixed(1)}, ${x1.toFixed(1)} ${y1.toFixed(1)}`;
}

interface SankeyMetrics {
  mob: number;
  remK: number;
  pdd: number;
  coi: number;
  bai: number;
  taxBase: number;
  taxes: number;
  bdi: number;
  costOfCapital: number;
  eva: number;
  totalRevenue: number;
  isDeficit: boolean;
  coiPct: number;
  taxRate: number;
  coeAnnual: number;
}

interface SankeyLayout {
  nodes: SankeyNode[];
  links: SankeyLink[];
  hasData: boolean;
}

function buildSankeyLayout(m: SankeyMetrics): SankeyLayout {
  const vMob = Math.max(0, m.mob);
  const vRemK = Math.max(0, m.remK);
  const vCoi = Math.max(0, m.coi);
  const hasPddOut = m.pdd > 0.01;
  const hasPddIn = m.pdd < -0.01;
  const vPddOut = hasPddOut ? m.pdd : 0;
  const vPddIn = hasPddIn ? Math.abs(m.pdd) : 0;
  const vTaxBase = Math.max(0, m.taxBase);
  const vTaxes = Math.max(0, m.taxes);
  const vBdi = Math.max(0, m.bdi);
  const vCoe = Math.max(0, m.costOfCapital);
  const vEvaPos = !m.isDeficit ? Math.max(0, m.eva) : 0;
  const vDeficit = m.isDeficit ? Math.abs(m.eva) : 0;

  if (m.totalRevenue <= 0.01 && vCoe <= 0.01) {
    return { nodes: [], links: [], hasData: false };
  }

  const share = (val: number) =>
    m.totalRevenue > 0.01 ? val / m.totalRevenue : 0;

  const computeBoxes = (scale: number) => {
    const barH = (v: number, forceMin = false) => {
      if (v <= 0.01) return forceMin ? MIN_BAR_H : 0;
      return Math.max(MIN_BAR_H, v * scale);
    };

    // Coluna 1 — Entradas
    const mobY = PLOT_TOP;
    const mobH = barH(vMob, true);
    let cursor1 = mobY + Math.max(mobH, LABEL_H) + GAP_Y;

    const showRemK = vRemK > 0.01;
    const remKY = cursor1;
    const remKH = showRemK ? barH(vRemK) : 0;
    if (showRemK) {
      cursor1 = remKY + Math.max(remKH, LABEL_H) + GAP_Y;
    }

    const pddInY = cursor1;
    const pddInH = hasPddIn ? barH(vPddIn) : 0;

    // Coluna 2 — Operacional (COI, PDD opcional, BAI + RemK)
    let cursor2 = PLOT_TOP;
    const showCoi = vCoi > 0.01;
    const coiY = cursor2;
    const coiH = showCoi ? barH(vCoi) : 0;
    if (showCoi) {
      cursor2 = coiY + Math.max(coiH, LABEL_H) + GAP_Y;
    }

    const pddOutY = cursor2;
    const pddOutH = hasPddOut ? barH(vPddOut) : 0;
    if (hasPddOut) {
      cursor2 = pddOutY + Math.max(pddOutH, LABEL_H) + GAP_Y;
    }

    const baiRemKY = cursor2;
    const baiRemKH = barH(vTaxBase, true);

    // Coluna 3 — Resultado Líquido (Impostos alinhado ao topo de BAI+RemK, BDI abaixo)
    let cursor3 = baiRemKY;
    const showTaxes = vTaxes > 0.01;
    const taxY = cursor3;
    const taxH = showTaxes ? barH(vTaxes) : 0;
    if (showTaxes) {
      cursor3 = taxY + Math.max(taxH, LABEL_H) + GAP_Y;
    }

    const bdiY = cursor3;
    const bdiH = barH(vBdi, true);

    // Coluna 4 — Destinação Econômica do BDI
    let coeY = bdiY;
    let coeH = 0;
    let evaY = bdiY;
    let evaH = 0;
    let deficitY = bdiY;
    let deficitH = 0;

    if (!m.isDeficit) {
      coeY = bdiY;
      coeH = vCoe > 0.01 ? barH(vCoe) : 0;
      evaY = vCoe > 0.01 ? coeY + Math.max(coeH, LABEL_H) + GAP_Y : bdiY;
      evaH = barH(vEvaPos, true);
    } else {
      deficitY = bdiY + bdiH + BOTTOM_LABEL_H + 8;
      deficitH = barH(vDeficit, true);
      coeY = bdiY;
      coeH = Math.max(barH(vCoe, true), bdiH + deficitH);
    }

    const col1Bottom = hasPddIn
      ? pddInY + Math.max(pddInH, LABEL_H)
      : showRemK
        ? remKY + Math.max(remKH, LABEL_H)
        : mobY + Math.max(mobH, LABEL_H);
    const col2Bottom = baiRemKY + baiRemKH + BOTTOM_LABEL_H;
    const col3Bottom = m.isDeficit
      ? deficitY + Math.max(deficitH, LABEL_H)
      : bdiY + bdiH + BOTTOM_LABEL_H;
    const col4Bottom = m.isDeficit
      ? coeY + Math.max(coeH, LABEL_H)
      : evaY + Math.max(evaH, LABEL_H);

    const maxBottom = Math.max(col1Bottom, col2Bottom, col3Bottom, col4Bottom);

    return {
      mobY,
      mobH,
      showRemK,
      remKY,
      remKH,
      pddInY,
      pddInH,
      showCoi,
      coiY,
      coiH,
      pddOutY,
      pddOutH,
      baiRemKY,
      baiRemKH,
      showTaxes,
      taxY,
      taxH,
      bdiY,
      bdiH,
      coeY,
      coeH,
      evaY,
      evaH,
      deficitY,
      deficitH,
      maxBottom,
    };
  };

  // Busca binária para a maior escala proporcional que respeita TARGET_BOTTOM sem colisão
  const referenceDenominator = Math.max(
    m.totalRevenue,
    vCoe,
    vCoi + vTaxes + vCoe,
    1
  );
  let low = 0;
  let high = (TARGET_BOTTOM - PLOT_TOP) / referenceDenominator * 1.4;
  for (let i = 0; i < 24; i += 1) {
    const mid = (low + high) / 2;
    const candidate = computeBoxes(mid);
    if (candidate.maxBottom <= TARGET_BOTTOM) {
      low = mid;
    } else {
      high = mid;
    }
  }

  const box = computeBoxes(low);

  // Monta nós
  const nodeMap = new Map<SankeyNodeId, SankeyNode>();
  const addNode = (node: SankeyNode) => {
    nodeMap.set(node.id, node);
  };

  addNode({
    id: 'mob',
    stage: 1,
    label: 'MOB · Margem Bruta',
    fullLabel: 'MOB — Margem Operacional Bruta',
    formula: 'Juros + Tarifas/Fees acumulados na operação',
    value: vMob,
    signedValue: m.mob,
    shareOfRevenue: share(m.mob),
    color: COLORS.mob,
    x: STAGE_X.s1,
    y: box.mobY,
    h: box.mobH,
    labelPlacement: 'left',
  });

  if (box.showRemK) {
    addNode({
      id: 'remK',
      stage: 1,
      label: 'RemK · Rem. Capital',
      fullLabel: 'RemK — Remuneração do Capital',
      formula: 'RWA × 12,90% × Taxa de Recursos Livres',
      value: vRemK,
      signedValue: m.remK,
      shareOfRevenue: share(m.remK),
      color: COLORS.remK,
      x: STAGE_X.s1,
      y: box.remKY,
      h: box.remKH,
      labelPlacement: 'left',
    });
  }

  if (hasPddIn) {
    addNode({
      id: 'pddIn',
      stage: 1,
      label: 'PDD Líq. (Reversão)',
      fullLabel: 'PDD Líquida — Reversão IFRS 9',
      formula: 'Reversão líquida acumulada de provisão IFRS 9',
      value: vPddIn,
      signedValue: -m.pdd,
      shareOfRevenue: share(-m.pdd),
      color: COLORS.pdd,
      x: STAGE_X.s1,
      y: box.pddInY,
      h: box.pddInH,
      labelPlacement: 'left',
    });
  }

  if (box.showCoi) {
    addNode({
      id: 'coi',
      stage: 2,
      label: 'COI · Custo Op.',
      fullLabel: 'COI — Custo Operacional (Gastos)',
      formula: `MOB × COI (${formatPercent(m.coiPct, 2)})`,
      value: vCoi,
      signedValue: -m.coi,
      shareOfRevenue: share(m.coi),
      color: COLORS.coi,
      x: STAGE_X.s2,
      y: box.coiY,
      h: box.coiH,
      labelPlacement: 'right',
    });
  }

  if (hasPddOut) {
    addNode({
      id: 'pddOut',
      stage: 2,
      label: 'PDD Líq. (IFRS 9)',
      fullLabel: 'PDD Líquida — Provisão IFRS 9',
      formula: 'Saldo líquido acumulado de provisão de crédito IFRS 9',
      value: vPddOut,
      signedValue: -m.pdd,
      shareOfRevenue: share(m.pdd),
      color: COLORS.pdd,
      x: STAGE_X.s2,
      y: box.pddOutY,
      h: box.pddOutH,
      labelPlacement: 'right',
    });
  }

  addNode({
    id: 'baiRemK',
    stage: 2,
    label: 'BAI + RemK',
    fullLabel: 'BAI + RemK — Base Tributável Gerencial',
    formula: 'MOB − PDD − COI + RemK',
    value: vTaxBase,
    signedValue: m.taxBase,
    shareOfRevenue: share(m.taxBase),
    color: COLORS.baiRemK,
    x: STAGE_X.s2,
    y: box.baiRemKY,
    h: box.baiRemKH,
    labelPlacement: 'bottom-end',
  });

  if (box.showTaxes) {
    addNode({
      id: 'taxes',
      stage: 3,
      label: 'Impostos (IR/CSLL)',
      fullLabel: 'Impostos — IR / CSLL',
      formula: `(BAI + RemK) × Alíquota (${formatPercent(m.taxRate, 2)})`,
      value: vTaxes,
      signedValue: -m.taxes,
      shareOfRevenue: share(m.taxes),
      color: COLORS.taxes,
      x: STAGE_X.s3,
      y: box.taxY,
      h: box.taxH,
      labelPlacement: 'right',
    });
  }

  addNode({
    id: 'bdi',
    stage: 3,
    label: 'BDI · Lucro Líq.',
    fullLabel: 'BDI — Lucro Líquido Gerencial',
    formula: 'BAI + RemK − Impostos (IR / CSLL)',
    value: vBdi,
    signedValue: m.bdi,
    shareOfRevenue: share(m.bdi),
    color: COLORS.bdi,
    x: STAGE_X.s3,
    y: box.bdiY,
    h: box.bdiH,
    labelPlacement: 'bottom-end',
  });

  if (!m.isDeficit) {
    if (vCoe > 0.01) {
      addNode({
        id: 'coe',
        stage: 4,
        label: 'Custo Capital (CoE)',
        fullLabel: 'Custo de Capital Regulatório (CoE)',
        formula: `Capital Regulatório (15% RWA) × CoE (${formatPercent(m.coeAnnual, 2)} a.a.)`,
        value: vCoe,
        signedValue: -m.costOfCapital,
        shareOfRevenue: share(m.costOfCapital),
        color: COLORS.coe,
        x: STAGE_X.s4,
        y: box.coeY,
        h: box.coeH,
        labelPlacement: 'right',
      });
    }

    addNode({
      id: 'eva',
      stage: 4,
      label: 'EVA · Criação Valor',
      fullLabel: 'EVA — Lucro Econômico (Criação de Valor)',
      formula: 'BDI − Custo de Capital Regulatório (CoE)',
      value: vEvaPos,
      signedValue: m.eva,
      shareOfRevenue: share(m.eva),
      color: COLORS.evaPos,
      x: STAGE_X.s4,
      y: box.evaY,
      h: box.evaH,
      labelPlacement: 'right',
      valuePrefix: '+',
    });
  } else {
    addNode({
      id: 'deficit',
      stage: 3,
      label: 'EVA Negativo (Déficit)',
      fullLabel: 'EVA Negativo — Déficit de Custo de Capital',
      formula: 'Parcela do CoE não coberta pelo BDI (BDI − CoE < 0)',
      value: vDeficit,
      signedValue: m.eva,
      shareOfRevenue: share(m.eva),
      color: COLORS.evaNeg,
      x: STAGE_X.s3,
      y: box.deficitY,
      h: box.deficitH,
      labelPlacement: 'left',
      dashed: true,
    });

    addNode({
      id: 'coe',
      stage: 4,
      label: 'Custo Capital (CoE)',
      fullLabel: 'Custo de Capital Regulatório (CoE)',
      formula: `Exige BDI + Déficit EVA · CoE ${formatPercent(m.coeAnnual, 2)} a.a.`,
      value: vCoe,
      signedValue: -m.costOfCapital,
      shareOfRevenue: share(m.costOfCapital),
      color: COLORS.coe,
      x: STAGE_X.s4,
      y: box.coeY,
      h: box.coeH,
      labelPlacement: 'right',
    });
  }

  // Especificação ordenada dos fluxos (sem cruzamentos — planar)
  interface RawLinkSpec {
    id: string;
    source: SankeyNodeId;
    target: SankeyNodeId;
    label: string;
    formula: string;
    value: number;
    signedValue: number;
    dashed?: boolean;
  }

  const rawLinks: RawLinkSpec[] = [];

  // Stage 1 -> Stage 2 (ordem de cima para baixo garante 0 cruzamentos)
  if (box.showCoi && vMob > 0.01) {
    rawLinks.push({
      id: 'mob-coi',
      source: 'mob',
      target: 'coi',
      label: 'MOB → COI (Custo Operacional)',
      formula: `Gastos operacionais = ${formatPercent(m.coiPct, 2)} da MOB`,
      value: Math.min(vMob, vCoi),
      signedValue: -m.coi,
    });
  }

  if (hasPddOut && vMob > 0.01) {
    rawLinks.push({
      id: 'mob-pdd',
      source: 'mob',
      target: 'pddOut',
      label: 'MOB → PDD Líq. (IFRS 9)',
      formula: 'Provisão líquida acumulada de risco de crédito',
      value: vPddOut,
      signedValue: -m.pdd,
    });
  }

  const vBaiFromMob = Math.max(0, vMob - vCoi - vPddOut);
  if (vBaiFromMob > 0.01) {
    rawLinks.push({
      id: 'mob-baiRemK',
      source: 'mob',
      target: 'baiRemK',
      label: 'MOB → BAI (Margem retida após COI/PDD)',
      formula: 'Parcela operacional da MOB que compõe BAI + RemK',
      value: vBaiFromMob,
      signedValue: vBaiFromMob,
    });
  }

  if (box.showRemK) {
    rawLinks.push({
      id: 'remK-baiRemK',
      source: 'remK',
      target: 'baiRemK',
      label: 'RemK → BAI + RemK',
      formula: 'Remuneração de recursos livres somada ao BAI',
      value: vRemK,
      signedValue: m.remK,
    });
  }

  if (hasPddIn) {
    rawLinks.push({
      id: 'pddIn-baiRemK',
      source: 'pddIn',
      target: 'baiRemK',
      label: 'PDD Reversão → BAI + RemK',
      formula: 'Reversão líquida de provisão IFRS 9 incorporada ao resultado',
      value: vPddIn,
      signedValue: vPddIn,
    });
  }

  // Stage 2 -> Stage 3
  if (box.showTaxes && vTaxBase > 0.01) {
    rawLinks.push({
      id: 'baiRemK-taxes',
      source: 'baiRemK',
      target: 'taxes',
      label: 'BAI + RemK → Impostos (IR/CSLL)',
      formula: `Tributação efetiva de ${formatPercent(m.taxRate, 2)} sobre a base`,
      value: vTaxes,
      signedValue: -m.taxes,
    });
  }

  if (vBdi > 0.01 && vTaxBase > 0.01) {
    rawLinks.push({
      id: 'baiRemK-bdi',
      source: 'baiRemK',
      target: 'bdi',
      label: 'BAI + RemK → BDI (Lucro Líquido)',
      formula: 'Resultado líquido disponível após IR/CSLL',
      value: vBdi,
      signedValue: m.bdi,
    });
  }

  // Stage 3 -> Stage 4
  if (!m.isDeficit) {
    if (vCoe > 0.01 && vBdi > 0.01) {
      rawLinks.push({
        id: 'bdi-coe',
        source: 'bdi',
        target: 'coe',
        label: 'BDI → Custo de Capital (CoE)',
        formula: `Remuneração mínima exigida pelo capital (${formatPercent(m.coeAnnual, 2)} a.a.)`,
        value: vCoe,
        signedValue: -m.costOfCapital,
      });
    }
    if (vEvaPos > 0.01 && vBdi > 0.01) {
      rawLinks.push({
        id: 'bdi-eva',
        source: 'bdi',
        target: 'eva',
        label: 'BDI → EVA (Criação de Valor)',
        formula: 'Excedente econômico acima do Custo de Capital (CoE)',
        value: vEvaPos,
        signedValue: m.eva,
      });
    }
  } else {
    if (vBdi > 0.01) {
      rawLinks.push({
        id: 'bdi-coe',
        source: 'bdi',
        target: 'coe',
        label: 'BDI → Cobertura parcial do CoE',
        formula: `BDI cobre ${vCoe > 0.01 ? formatPercent(vBdi / vCoe, 1) : '0,0%'} do Custo de Capital exigido`,
        value: vBdi,
        signedValue: m.bdi,
      });
    }
    if (vDeficit > 0.01) {
      rawLinks.push({
        id: 'deficit-coe',
        source: 'deficit',
        target: 'coe',
        label: 'EVA Negativo → Déficit de Capital',
        formula: 'Destruição de valor: diferença entre BDI e Custo de Capital (CoE)',
        value: vDeficit,
        signedValue: m.eva,
        dashed: true,
      });
    }
  }

  // Distribuição proporcional flush dos ribbons na saída de cada nó e entrada de cada destino
  const outTotals = new Map<SankeyNodeId, number>();
  const inTotals = new Map<SankeyNodeId, number>();
  for (const l of rawLinks) {
    outTotals.set(l.source, (outTotals.get(l.source) ?? 0) + l.value);
    inTotals.set(l.target, (inTotals.get(l.target) ?? 0) + l.value);
  }

  const outOffsets = new Map<SankeyNodeId, number>();
  const inOffsets = new Map<SankeyNodeId, number>();

  const links: SankeyLink[] = [];
  for (const l of rawLinks) {
    const src = nodeMap.get(l.source);
    const tgt = nodeMap.get(l.target);
    if (!src || !tgt) continue;

    const totalOut = outTotals.get(l.source) || 1;
    const totalIn = inTotals.get(l.target) || 1;
    const prevOut = outOffsets.get(l.source) ?? 0;
    const prevIn = inOffsets.get(l.target) ?? 0;

    const hSrc = (l.value / totalOut) * src.h;
    const hTgt = (l.value / totalIn) * tgt.h;

    const y0Top = src.y + prevOut;
    const y0Bot = y0Top + hSrc;
    const y1Top = tgt.y + prevIn;
    const y1Bot = y1Top + hTgt;

    outOffsets.set(l.source, prevOut + hSrc);
    inOffsets.set(l.target, prevIn + hTgt);

    const x0 = src.x + NODE_W;
    const x1 = tgt.x;

    links.push({
      id: l.id,
      source: l.source,
      target: l.target,
      label: l.label,
      formula: l.formula,
      value: l.value,
      signedValue: l.signedValue,
      shareOfRevenue: share(l.signedValue),
      sourceColor: src.color,
      targetColor: tgt.color,
      path: buildRibbonPath(x0, y0Top, y0Bot, x1, y1Top, y1Bot),
      topEdgePath: l.dashed ? buildCubicEdge(x0, y0Top, x1, y1Top) : undefined,
      bottomEdgePath: l.dashed
        ? buildCubicEdge(x0, y0Bot, x1, y1Bot)
        : undefined,
      dashed: l.dashed,
    });
  }

  return {
    nodes: Array.from(nodeMap.values()),
    links,
    hasData: true,
  };
}

export function DreSankey({ result }: DreSankeyProps) {
  const gradientPrefix = React.useId().replace(/:/g, '');
  const { totals, monthly, resolvedParams } = result;
  const currency = resolvedParams.currency || 'BRL';

  const [hovered, setHovered] = React.useState<HoveredItem | null>(null);

  const metrics = React.useMemo<SankeyMetrics>(() => {
    const costOfCapital = monthly.reduce(
      (acc, row) => acc + row.costOfCapital,
      0
    );
    const totalRevenue = Math.max(0, totals.mob) + Math.max(0, totals.remK);
    const taxBase = totals.bai + totals.remK;

    return {
      mob: totals.mob,
      remK: totals.remK,
      pdd: totals.pdd,
      coi: totals.expenses,
      bai: totals.bai,
      taxBase,
      taxes: totals.taxes,
      bdi: totals.bdi,
      costOfCapital,
      eva: totals.economicProfit,
      totalRevenue,
      isDeficit: totals.economicProfit < -0.005,
      coiPct: resolvedParams.coi,
      taxRate: resolvedParams.taxRate,
      coeAnnual: resolvedParams.coeAnnual,
    };
  }, [totals, monthly, resolvedParams]);

  const layout = React.useMemo(() => buildSankeyLayout(metrics), [metrics]);

  const bdiConversionRatio =
    metrics.totalRevenue > 0.01 ? metrics.bdi / metrics.totalRevenue : 0;
  const coeCoverageRatio =
    metrics.costOfCapital > 0.01 ? metrics.bdi / metrics.costOfCapital : 0;

  const isLinkHighlighted = React.useCallback(
    (link: SankeyLink): boolean => {
      if (!hovered) return true;
      if (hovered.kind === 'link') return hovered.id === link.id;
      return link.source === hovered.id || link.target === hovered.id;
    },
    [hovered]
  );

  const isNodeHighlighted = React.useCallback(
    (node: SankeyNode): boolean => {
      if (!hovered) return true;
      if (hovered.kind === 'node') return hovered.id === node.id;
      const activeLink = layout.links.find((l) => l.id === hovered.id);
      if (!activeLink) return false;
      return activeLink.source === node.id || activeLink.target === node.id;
    },
    [hovered, layout.links]
  );

  const selectNode = React.useCallback((node: SankeyNode) => {
    setHovered({
      kind: 'node',
      id: node.id,
      title: node.fullLabel,
      formula: node.formula,
      signedValue: node.signedValue,
      shareOfRevenue: node.shareOfRevenue,
      color: node.color,
      dashed: node.dashed,
    });
  }, []);

  const selectLink = React.useCallback((link: SankeyLink) => {
    setHovered({
      kind: 'link',
      id: link.id,
      title: link.label,
      formula: link.formula,
      signedValue: link.signedValue,
      shareOfRevenue: link.shareOfRevenue,
      color: link.dashed ? COLORS.evaNeg : link.targetColor,
      dashed: link.dashed,
    });
  }, []);

  const clearHover = React.useCallback(() => setHovered(null), []);

  const renderNodeLabel = (node: SankeyNode) => {
    const compactVal = formatSankeyCompact(node.signedValue, currency);
    const displayVal =
      node.valuePrefix && node.signedValue > 0.005
        ? `${node.valuePrefix}${compactVal}`
        : compactVal;
    const pctText = formatPercent(Math.abs(node.shareOfRevenue), 1);
    const subline = `${displayVal} · ${pctText}`;

    const isActive = isNodeHighlighted(node);
    const opacity = isActive ? 1 : 0.4;

    if (node.labelPlacement === 'bottom-end') {
      const anchorX = node.x + NODE_W;
      const baseY = node.y + node.h + 13;
      return (
        <g opacity={opacity} className="pointer-events-none transition-opacity duration-150">
          <text
            x={anchorX}
            y={baseY}
            textAnchor="end"
            className="fill-foreground"
            fontSize={10.5}
            fontWeight={600}
          >
            {node.label}
          </text>
          <text
            x={anchorX}
            y={baseY + 13}
            textAnchor="end"
            className="fill-muted-foreground"
            fontSize={9.5}
            style={{ fontVariantNumeric: 'tabular-nums' }}
          >
            {subline}
          </text>
        </g>
      );
    }

    const isLeft = node.labelPlacement === 'left';
    const textX = isLeft ? node.x - 8 : node.x + NODE_W + 8;
    const anchor = isLeft ? 'end' : 'start';
    // Centraliza no bloco da barra mantendo o rótulo estritamente dentro da faixa [node.y, node.y + max(h, LABEL_H)]
    const midY = node.y + Math.max(node.h, LABEL_H) / 2;

    return (
      <g opacity={opacity} className="pointer-events-none transition-opacity duration-150">
        <text
          x={textX}
          y={midY - 2}
          textAnchor={anchor}
          className={node.dashed ? 'fill-rose-700 dark:fill-rose-400' : 'fill-foreground'}
          fontSize={10.5}
          fontWeight={600}
        >
          {node.label}
        </text>
        <text
          x={textX}
          y={midY + 11}
          textAnchor={anchor}
          className={node.dashed ? 'fill-rose-600 dark:fill-rose-400' : 'fill-muted-foreground'}
          fontSize={9.5}
          style={{ fontVariantNumeric: 'tabular-nums' }}
        >
          {subline}
        </text>
      </g>
    );
  };

  return (
    <Card className="border border-border bg-card shadow-none ring-0">
      <CardHeader className="pb-2">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="space-y-0.5">
            <div className="flex items-center gap-1.5">
              <GitFork className="size-4 text-muted-foreground" />
              <CardTitle className="text-sm font-semibold text-foreground">
                Fluxo Sankey do DRE Total Acumulado
              </CardTitle>
            </div>
            <CardDescription className="text-xs">
              Decomposição proporcional das receitas (MOB + RemK) até Lucro Líquido (BDI) e
              Lucro Econômico (EVA) no horizonte completo ({monthly.length}{' '}
              {monthly.length === 1 ? 'mês' : 'meses'}).
            </CardDescription>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {metrics.isDeficit ? (
              <Badge
                variant="outline"
                className="gap-1 border-rose-200 bg-rose-50 font-numeric text-[11px] text-rose-800 tabular-nums dark:border-rose-500/40 dark:bg-rose-500/12 dark:text-rose-400"
              >
                <TrendingDown className="size-3" />
                Déficit de Capital: {formatCurrency(metrics.eva, currency)}
              </Badge>
            ) : (
              <Badge
                variant="outline"
                className="gap-1 border-emerald-200 bg-emerald-50 font-numeric text-[11px] text-emerald-800 tabular-nums dark:border-emerald-500/40 dark:bg-emerald-500/12 dark:text-emerald-400"
              >
                <TrendingUp className="size-3" />
                Criação de Valor: +{formatCurrency(metrics.eva, currency)}
              </Badge>
            )}
            <Badge
              variant="secondary"
              className="border border-border bg-muted/60 font-numeric text-[11px] text-foreground tabular-nums"
            >
              % sobre MOB + RemK
            </Badge>
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-3">
        {/* Barra Interativa de Inspeção / Tooltip (altura estável, sem layout shift) */}
        <div
          data-sankey-inspector
          aria-live="polite"
          className={cn(
            'flex min-h-[42px] flex-wrap items-center justify-between gap-x-4 gap-y-1.5 rounded-lg border px-3 py-2 text-xs transition-colors',
            hovered
              ? hovered.dashed
                ? 'border-rose-300 bg-rose-50/80 dark:border-rose-500/40 dark:bg-rose-500/[0.08]'
                : 'border-border bg-muted/65'
              : 'border-border bg-muted/35'
          )}
        >
          {hovered ? (
            <>
              <div className="flex min-w-0 items-center gap-2">
                <span
                  aria-hidden="true"
                  className={cn(
                    'size-2.5 shrink-0 rounded-full',
                    hovered.dashed && 'ring-2 ring-rose-500/40'
                  )}
                  style={{ backgroundColor: hovered.color }}
                />
                <span className="truncate font-semibold text-foreground">
                  {hovered.title}
                </span>
                <span className="hidden text-muted-foreground md:inline">
                  · {hovered.formula}
                </span>
              </div>
              <div className="flex shrink-0 items-center gap-3 font-numeric tabular-nums">
                <span className="font-semibold text-foreground">
                  {formatCurrency(hovered.signedValue, currency)}
                </span>
                <Badge
                  variant="outline"
                  className="font-numeric text-[11px] tabular-nums"
                >
                  {formatPercent(Math.abs(hovered.shareOfRevenue), 2)} da receita
                </Badge>
              </div>
            </>
          ) : (
            <>
              <div className="flex items-center gap-2 text-muted-foreground">
                <Info className="size-3.5 shrink-0" />
                <span>
                  Passe o mouse ou foque em qualquer nó ou fluxo para inspecionar valores exatos
                  e participação sobre a receita total.
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-3 font-numeric text-[11px] text-muted-foreground tabular-nums">
                <span>
                  Conversão Receita <ArrowRight className="inline size-3" /> BDI:{' '}
                  <strong className="text-foreground">
                    {formatPercent(bdiConversionRatio, 1)}
                  </strong>
                </span>
                <span>
                  Cobertura CoE:{' '}
                  <strong
                    className={cn(
                      coeCoverageRatio >= 1
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-rose-700 dark:text-rose-400'
                    )}
                  >
                    {formatPercent(coeCoverageRatio, 1)}
                  </strong>
                </span>
              </div>
            </>
          )}
        </div>

        {/* Diagrama SVG Responsivo */}
        {layout.hasData ? (
          <div className="w-full overflow-hidden rounded-lg border border-border bg-card px-2 py-2 dark:bg-background/40">
            <svg
              viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
              className="h-auto w-full select-none"
              role="img"
              aria-label="Diagrama Sankey do DRE Total Acumulado da operação"
              onMouseLeave={clearHover}
            >
              <defs>
                {layout.links.map((link) => (
                  <linearGradient
                    key={link.id}
                    id={`${gradientPrefix}-${link.id}`}
                    x1="0%"
                    y1="0%"
                    x2="100%"
                    y2="0%"
                  >
                    <stop offset="0%" stopColor={link.sourceColor} />
                    <stop offset="100%" stopColor={link.targetColor} />
                  </linearGradient>
                ))}
              </defs>

              {/* Cabeçalhos dos 4 Estágios */}
              <g className="pointer-events-none">
                <text
                  x={STAGE_X.s1 + NODE_W / 2}
                  y={HEADER_Y}
                  textAnchor="middle"
                  className="fill-muted-foreground"
                  fontSize={9.5}
                  fontWeight={600}
                  letterSpacing="0.06em"
                >
                  1. ENTRADAS
                </text>
                <text
                  x={STAGE_X.s2 + NODE_W / 2}
                  y={HEADER_Y}
                  textAnchor="middle"
                  className="fill-muted-foreground"
                  fontSize={9.5}
                  fontWeight={600}
                  letterSpacing="0.06em"
                >
                  2. BASE TRIBUTÁVEL
                </text>
                <text
                  x={STAGE_X.s3 + NODE_W / 2}
                  y={HEADER_Y}
                  textAnchor="middle"
                  className="fill-muted-foreground"
                  fontSize={9.5}
                  fontWeight={600}
                  letterSpacing="0.06em"
                >
                  3. RESULTADO LÍQUIDO
                </text>
                <text
                  x={STAGE_X.s4 + NODE_W / 2}
                  y={HEADER_Y}
                  textAnchor="middle"
                  className="fill-muted-foreground"
                  fontSize={9.5}
                  fontWeight={600}
                  letterSpacing="0.06em"
                >
                  4. DESTINAÇÃO ECONÔMICA
                </text>
                <line
                  x1={14}
                  y1={28}
                  x2={VIEW_W - 14}
                  y2={28}
                  stroke="var(--border)"
                  strokeWidth={1}
                  strokeOpacity={0.9}
                />
              </g>

              {/* Fluxos Bézier (Ribbons) */}
              <g>
                {layout.links.map((link) => {
                  const highlighted = isLinkHighlighted(link);
                  const isExact =
                    hovered?.kind === 'link' && hovered.id === link.id;
                  const fillOpacity = link.dashed
                    ? isExact
                      ? 0.42
                      : highlighted
                        ? 0.25
                        : 0.09
                    : isExact
                      ? 0.62
                      : highlighted
                        ? 0.42
                        : 0.14;

                  return (
                    <g
                      key={link.id}
                      data-sankey-link={link.id}
                      role="button"
                      tabIndex={0}
                      aria-label={`${link.label}: ${formatCurrency(link.signedValue, currency)}`}
                      className="cursor-pointer outline-none"
                      onMouseEnter={() => selectLink(link)}
                      onFocus={() => selectLink(link)}
                      onBlur={clearHover}
                      onClick={() => selectLink(link)}
                    >
                      <path
                        d={link.path}
                        fill={`url(#${gradientPrefix}-${link.id})`}
                        fillOpacity={fillOpacity}
                        className="transition-all duration-150"
                      />
                      {link.dashed && link.topEdgePath && link.bottomEdgePath && (
                        <>
                          <path
                            d={link.topEdgePath}
                            fill="none"
                            stroke={COLORS.evaNeg}
                            strokeWidth={1.5}
                            strokeDasharray="5 4"
                            strokeOpacity={highlighted ? 0.9 : 0.3}
                          />
                          <path
                            d={link.bottomEdgePath}
                            fill="none"
                            stroke={COLORS.evaNeg}
                            strokeWidth={1.5}
                            strokeDasharray="5 4"
                            strokeOpacity={highlighted ? 0.9 : 0.3}
                          />
                        </>
                      )}
                    </g>
                  );
                })}
              </g>

              {/* Nós Verticais + Rótulos sem Sobreposição */}
              <g>
                {layout.nodes.map((node) => {
                  const highlighted = isNodeHighlighted(node);
                  const isExact =
                    hovered?.kind === 'node' && hovered.id === node.id;

                  return (
                    <g
                      key={node.id}
                      data-sankey-node={node.id}
                      role="button"
                      tabIndex={0}
                      aria-label={`${node.fullLabel}: ${formatCurrency(node.signedValue, currency)}`}
                      className="cursor-pointer outline-none"
                      onMouseEnter={() => selectNode(node)}
                      onFocus={() => selectNode(node)}
                      onBlur={clearHover}
                      onClick={() => selectNode(node)}
                    >
                      <rect
                        x={node.x}
                        y={node.y}
                        width={NODE_W}
                        height={node.h}
                        rx={3}
                        fill={node.color}
                        fillOpacity={
                          node.dashed
                            ? highlighted
                              ? 0.28
                              : 0.1
                            : highlighted
                              ? 0.95
                              : 0.35
                        }
                        stroke={
                          node.dashed
                            ? COLORS.evaNeg
                            : isExact
                              ? 'var(--foreground)'
                              : node.color
                        }
                        strokeWidth={node.dashed ? 1.75 : isExact ? 1.5 : 0.75}
                        strokeDasharray={node.dashed ? '4 2.5' : undefined}
                        className="transition-all duration-150"
                      />
                      {renderNodeLabel(node)}
                    </g>
                  );
                })}
              </g>
            </svg>
          </div>
        ) : (
          <div className="flex h-[180px] items-center justify-center rounded-lg border border-dashed border-border text-xs text-muted-foreground">
            Sem fluxos positivos de receita ou custo de capital para exibir no diagrama.
          </div>
        )}

        {/* Aviso explicativo quando EVA < 0 */}
        {metrics.isDeficit && (
          <div className="flex items-center gap-2 rounded-md border border-rose-200 bg-rose-50/80 px-3 py-1.5 text-xs text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/[0.06] dark:text-rose-300">
            <AlertTriangle className="size-3.5 shrink-0" />
            <span className="font-numeric tabular-nums">
              O BDI ({formatCurrency(metrics.bdi, currency)}) cobre{' '}
              <strong>{formatPercent(coeCoverageRatio, 1)}</strong> do Custo de Capital
              exigido ({formatCurrency(metrics.costOfCapital, currency)}). O fluxo tracejado em
              vermelho representa o déficit de capital (EVA:{' '}
              <strong>{formatCurrency(metrics.eva, currency)}</strong>).
            </span>
          </div>
        )}

        <Separator />

        {/* Rodapé de Conciliação Contábil do DRE Total */}
        <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-5">
          <div className="space-y-0.5">
            <div className="flex items-center gap-1.5 text-[10px] font-medium tracking-wide text-muted-foreground uppercase">
              <span
                aria-hidden="true"
                className="size-2 rounded-full"
                style={{ backgroundColor: COLORS.mob }}
              />
              Receita Total
            </div>
            <div className="font-numeric font-semibold text-foreground tabular-nums">
              {formatCurrency(metrics.totalRevenue, currency)}
            </div>
            <div className="font-numeric text-[10px] text-muted-foreground tabular-nums">
              MOB + RemK (100,0%)
            </div>
          </div>

          <div className="space-y-0.5">
            <div className="flex items-center gap-1.5 text-[10px] font-medium tracking-wide text-muted-foreground uppercase">
              <span
                aria-hidden="true"
                className="size-2 rounded-full"
                style={{ backgroundColor: COLORS.coi }}
              />
              COI + Impostos
            </div>
            <div className="font-numeric font-semibold text-rose-700 tabular-nums dark:text-rose-400">
              {formatCurrency(-(metrics.coi + metrics.taxes), currency)}
            </div>
            <div className="font-numeric text-[10px] text-muted-foreground tabular-nums">
              {metrics.totalRevenue > 0.01
                ? formatPercent(
                    (metrics.coi + metrics.taxes) / metrics.totalRevenue,
                    1
                  )
                : '0,0%'}{' '}
              · PDD Líq. {formatSankeyCompact(metrics.pdd, currency)}
            </div>
          </div>

          <div className="space-y-0.5">
            <div className="flex items-center gap-1.5 text-[10px] font-medium tracking-wide text-muted-foreground uppercase">
              <span
                aria-hidden="true"
                className="size-2 rounded-full"
                style={{ backgroundColor: COLORS.bdi }}
              />
              BDI (Lucro Líq.)
            </div>
            <div
              className={cn(
                'font-numeric font-semibold tabular-nums',
                metrics.bdi >= 0
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : 'text-rose-700 dark:text-rose-400'
              )}
            >
              {formatCurrency(metrics.bdi, currency)}
            </div>
            <div className="font-numeric text-[10px] text-muted-foreground tabular-nums">
              {formatPercent(bdiConversionRatio, 1)} da receita
            </div>
          </div>

          <div className="space-y-0.5">
            <div className="flex items-center gap-1.5 text-[10px] font-medium tracking-wide text-muted-foreground uppercase">
              <span
                aria-hidden="true"
                className="size-2 rounded-full"
                style={{ backgroundColor: COLORS.coe }}
              />
              Custo Capital (CoE)
            </div>
            <div className="font-numeric font-semibold text-rose-700 tabular-nums dark:text-rose-400">
              {formatCurrency(-metrics.costOfCapital, currency)}
            </div>
            <div className="font-numeric text-[10px] text-muted-foreground tabular-nums">
              CoE {formatPercent(metrics.coeAnnual, 2)} a.a.
            </div>
          </div>

          <div className="space-y-0.5">
            <div className="flex items-center gap-1.5 text-[10px] font-medium tracking-wide text-muted-foreground uppercase">
              <span
                aria-hidden="true"
                className="size-2 rounded-full"
                style={{
                  backgroundColor: metrics.isDeficit
                    ? COLORS.evaNeg
                    : COLORS.evaPos,
                }}
              />
              EVA (Lucro Econ.)
            </div>
            <div
              className={cn(
                'font-numeric font-bold tabular-nums',
                metrics.isDeficit
                  ? 'text-rose-700 dark:text-rose-400'
                  : 'text-emerald-700 dark:text-emerald-400'
              )}
            >
              {formatCurrency(metrics.eva, currency)}
            </div>
            <div className="font-numeric text-[10px] text-muted-foreground tabular-nums">
              {metrics.isDeficit ? 'Déficit econômico' : 'Criação de valor'}
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
