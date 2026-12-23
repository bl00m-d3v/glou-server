import type { Metadata } from 'next';
import { ScannedBottlePage } from '@/components/bottle/ScannedBottlePage';

export const metadata: Metadata = {
  description: 'La bouteille désignée par une étiquette.',
};

export default async function BottlePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ScannedBottlePage recordId={id} />;
}
