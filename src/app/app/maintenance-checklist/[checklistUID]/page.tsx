import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { query } from '@/lib/db';
import { getCurrentUser } from '@/lib/session';
import { lacksModule } from '@/components/shared/module-gate';
import { NoModuleAccess } from '@/components/shared/no-module-access';
import { ChecklistForm, type ChecklistDetail } from '@/components/maintenance-checklist/checklist-form';
import type { MaintChecklist, MaintChecklistPoint } from '@/types/db';

interface ChecklistDetailPageProps {
  params: Promise<{ checklistUID: string }>;
}

export async function generateMetadata({ params }: ChecklistDetailPageProps): Promise<Metadata> {
  const { checklistUID } = await params;
  return { title: `Maintenance Checklist | ${checklistUID}`, description: `View and edit checklist ${checklistUID}` };
}

export default async function ChecklistDetailPage({ params }: ChecklistDetailPageProps) {
  const { checklistUID } = await params;
  const user = await getCurrentUser();
  if (!user?.companyId) notFound();
  if (lacksModule(user, 'MaintenanceChecklist')) return <NoModuleAccess moduleCode="MaintenanceChecklist" />;

  const [header] = await query<MaintChecklist & { OwnerName: string }>(
    `SELECT c.*, usr.Name AS OwnerName
     FROM MaintChecklists c
     LEFT JOIN Users usr ON c.OwnerUserID = usr.UserID
     WHERE c.CompanyID = ? AND c.ChecklistUID = ?`,
    [user.companyId, checklistUID]
  );
  if (!header) notFound();

  const points = await query<MaintChecklistPoint>(
    'SELECT * FROM MaintChecklistPoints WHERE CompanyID = ? AND ChecklistUID = ? ORDER BY SrNo ASC',
    [user.companyId, checklistUID]
  );

  // DECIMAL columns arrive from MySQL as text; the form wants numbers
  const initialData: ChecklistDetail = {
    ...header,
    CheckPoints: points.map((p) => ({
      SrNo: p.SrNo,
      CheckPoint: p.CheckPoint,
      Parameter: p.Parameter,
      DefinedValue: p.DefinedValue,
      DefinedMin: p.DefinedMin === null ? null : Number(p.DefinedMin),
      DefinedMax: p.DefinedMax === null ? null : Number(p.DefinedMax),
    })),
  };

  return <ChecklistForm initialData={initialData} isEdit={true} />;
}
