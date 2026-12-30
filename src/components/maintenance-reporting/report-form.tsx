'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { ArrowLeft, History, Loader2, Save } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DatePicker } from '@/components/ui/date-picker';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NumberInput } from '@/components/ui/number-input';
import { Textarea } from '@/components/ui/textarea';
import { EmployeeSelect } from '@/components/shared/employee-select';
import { FormSection } from '@/components/shared/form-section';
import { HistoryModal } from '@/components/shared/history-modal';
import { PulledDetails } from '@/components/shared/pulled-details';
import { RemoteCombobox } from '@/components/shared/remote-combobox';
import { SubmitSummary } from '@/components/shared/submit-summary';
import { SparesGrid, type SpareDraft } from './spares-grid';
import { useSession } from '@/hooks/use-session';
import { useFieldPermissions } from '@/hooks/use-field-permissions';
import { machineLabel, reportTimingErrors } from '@/lib/maintenance';
import { reportEffects } from '@/lib/maintenance-effects';
import { apiErrorsToFields, issuesToErrors } from '@/lib/form-errors';
import { formatDateIST, formatDateTimeIST } from '@/lib/datetime';
import { todayIST } from '@/lib/plans';
import { createReportSchema, updateReportSchema } from '@/validators/maintenance-report';
import type { MaintTaskPlan, MaintTaskReport } from '@/types/db';
import { DraftNotice, SaveDraftButton } from '@/components/shared/draft-controls';
import { useDraft } from '@/hooks/use-draft';
import { draftTitle, type LoadedDraft } from '@/lib/drafts';

export interface ReportDetail extends MaintTaskReport {
  OwnerName?: string;
  Spares: { SrNo: number; ItemUID: string; ItemName: string; CategoryName: string | null; GroupName: string | null; UOMName: string | null; Qty: number }[];
}

export interface ReportDraft {
  reportDate: string;
  timeTaken: number | null;
  completedBy: string;
  MTPUID: string;
  remark: string;
  spares: SpareDraft[];
}

interface ReportFormProps {
  /** A saved draft being finished */
  draft?: LoadedDraft<ReportDraft> | null;
  draftGone?: boolean;
  /** The draft's task can no longer be reported */
  draftMissing?: string | null;
  initialData?: ReportDetail;
  /** A pending task to start with (the "Report this task" button on a task plan) */
  preselectedPlan?: MaintTaskPlan;
  isEdit?: boolean;
}

/** "MTP01 · 08 Dec 2026 · check point · assigned to" — what the plan task list shows */
function planLabel(p: { MTPUID: string; PlanDate: string; CheckPointDescription: string; AssignedToName: string }) {
  const point = p.CheckPointDescription.length > 48 ? `${p.CheckPointDescription.slice(0, 48)}…` : p.CheckPointDescription;
  return `${p.MTPUID} · ${formatDateIST(p.PlanDate)} · ${point} · ${p.AssignedToName}`;
}

export function ReportForm({ initialData, preselectedPlan, isEdit = false, draft, draftGone, draftMissing }: ReportFormProps) {
  const drafts = useDraft<ReportDraft>('MaintenanceReporting', draft);
  const router = useRouter();
  const { user } = useSession();
  const { isFieldDisabled } = useFieldPermissions();
  const [loading, setLoading] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [generalError, setGeneralError] = useState<string | null>(null);

  const [reportDate, setReportDate] = useState(draft?.data.reportDate ?? initialData?.ReportDate ?? todayIST());
  const [timeTaken, setTimeTaken] = useState<number | null>(draft?.data.timeTaken ?? initialData?.TimeTakenMinutes ?? null);
  const [completedBy, setCompletedBy] = useState(draft?.data.completedBy ?? initialData?.CompletedByEmployeeUID ?? '');
  const [plan, setPlan] = useState<MaintTaskPlan | null>(preselectedPlan ?? null);
  const [remark, setRemark] = useState(draft?.data.remark ?? initialData?.Remark ?? '');
  const [spares, setSpares] = useState<SpareDraft[]>(
    draft?.data.spares ?? initialData?.Spares?.map((s) => ({ ItemUID: s.ItemUID, ItemName: s.ItemName, CategoryName: s.CategoryName, GroupName: s.GroupName, UOMName: s.UOMName, Qty: s.Qty })) ?? []
  );

  const disabledFor = (field: string) => !!user?.ReadOnly || isFieldDisabled('MaintTaskReports', field, isEdit, user?.Role);
  const plannedMax = isEdit ? initialData?.MaxTimeMinutes : plan?.MaxTimeMinutes;
  const plannedDate = isEdit ? initialData?.PlanDate : plan?.PlanDate;
  // shown as soon as the values disagree with the task, not only when the report is saved
  const timing = reportTimingErrors({
    reportDate,
    timeTakenMinutes: timeTaken,
    planDate: plannedDate,
    maxTimeMinutes: plannedMax,
    formatDate: (ymd) => formatDateIST(ymd),
  });
  const dateError = errors.ReportDate || timing.ReportDate;
  const timeError = errors.TimeTakenMinutes || timing.TimeTakenMinutes;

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

    const base = {
      ReportDate: reportDate,
      TimeTakenMinutes: timeTaken ?? '',
      CompletedByEmployeeUID: completedBy,
      Remark: remark,
      Spares: spares.map((s, i) => ({ SrNo: i + 1, ItemUID: s.ItemUID, Qty: s.Qty })),
    };
    const parsed = isEdit
      ? updateReportSchema.safeParse(base)
      : createReportSchema.safeParse({ ...base, MTPUID: plan?.MTPUID ?? '' });

    const fitErrors: Record<string, string> = { ...timing };
    if (!parsed.success || Object.keys(fitErrors).length > 0) {
      const fieldErrors = { ...(parsed.success ? {} : issuesToErrors(parsed.error.issues)), ...fitErrors };
      setErrors(fieldErrors);
      const first = Object.entries(fieldErrors)[0];
      const rowMatch = first?.[0].match(/^Spares\.(\d+)\./);
      setGeneralError(rowMatch ? `Spare ${Number(rowMatch[1]) + 1}: ${first[1]}` : first?.[1] ?? 'Please check the form');
      setLoading(false);
      return;
    }

    try {
      const res = await fetch(isEdit ? `/api/maintenance-reports/${initialData?.MTRUID}` : '/api/maintenance-reports', {
        method: isEdit ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(parsed.data),
      });
      const json = await res.json();
      if (!res.ok) {
        setErrors(apiErrorsToFields(json));
        const msg = json.error || 'Failed to save the report';
        setGeneralError(msg);
        toast.error(msg);
        return;
      }
      toast.success(json.message || (isEdit ? 'Report updated' : 'Report saved'));
      await drafts.discard();
      router.push('/app/maintenance-reporting');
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
          <Button variant="outline" size="icon" onClick={() => router.push('/app/maintenance-reporting')} aria-label="Back to task reports">
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <div>
            <h2 className="text-2xl font-bold tracking-tight">{isEdit ? `Task Report: ${initialData?.MTRUID}` : 'Report a Maintenance Task'}</h2>
            <p className="text-sm text-muted-foreground">
              {isEdit ? 'Update this report' : 'Record the work done on a planned task. Saving marks the task Completed.'}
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
              <Label className="text-muted-foreground">MTRUID</Label>
              <Input value={initialData.MTRUID} disabled className="bg-muted font-mono text-muted-foreground" />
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

        <FormSection title="Report Details" description="When the work was done, how long it took, and who did it">
          <div className="space-y-2">
            <Label htmlFor="ReportDate">
              Date <span className="text-destructive">*</span>
            </Label>
            <DatePicker
              id="ReportDate"
              value={reportDate}
              onChange={(v) => { setReportDate(v); clearError('ReportDate'); }}
              min={plannedDate || undefined}
              max={todayIST()}
              placeholder="Select date"
              disabled={disabledFor('ReportDate')}
            />
            {dateError && <p className="text-xs text-destructive">{dateError}</p>}
          </div>

          <div className="space-y-2">
            <Label htmlFor="TimeTakenMinutes">
              Time Taken <span className="text-destructive">*</span>
              <span className="ml-1 text-xs font-normal text-muted-foreground">(in minutes)</span>
            </Label>
            <NumberInput
              id="TimeTakenMinutes"
              value={timeTaken}
              maxDecimals={0}
              onValueChange={(v) => { setTimeTaken(v); clearError('TimeTakenMinutes'); }}
              placeholder="e.g. 30"
              disabled={disabledFor('TimeTakenMinutes')}
              aria-invalid={!!timeError}
            />
            {plannedMax ? <p className="text-xs text-muted-foreground">Planned max time: {plannedMax} min</p> : null}
            {timeError && <p className="text-xs text-destructive">{timeError}</p>}
          </div>

          <div className="space-y-2">
            <Label htmlFor="CompletedByEmployeeUID">
              Task Completed By <span className="text-destructive">*</span>
            </Label>
            <EmployeeSelect
              id="CompletedByEmployeeUID"
              value={completedBy}
              onChange={(v) => { setCompletedBy(v); clearError('CompletedByEmployeeUID'); }}
              savedName={initialData?.CompletedByName}
              placeholder="Select who did the work"
              invalid={!!errors.CompletedByEmployeeUID}
              disabled={disabledFor('CompletedByEmployeeUID')}
            />
            {err('CompletedByEmployeeUID')}
          </div>

          <div className="space-y-2 sm:col-span-3">
            <Label htmlFor="MTPUID">
              Select Plan Task <span className="text-destructive">*</span>
            </Label>
            <RemoteCombobox<MaintTaskPlan>
              id="MTPUID"
              value={isEdit ? initialData?.MTPUID ?? '' : plan?.MTPUID ?? ''}
              selectedLabel={isEdit && initialData ? planLabel({ ...initialData }) : plan ? planLabel(plan) : undefined}
              buildUrl={(search) => `/api/maintenance-plans?forReport=true&pageSize=20&sortBy=PlanDate&sortOrder=asc&search=${encodeURIComponent(search)}`}
              toOption={(p) => ({ id: p.MTPUID, label: planLabel(p), sublabel: machineLabel(p) })}
              onSelect={(p) => { setPlan(p); clearError('MTPUID'); }}
              placeholder="Select a planned task that is still pending…"
              searchPlaceholder="Search by task ID, machine, check point, assignee…"
              emptyText="No pending tasks to report."
              disabled={isEdit || disabledFor('MTPUID')}
              invalid={!!errors.MTPUID}
            />
            {isEdit && <p className="text-xs text-muted-foreground">The task a report belongs to cannot be changed.</p>}
            {err('MTPUID')}
          </div>

          <div className="space-y-2 sm:col-span-3">
            <Label htmlFor="Remark">Remark</Label>
            <Textarea id="Remark" value={remark} onChange={(e) => setRemark(e.target.value)} rows={3} maxLength={2000} placeholder="Optional" disabled={disabledFor('Remark')} />
            {err('Remark')}
          </div>
        </FormSection>

        <div className="border-t pt-6">
          <SparesGrid rows={spares} onChange={(rows) => { setSpares(rows); clearErrorsWithPrefix('Spares'); }} errors={errors} disabled={!!user?.ReadOnly} />
        </div>

        {isEdit && initialData && (
          <div className="border-t pt-6">
            <PulledDetails
              title="Task details"
              description="Pulled from the planned task when this report was saved (read-only)"
              fields={[
                { label: 'MTPUID', value: initialData.MTPUID },
                { label: 'Plan Date', value: formatDateIST(initialData.PlanDate) },
                { label: 'MUID', value: initialData.MUID },
                { label: 'Machine Name', value: initialData.MachineName },
                { label: 'Machine Identification No', value: initialData.MachineIdNo },
                { label: 'Department', value: initialData.Department },
                { label: 'Check Point Description', value: initialData.CheckPointDescription },
                { label: 'Max Time (minutes)', value: initialData.MaxTimeMinutes },
                { label: 'Assigned To', value: initialData.AssignedToName },
              ]}
            />
          </div>
        )}

        {!user?.ReadOnly && (
          <SubmitSummary
            isEdit={isEdit}
            effects={reportEffects({
              isEdit,
              taskId: (isEdit ? initialData?.MTPUID : plan?.MTPUID) ?? null,
              planDate: plannedDate ? formatDateIST(plannedDate) : null,
              maxTimeMinutes: plannedMax ?? null,
              spares: spares.map((s) => ({ itemUID: s.ItemUID, name: s.ItemName, unit: s.UOMName, qty: s.Qty })),
            })}
          />
        )}

        <div className="flex flex-col-reverse gap-2.5 border-t pt-4 sm:flex-row sm:justify-end sm:gap-3">
          <Button type="button" variant="outline" className="w-full sm:w-auto" onClick={() => router.push('/app/maintenance-reporting')}>
            Cancel
          </Button>
          {!isEdit && !user?.ReadOnly && (
            <SaveDraftButton saving={drafts.saving} disabled={loading} onClick={() => drafts.save(draftTitle(plan?.MTPUID, plan?.CheckPointDescription.slice(0, 60), remark.slice(0, 60)), { reportDate, timeTaken, completedBy, MTPUID: plan?.MTPUID ?? '', remark, spares })} />
          )}
          <Button type="submit" className="w-full sm:w-auto" disabled={loading || drafts.saving || !!user?.ReadOnly}>
            {loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
            {isEdit ? 'Save Changes' : 'Submit Report'}
          </Button>
        </div>
      </form>

      {isEdit && initialData && (
        <HistoryModal
          open={historyOpen}
          onClose={() => setHistoryOpen(false)}
          tableName="MaintTaskReports"
          childTables="MaintReportSpares"
          recordId={initialData.MTRUID}
          title={`History — Task Report ${initialData.MTRUID}`}
        />
      )}
    </div>
  );
}
