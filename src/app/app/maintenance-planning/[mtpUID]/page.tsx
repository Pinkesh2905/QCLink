import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { query } from '@/lib/db';
import { getCurrentUser } from '@/lib/session';
import { lacksModule } from '@/components/shared/module-gate';
import { NoModuleAccess } from '@/components/shared/no-module-access';
import { PlanForm } from '@/components/maintenance-planning/plan-form';
import type { MaintTaskPlan } from '@/types/db';

interface PlanDetailPageProps {
  params: Promise<{ mtpUID: string }>;
}

export async function generateMetadata({ params }: PlanDetailPageProps): Promise<Metadata> {
  const { mtpUID } = await params;
  return { title: `Maintenance Planning | ${mtpUID}`, description: `View and edit task plan ${mtpUID}` };
}

export default async function PlanDetailPage({ params }: PlanDetailPageProps) {
  const { mtpUID } = await params;
  const user = await getCurrentUser();
  if (!user?.companyId) notFound();
  if (lacksModule(user, 'MaintenancePlanning')) return <NoModuleAccess moduleCode="MaintenancePlanning" />;

  const [plan] = await query<MaintTaskPlan & { OwnerName: string }>(
    `SELECT p.*, usr.Name AS OwnerName
     FROM MaintTaskPlans p
     LEFT JOIN Users usr ON p.OwnerUserID = usr.UserID
     WHERE p.CompanyID = ? AND p.MTPUID = ?`,
    [user.companyId, mtpUID]
  );
  if (!plan) notFound();

  return <PlanForm initialData={plan} isEdit={true} />;
}
