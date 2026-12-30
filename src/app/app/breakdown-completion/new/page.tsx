import type { Metadata } from 'next';
import { CompletionForm } from '@/components/breakdown/completion-form';
import { getCurrentUser } from '@/lib/session';
import { query } from '@/lib/db';
import { ENTRY_BREAKDOWN, STATUS_SUBMITTED } from '@/lib/breakdown';
import type { BreakdownRequest } from '@/types/db';

export const metadata: Metadata = {
  title: 'Breakdown Completion | New',
  description: 'Record how a breakdown was fixed',
};

export default async function NewBreakdownCompletionPage({ searchParams }: { searchParams: Promise<{ request?: string }> }) {
  // "Complete this breakdown" on a request opens this page with the request already chosen
  const { request } = await searchParams;
  const user = await getCurrentUser();
  let preselected: BreakdownRequest | undefined;
  if (request && user?.companyId) {
    [preselected] = await query<BreakdownRequest>(
      'SELECT * FROM BreakdownRequests WHERE CompanyID = ? AND BDRUID = ? AND EntryOfKey = ? AND Status = ?',
      [user.companyId, request, ENTRY_BREAKDOWN, STATUS_SUBMITTED]
    );
  }
  return <CompletionForm preselectedRequest={preselected} />;
}
