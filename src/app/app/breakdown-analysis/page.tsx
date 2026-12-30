'use client';

import { RecordList } from '@/components/breakdown/record-list';
import { BreakdownStatusBadge, useBreakdownConfig } from '@/components/breakdown/common';
import type { Column } from '@/components/shared/data-table';
import { formatDateIST } from '@/lib/datetime';
import { statusLabel } from '@/lib/breakdown';
import type { BreakdownAnalysis } from '@/types/db';

export default function BreakdownAnalysisListPage() {
  const { config } = useBreakdownConfig();

  const columns: Column<BreakdownAnalysis>[] = [
    { key: 'BDAUID', header: 'BDAUID', sortable: true, className: 'font-medium w-28' },
    { key: 'CompletionDate', header: 'Completion Date', sortable: true, render: (row) => formatDateIST(row.CompletionDate) },
    { key: 'BDCUID', header: 'BDCUID', sortable: true },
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
      key: 'AnalysisStatusLabel',
      header: 'Analysis Status',
      sortable: true,
      render: (row) => <BreakdownStatusBadge status={row.AnalysisStatusKey} label={statusLabel(row.AnalysisStatusKey, config?.lists)} />,
    },
    { key: 'FinalActionLabel', header: 'Final Action', sortable: true },
  ];

  return (
    <RecordList<BreakdownAnalysis>
      title="Breakdown Analysis"
      subtitle="Why-why analysis and preventive actions"
      newLabel="New Analysis"
      path="/app/breakdown-analysis"
      api="/api/breakdown-analyses"
      filters={['IN_PROGRESS', 'ANALYSIS_DONE'].map((value) => ({ value, label: statusLabel(value, config?.lists) }))}
      columns={columns}
      searchPlaceholder="Search by ID, machine, description, root cause…"
      rowKey={(row) => row.BDAUID}
    />
  );
}
