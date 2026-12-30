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
import { EmployeeSelect } from '@/components/shared/employee-select';
import { FormSection } from '@/components/shared/form-section';
import { HistoryModal } from '@/components/shared/history-modal';
import { MachineCombobox } from '@/components/shared/machine-combobox';
import { PulledDetails } from '@/components/shared/pulled-details';
import { CheckPointGrid, emptyCheckPoint, type CheckPointDraft } from './checkpoint-grid';
import { useSession } from '@/hooks/use-session';
import { useFieldPermissions } from '@/hooks/use-field-permissions';
import { CHECKLIST_TYPES, FREQUENCY_DAYS, computeDueDate, machineLabel, needsLastDone } from '@/lib/maintenance';
import { apiErrorsToFields, issuesToErrors } from '@/lib/form-errors';
import { formatDateIST, formatDateTimeIST } from '@/lib/datetime';
import { todayIST } from '@/lib/plans';
import { createChecklistSchema, updateChecklistSchema } from '@/validators/maintenance-checklist';
import type { MaintChecklist, MaintMachine } from '@/types/db';
import { DraftNotice, SaveDraftButton } from '@/components/shared/draft-controls';
import { useDraft } from '@/hooks/use-draft';
import { draftTitle, type LoadedDraft } from '@/lib/drafts';

export interface ChecklistDetail extends MaintChecklist {
  OwnerName?: string;
  CheckPoints: { SrNo: number; CheckPoint: string; Parameter: string; DefinedValue: string | null; DefinedMin: number | null; DefinedMax: number | null }[];
}

export interface ChecklistDraft {
  muid: string;
  type: string;
  frequency: string;
  name: string;
  refNo: string;
  lastDone: string;
  supervisor: string;
  points: CheckPointDraft[];
}

interface ChecklistFormProps {
  /** A saved draft being finished */
  draft?: LoadedDraft<ChecklistDraft> | null;
  draftGone?: boolean;
  /** The draft's machine, read again when the draft was opened */
  draftMachine?: MaintMachine | null;
  draftMissing?: string | null;
  initialData?: ChecklistDetail;
  isEdit?: boolean;
}

export function ChecklistForm({ initialData, isEdit = false, draft, draftGone, draftMachine, draftMissing }: ChecklistFormProps) {
  const drafts = useDraft<ChecklistDraft>('MaintenanceChecklist', draft);
  const router = useRouter();
  const { user } = useSession();
  const { isFieldDisabled } = useFieldPermissions();
  const [loading, setLoading] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [generalError, setGeneralError] = useState<string | null>(null);

  const [muid, setMuid] = useState(draft?.data.muid ?? initialData?.MUID ?? '');
  const [type, setType] = useState(draft?.data.type ?? initialData?.ChecklistType ?? '');
  const [frequency, setFrequency] = useState(draft?.data.frequency ?? (initialData ? String(initialData.FrequencyDays) : ''));
  const [name, setName] = useState(draft?.data.name ?? initialData?.ChecklistName ?? '');
  const [refNo, setRefNo] = useState(draft?.data.refNo ?? initialData?.RefNo ?? '');
  const [lastDone, setLastDone] = useState(draft?.data.lastDone ?? initialData?.LastMaintenanceDate ?? '');
  const [supervisor, setSupervisor] = useState(draft?.data.supervisor ?? initialData?.SupervisorEmployeeUID ?? '');
  const [points, setPoints] = useState<CheckPointDraft[]>(
    draft?.data.points ?? (initialData?.CheckPoints?.length
      ? initialData.CheckPoints.map((p) => ({
          CheckPoint: p.CheckPoint,
          Parameter: p.Parameter,
          DefinedValue: p.DefinedValue ?? '',
          DefinedMin: p.DefinedMin,
          DefinedMax: p.DefinedMax,
        }))
      : [emptyCheckPoint()])
  );

  const freqNumber = frequency ? Number(frequency) : 0;
  // Last-done and due date apply to every frequency except "1 day"
  const showDates = freqNumber > 0 && needsLastDone(freqNumber);
  const dueDate = showDates ? computeDueDate(lastDone, freqNumber) : null;
  const disabledFor = (field: string) => !!user?.ReadOnly || isFieldDisabled('MaintChecklists', field, isEdit, user?.Role);

  const clearError = (key: string) =>
    setErrors((prev) => {
      if (!prev[key]) return prev;
      const copy = { ...prev };
      delete copy[key];
      return copy;
    });

  // an edit in the table clears the errors it showed on save (the live checks keep running as you type)
  const clearErrorsWithPrefix = (prefix: string) =>
    setErrors((prev) => {
      const keys = Object.keys(prev).filter((k) => k.startsWith(prefix));
      if (keys.length === 0) return prev;
      const copy = { ...prev };
      for (const k of keys) delete copy[k];
      return copy;
    });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrors({});
    setGeneralError(null);

    const payload = {
      MUID: muid,
      ChecklistType: type,
      FrequencyDays: frequency,
      ChecklistName: name,
      RefNo: refNo,
      LastMaintenanceDate: showDates ? lastDone : null,
      SupervisorEmployeeUID: supervisor,
      CheckPoints: points.map((p, i) => ({
        SrNo: i + 1,
        CheckPoint: p.CheckPoint,
        Parameter: p.Parameter,
        DefinedValue: p.DefinedValue || null,
        DefinedMin: p.DefinedMin,
        DefinedMax: p.DefinedMax,
      })),
    };

    const parsed = (isEdit ? updateChecklistSchema : createChecklistSchema).safeParse(payload);
    if (!parsed.success) {
      const fieldErrors = issuesToErrors(parsed.error.issues);
      setErrors(fieldErrors);
      const first = Object.entries(fieldErrors)[0];
      const rowMatch = first?.[0].match(/^CheckPoints\.(\d+)\./);
      setGeneralError(rowMatch ? `Check point ${Number(rowMatch[1]) + 1}: ${first[1]}` : first?.[1] ?? 'Please check the form');
      setLoading(false);
      return;
    }

    try {
      const res = await fetch(isEdit ? `/api/maintenance-checklists/${initialData?.ChecklistUID}` : '/api/maintenance-checklists', {
        method: isEdit ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(parsed.data),
      });
      const json = await res.json();
      if (!res.ok) {
        setErrors(apiErrorsToFields(json));
        const msg = json.error || 'Failed to save the checklist';
        setGeneralError(msg);
        toast.error(msg);
        return;
      }
      toast.success(json.message || (isEdit ? 'Checklist updated' : 'Checklist created'));
      await drafts.discard();
      router.push('/app/maintenance-checklist');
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
          <Button variant="outline" size="icon" onClick={() => router.push('/app/maintenance-checklist')} aria-label="Back to checklists">
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <div>
            <h2 className="text-2xl font-bold tracking-tight">{isEdit ? `Checklist: ${initialData?.ChecklistUID}` : 'New Maintenance Checklist'}</h2>
            <p className="text-sm text-muted-foreground">
              {isEdit ? 'Update this checklist and its check points' : 'Define the check points for a machine'}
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

      <DraftNotice isDraft={drafts.isDraft} gone={draftGone} missing={draftMissing} />

      <form onSubmit={handleSubmit} className="space-y-6 sm:space-y-8 rounded-lg border bg-card p-4 sm:p-6 shadow-sm min-w-0 max-w-full">
        {isEdit && initialData && (
          <FormSection title="System Information" description="System-managed identifiers (read-only)">
            <div className="space-y-2">
              <Label className="text-muted-foreground">Checklist UID</Label>
              <Input value={initialData.ChecklistUID} disabled className="bg-muted font-mono text-muted-foreground" />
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

        <FormSection title="Checklist Details" description="Which machine it is for, how often, and who supervises it">
          <div className="space-y-2 sm:col-span-2">
            <Label htmlFor="MUID">
              Select Machine <span className="text-destructive">*</span>
            </Label>
            <MachineCombobox
              id="MUID"
              value={muid}
              selectedLabel={initialData ? machineLabel(initialData) : draftMachine ? machineLabel(draftMachine) : undefined}
              onSelect={(m) => {
                setMuid(m.MUID);
                clearError('MUID');
              }}
              invalid={!!errors.MUID}
              disabled={disabledFor('MUID')}
            />
            {err('MUID')}
          </div>

          <div className="space-y-2">
            <Label htmlFor="ChecklistType">
              Type <span className="text-destructive">*</span>
            </Label>
            <Select value={type} onValueChange={(v) => { setType(v); clearError('ChecklistType'); }} disabled={disabledFor('ChecklistType')}>
              <SelectTrigger id="ChecklistType" className="w-full" aria-invalid={!!errors.ChecklistType}>
                <SelectValue placeholder="Select type" />
              </SelectTrigger>
              <SelectContent>
                {CHECKLIST_TYPES.map((t) => (
                  <SelectItem key={t} value={t}>
                    {t}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {err('ChecklistType')}
          </div>

          <div className="space-y-2">
            <Label htmlFor="FrequencyDays">
              Frequency <span className="text-destructive">*</span>
              <span className="ml-1 text-xs font-normal text-muted-foreground">(in days)</span>
            </Label>
            <Select
              value={frequency}
              onValueChange={(v) => {
                setFrequency(v);
                // a daily checklist has no last-done date, so any entered date is dropped
                if (!needsLastDone(Number(v))) setLastDone('');
                clearError('FrequencyDays');
              }}
              disabled={disabledFor('FrequencyDays')}
            >
              <SelectTrigger id="FrequencyDays" className="w-full" aria-invalid={!!errors.FrequencyDays}>
                <SelectValue placeholder="Select frequency" />
              </SelectTrigger>
              <SelectContent>
                {FREQUENCY_DAYS.map((d) => (
                  <SelectItem key={d} value={String(d)}>
                    {d}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {err('FrequencyDays')}
          </div>

          <div className="space-y-2 sm:col-span-2">
            <Label htmlFor="ChecklistName">
              Checklist Name <span className="text-destructive">*</span>
            </Label>
            <Input
              id="ChecklistName"
              value={name}
              onChange={(e) => { setName(e.target.value); clearError('ChecklistName'); }}
              placeholder="e.g. Monthly lubrication"
              maxLength={200}
              disabled={disabledFor('ChecklistName')}
            />
            {err('ChecklistName')}
          </div>

          <div className="space-y-2">
            <Label htmlFor="RefNo">Ref No - Format No</Label>
            <Input id="RefNo" value={refNo} onChange={(e) => setRefNo(e.target.value)} placeholder="e.g. FM/MNT/01" maxLength={100} disabled={disabledFor('RefNo')} />
            {err('RefNo')}
          </div>

          {showDates && (
            <>
              <div className="space-y-2">
                <Label htmlFor="LastMaintenanceDate">
                  Last Maintenance Done Date <span className="text-destructive">*</span>
                </Label>
                <DatePicker
                  id="LastMaintenanceDate"
                  value={lastDone}
                  onChange={(v) => { setLastDone(v); clearError('LastMaintenanceDate'); }}
                  max={todayIST()}
                  placeholder="Select date"
                  disabled={disabledFor('LastMaintenanceDate')}
                />
                {err('LastMaintenanceDate')}
              </div>

              <div className="space-y-2">
                <Label className="text-muted-foreground">Due Date</Label>
                <Input
                  value={dueDate ? formatDateIST(dueDate) : 'Set the last done date'}
                  disabled
                  readOnly
                  className="bg-muted text-muted-foreground"
                  aria-label="Due date (last done date plus the frequency)"
                />
                <p className="text-xs text-muted-foreground">Last done date + {freqNumber} days.</p>
              </div>
            </>
          )}

          <div className="space-y-2 sm:col-span-2">
            <Label htmlFor="SupervisorEmployeeUID">
              Select Supervisor <span className="text-destructive">*</span>
            </Label>
            <EmployeeSelect
              id="SupervisorEmployeeUID"
              value={supervisor}
              onChange={(v) => { setSupervisor(v); clearError('SupervisorEmployeeUID'); }}
              savedName={initialData?.SupervisorName}
              placeholder="Select the supervisor"
              invalid={!!errors.SupervisorEmployeeUID}
              disabled={disabledFor('SupervisorEmployeeUID')}
            />
            {err('SupervisorEmployeeUID')}
          </div>
        </FormSection>

        <div className="border-t pt-6">
          <CheckPointGrid rows={points} onChange={(rows) => { setPoints(rows); clearErrorsWithPrefix('CheckPoints'); }} errors={errors} disabled={!!user?.ReadOnly} />
        </div>

        {isEdit && initialData && (
          <div className="border-t pt-6">
            <PulledDetails
              title="Machine details"
              description="Pulled from the Machine Master when this checklist was saved (read-only)"
              fields={[
                { label: 'MUID', value: initialData.MUID },
                { label: 'Machine Name', value: initialData.MachineName },
                { label: 'Machine Identification No', value: initialData.MachineIdNo },
                { label: 'Make', value: initialData.Make },
                { label: 'Department', value: initialData.Department },
                { label: 'Supervisor', value: initialData.SupervisorName },
              ]}
            />
          </div>
        )}

        <div className="flex flex-col-reverse gap-2.5 border-t pt-4 sm:flex-row sm:justify-end sm:gap-3">
          <Button type="button" variant="outline" className="w-full sm:w-auto" onClick={() => router.push('/app/maintenance-checklist')}>
            Cancel
          </Button>
          {!isEdit && !user?.ReadOnly && (
            <SaveDraftButton saving={drafts.saving} disabled={loading} onClick={() => drafts.save(draftTitle(name, type && `${type} checklist`), { muid, type, frequency, name, refNo, lastDone, supervisor, points })} />
          )}
          <Button type="submit" className="w-full sm:w-auto" disabled={loading || drafts.saving || !!user?.ReadOnly}>
            {loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
            {isEdit ? 'Save Changes' : 'Create Checklist'}
          </Button>
        </div>
      </form>

      {isEdit && initialData && (
        <HistoryModal
          open={historyOpen}
          onClose={() => setHistoryOpen(false)}
          tableName="MaintChecklists"
          childTables="MaintChecklistPoints"
          recordId={initialData.ChecklistUID}
          title={`History — Checklist ${initialData.ChecklistUID}`}
        />
      )}
    </div>
  );
}
