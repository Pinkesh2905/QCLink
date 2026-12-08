import type { Metadata } from 'next';
import { ModuleGate } from '@/components/shared/module-gate';

export const metadata: Metadata = {
  title: 'Maintenance Task Reporting',
};

export default function MaintenanceReportingLayout({ children }: { children: React.ReactNode }) {
  return <ModuleGate module="MaintenanceReporting">{children}</ModuleGate>;
}
