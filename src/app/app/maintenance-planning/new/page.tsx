import type { Metadata } from 'next';
import { PlanForm, type PlanDraft } from '@/components/maintenance-planning/plan-form';
import { openDraft } from '@/lib/drafts-server';
import { draftMachine } from '@/lib/drafts-refresh';
import { getCurrentUser } from '@/lib/session';

export const metadata: Metadata = {
  title: 'Maintenance Planning | Plan a Task',
  description: 'Plan a maintenance task for a machine',
};

export default async function NewPlanPage({ searchParams }: { searchParams: Promise<{ draft?: string }> }) {
  const { draft, gone } = await openDraft<PlanDraft>('MaintenancePlanning', (await searchParams).draft);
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
  return <PlanForm isEdit={false} draft={draft} draftGone={gone} draftMachine={machine} draftMissing={missing} />;
}
