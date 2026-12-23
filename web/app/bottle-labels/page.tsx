import type { Metadata } from 'next';
import { Suspense } from 'react';
import { BottleLabels } from '@/components/bottle/BottleLabels';

export const metadata: Metadata = {
  description: 'Étiquettes QR des bouteilles, à imprimer.',
};

export default function BottleLabelsPage() {
  return <Suspense fallback={null}><BottleLabels /></Suspense>;
}
