'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DataTable, type Column } from '@/components/shared/data-table';
import { DraftList } from '@/components/shared/draft-list';
import { ExportButton } from '@/components/shared/export-button';
import { useSession } from '@/hooks/use-session';
import { moduleForPagePath, type ModuleCode } from '@/lib/modules';
import { cn } from '@/lib/utils';

interface RecordListProps<T> {
  title: string;
  subtitle: string;
  newLabel: string;
  /** Page path, e.g. /app/breakdown-request */
  path: string;
  /** API path, e.g. /api/breakdown-requests */
  api: string;
  filters: { value: string; label: string }[];
  columns: Column<T>[];
  searchPlaceholder: string;
  rowKey: (row: T) => string;
}

/** The list page of a Breakdown module: title, status chips, searchable table, Export and New. */
export function RecordList<T extends object>({ title, subtitle, newLabel, path, api, filters, columns, searchPlaceholder, rowKey }: RecordListProps<T>) {
  const router = useRouter();
  const { user } = useSession();
  const [status, setStatus] = useState('');

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold tracking-tight">{title}</h2>
          <p className="text-xs sm:text-sm text-muted-foreground">{subtitle}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ExportButton exportUrl={`${api}/export`} label="Export" />
          {!user?.ReadOnly && (
            <Button className="w-full sm:w-auto shrink-0" onClick={() => router.push(`${path}/new`)}>
              <Plus className="mr-2 h-4 w-4" />
              {newLabel}
            </Button>
          )}
        </div>
      </div>

      <DraftList module={moduleForPagePath(path)!.code as ModuleCode} newHref={`${path}/new`} />

      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter by status">
        {[{ value: '', label: 'All' }, ...filters].map((f) => (
          <button
            key={f.value || 'all'}
            type="button"
            onClick={() => setStatus(f.value)}
            aria-pressed={status === f.value}
            className={cn(
              'rounded-full border px-3 py-1 text-xs font-medium transition-colors',
              status === f.value ? 'border-primary bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-accent hover:text-foreground'
            )}
          >
            {f.label}
          </button>
        ))}
      </div>

      <DataTable<T>
        key={status}
        columns={columns}
        fetchUrl={status ? `${api}?status=${status}` : api}
        searchPlaceholder={searchPlaceholder}
        rowKey={rowKey}
        onRowClick={(row) => router.push(`${path}/${rowKey(row)}`)}
      />
    </div>
  );
}
