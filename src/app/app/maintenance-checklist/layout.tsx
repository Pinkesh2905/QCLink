import type { Metadata } from 'next';
import { ModuleGate } from '@/components/shared/module-gate';

export const metadata: Metadata = {
  title: 'Maintenance Checklist Master',
};

export default function MaintenanceChecklistLayout({ children }: { children: React.ReactNode }) {
  return <ModuleGate module="MaintenanceChecklist">{children}</ModuleGate>;
}
