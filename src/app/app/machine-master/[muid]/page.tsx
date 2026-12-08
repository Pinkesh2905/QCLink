import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { query } from '@/lib/db';
import { getCurrentUser } from '@/lib/session';
import { lacksModule } from '@/components/shared/module-gate';
import { NoModuleAccess } from '@/components/shared/no-module-access';
import { MachineForm } from '@/components/machine-master/machine-form';
import type { MaintMachine } from '@/types/db';

interface MachineDetailPageProps {
  params: Promise<{ muid: string }>;
}

export async function generateMetadata({ params }: MachineDetailPageProps): Promise<Metadata> {
  const { muid } = await params;
  return { title: `Machine Master | ${muid}`, description: `View and edit machine ${muid}` };
}

export default async function MachineDetailPage({ params }: MachineDetailPageProps) {
  const { muid } = await params;
  const user = await getCurrentUser();
  if (!user?.companyId) notFound();
  if (lacksModule(user, 'MachineMaster')) return <NoModuleAccess moduleCode="MachineMaster" />;

  const [machine] = await query<MaintMachine & { OwnerName: string }>(
    `SELECT m.*, usr.Name AS OwnerName
     FROM MaintMachines m
     LEFT JOIN Users usr ON m.OwnerUserID = usr.UserID
     WHERE m.CompanyID = ? AND m.MUID = ?`,
    [user.companyId, muid]
  );
  if (!machine) notFound();

  return <MachineForm initialData={machine} isEdit={true} />;
}
