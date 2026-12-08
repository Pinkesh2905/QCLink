import type { Metadata } from 'next';
import { ModuleGate } from '@/components/shared/module-gate';

export const metadata: Metadata = {
  title: 'Machine Master',
};

export default function MachineMasterLayout({ children }: { children: React.ReactNode }) {
  return <ModuleGate module="MachineMaster">{children}</ModuleGate>;
}
