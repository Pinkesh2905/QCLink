import type { Metadata } from 'next';
import { AnalysisForm } from '@/components/breakdown/analysis-form';
import { getCurrentUser } from '@/lib/session';
import { query } from '@/lib/db';
import { STATUS_SUBMITTED } from '@/lib/breakdown';
import type { BreakdownCompletion } from '@/types/db';

export const metadata: Metadata = {
  title: 'Breakdown Analysis | New',
  description: 'Analyse a completed breakdown',
};

export default async function NewBreakdownAnalysisPage({ searchParams }: { searchParams: Promise<{ completion?: string }> }) {
  // "Analyse this breakdown" on a completion opens this page with the completion already chosen
  const { completion } = await searchParams;
  const user = await getCurrentUser();
  let preselected: BreakdownCompletion | undefined;
  if (completion && user?.companyId) {
    [preselected] = await query<BreakdownCompletion>(
      'SELECT * FROM BreakdownCompletions WHERE CompanyID = ? AND BDCUID = ? AND Status = ?',
      [user.companyId, completion, STATUS_SUBMITTED]
    );
  }
  return <AnalysisForm preselectedCompletion={preselected} />;
}
