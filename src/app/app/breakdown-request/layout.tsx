import type { Metadata } from 'next';
import { ModuleGate } from '@/components/shared/module-gate';

export const metadata: Metadata = {
  title: 'Breakdown Request',
};

export default function BreakdownRequestLayout({ children }: { children: React.ReactNode }) {
  return <ModuleGate module="BreakdownRequest">{children}</ModuleGate>;
}
