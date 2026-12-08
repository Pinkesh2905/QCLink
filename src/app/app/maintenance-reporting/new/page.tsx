import type { Metadata } from 'next';
import { getCurrentUser } from '@/lib/session';
import { query } from '@/lib/db';
import { ReportForm } from '@/components/maintenance-reporting/report-form';
import type { MaintTaskPlan } from '@/types/db';

export const metadata: Metadata = {
  title: 'Maintenance Reporting | Report a Task',
  description: 'Report a planned maintenance task as done',
};

interface NewReportPageProps {
  searchParams: Promise<{ plan?: string }>;
}

export default async function NewReportPage({ searchParams }: NewReportPageProps) {
  // "Report this task" on a task plan opens this page with the task already chosen
  const { plan } = await searchParams;
  const user = await getCurrentUser();
  let preselectedPlan: MaintTaskPlan | undefined;
  if (plan && user?.companyId) {
    [preselectedPlan] = await query<MaintTaskPlan>(
      `SELECT * FROM MaintTaskPlans WHERE CompanyID = ? AND MTPUID = ? AND TaskStatus = 'Pending' AND CompletedByReportUID IS NULL`,
      [user.companyId, plan]
    );
  }
  return <ReportForm isEdit={false} preselectedPlan={preselectedPlan} />;
}
