import type { Metadata } from 'next';
import { ModuleGate } from '@/components/shared/module-gate';

export const metadata: Metadata = {
  title: 'Employee Master',
};

export default function EmployeeMasterLayout({ children }: { children: React.ReactNode }) {
  return <ModuleGate module="EmployeeMaster">{children}</ModuleGate>;
}
