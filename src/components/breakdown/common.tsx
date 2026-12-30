'use client';

// ============================================================================
// QCLink — pieces shared by the three Breakdown forms
// ============================================================================

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { ArrowLeft, History, Info, Loader2, Save, Trash2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { FormSection } from '@/components/shared/form-section';
import { HistoryModal } from '@/components/shared/history-modal';
import { isTime, statusLabel, type BreakdownConfig, type Option } from '@/lib/breakdown';
import type { Effects } from '@/lib/breakdown-effects';
import { formatDateTimeIST } from '@/lib/datetime';
import { cn } from '@/lib/utils';

/** This company's option lists and cut-off times. null while loading. */
export function useBreakdownConfig() {
  const [config, setConfig] = useState<BreakdownConfig | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/breakdown-config')
      .then(async (res) => {
        if (!res.ok) throw new Error();
        const json = await res.json();
        if (!cancelled) setConfig(json);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return { config, failed };
}

export function ConfigLoading({ failed }: { failed: boolean }) {
  return failed ? (
    <div className="rounded-md border border-destructive/20 bg-destructive/10 p-4 text-sm font-medium text-destructive">
      The form could not be loaded. Please refresh the page.
    </div>
  ) : (
    <div className="flex items-center justify-center gap-2 p-12 text-sm text-muted-foreground">
      <Loader2 className="h-4 w-4 animate-spin" />
      Loading…
    </div>
  );
}

export function ErrorBanner({ message }: { message: string | null }) {
  return message ? (
    <div role="alert" className="rounded-md border border-destructive/20 bg-destructive/10 p-4 text-sm font-medium text-destructive">
      {message}
    </div>
  ) : null;
}

export function Field({
  label,
  htmlFor,
  required,
  hint,
  error,
  className,
  children,
}: {
  label: string;
  htmlFor?: string;
  required?: boolean;
  hint?: string;
  error?: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={cn('space-y-2 min-w-0', className)}>
      <Label htmlFor={htmlFor} className="leading-snug">
        {label}
        {required && <span className="text-destructive"> *</span>}
      </Label>
      {children}
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}

export function ReadOnlyField({
  label,
  value,
  hint,
  className,
}: {
  label: string;
  value: string | number | null | undefined;
  hint?: string;
  className?: string;
}) {
  return (
    <Field label={label} hint={hint} className={className}>
      <Input value={value === null || value === undefined || value === '' ? '—' : String(value)} disabled className="bg-muted text-muted-foreground" />
    </Field>
  );
}

/** A long read-only text that wraps instead of being cut off in a one-line box. */
export function ReadOnlyText({ label, value, className }: { label: string; value: string | null | undefined; className?: string }) {
  return (
    <Field label={label} className={className}>
      <div className="min-h-9 whitespace-pre-wrap break-words rounded-md border bg-muted px-3 py-2 text-sm text-muted-foreground">{value || '—'}</div>
    </Field>
  );
}

/** A 24-hour "HH:mm" box. Typing 0730 gives 07:30, whatever the computer's clock format is. */
export function TimeInput({
  id,
  value,
  onChange,
  disabled,
  invalid,
}: {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  invalid?: boolean;
}) {
  return (
    <Input
      id={id}
      value={value}
      disabled={disabled}
      aria-invalid={invalid || (value.length === 5 && !isTime(value))}
      inputMode="numeric"
      autoComplete="off"
      placeholder="HH:mm"
      maxLength={5}
      onChange={(e) => {
        const raw = e.target.value;
        // "7:" is how someone types 07:, so keep their colon instead of regrouping the digits
        if (/^\d:\d{0,2}$/.test(raw)) return onChange(`0${raw}`);
        const digits = raw.replace(/\D/g, '').slice(0, 4);
        if (raw.endsWith(':') && digits.length === 2) return onChange(`${digits}:`);
        // "930" can only mean 9:30, as there is no hour 93
        const hourDigits = digits.length === 3 && Number(digits.slice(0, 2)) > 23 ? 1 : 2;
        onChange(digits.length > 2 ? `${digits.slice(0, hourDigits)}:${digits.slice(hourDigits)}` : digits);
      }}
      onBlur={() => {
        const digits = value.replace(/\D/g, '');
        if (!digits || isTime(value)) return;
        const padded = digits.length <= 2 ? `${digits.padStart(2, '0')}00` : digits.padStart(4, '0');
        const next = `${padded.slice(0, 2)}:${padded.slice(2)}`;
        if (isTime(next)) onChange(next);
      }}
    />
  );
}

/** The option list, with a record's saved choice shown under the name it was saved with. */
export function withSaved(options: Option[], saved?: { key: string | null; label: string | null }): Option[] {
  if (!saved?.key || !saved.label) return options;
  const current = { key: saved.key, label: saved.label };
  return options.some((o) => o.key === saved.key) ? options.map((o) => (o.key === saved.key ? current : o)) : [...options, current];
}

export function OptionSelect({
  id,
  value,
  options,
  onChange,
  placeholder = 'Select…',
  disabled,
  invalid,
}: {
  id?: string;
  value: string;
  options: Option[];
  onChange: (key: string) => void;
  placeholder?: string;
  disabled?: boolean;
  invalid?: boolean;
}) {
  return (
    <Select value={value} onValueChange={onChange} disabled={disabled}>
      <SelectTrigger id={id} className="w-full" aria-invalid={invalid}>
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        {options.map((o) => (
          <SelectItem key={o.key} value={o.key}>
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/** Tap-to-choose chips: one choice, or several when `multiple`. */
export function Chips({
  options,
  selected,
  onChange,
  multiple = false,
  disabled,
  label,
}: {
  options: Option[];
  selected: string[];
  onChange: (keys: string[]) => void;
  multiple?: boolean;
  disabled?: boolean;
  label: string;
}) {
  return (
    <div className="flex flex-wrap gap-2" role="group" aria-label={label}>
      {options.map((o) => {
        const on = selected.includes(o.key);
        return (
          <button
            key={o.key}
            type="button"
            aria-pressed={on}
            disabled={disabled}
            onClick={() => onChange(multiple ? (on ? selected.filter((k) => k !== o.key) : [...selected, o.key]) : [o.key])}
            className={cn(
              'rounded-full border px-4 py-1.5 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-60',
              on ? 'border-primary bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-accent hover:text-foreground'
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

const TONES: Record<string, string> = {
  SUBMITTED: 'bg-blue-50 text-blue-700 border-blue-300',
  COMPLETED: 'bg-emerald-50 text-emerald-700 border-emerald-300',
  IN_PROGRESS: 'bg-orange-50 text-orange-700 border-orange-400',
  ANALYSIS_DONE: 'bg-emerald-50 text-emerald-700 border-emerald-300',
};

export function BreakdownStatusBadge({ status, label }: { status: string; label?: string }) {
  return (
    <Badge variant="outline" className={cn('font-medium', TONES[status])}>
      {label ?? statusLabel(status)}
    </Badge>
  );
}

export function FormHeader({
  title,
  subtitle,
  formRef,
  backHref,
  backLabel,
  status,
  history,
}: {
  title: string;
  subtitle: string;
  formRef: string;
  backHref: string;
  backLabel: string;
  status?: React.ReactNode;
  history?: { tableName: string; childTables?: string; recordId: string; title: string };
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  return (
    <div className="flex flex-wrap items-center justify-between gap-4">
      <div className="flex items-center gap-3 min-w-0">
        <Button variant="outline" size="icon" onClick={() => router.push(backHref)} aria-label={backLabel}>
          <ArrowLeft className="h-4 w-4" />
        </Button>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-xl sm:text-2xl font-bold tracking-tight">{title}</h2>
            {status}
          </div>
          <p className="text-sm text-muted-foreground">{subtitle}</p>
          <p className="text-xs text-muted-foreground">Form ref no: {formRef}</p>
        </div>
      </div>
      {history && (
        <>
          <Button variant="outline" onClick={() => setOpen(true)}>
            <History className="mr-2 h-4 w-4" />
            History
          </Button>
          <HistoryModal open={open} onClose={() => setOpen(false)} {...history} />
        </>
      )}
    </div>
  );
}

export function SystemInfo({
  idLabel,
  id,
  record,
}: {
  idLabel: string;
  id: string;
  record: { OwnerName?: string; OwnerUserID: number; CreatedAt: Date; UpdatedAt: Date };
}) {
  return (
    <FormSection title="System Information" description="System-managed identifiers (read-only)">
      <ReadOnlyField label={idLabel} value={id} />
      <ReadOnlyField label="Owner" value={record.OwnerName || `User #${record.OwnerUserID}`} />
      <ReadOnlyField label="Created At" value={formatDateTimeIST(record.CreatedAt, { second: '2-digit' })} />
      <ReadOnlyField label="Last Updated At" value={formatDateTimeIST(record.UpdatedAt, { second: '2-digit' })} />
    </FormSection>
  );
}

export function FormActions({
  cancelHref,
  submitLabel,
  saving,
  disabled,
}: {
  cancelHref: string;
  submitLabel: string;
  saving: boolean;
  disabled?: boolean;
}) {
  const router = useRouter();
  return (
    <div className="flex flex-col-reverse gap-2.5 border-t pt-4 sm:flex-row sm:justify-end sm:gap-3">
      <Button type="button" variant="outline" className="w-full sm:w-auto" onClick={() => router.push(cancelHref)}>
        {disabled ? 'Back' : 'Cancel'}
      </Button>
      {!disabled && (
        <Button type="submit" className="w-full sm:w-auto" disabled={saving}>
          {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
          {submitLabel}
        </Button>
      )}
    </div>
  );
}

/** Delete with a confirmation. The server only allows Vezapp admins. */
export function DeleteRecordButton({ url, what, effect, doneHref }: { url: string; what: string; effect: string; doneHref: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const remove = async () => {
    setBusy(true);
    try {
      const res = await fetch(url, { method: 'DELETE' });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || 'Could not delete');
        return;
      }
      toast.success(json.message);
      router.push(doneHref);
      router.refresh();
    } catch {
      toast.error('A network error occurred. Please try again.');
    } finally {
      setBusy(false);
      setOpen(false);
    }
  };

  return (
    <>
      <Button type="button" variant="outline" className="text-destructive hover:bg-destructive/10 hover:text-destructive" onClick={() => setOpen(true)}>
        <Trash2 className="mr-2 h-4 w-4" />
        Delete
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete {what}?</DialogTitle>
            <DialogDescription>{effect} This cannot be undone.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={busy}>
              Cancel
            </Button>
            <Button type="button" variant="destructive" onClick={remove} disabled={busy}>
              {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

/** Above the Submit button: what saving will do with what is on the screen, and the rules that apply. */
export function SubmitSummary({ effects, isEdit }: { effects: Effects; isEdit: boolean }) {
  return (
    <section aria-label="What saving will do" className="space-y-3 rounded-lg border border-sky-200 bg-sky-50 p-4 text-sm text-sky-950">
      <h3 className="flex items-center gap-2 font-semibold">
        <Info className="h-4 w-4 shrink-0" />
        {isEdit ? 'What happens when you save' : 'What happens when you submit'}
      </h3>
      <ul className="list-disc space-y-1 pl-5">
        {effects.now.map((e, i) => (
          <li key={i} className={e.warn ? 'font-medium text-amber-800' : undefined}>
            {e.text}
          </li>
        ))}
      </ul>
      <div className="border-t border-sky-200 pt-3">
        <p className="mb-1 font-medium">Good to know</p>
        <ul className="list-disc space-y-1 pl-5 text-sky-900/80">
          {effects.rules.map((rule) => (
            <li key={rule}>{rule}</li>
          ))}
        </ul>
      </div>
    </section>
  );
}
