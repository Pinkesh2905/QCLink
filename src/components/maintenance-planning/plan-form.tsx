'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { ArrowLeft, ClipboardCheck, History, Loader2, Lock, Save } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DatePicker } from '@/components/ui/date-picker';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NumberInput } from '@/components/ui/number-input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { EmployeeSelect } from '@/components/shared/employee-select';
import { FormSection } from '@/components/shared/form-section';
import { HistoryModal } from '@/components/shared/history-modal';
import { MachineCombobox } from '@/components/shared/machine-combobox';
import { PulledDetails } from '@/components/shared/pulled-details';
import { useSession } from '@/hooks/use-session';
import { useFieldPermissions } from '@/hooks/use-field-permissions';
import { TASK_STATUSES, machineLabel } from '@/lib/maintenance';
import { apiErrorsToFields, issuesToErrors } from '@/lib/form-errors';
import { formatDateIST, formatDateTimeIST } from '@/lib/datetime';
import { todayIST } from '@/lib/plans';
import { createPlanSchema, updatePlanSchema } from '@/validators/maintenance-plan';
import type { MaintMachine, MaintTaskPlan } from '@/types/db';
import { DraftNotice, SaveDraftButton } from '@/components/shared/draft-controls';
import { useDraft } from '@/hooks/use-draft';
import { draftTitle, type LoadedDraft } from '@/lib/drafts';

export interface PlanDraft {
  planDate: string;
  muid: string;
  description: string;
  maxTime: number | null;
  assignee: string;
  status: MaintTaskPlan['TaskStatus'];
}

interface PlanFormProps {
  /** A saved draft being finished */
  draft?: LoadedDraft<PlanDraft> | null;
  draftGone?: boolean;
  /** The draft's machine, read again when the draft was opened */
  draftMachine?: MaintMachine | null;
  draftMissing?: string | null;
  initialData?: MaintTaskPlan & { OwnerName?: string };
  isEdit?: boolean;
}

export function PlanForm({ initialData, isEdit = false, draft, draftGone, draftMachine, draftMissing }: PlanFormProps) {
  const drafts = useDraft<PlanDraft>('MaintenancePlanning', draft);
  const router = useRouter();
  const { user } = useSession();
  const { isFieldDisabled } = useFieldPermissions();
  const [loading, setLoading] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [generalError, setGeneralError] = useState<string | null>(null);

  const [planDate, setPlanDate] = useState(draft?.data.planDate ?? initialData?.PlanDate ?? todayIST());
  const [muid, setMuid] = useState(draft?.data.muid ?? initialData?.MUID ?? '');
  const [description, setDescription] = useState(draft?.data.description ?? initialData?.CheckPointDescription ?? '');
  const [maxTime, setMaxTime] = useState<number | null>(draft?.data.maxTime ?? initialData?.MaxTimeMinutes ?? null);
  const [assignee, setAssignee] = useState(draft?.data.assignee ?? initialData?.AssignedToEmployeeUID ?? '');
  const [status, setStatus] = useState(draft?.data.status ?? initialData?.TaskStatus ?? 'Pending');

  // A task that a report has completed can no longer be edited
  const locked = isEdit && !!initialData?.CompletedByReportUID;
  // Offer "Report this task" for a task that is still waiting, to people who have the reporting module
  const canReport =
    isEdit && !!initialData && initialData.TaskStatus === 'Pending' && !locked && !user?.ReadOnly && !!user?.Modules.includes('MaintenanceReporting');
  const disabledFor = (field: string) => locked || !!user?.ReadOnly || isFieldDisabled('MaintTaskPlans', field, isEdit, user?.Role);

  const clearError = (key: string) =>
    setErrors((prev) => {
      if (!prev[key]) return prev;
      const copy = { ...prev };
      delete copy[key];
      return copy;
    });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrors({});
    setGeneralError(null);

    const parsed = (isEdit ? updatePlanSchema : createPlanSchema).safeParse({
      PlanDate: planDate,
      MUID: muid,
      CheckPointDescription: description,
      MaxTimeMinutes: maxTime ?? '',
      AssignedToEmployeeUID: assignee,
      TaskStatus: status,
    });
    if (!parsed.success) {
      setErrors(issuesToErrors(parsed.error.issues));
      setLoading(false);
      return;
    }

    try {
      const res = await fetch(isEdit ? `/api/maintenance-plans/${initialData?.MTPUID}` : '/api/maintenance-plans', {
        method: isEdit ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(parsed.data),
      });
      const json = await res.json();
      if (!res.ok) {
        setErrors(apiErrorsToFields(json));
        const msg = json.error || 'Failed to save the task plan';
        setGeneralError(msg);
        toast.error(msg);
        return;
      }
      toast.success(json.message || (isEdit ? 'Task plan updated' : 'Task planned'));
      await drafts.discard();
      router.push('/app/maintenance-planning');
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
          <Button variant="outline" size="icon" onClick={() => router.push('/app/maintenance-planning')} aria-label="Back to task plans">
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <div>
            <h2 className="text-2xl font-bold tracking-tight">{isEdit ? `Task Plan: ${initialData?.MTPUID}` : 'Plan a Maintenance Task'}</h2>
            <p className="text-sm text-muted-foreground">{isEdit ? 'Update this planned task' : 'Plan a task for a machine and assign it to someone'}</p>
          </div>
        </div>
        {isEdit && initialData && (
          <div className="flex flex-wrap items-center gap-2">
            {canReport && (
              <Button asChild>
                <Link href={`/app/maintenance-reporting/new?plan=${encodeURIComponent(initialData.MTPUID)}`}>
                  <ClipboardCheck className="mr-2 h-4 w-4" />
                  Report this task
                </Link>
              </Button>
            )}
            <Button variant="outline" onClick={() => setHistoryOpen(true)}>
              <History className="mr-2 h-4 w-4" />
              History
            </Button>
          </div>
        )}
      </div>

      {locked && initialData && (
        <div className="flex items-start gap-2 rounded-md border border-emerald-300 bg-emerald-50 p-3 text-sm text-emerald-900">
          <Lock className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            This task was completed by report{' '}
            <Link href={`/app/maintenance-reporting/${initialData.CompletedByReportUID}`} className="font-semibold underline underline-offset-2">
              {initialData.CompletedByReportUID}
            </Link>{' '}
            and can no longer be changed.
          </span>
        </div>
      )}

      {generalError && (
        <div className="rounded-md border border-destructive/20 bg-destructive/10 p-4 text-sm font-medium text-destructive">{generalError}</div>
      )}

      <DraftNotice isDraft={drafts.isDraft} gone={draftGone} missing={draftMissing} />

      <form onSubmit={handleSubmit} className="space-y-6 sm:space-y-8 rounded-lg border bg-card p-4 sm:p-6 shadow-sm min-w-0 max-w-full">
        {isEdit && initialData && (
          <FormSection title="System Information" description="System-managed identifiers (read-only)">
            <div className="space-y-2">
              <Label className="text-muted-foreground">MTPUID</Label>
              <Input value={initialData.MTPUID} disabled className="bg-muted font-mono text-muted-foreground" />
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

        <FormSection title="Task Details" description="What is to be done, on which machine, by whom">
          <div className="space-y-2">
            <Label htmlFor="PlanDate">
              Plan Date <span className="text-destructive">*</span>
            </Label>
            <DatePicker
              id="PlanDate"
              value={planDate}
              onChange={(v) => { setPlanDate(v); clearError('PlanDate'); }}
              placeholder="Select date"
              disabled={disabledFor('PlanDate')}
            />
            {err('PlanDate')}
          </div>

          <div className="space-y-2 sm:col-span-2">
            <Label htmlFor="MUID">
              Select Machine <span className="text-destructive">*</span>
            </Label>
            <MachineCombobox
              id="MUID"
              value={muid}
              selectedLabel={initialData ? machineLabel(initialData) : draftMachine ? machineLabel(draftMachine) : undefined}
              onSelect={(m) => { setMuid(m.MUID); clearError('MUID'); }}
              invalid={!!errors.MUID}
              disabled={disabledFor('MUID')}
            />
            {err('MUID')}
          </div>

          <div className="space-y-2 sm:col-span-3">
            <Label htmlFor="CheckPointDescription">
              Check Point Description <span className="text-destructive">*</span>
            </Label>
            <Textarea
              id="CheckPointDescription"
              value={description}
              onChange={(e) => { setDescription(e.target.value); clearError('CheckPointDescription'); }}
              rows={3}
              maxLength={1000}
              placeholder="What has to be checked or done"
              disabled={disabledFor('CheckPointDescription')}
              aria-invalid={!!errors.CheckPointDescription}
            />
            {err('CheckPointDescription')}
          </div>

          <div className="space-y-2">
            <Label htmlFor="MaxTimeMinutes">
              Max Time <span className="text-destructive">*</span>
              <span className="ml-1 text-xs font-normal text-muted-foreground">(in minutes)</span>
            </Label>
            <NumberInput
              id="MaxTimeMinutes"
              value={maxTime}
              maxDecimals={0}
              onValueChange={(v) => { setMaxTime(v); clearError('MaxTimeMinutes'); }}
              placeholder="e.g. 45"
              disabled={disabledFor('MaxTimeMinutes')}
              aria-invalid={!!errors.MaxTimeMinutes}
            />
            {err('MaxTimeMinutes')}
          </div>

          <div className="space-y-2 sm:col-span-2">
            <Label htmlFor="AssignedToEmployeeUID">
              Assigned To <span className="text-destructive">*</span>
            </Label>
            <EmployeeSelect
              id="AssignedToEmployeeUID"
              value={assignee}
              onChange={(v) => { setAssignee(v); clearError('AssignedToEmployeeUID'); }}
              savedName={initialData?.AssignedToName}
              placeholder="Select who the task is assigned to"
              invalid={!!errors.AssignedToEmployeeUID}
              disabled={disabledFor('AssignedToEmployeeUID')}
            />
            {err('AssignedToEmployeeUID')}
          </div>

          <div className="space-y-2">
            <Label htmlFor="TaskStatus">Task Status</Label>
            <Select value={status} onValueChange={(v) => setStatus(v)} disabled={disabledFor('TaskStatus')}>
              <SelectTrigger id="TaskStatus" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {TASK_STATUSES.map((s) => (
                  <SelectItem key={s} value={s}>
                    {s}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {!locked && <p className="text-xs text-muted-foreground">Saving a Maintenance Task Report marks the task Completed by itself.</p>}
            {err('TaskStatus')}
          </div>
        </FormSection>

        {isEdit && initialData && (
          <div className="border-t pt-6">
            <PulledDetails
              title="Machine details"
              description="Pulled from the Machine Master when this task was saved (read-only)"
              fields={[
                { label: 'MUID', value: initialData.MUID },
                { label: 'Machine Name', value: initialData.MachineName },
                { label: 'Machine Identification No', value: initialData.MachineIdNo },
                { label: 'Make', value: initialData.Make },
                { label: 'Department', value: initialData.Department },
              ]}
            />
          </div>
        )}

        {!locked && (
          <div className="flex flex-col-reverse gap-2.5 border-t pt-4 sm:flex-row sm:justify-end sm:gap-3">
            <Button type="button" variant="outline" className="w-full sm:w-auto" onClick={() => router.push('/app/maintenance-planning')}>
              Cancel
            </Button>
            {!isEdit && !user?.ReadOnly && (
              <SaveDraftButton saving={drafts.saving} disabled={loading} onClick={() => drafts.save(draftTitle(description.slice(0, 80), planDate && formatDateIST(planDate)), { planDate, muid, description, maxTime, assignee, status })} />
            )}
            <Button type="submit" className="w-full sm:w-auto" disabled={loading || drafts.saving || !!user?.ReadOnly}>
              {loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
              {isEdit ? 'Save Changes' : 'Plan Task'}
            </Button>
          </div>
        )}
      </form>

      {isEdit && initialData && (
        <HistoryModal
          open={historyOpen}
          onClose={() => setHistoryOpen(false)}
          tableName="MaintTaskPlans"
          recordId={initialData.MTPUID}
          title={`History — Task Plan ${initialData.MTPUID}`}
        />
      )}
    </div>
  );
}
