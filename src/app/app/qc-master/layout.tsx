import type { Metadata } from 'next';
import { ModuleGate } from '@/components/shared/module-gate';

export const metadata: Metadata = {
  title: 'QC Master',
};

export default function QCMasterLayout({ children }: { children: React.ReactNode }) {
  return <ModuleGate module="QCMaster">{children}</ModuleGate>;
}
