import type { Metadata } from 'next';
import { MachineForm, type MachineDraft } from '@/components/machine-master/machine-form';
import { openDraft } from '@/lib/drafts-server';

export const metadata: Metadata = {
  title: 'Machine Master | New Machine',
  description: 'Add a machine to the Machine Master',
};

export default async function NewMachinePage({ searchParams }: { searchParams: Promise<{ draft?: string }> }) {
  const { draft, gone } = await openDraft<MachineDraft>('MachineMaster', (await searchParams).draft);
  return <MachineForm isEdit={false} draft={draft} draftGone={gone} />;
}
