import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { query } from '@/lib/db';
import { getCurrentUser } from '@/lib/session';
import { lacksModule } from '@/components/shared/module-gate';
import { NoModuleAccess } from '@/components/shared/no-module-access';
import { ReportForm, type ReportDetail } from '@/components/maintenance-reporting/report-form';
import type { MaintReportSpare, MaintTaskReport } from '@/types/db';

interface ReportDetailPageProps {
  params: Promise<{ mtrUID: string }>;
}

export async function generateMetadata({ params }: ReportDetailPageProps): Promise<Metadata> {
  const { mtrUID } = await params;
  return { title: `Maintenance Reporting | ${mtrUID}`, description: `View and edit task report ${mtrUID}` };
}

export default async function ReportDetailPage({ params }: ReportDetailPageProps) {
  const { mtrUID } = await params;
  const user = await getCurrentUser();
  if (!user?.companyId) notFound();
  if (lacksModule(user, 'MaintenanceReporting')) return <NoModuleAccess moduleCode="MaintenanceReporting" />;

  const [header] = await query<MaintTaskReport & { OwnerName: string }>(
    `SELECT r.*, usr.Name AS OwnerName
     FROM MaintTaskReports r
     LEFT JOIN Users usr ON r.OwnerUserID = usr.UserID
     WHERE r.CompanyID = ? AND r.MTRUID = ?`,
    [user.companyId, mtrUID]
  );
  if (!header) notFound();

  const spares = await query<MaintReportSpare>(
    'SELECT * FROM MaintReportSpares WHERE CompanyID = ? AND MTRUID = ? ORDER BY SrNo ASC',
    [user.companyId, mtrUID]
  );

  const initialData: ReportDetail = {
    ...header,
    Spares: spares.map((s) => ({
      SrNo: s.SrNo,
      ItemUID: s.ItemUID,
      ItemName: s.ItemName,
      CategoryName: s.CategoryName,
      GroupName: s.GroupName,
      UOMName: s.UOMName,
      Qty: Number(s.Qty),
    })),
  };

  return <ReportForm initialData={initialData} isEdit={true} />;
}
