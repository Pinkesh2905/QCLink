import type { Metadata } from 'next';
import { ModuleGate } from '@/components/shared/module-gate';

export const metadata: Metadata = {
  title: 'Inspection Report',
};

export default function InspectionReportLayout({ children }: { children: React.ReactNode }) {
  return <ModuleGate module="InspectionReports">{children}</ModuleGate>;
}
