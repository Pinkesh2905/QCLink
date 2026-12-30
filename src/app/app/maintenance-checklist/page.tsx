'use client';

import { DraftList } from '@/components/shared/draft-list';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Plus } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DataTable, type Column } from '@/components/shared/data-table';
import { ExportButton } from '@/components/shared/export-button';
import { DueDateText } from '@/components/maintenance/badges';
import { useSession } from '@/hooks/use-session';
import { cn } from '@/lib/utils';
import type { MaintChecklist } from '@/types/db';

type Row = MaintChecklist & { PointCount?: number };

const columns: Column<Row>[] = [
  { key: 'ChecklistUID', header: 'Checklist UID', sortable: true, className: 'font-medium w-32' },
  { key: 'ChecklistName', header: 'Checklist Name', sortable: true },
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
  {
    key: 'ChecklistType',
    header: 'Type',
    sortable: true,
    render: (row) => (
      <Badge variant="outline" className={row.ChecklistType === 'Predictive' ? 'border-sky-300 bg-sky-50 text-sky-700' : 'border-violet-300 bg-violet-50 text-violet-700'}>
        {row.ChecklistType}
      </Badge>
    ),
  },
  {
    key: 'FrequencyDays',
    header: 'Every',
    sortable: true,
    className: 'w-24',
    render: (row) => `${row.FrequencyDays} day${row.FrequencyDays === 1 ? '' : 's'}`,
  },
  { key: 'DueDate', header: 'Due Date', sortable: true, render: (row) => <DueDateText date={row.DueDate} /> },
  { key: 'SupervisorName', header: 'Supervisor', sortable: true },
  { key: 'PointCount', header: 'Check points', className: 'w-28 text-right', render: (row) => <span className="tabular-nums">{row.PointCount ?? 0}</span> },
];

const FILTERS: { key: string; label: string; query: string }[] = [
  { key: 'all', label: 'All', query: '' },
  { key: 'overdue', label: 'Overdue', query: 'due=overdue' },
  { key: 'Preventive', label: 'Preventive', query: 'type=Preventive' },
  { key: 'Predictive', label: 'Predictive', query: 'type=Predictive' },
];

export default function ChecklistListPage() {
  const router = useRouter();
  const { user } = useSession();
  const [filter, setFilter] = useState('all');
  const active = FILTERS.find((f) => f.key === filter) ?? FILTERS[0];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold tracking-tight">Maintenance Checklist Master</h2>
          <p className="text-xs sm:text-sm text-muted-foreground">Predictive and preventive checklists for each machine</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ExportButton exportUrl="/api/maintenance-checklists/export" label="Export" />
          {!user?.ReadOnly && (
            <Button className="w-full sm:w-auto shrink-0" onClick={() => router.push('/app/maintenance-checklist/new')}>
              <Plus className="mr-2 h-4 w-4" />
              New Checklist
            </Button>
          )}
        </div>
      </div>

      <DraftList module="MaintenanceChecklist" newHref="/app/maintenance-checklist/new" />

      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter checklists">
        {FILTERS.map((f) => (
          <button
            key={f.key}
            type="button"
            onClick={() => setFilter(f.key)}
            aria-pressed={filter === f.key}
            className={cn(
              'rounded-full border px-3 py-1 text-xs font-medium transition-colors',
              filter === f.key ? 'border-primary bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-accent hover:text-foreground'
            )}
          >
            {f.label}
          </button>
        ))}
      </div>

      <DataTable<Row>
        key={filter}
        columns={columns}
        fetchUrl={active.query ? `/api/maintenance-checklists?${active.query}` : '/api/maintenance-checklists'}
        searchPlaceholder="Search by checklist, machine, supervisor…"
        rowKey={(row) => row.ChecklistUID}
        onRowClick={(row) => router.push(`/app/maintenance-checklist/${row.ChecklistUID}`)}
      />
    </div>
  );
}
