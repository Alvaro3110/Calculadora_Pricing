import type { Metadata } from 'next';

import { RelationshipWorkspace } from '@/components/relationship/relationship-workspace';

export const metadata: Metadata = {
  title: 'Relacionamento',
};

export default function RelacionamentoPage() {
  return <RelationshipWorkspace />;
}
