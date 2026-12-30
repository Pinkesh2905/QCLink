'use client';

import { RecordList } from '@/components/breakdown/record-list';
import { BreakdownStatusBadge, useBreakdownConfig } from '@/components/breakdown/common';
import type { Column } from '@/components/shared/data-table';
import { formatDateIST } from '@/lib/datetime';
import { STATUS_SUBMITTED, statusLabel } from '@/lib/breakdown';
import type { BreakdownCompletion } from '@/types/db';

const STATUSES = [STATUS_SUBMITTED, 'IN_PROGRESS', 'ANALYSIS_DONE'];

export default function BreakdownCompletionListPage() {
  const { config } = useBreakdownConfig();
  const label = (status: string) => statusLabel(status, config?.lists);

  const columns: Column<BreakdownCompletion>[] = [
    { key: 'BDCUID', header: 'BDCUID', sortable: true, className: 'font-medium w-28' },
    { key: 'CompletionDate', header: 'Completion Date', sortable: true, render: (row) => formatDateIST(row.CompletionDate) },
    { key: 'BDRUID', header: 'BDRUID', sortable: true },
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
    { key: 'CategoryLabel', header: 'Category', sortable: true },
    { key: 'DoneByName', header: 'Done By', sortable: true },
    { key: 'DurationMinutes', header: 'Duration (min)', sortable: true, className: 'text-right', render: (row) => <span className="tabular-nums">{row.DurationMinutes}</span> },
    { key: 'Status', header: 'Status', sortable: true, render: (row) => <BreakdownStatusBadge status={row.Status} label={label(row.Status)} /> },
  ];

  return (
    <RecordList<BreakdownCompletion>
      title="Breakdown Completion"
      subtitle="How each breakdown was fixed, and the spares used"
      newLabel="Complete a Breakdown"
      path="/app/breakdown-completion"
      api="/api/breakdown-completions"
      filters={STATUSES.map((value) => ({ value, label: label(value) }))}
      columns={columns}
      searchPlaceholder="Search by BDCUID, BDRUID, machine, done by…"
      rowKey={(row) => row.BDCUID}
    />
  );
}
