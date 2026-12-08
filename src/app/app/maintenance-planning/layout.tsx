import type { Metadata } from 'next';
import { ModuleGate } from '@/components/shared/module-gate';

export const metadata: Metadata = {
  title: 'Maintenance Task Planning',
};

export default function MaintenancePlanningLayout({ children }: { children: React.ReactNode }) {
  return <ModuleGate module="MaintenancePlanning">{children}</ModuleGate>;
}
