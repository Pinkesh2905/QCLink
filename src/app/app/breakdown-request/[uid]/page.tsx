import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getCurrentUser } from '@/lib/session';
import { lacksModule } from '@/components/shared/module-gate';
import { NoModuleAccess } from '@/components/shared/no-module-access';
import { query } from '@/lib/db';
import { RequestForm } from '@/components/breakdown/request-form';
import type { BreakdownRequest } from '@/types/db';

interface PageProps {
  params: Promise<{ uid: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { uid } = await params;
  return { title: `Breakdown Request | ${uid}` };
}

export default async function BreakdownRequestDetailPage({ params }: PageProps) {
  const { uid } = await params;
  const user = await getCurrentUser();
  if (!user?.companyId) notFound();
  if (lacksModule(user, 'BreakdownRequest')) return <NoModuleAccess moduleCode="BreakdownRequest" />;

  const [request] = await query<BreakdownRequest & { OwnerName: string }>(
    `SELECT t.*, usr.Name AS OwnerName FROM BreakdownRequests t
     LEFT JOIN Users usr ON t.OwnerUserID = usr.UserID
     WHERE t.CompanyID = ? AND t.BDRUID = ?`,
    [user.companyId, uid]
  );
  if (!request) notFound();
  const [completion] = await query<{ BDCUID: string }>('SELECT BDCUID FROM BreakdownCompletions WHERE CompanyID = ? AND BDRUID = ?', [user.companyId, uid]);

  return (
    <RequestForm
      key={String(request.UpdatedAt)}
      initialData={request}
      completionUID={completion?.BDCUID}
      canComplete={!lacksModule(user, 'BreakdownCompletion')}
    />
  );
}
