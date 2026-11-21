import type { Metadata } from 'next';

import { PortfolioWorkspace } from '@/components/portfolio/portfolio-workspace';

export const metadata: Metadata = {
  title: 'Portfólio',
};

export default function PortfolioPage() {
  return <PortfolioWorkspace />;
}
