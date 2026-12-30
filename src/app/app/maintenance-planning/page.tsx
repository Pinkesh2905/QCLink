'use client';

import { DraftList } from '@/components/shared/draft-list';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DataTable, type Column } from '@/components/shared/data-table';
import { ExportButton } from '@/components/shared/export-button';
import { TaskStatusBadge } from '@/components/maintenance/badges';
import { useSession } from '@/hooks/use-session';
import { formatDateIST } from '@/lib/datetime';
import { cn } from '@/lib/utils';
import type { MaintTaskPlan } from '@/types/db';

const columns: Column<MaintTaskPlan>[] = [
  { key: 'MTPUID', header: 'Task ID', sortable: true, className: 'font-medium w-28' },
  { key: 'PlanDate', header: 'Plan Date', sortable: true, className: 'w-32', render: (row) => formatDateIST(row.PlanDate) },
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
  { key: 'AssignedToName', header: 'Assigned To', sortable: true },
  { key: 'MaxTimeMinutes', header: 'Max Time', sortable: true, className: 'w-28 text-right', render: (row) => <span className="tabular-nums">{row.MaxTimeMinutes} min</span> },
  { key: 'TaskStatus', header: 'Status', sortable: true, render: (row) => <TaskStatusBadge status={row.TaskStatus} /> },
];

const FILTERS = ['', 'Pending', 'Completed'] as const;

export default function PlanListPage() {
  const router = useRouter();
  const { user } = useSession();
  const [status, setStatus] = useState<string>('');

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold tracking-tight">Maintenance Task Planning</h2>
          <p className="text-xs sm:text-sm text-muted-foreground">Plan maintenance tasks for machines and assign them to people</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ExportButton exportUrl="/api/maintenance-plans/export" label="Export" />
          {!user?.ReadOnly && (
            <Button className="w-full sm:w-auto shrink-0" onClick={() => router.push('/app/maintenance-planning/new')}>
              <Plus className="mr-2 h-4 w-4" />
              Plan a Task
            </Button>
          )}
        </div>
      </div>

      <DraftList module="MaintenancePlanning" newHref="/app/maintenance-planning/new" />

      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter by status">
        {FILTERS.map((s) => (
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

      <DataTable<MaintTaskPlan>
        key={status}
        columns={columns}
        fetchUrl={status ? `/api/maintenance-plans?status=${status}` : '/api/maintenance-plans'}
        searchPlaceholder="Search by task, machine, check point, assignee…"
        rowKey={(row) => row.MTPUID}
        onRowClick={(row) => router.push(`/app/maintenance-planning/${row.MTPUID}`)}
      />
    </div>
  );
}
