import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { todayIST, addDays } from '@/lib/plans';

const base = 'font-medium';

export function MachineStatusBadge({ status }: { status: string }) {
  const tone =
    status === 'In Use'
      ? 'bg-emerald-50 text-emerald-700 border-emerald-300'
      : status === 'Under Maintenance'
      ? 'bg-amber-50 text-amber-700 border-amber-300'
      : status === 'Scrapped'
      ? 'bg-red-50 text-red-700 border-red-300'
      : 'bg-slate-50 text-slate-600 border-slate-300';
  return (
    <Badge variant="outline" className={cn(base, tone)}>
      {status}
    </Badge>
  );
}

export function CriticalityBadge({ level }: { level: string }) {
  const tone =
    level === 'Critical'
      ? 'bg-red-50 text-red-700 border-red-300'
      : level === 'Semicritical'
      ? 'bg-amber-50 text-amber-700 border-amber-300'
      : 'bg-slate-50 text-slate-600 border-slate-300';
  return (
    <Badge variant="outline" className={cn(base, tone)}>
      {level}
    </Badge>
  );
}

export function TaskStatusBadge({ status }: { status: string }) {
  const tone =
    status === 'Completed'
      ? 'bg-emerald-50 text-emerald-700 border-emerald-300'
      : 'bg-amber-50 text-amber-700 border-amber-300';
  return (
    <Badge variant="outline" className={cn(base, tone)}>
      {status}
    </Badge>
  );
}

/** A checklist's due date, coloured: red once overdue, amber within the next 7 days. */
export function DueDateText({ date }: { date: string | null | undefined }) {
  if (!date) return <span className="text-muted-foreground">—</span>;
  const today = todayIST();
  const tone = date < today ? 'text-red-600 font-medium' : date <= addDays(today, 7) ? 'text-amber-700 font-medium' : '';
  const label = new Date(date + 'T12:00:00').toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  return (
    <span className={tone}>
      {label}
      {date < today ? ' (overdue)' : ''}
    </span>
  );
}
