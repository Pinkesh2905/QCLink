'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { ArrowLeft, History, Loader2, Save } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DatePicker } from '@/components/ui/date-picker';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { FormSection } from '@/components/shared/form-section';
import { HistoryModal } from '@/components/shared/history-modal';
import { useSession } from '@/hooks/use-session';
import { useFieldPermissions } from '@/hooks/use-field-permissions';
import { CRITICALITIES, DEPARTMENTS, MACHINE_STATUSES } from '@/lib/maintenance';
import { apiErrorsToFields, issuesToErrors } from '@/lib/form-errors';
import { formatDateTimeIST } from '@/lib/datetime';
import { todayIST } from '@/lib/plans';
import { createMachineSchema, updateMachineSchema } from '@/validators/machine';
import type { MaintMachine } from '@/types/db';
import { DraftNotice, SaveDraftButton } from '@/components/shared/draft-controls';
import { useDraft } from '@/hooks/use-draft';
import { draftTitle, type LoadedDraft } from '@/lib/drafts';

export type MachineDraft = Record<'MachineName' | 'MachineIdNo' | 'Make' | 'Department' | 'InstallationDate' | 'MachineStatus' | 'Criticality' | 'Remark', string>;

interface MachineFormProps {
  /** A saved draft being finished */
  draft?: LoadedDraft<MachineDraft> | null;
  draftGone?: boolean;
  initialData?: MaintMachine & { OwnerName?: string };
  isEdit?: boolean;
}

export function MachineForm({ initialData, isEdit = false, draft, draftGone }: MachineFormProps) {
  const drafts = useDraft<MachineDraft>('MachineMaster', draft);
  const router = useRouter();
  const { user } = useSession();
  const { isFieldDisabled } = useFieldPermissions();
  const [loading, setLoading] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [generalError, setGeneralError] = useState<string | null>(null);

  const [form, setForm] = useState<MachineDraft>({
    MachineName: initialData?.MachineName ?? '',
    MachineIdNo: initialData?.MachineIdNo ?? '',
    Make: initialData?.Make ?? '',
    Department: initialData?.Department ?? '',
    InstallationDate: initialData?.InstallationDate ?? '',
    MachineStatus: initialData?.MachineStatus ?? 'In Use',
    Criticality: initialData?.Criticality ?? '',
    Remark: initialData?.Remark ?? '',
    ...draft?.data,
  });

  const set = (field: keyof typeof form, value: string) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    setErrors((prev) => {
      const copy = { ...prev };
      delete copy[field];
      return copy;
    });
    setGeneralError(null);
  };

  const disabledFor = (field: string) => !!user?.ReadOnly || isFieldDisabled('MaintMachines', field, isEdit, user?.Role);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrors({});
    setGeneralError(null);

    const parsed = (isEdit ? updateMachineSchema : createMachineSchema).safeParse(form);
    if (!parsed.success) {
      setErrors(issuesToErrors(parsed.error.issues));
      setLoading(false);
      return;
    }

    try {
      const res = await fetch(isEdit ? `/api/machines/${initialData?.MUID}` : '/api/machines', {
        method: isEdit ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(parsed.data),
      });
      const json = await res.json();
      if (!res.ok) {
        setErrors(apiErrorsToFields(json));
        const msg = json.error || 'Failed to save the machine';
        setGeneralError(msg);
        toast.error(msg);
        return;
      }
      toast.success(json.message || (isEdit ? 'Machine updated' : 'Machine created'));
      await drafts.discard();
      router.push('/app/machine-master');
      router.refresh();
    } catch {
      const msg = 'A network error occurred. Please try again.';
      setGeneralError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  const err = (field: string) => (errors[field] ? <p className="text-xs text-destructive">{errors[field]}</p> : null);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Button variant="outline" size="icon" onClick={() => router.push('/app/machine-master')} aria-label="Back to machines">
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <div>
            <h2 className="text-2xl font-bold tracking-tight">{isEdit ? `Machine: ${initialData?.MUID}` : 'New Machine'}</h2>
            <p className="text-sm text-muted-foreground">
              {isEdit ? 'Update this machine' : 'Add a machine to the Machine Master'}
            </p>
          </div>
        </div>
        {isEdit && initialData && (
          <Button variant="outline" onClick={() => setHistoryOpen(true)}>
            <History className="mr-2 h-4 w-4" />
            History
          </Button>
        )}
      </div>

      {generalError && (
        <div className="rounded-md border border-destructive/20 bg-destructive/10 p-4 text-sm font-medium text-destructive">{generalError}</div>
      )}

      <DraftNotice isDraft={drafts.isDraft} gone={draftGone} />

      <form onSubmit={handleSubmit} className="space-y-6 sm:space-y-8 rounded-lg border bg-card p-4 sm:p-6 shadow-sm min-w-0 max-w-full">
        {isEdit && initialData && (
          <FormSection title="System Information" description="System-managed identifiers (read-only)">
            <div className="space-y-2">
              <Label className="text-muted-foreground">MUID</Label>
              <Input value={initialData.MUID} disabled className="bg-muted font-mono text-muted-foreground" />
            </div>
            <div className="space-y-2">
              <Label className="text-muted-foreground">Owner</Label>
              <Input value={initialData.OwnerName || `User #${initialData.OwnerUserID}`} disabled className="bg-muted text-muted-foreground" />
            </div>
            <div className="space-y-2">
              <Label className="text-muted-foreground">Created At</Label>
              <Input value={formatDateTimeIST(initialData.CreatedAt, { second: '2-digit' })} disabled className="bg-muted text-muted-foreground" />
            </div>
            <div className="space-y-2">
              <Label className="text-muted-foreground">Last Updated At</Label>
              <Input value={formatDateTimeIST(initialData.UpdatedAt, { second: '2-digit' })} disabled className="bg-muted text-muted-foreground" />
            </div>
          </FormSection>
        )}

        <FormSection title="Machine Details" description="Identification, location and condition of the machine">
          <div className="space-y-2 sm:col-span-2">
            <Label htmlFor="MachineName">
              Machine Name <span className="text-destructive">*</span>
            </Label>
            <Input
              id="MachineName"
              value={form.MachineName}
              onChange={(e) => set('MachineName', e.target.value)}
              placeholder="e.g. Sand Mixer"
              maxLength={150}
              disabled={disabledFor('MachineName')}
            />
            {err('MachineName')}
          </div>

          <div className="space-y-2">
            <Label htmlFor="MachineIdNo">
              Machine Identification No <span className="text-destructive">*</span>
            </Label>
            <Input
              id="MachineIdNo"
              value={form.MachineIdNo}
              onChange={(e) => set('MachineIdNo', e.target.value)}
              placeholder="e.g. SM-01"
              maxLength={80}
              disabled={disabledFor('MachineIdNo')}
            />
            {err('MachineIdNo')}
          </div>

          <div className="space-y-2">
            <Label htmlFor="Make">Make</Label>
            <Input id="Make" value={form.Make} onChange={(e) => set('Make', e.target.value)} placeholder="e.g. Simpson" maxLength={100} disabled={disabledFor('Make')} />
            {err('Make')}
          </div>

          <div className="space-y-2">
            <Label htmlFor="Department">
              Department <span className="text-destructive">*</span>
            </Label>
            <Select value={form.Department} onValueChange={(v) => set('Department', v)} disabled={disabledFor('Department')}>
              <SelectTrigger id="Department" className="w-full" aria-invalid={!!errors.Department}>
                <SelectValue placeholder="Select department" />
              </SelectTrigger>
              <SelectContent>
                {DEPARTMENTS.map((d) => (
                  <SelectItem key={d} value={d}>
                    {d}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {err('Department')}
          </div>

          <div className="space-y-2">
            <Label htmlFor="InstallationDate">Date of Installation</Label>
            <DatePicker
              id="InstallationDate"
              value={form.InstallationDate}
              onChange={(v) => set('InstallationDate', v)}
              max={todayIST()}
              placeholder="Select date"
              clearable
              disabled={disabledFor('InstallationDate')}
            />
            {err('InstallationDate')}
          </div>

          <div className="space-y-2">
            <Label htmlFor="MachineStatus">
              Machine Status <span className="text-destructive">*</span>
            </Label>
            <Select value={form.MachineStatus} onValueChange={(v) => set('MachineStatus', v)} disabled={disabledFor('MachineStatus')}>
              <SelectTrigger id="MachineStatus" className="w-full" aria-invalid={!!errors.MachineStatus}>
                <SelectValue placeholder="Select status" />
              </SelectTrigger>
              <SelectContent>
                {MACHINE_STATUSES.map((s) => (
                  <SelectItem key={s} value={s}>
                    {s}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {form.MachineStatus === 'Scrapped' && (
              <p className="text-xs text-muted-foreground">A scrapped machine can no longer be picked for new checklists or tasks.</p>
            )}
            {err('MachineStatus')}
          </div>

          <div className="space-y-2">
            <Label htmlFor="Criticality">
              Machine Criticality <span className="text-destructive">*</span>
            </Label>
            <Select value={form.Criticality} onValueChange={(v) => set('Criticality', v)} disabled={disabledFor('Criticality')}>
              <SelectTrigger id="Criticality" className="w-full" aria-invalid={!!errors.Criticality}>
                <SelectValue placeholder="Select criticality" />
              </SelectTrigger>
              <SelectContent>
                {CRITICALITIES.map((c) => (
                  <SelectItem key={c} value={c}>
                    {c}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {err('Criticality')}
          </div>

          <div className="space-y-2 sm:col-span-3">
            <Label htmlFor="Remark">Remark</Label>
            <Textarea id="Remark" value={form.Remark} onChange={(e) => set('Remark', e.target.value)} rows={3} maxLength={2000} placeholder="Optional" disabled={disabledFor('Remark')} />
            {err('Remark')}
          </div>
        </FormSection>

        <div className="flex flex-col-reverse gap-2.5 border-t pt-4 sm:flex-row sm:justify-end sm:gap-3">
          <Button type="button" variant="outline" className="w-full sm:w-auto" onClick={() => router.push('/app/machine-master')}>
            Cancel
          </Button>
          {!isEdit && !user?.ReadOnly && (
            <SaveDraftButton saving={drafts.saving} disabled={loading} onClick={() => drafts.save(draftTitle(form.MachineName, form.MachineIdNo), form)} />
          )}
          <Button type="submit" className="w-full sm:w-auto" disabled={loading || drafts.saving || !!user?.ReadOnly}>
            {loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
            {isEdit ? 'Save Changes' : 'Create Machine'}
          </Button>
        </div>
      </form>

      {isEdit && initialData && (
        <HistoryModal
          open={historyOpen}
          onClose={() => setHistoryOpen(false)}
          tableName="MaintMachines"
          recordId={initialData.MUID}
          title={`History — Machine ${initialData.MUID}`}
        />
      )}
    </div>
  );
}
