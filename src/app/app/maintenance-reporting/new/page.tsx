import type { Metadata } from 'next';
import { getCurrentUser } from '@/lib/session';
import { query } from '@/lib/db';
import { openDraft } from '@/lib/drafts-server';
import { refreshSpares } from '@/lib/drafts-refresh';
import { ReportForm, type ReportDraft } from '@/components/maintenance-reporting/report-form';
import type { MaintTaskPlan } from '@/types/db';

export const metadata: Metadata = {
  title: 'Maintenance Reporting | Report a Task',
  description: 'Report a planned maintenance task as done',
};

interface NewReportPageProps {
  searchParams: Promise<{ plan?: string; draft?: string }>;
}

export default async function NewReportPage({ searchParams }: NewReportPageProps) {
  // "Report this task" on a task plan opens this page with the task already chosen
  const { plan, draft: draftParam } = await searchParams;
  const { draft, gone } = await openDraft<ReportDraft>('MaintenanceReporting', draftParam);
  const planId = draft ? draft.data.MTPUID : plan;
  const user = await getCurrentUser();
  let preselectedPlan: MaintTaskPlan | undefined;
  if (planId && user?.companyId) {
    [preselectedPlan] = await query<MaintTaskPlan>(
      `SELECT * FROM MaintTaskPlans WHERE CompanyID = ? AND MTPUID = ? AND TaskStatus = 'Pending' AND CompletedByReportUID IS NULL`,
      [user.companyId, planId]
    );
  }
  if (draft && user?.companyId) draft.data.spares = await refreshSpares(user.companyId, draft.data.spares);
  const missing =
    draft?.data.MTPUID && !preselectedPlan ? `Task ${draft.data.MTPUID} is no longer waiting to be reported. Pick another task.` : null;
  return <ReportForm isEdit={false} preselectedPlan={preselectedPlan} draft={draft} draftGone={gone} draftMissing={missing} />;
}
