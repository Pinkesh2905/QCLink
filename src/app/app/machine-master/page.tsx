'use client';

import { DraftList } from '@/components/shared/draft-list';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DataTable, type Column } from '@/components/shared/data-table';
import { ExportButton } from '@/components/shared/export-button';
import { CriticalityBadge, MachineStatusBadge } from '@/components/maintenance/badges';
import { useSession } from '@/hooks/use-session';
import { MACHINE_STATUSES } from '@/lib/maintenance';
import { formatDateIST } from '@/lib/datetime';
import { cn } from '@/lib/utils';
import type { MaintMachine } from '@/types/db';

const columns: Column<MaintMachine>[] = [
  { key: 'MUID', header: 'MUID', sortable: true, className: 'font-medium w-28' },
  { key: 'MachineName', header: 'Machine Name', sortable: true },
  { key: 'MachineIdNo', header: 'Identification No', sortable: true, className: 'font-mono' },
  { key: 'Make', header: 'Make', sortable: true },
  { key: 'Department', header: 'Department', sortable: true },
  {
    key: 'MachineStatus',
    header: 'Status',
    sortable: true,
    render: (row) => <MachineStatusBadge status={row.MachineStatus} />,
  },
  {
    key: 'Criticality',
    header: 'Criticality',
    sortable: true,
    render: (row) => <CriticalityBadge level={row.Criticality} />,
  },
  {
    key: 'InstallationDate',
    header: 'Installed',
    sortable: true,
    className: 'w-32',
    render: (row) => formatDateIST(row.InstallationDate),
  },
];

export default function MachineMasterListPage() {
  const router = useRouter();
  const { user } = useSession();
  const [status, setStatus] = useState('');

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold tracking-tight">Machine Master</h2>
          <p className="text-xs sm:text-sm text-muted-foreground">Machines, their department, status and criticality</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ExportButton exportUrl="/api/machines/export" label="Export" />
          {!user?.ReadOnly && (
            <Button className="w-full sm:w-auto shrink-0" onClick={() => router.push('/app/machine-master/new')}>
              <Plus className="mr-2 h-4 w-4" />
              New Machine
            </Button>
          )}
        </div>
      </div>

      <DraftList module="MachineMaster" newHref="/app/machine-master/new" />

      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter by status">
        {['', ...MACHINE_STATUSES].map((s) => (
          <button
            key={s || 'all'}
            type="button"
            onClick={() => setStatus(s)}
            aria-pressed={status === s}
            className={cn(
              'rounded-full border px-3 py-1 text-xs font-medium transition-colors',
              status === s ? 'border-primary bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-accent hover:text-foreground'
            )}
          >
            {s || 'All'}
          </button>
        ))}
      </div>

      <DataTable<MaintMachine>
        key={status}
        columns={columns}
        fetchUrl={status ? `/api/machines?status=${encodeURIComponent(status)}` : '/api/machines'}
        searchPlaceholder="Search by machine, ID no, make, department…"
        rowKey={(row) => row.MUID}
        onRowClick={(row) => router.push(`/app/machine-master/${row.MUID}`)}
      />
    </div>
  );
}
