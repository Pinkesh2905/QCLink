import type { Metadata } from 'next';
import { ModuleGate } from '@/components/shared/module-gate';

export const metadata: Metadata = {
  title: 'Breakdown Analysis',
};

export default function BreakdownAnalysisLayout({ children }: { children: React.ReactNode }) {
  return <ModuleGate module="BreakdownAnalysis">{children}</ModuleGate>;
}
