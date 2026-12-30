import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getCurrentUser } from '@/lib/session';
import { lacksModule } from '@/components/shared/module-gate';
import { NoModuleAccess } from '@/components/shared/no-module-access';
import { query } from '@/lib/db';
import { getSpares } from '@/lib/breakdown-server';
import { poolQ } from '@/lib/maintenance-server';
import { CompletionForm } from '@/components/breakdown/completion-form';
import type { BreakdownCompletion } from '@/types/db';

interface PageProps {
  params: Promise<{ uid: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { uid } = await params;
  return { title: `Breakdown Completion | ${uid}` };
}

export default async function BreakdownCompletionDetailPage({ params }: PageProps) {
  const { uid } = await params;
  const user = await getCurrentUser();
  if (!user?.companyId) notFound();
  if (lacksModule(user, 'BreakdownCompletion')) return <NoModuleAccess moduleCode="BreakdownCompletion" />;

  const [completion] = await query<BreakdownCompletion & { OwnerName: string }>(
    `SELECT t.*, usr.Name AS OwnerName FROM BreakdownCompletions t
     LEFT JOIN Users usr ON t.OwnerUserID = usr.UserID
     WHERE t.CompanyID = ? AND t.BDCUID = ?`,
    [user.companyId, uid]
  );
  if (!completion) notFound();
  const spares = await getSpares(poolQ, user.companyId, uid);
  const [analysis] = await query<{ BDAUID: string }>('SELECT BDAUID FROM BreakdownAnalyses WHERE CompanyID = ? AND BDCUID = ?', [user.companyId, uid]);

  return (
    <CompletionForm
      key={String(completion.UpdatedAt)}
      initialData={{ ...completion, spares }}
      analysisUID={analysis?.BDAUID}
      canAnalyse={!lacksModule(user, 'BreakdownAnalysis')}
    />
  );
}
