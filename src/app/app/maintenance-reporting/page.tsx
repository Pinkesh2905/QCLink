'use client';

import { DraftList } from '@/components/shared/draft-list';
import { useRouter } from 'next/navigation';
import { Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DataTable, type Column } from '@/components/shared/data-table';
import { ExportButton } from '@/components/shared/export-button';
import { useSession } from '@/hooks/use-session';
import { formatDateIST } from '@/lib/datetime';
import type { MaintTaskReport } from '@/types/db';

type Row = MaintTaskReport & { SpareCount?: number };

const columns: Column<Row>[] = [
  { key: 'MTRUID', header: 'Report ID', sortable: true, className: 'font-medium w-28' },
  { key: 'ReportDate', header: 'Date', sortable: true, className: 'w-32', render: (row) => formatDateIST(row.ReportDate) },
  { key: 'MTPUID', header: 'Task', sortable: true, className: 'font-mono w-24' },
  {
    key: 'MachineName',
    header: 'Machine',
    sortable: true,
    render: (row) => (
      <div className="flex flex-col">
        <span>{row.MachineName}</span>
        <span className="font-mono text-xs text-muted-foreground">{row.MachineIdNo}</span>
      </div>
    ),
  },
  { key: 'CheckPointDescription', header: 'Check Point', render: (row) => <span className="line-clamp-2 max-w-xs">{row.CheckPointDescription}</span> },
  { key: 'CompletedByName', header: 'Completed By', sortable: true },
  {
    key: 'TimeTakenMinutes',
    header: 'Time Taken',
    sortable: true,
    className: 'w-32 text-right',
    render: (row) => (
      <span className={`tabular-nums ${row.TimeTakenMinutes > row.MaxTimeMinutes ? 'text-amber-700 font-medium' : ''}`} title={`Planned max ${row.MaxTimeMinutes} min`}>
        {row.TimeTakenMinutes} min
      </span>
    ),
  },
  { key: 'SpareCount', header: 'Spares', className: 'w-20 text-right', render: (row) => <span className="tabular-nums">{row.SpareCount ?? 0}</span> },
];

export default function ReportListPage() {
  const router = useRouter();
  const { user } = useSession();

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold tracking-tight">Maintenance Task Reporting</h2>
          <p className="text-xs sm:text-sm text-muted-foreground">Report planned maintenance tasks as done, with the spares used</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ExportButton exportUrl="/api/maintenance-reports/export" label="Export" />
          {!user?.ReadOnly && (
            <Button className="w-full sm:w-auto shrink-0" onClick={() => router.push('/app/maintenance-reporting/new')}>
              <Plus className="mr-2 h-4 w-4" />
              Report a Task
            </Button>
          )}
        </div>
      </div>

      <DraftList module="MaintenanceReporting" newHref="/app/maintenance-reporting/new" />

      <DataTable<Row>
        columns={columns}
        fetchUrl="/api/maintenance-reports"
        searchPlaceholder="Search by report, task, machine, check point, person…"
        rowKey={(row) => row.MTRUID}
        onRowClick={(row) => router.push(`/app/maintenance-reporting/${row.MTRUID}`)}
      />
    </div>
  );
}
