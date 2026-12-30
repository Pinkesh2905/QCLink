import type { Metadata } from 'next';
import { ChecklistForm, type ChecklistDraft } from '@/components/maintenance-checklist/checklist-form';
import { openDraft } from '@/lib/drafts-server';
import { draftMachine } from '@/lib/drafts-refresh';
import { getCurrentUser } from '@/lib/session';

export const metadata: Metadata = {
  title: 'Maintenance Checklist | New Checklist',
  description: 'Create a maintenance checklist for a machine',
};

export default async function NewChecklistPage({ searchParams }: { searchParams: Promise<{ draft?: string }> }) {
  const { draft, gone } = await openDraft<ChecklistDraft>('MaintenanceChecklist', (await searchParams).draft);
  const user = await getCurrentUser();
  let machine = null;
  let missing: string | null = null;
  if (draft && user?.companyId) {
    machine = await draftMachine(user.companyId, draft.data.muid);
    // a machine scrapped or removed since the draft was saved has to be picked again
    if (!machine && draft.data.muid) {
      missing = `Machine ${draft.data.muid} can no longer be picked. Choose another machine.`;
      draft.data.muid = '';
    }
  }
  return <ChecklistForm isEdit={false} draft={draft} draftGone={gone} draftMachine={machine} draftMissing={missing} />;
}
