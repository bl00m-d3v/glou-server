import type { Metadata } from 'next';
import { CellarMenuClient } from './CellarMenuClient';

export const metadata: Metadata = {
  description: 'La carte des vins de la cave, à imprimer.',
};

export default function CellarMenuPage() {
  return <CellarMenuClient />;
}
