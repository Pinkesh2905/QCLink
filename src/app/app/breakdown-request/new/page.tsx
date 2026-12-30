import type { Metadata } from 'next';
import { RequestForm, type RequestDraft } from '@/components/breakdown/request-form';
import { openDraft } from '@/lib/drafts-server';
import { draftMachine } from '@/lib/drafts-refresh';
import { getCurrentUser } from '@/lib/session';

export const metadata: Metadata = {
  title: 'Breakdown Request | New',
  description: 'Raise a breakdown or no-production entry',
};

export default async function NewBreakdownRequestPage({ searchParams }: { searchParams: Promise<{ draft?: string }> }) {
  const { draft, gone } = await openDraft<RequestDraft>('BreakdownRequest', (await searchParams).draft);
  const user = await getCurrentUser();
  const machine = draft && user?.companyId ? await draftMachine(user.companyId, draft.data.muid) : null;
  let missing: string | null = null;
  if (draft?.data.muid && !machine) {
    missing = `Machine ${draft.data.muid} can no longer be picked. Choose another machine.`;
    draft.data.muid = '';
  }
  return <RequestForm draft={draft} draftGone={gone} draftMachine={machine} draftMissing={missing} />;
}
