import type { Metadata } from 'next';
import { ModuleGate } from '@/components/shared/module-gate';

export const metadata: Metadata = {
  title: 'Store Master',
};

export default function StoreMasterLayout({ children }: { children: React.ReactNode }) {
  return <ModuleGate module="StoreMaster">{children}</ModuleGate>;
}
