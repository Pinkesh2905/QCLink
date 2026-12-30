import type { Metadata } from 'next';
import { CompletionForm, type CompletionDraft } from '@/components/breakdown/completion-form';
import { getCurrentUser } from '@/lib/session';
import { query } from '@/lib/db';
import { openDraft } from '@/lib/drafts-server';
import { refreshSpares } from '@/lib/drafts-refresh';
import { ENTRY_BREAKDOWN, STATUS_SUBMITTED } from '@/lib/breakdown';
import type { BreakdownRequest } from '@/types/db';

export const metadata: Metadata = {
  title: 'Breakdown Completion | New',
  description: 'Record how a breakdown was fixed',
};

export default async function NewBreakdownCompletionPage({ searchParams }: { searchParams: Promise<{ request?: string; draft?: string }> }) {
  // "Complete this breakdown" on a request opens this page with the request already chosen
  const { request, draft: draftParam } = await searchParams;
  const { draft, gone } = await openDraft<CompletionDraft>('BreakdownCompletion', draftParam);
  const requestId = draft ? draft.data.BDRUID : request;
  const user = await getCurrentUser();
  let preselected: BreakdownRequest | undefined;
  if (requestId && user?.companyId) {
    [preselected] = await query<BreakdownRequest>(
      'SELECT * FROM BreakdownRequests WHERE CompanyID = ? AND BDRUID = ? AND EntryOfKey = ? AND Status = ?',
      [user.companyId, requestId, ENTRY_BREAKDOWN, STATUS_SUBMITTED]
    );
  }
  if (draft && user?.companyId) draft.data.spares = await refreshSpares(user.companyId, draft.data.spares);
  const missing =
    draft?.data.BDRUID && !preselected ? `${draft.data.BDRUID} is no longer waiting for completion. Pick another breakdown.` : null;
  return <CompletionForm preselectedRequest={preselected} draft={draft} draftGone={gone} draftMissing={missing} />;
}
