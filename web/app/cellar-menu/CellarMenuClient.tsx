'use client';
import { MainLayout } from '@/components/ui/MainLayout';
import { CellarMenu } from '@/components/cellar-menu/CellarMenu';

export function CellarMenuClient() {
  return (
    <MainLayout>
      <CellarMenu />
    </MainLayout>
  );
}
