import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getCurrentUser } from '@/lib/session';
import { lacksModule } from '@/components/shared/module-gate';
import { NoModuleAccess } from '@/components/shared/no-module-access';
import { query } from '@/lib/db';
import { getPreventiveActions } from '@/lib/breakdown-records';
import { poolQ } from '@/lib/maintenance-server';
import { AnalysisForm } from '@/components/breakdown/analysis-form';
import type { BreakdownAnalysis } from '@/types/db';

interface PageProps {
  params: Promise<{ uid: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { uid } = await params;
  return { title: `Breakdown Analysis | ${uid}` };
}

export default async function BreakdownAnalysisDetailPage({ params }: PageProps) {
  const { uid } = await params;
  const user = await getCurrentUser();
  if (!user?.companyId) notFound();
  if (lacksModule(user, 'BreakdownAnalysis')) return <NoModuleAccess moduleCode="BreakdownAnalysis" />;

  const [analysis] = await query<BreakdownAnalysis & { OwnerName: string }>(
    `SELECT t.*, usr.Name AS OwnerName FROM BreakdownAnalyses t
     LEFT JOIN Users usr ON t.OwnerUserID = usr.UserID
     WHERE t.CompanyID = ? AND t.BDAUID = ?`,
    [user.companyId, uid]
  );
  if (!analysis) notFound();
  const actions = await getPreventiveActions(poolQ, user.companyId, uid);

  return <AnalysisForm key={String(analysis.UpdatedAt)} initialData={{ ...analysis, actions }} />;
}
