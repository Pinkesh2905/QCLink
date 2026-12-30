import type { Metadata } from 'next';
import { AnalysisForm, type AnalysisDraft } from '@/components/breakdown/analysis-form';
import { getCurrentUser } from '@/lib/session';
import { query } from '@/lib/db';
import { openDraft } from '@/lib/drafts-server';
import { STATUS_SUBMITTED } from '@/lib/breakdown';
import type { BreakdownCompletion } from '@/types/db';

export const metadata: Metadata = {
  title: 'Breakdown Analysis | New',
  description: 'Analyse a completed breakdown',
};

export default async function NewBreakdownAnalysisPage({ searchParams }: { searchParams: Promise<{ completion?: string; draft?: string }> }) {
  // "Analyse this breakdown" on a completion opens this page with the completion already chosen
  const { completion, draft: draftParam } = await searchParams;
  const { draft, gone } = await openDraft<AnalysisDraft>('BreakdownAnalysis', draftParam);
  const completionId = draft ? draft.data.BDCUID : completion;
  const user = await getCurrentUser();
  let preselected: BreakdownCompletion | undefined;
  if (completionId && user?.companyId) {
    [preselected] = await query<BreakdownCompletion>(
      'SELECT * FROM BreakdownCompletions WHERE CompanyID = ? AND BDCUID = ? AND Status = ?',
      [user.companyId, completionId, STATUS_SUBMITTED]
    );
  }
  const missing =
    draft?.data.BDCUID && !preselected ? `${draft.data.BDCUID} is no longer waiting for analysis. Pick another breakdown.` : null;
  return <AnalysisForm preselectedCompletion={preselected} draft={draft} draftGone={gone} draftMissing={missing} />;
}
