import type { Metadata } from 'next';
import { MachineForm } from '@/components/machine-master/machine-form';

export const metadata: Metadata = {
  title: 'Machine Master | New Machine',
  description: 'Add a machine to the Machine Master',
};

export default function NewMachinePage() {
  return <MachineForm isEdit={false} />;
}
