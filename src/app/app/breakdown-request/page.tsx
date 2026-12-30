'use client';

import { RecordList } from '@/components/breakdown/record-list';
import { BreakdownStatusBadge } from '@/components/breakdown/common';
import type { Column } from '@/components/shared/data-table';
import { formatDateIST } from '@/lib/datetime';
import { STATUS_COMPLETED, STATUS_SUBMITTED } from '@/lib/breakdown';
import type { BreakdownRequest } from '@/types/db';

const columns: Column<BreakdownRequest>[] = [
  { key: 'BDRUID', header: 'BDRUID', sortable: true, className: 'font-medium w-28' },
  { key: 'BDDate', header: 'Date', sortable: true, className: 'w-32', render: (row) => formatDateIST(row.BDDate) },
  { key: 'EntryOfLabel', header: 'Entry Of', sortable: true },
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
  { key: 'Department', header: 'Department', sortable: true },
  { key: 'ShiftLabel', header: 'Shift', sortable: true },
  { key: 'CriticalityLabels', header: 'Criticality', sortable: true, render: (row) => row.CriticalityLabels || '—' },
  { key: 'RaisedByName', header: 'Raised By', sortable: true },
  { key: 'Status', header: 'Status', sortable: true, render: (row) => <BreakdownStatusBadge status={row.Status} /> },
];

export default function BreakdownRequestListPage() {
  return (
    <RecordList<BreakdownRequest>
      title="Breakdown Request"
      subtitle="Breakdowns, self-resolved stoppages and no-production entries"
      newLabel="New Request"
      path="/app/breakdown-request"
      api="/api/breakdown-requests"
      filters={[
        { value: STATUS_SUBMITTED, label: 'Submitted' },
        { value: STATUS_COMPLETED, label: 'Completed' },
      ]}
      columns={columns}
      searchPlaceholder="Search by BDRUID, machine, department, raised by…"
      rowKey={(row) => row.BDRUID}
    />
  );
}
