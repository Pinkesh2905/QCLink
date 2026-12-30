import type { Metadata } from 'next';
import { ModuleGate } from '@/components/shared/module-gate';

export const metadata: Metadata = {
  title: 'Breakdown Completion',
};

export default function BreakdownCompletionLayout({ children }: { children: React.ReactNode }) {
  return <ModuleGate module="BreakdownCompletion">{children}</ModuleGate>;
}
