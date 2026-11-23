'use client';

import * as React from 'react';

import { AnnualDreChart } from './charts-view';
import { DreAnnualTable } from './dre-annual-table';
import { DreSankey } from './dre-sankey';
import type { OperationResult } from './types';

interface PnlViewProps {
  result: OperationResult;
}

export function PnlView({ result }: PnlViewProps) {
  return (
    <div className="flex flex-col gap-4">
      <DreAnnualTable
        result={result}
        sections={['pnl']}
        title="P&L · DRE Gerencial Anual"
        description="Cascata exata do P&L (MOB → PDD → MOL → Gastos → BAI → Rem. Capital → Impostos → BDI)."
      />
      <DreSankey result={result} />
      <AnnualDreChart result={result} />
    </div>
  );
}
