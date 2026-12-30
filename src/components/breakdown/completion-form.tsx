'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { SearchCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DatePicker } from '@/components/ui/date-picker';
import { Textarea } from '@/components/ui/textarea';
import { TimePicker } from '@/components/ui/time-picker';
import { EmployeeSelect } from '@/components/shared/employee-select';
import { FormSection } from '@/components/shared/form-section';
import { RemoteCombobox } from '@/components/shared/remote-combobox';
import { SubmitSummary } from '@/components/shared/submit-summary';
import { SparesGrid, type SpareDraft } from '@/components/maintenance-reporting/spares-grid';
import {
  BreakdownStatusBadge,
  Chips,
  ConfigLoading,
  DeleteRecordButton,
  ErrorBanner,
  Field,
  FormActions,
  FormHeader,
  OptionSelect,
  ReadOnlyField,
  ReadOnlyText,
  SystemInfo,
  useBreakdownConfig,
  withSaved,
} from './common';
import { useRecordForm } from './use-record-form';
import { useSession } from '@/hooks/use-session';
import { STATUS_SUBMITTED, completionErrors, formatDMY, isTime, minutesBetween, statusLabel, underDate } from '@/lib/breakdown';
import { completionEffects } from '@/lib/breakdown-effects';
import { duplicateRows } from '@/lib/maintenance';
import { todayIST } from '@/lib/plans';
import { createCompletionSchema, updateCompletionSchema } from '@/validators/breakdown';
import type { BreakdownCompletion, BreakdownRequest, BreakdownSpare } from '@/types/db';
import { DraftNotice, SaveDraftButton } from '@/components/shared/draft-controls';
import { useDraft } from '@/hooks/use-draft';
import { draftTitle, type LoadedDraft } from '@/lib/drafts';

const LIST = '/app/breakdown-completion';

export type CompletionDetail = BreakdownCompletion & { OwnerName?: string; spares: BreakdownSpare[] };

export interface CompletionDraft {
  BDRUID: string;
  category: string;
  completionDate: string;
  workStart: string;
  completionTime: string;
  doneBy: string;
  completionRemark: string;
  remark: string;
  condition: string;
  spares: SpareDraft[];
}

interface CompletionFormProps {
  /** A saved draft being finished */
  draft?: LoadedDraft<CompletionDraft> | null;
  draftGone?: boolean;
  draftMissing?: string | null;
  initialData?: CompletionDetail;
  /** A breakdown to start with (the "Complete this breakdown" button on a request) */
  preselectedRequest?: BreakdownRequest;
  /** The analysis that locks this completion, if any */
  analysisUID?: string | null;
  canAnalyse?: boolean;
}

/** "BDREQ01 · Moulding machine · 30-12-2026" — what the request list shows */
function requestLabel(r: { BDRUID: string; MachineName: string; BDDate: string }) {
  return `${r.BDRUID} · ${r.MachineName} · ${formatDMY(r.BDDate)}`;
}

export function CompletionForm({ initialData, preselectedRequest, analysisUID, canAnalyse, draft, draftGone, draftMissing }: CompletionFormProps) {
  const drafts = useDraft<CompletionDraft>('BreakdownCompletion', draft);
  const router = useRouter();
  const { user } = useSession();
  const { config, failed } = useBreakdownConfig();
  const { saving, errors, generalError, clearError, submit } = useRecordForm(LIST);
  const isEdit = !!initialData;

  const [request, setRequest] = useState<BreakdownRequest | null>(preselectedRequest ?? null);
  const [category, setCategory] = useState(draft?.data.category ?? initialData?.CategoryKey ?? '');
  const [completionDate, setCompletionDate] = useState(draft?.data.completionDate ?? initialData?.CompletionDate ?? todayIST());
  const [workStart, setWorkStart] = useState(draft?.data.workStart ?? initialData?.WorkStartTime ?? '');
  const [completionTime, setCompletionTime] = useState(draft?.data.completionTime ?? initialData?.CompletionTime ?? '');
  const [doneBy, setDoneBy] = useState(draft?.data.doneBy ?? initialData?.DoneByEmployeeUID ?? '');
  const [completionRemark, setCompletionRemark] = useState(draft?.data.completionRemark ?? initialData?.CompletionRemark ?? '');
  const [remark, setRemark] = useState(draft?.data.remark ?? initialData?.Remark ?? '');
  const [condition, setCondition] = useState(draft?.data.condition ?? initialData?.MachineConditionKey ?? '');
  const [spares, setSpares] = useState<SpareDraft[]>(
    draft?.data.spares ?? initialData?.spares.map((s) => ({ ItemUID: s.ItemUID, ItemName: s.ItemName, CategoryName: null, GroupName: null, UOMName: s.UOMName, Qty: s.Qty })) ?? []
  );

  if (!config) return <ConfigLoading failed={failed} />;

  const locked = isEdit && initialData.Status !== STATUS_SUBMITTED;
  const disabled = locked || !!user?.ReadOnly;

  // the breakdown being closed: copied onto a saved completion, otherwise the chosen request
  const breakdown = initialData
    ? {
        id: initialData.BDRUID,
        date: initialData.RequestDate,
        startTime: initialData.RequestStartTime,
        shift: initialData.ShiftLabel,
        department: initialData.Department,
        criticality: initialData.CriticalityLabels,
        machineName: initialData.MachineName,
        machineIdNo: initialData.MachineIdNo,
        description: initialData.BreakdownDescription,
        arrivalDate: initialData.ArrivalDate,
        arrivalTime: initialData.ArrivalTime,
      }
    : request
    ? {
        id: request.BDRUID,
        date: request.BDDate,
        startTime: request.StartTime,
        shift: request.ShiftLabel,
        department: request.Department,
        criticality: request.CriticalityLabels,
        machineName: request.MachineName,
        machineIdNo: request.MachineIdNo,
        description: request.Nature,
        arrivalDate: request.ArrivalDate,
        arrivalTime: request.ArrivalTime,
      }
    : null;

  // shown as soon as the values disagree with the breakdown, not only on save
  const fit = completionErrors({
    requestDate: breakdown?.date,
    requestStartTime: breakdown?.startTime,
    arrivalDate: breakdown?.arrivalDate,
    arrivalTime: breakdown?.arrivalTime,
    completionDate,
    workStartTime: workStart,
    completionTime,
  });
  const duration =
    breakdown && completionDate && isTime(completionTime) ? minutesBetween(breakdown.date, breakdown.startTime, completionDate, completionTime) : null;
  const shownUnderDate =
    initialData && initialData.CompletionDate === completionDate && initialData.CompletionTime === completionTime
      ? initialData.UnderDate
      : completionDate && isTime(completionTime)
      ? underDate(completionDate, completionTime, config.cutoffs.completion)
      : null;

  // a spare chosen twice is shown by the table itself; this stops the save too
  const repeats = duplicateRows(spares.map((s) => s.ItemUID));
  const repeatErrors = Object.fromEntries(
    Object.entries(repeats).map(([row, first]) => [`Spares.${row}.ItemUID`, `This item is already added in spare #${first + 1}. Use one row per item.`])
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const values = {
      Category: category,
      CompletionDate: completionDate,
      WorkStartTime: workStart,
      CompletionTime: completionTime,
      DoneByEmployeeUID: doneBy,
      CompletionRemark: completionRemark,
      Remark: remark,
      MachineCondition: condition,
      Spares: spares.map((s) => ({ ItemUID: s.ItemUID, Qty: s.Qty })),
    };
    submit({
      schema: isEdit ? updateCompletionSchema : createCompletionSchema,
      values: isEdit ? values : { BDRUID: request?.BDRUID ?? '', ...values },
      liveErrors: { ...fit, ...repeatErrors },
      url: isEdit ? `/api/breakdown-completions/${initialData.BDCUID}` : '/api/breakdown-completions',
      method: isEdit ? 'PUT' : 'POST',
      onSaved: drafts.discard,
    });
  };

  return (
    <div className="space-y-6">
      <FormHeader
        title={isEdit ? `Breakdown Completion: ${initialData.BDCUID}` : 'Complete a Breakdown'}
        subtitle={isEdit ? 'View or update this completion' : 'Record how the breakdown was fixed. Saving marks the request Completed.'}
        formRef="F/ MNT /01/B"
        backHref={LIST}
        backLabel="Back to breakdown completions"
        status={isEdit && <BreakdownStatusBadge status={initialData.Status} label={statusLabel(initialData.Status, config.lists)} />}
        history={
          isEdit
            ? { tableName: 'BreakdownCompletions', recordId: initialData.BDCUID, title: `History — ${initialData.BDCUID}` }
            : undefined
        }
      />

      {isEdit && (
        <div className="flex flex-wrap items-center justify-end gap-2">
          {canAnalyse && !locked && !user?.ReadOnly && (
            <Button onClick={() => router.push(`/app/breakdown-analysis/new?completion=${initialData.BDCUID}`)}>
              <SearchCheck className="mr-2 h-4 w-4" />
              Analyse this breakdown
            </Button>
          )}
          {user?.Role === 'Admin' && (
            <DeleteRecordButton
              url={`/api/breakdown-completions/${initialData.BDCUID}`}
              what={initialData.BDCUID}
              effect={`The completion is removed, its spares go back into stock and ${initialData.BDRUID} returns to Submitted.`}
              doneHref={LIST}
            />
          )}
        </div>
      )}

      {locked && (
        <p className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-800">
          This completion has an analysis{analysisUID ? ` (${analysisUID})` : ''}, so it can no longer be changed.
        </p>
      )}

      <ErrorBanner message={generalError} />

      <DraftNotice isDraft={drafts.isDraft} gone={draftGone} missing={draftMissing} />

      <form onSubmit={handleSubmit} noValidate className="space-y-6 sm:space-y-8 rounded-lg border bg-card p-4 sm:p-6 shadow-sm min-w-0 max-w-full">
        {isEdit && <SystemInfo idLabel="BDCUID" id={initialData.BDCUID} record={initialData} />}

        <FormSection title="Breakdown Details" description="Which breakdown was fixed, when, and by whom">
          <Field label="Select Breakdown Request" htmlFor="BDRUID" required error={errors.BDRUID} className="sm:col-span-2 lg:col-span-3">
            <RemoteCombobox<BreakdownRequest>
              id="BDRUID"
              value={breakdown?.id ?? ''}
              selectedLabel={
                breakdown ? requestLabel({ BDRUID: breakdown.id, MachineName: breakdown.machineName, BDDate: breakdown.date }) : undefined
              }
              buildUrl={(search) => `/api/breakdown-requests?forCompletion=true&pageSize=20&sortBy=BDDate&sortOrder=desc&search=${encodeURIComponent(search)}`}
              toOption={(r) => ({ id: r.BDRUID, label: requestLabel(r), sublabel: r.Nature })}
              onSelect={(r) => { setRequest(r); clearError('BDRUID'); }}
              placeholder="Select a breakdown that is waiting for completion…"
              searchPlaceholder="Search by BDRUID, machine, department…"
              emptyText="No open breakdowns."
              disabled={isEdit || disabled}
              invalid={!!errors.BDRUID}
            />
            {isEdit && <p className="text-xs text-muted-foreground">The request a completion belongs to cannot be changed.</p>}
          </Field>

          {breakdown && (
            <div className="sm:col-span-2 lg:col-span-3 overflow-hidden rounded-lg border">
              <table className="w-full text-sm">
                <tbody>
                  {(
                    [
                      ['Breakdown Start Date', formatDMY(breakdown.date)],
                      ['Breakdown Start Time', breakdown.startTime],
                      ['Shift', breakdown.shift],
                      ['Department', breakdown.department],
                      ['Criticality', breakdown.criticality],
                      ['Machine Name', breakdown.machineName],
                      ['Machine Identification No', breakdown.machineIdNo],
                      ['Breakdown Description', breakdown.description],
                    ] as const
                  ).map(([label, value]) => (
                    <tr key={label} className="border-b last:border-b-0">
                      <th scope="row" className="w-2/5 sm:w-1/4 bg-muted px-3 py-2 text-left align-top font-medium text-muted-foreground">
                        {label}
                      </th>
                      <td className="whitespace-pre-wrap break-words px-3 py-2">{value || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <Field label="Category" htmlFor="Category" required error={errors.Category}>
            <OptionSelect
              id="Category"
              value={category}
              options={withSaved(config.lists.category, initialData && { key: initialData.CategoryKey, label: initialData.CategoryLabel })}
              onChange={(v) => { setCategory(v); clearError('Category'); }}
              disabled={disabled}
              invalid={!!errors.Category}
            />
          </Field>
          <Field label="BD Completion Date" htmlFor="CompletionDate" required error={errors.CompletionDate || fit.CompletionDate}>
            <DatePicker
              id="CompletionDate"
              value={completionDate}
              onChange={(v) => { setCompletionDate(v); clearError('CompletionDate'); clearError('CompletionTime'); clearError('WorkStartTime'); }}
              min={breakdown?.date}
              max={todayIST()}
              placeholder="Select date"
              disabled={disabled}
            />
          </Field>
          <Field label="Work Start Time" htmlFor="WorkStartTime" required error={errors.WorkStartTime || fit.WorkStartTime}>
            <TimePicker
              id="WorkStartTime"
              value={workStart}
              onChange={(v) => { setWorkStart(v); clearError('WorkStartTime'); }}
              disabled={disabled}
              invalid={!!(errors.WorkStartTime || fit.WorkStartTime)}
            />
          </Field>
          <Field label="BD Completion Time" htmlFor="CompletionTime" required error={errors.CompletionTime || fit.CompletionTime}>
            <TimePicker
              id="CompletionTime"
              value={completionTime}
              onChange={(v) => { setCompletionTime(v); clearError('CompletionTime'); clearError('WorkStartTime'); }}
              disabled={disabled}
              invalid={!!(errors.CompletionTime || fit.CompletionTime)}
            />
          </Field>
          <Field label="Maintenance Done By" htmlFor="DoneByEmployeeUID" required error={errors.DoneByEmployeeUID}>
            <EmployeeSelect
              id="DoneByEmployeeUID"
              value={doneBy}
              savedName={initialData?.DoneByName}
              onChange={(v) => { setDoneBy(v); clearError('DoneByEmployeeUID'); }}
              invalid={!!errors.DoneByEmployeeUID}
              disabled={disabled}
            />
          </Field>
          <ReadOnlyField label="Department" value={breakdown?.department} />

          <ReadOnlyText label="Breakdown Description" value={breakdown?.description} className="sm:col-span-2 lg:col-span-3" />

          <Field label="Breakdown Completion Remark" htmlFor="CompletionRemark" required error={errors.CompletionRemark} className="sm:col-span-2 lg:col-span-3">
            <Textarea
              id="CompletionRemark"
              value={completionRemark}
              rows={3}
              maxLength={2000}
              onChange={(e) => { setCompletionRemark(e.target.value); clearError('CompletionRemark'); }}
              disabled={disabled}
              aria-invalid={!!errors.CompletionRemark}
            />
          </Field>
          <Field label="Remark" htmlFor="Remark" error={errors.Remark} className="sm:col-span-2 lg:col-span-3">
            <Textarea id="Remark" value={remark} rows={2} maxLength={2000} placeholder="Optional" onChange={(e) => setRemark(e.target.value)} disabled={disabled} />
          </Field>
          <Field label="Machine Condition" required error={errors.MachineCondition} className="sm:col-span-2 lg:col-span-3">
            <Chips
              label="Machine Condition"
              options={withSaved(config.lists.machineCondition, initialData && { key: initialData.MachineConditionKey, label: initialData.MachineConditionLabel })}
              selected={condition ? [condition] : []}
              onChange={([v]) => { setCondition(v); clearError('MachineCondition'); }}
              disabled={disabled}
            />
          </Field>
          <ReadOnlyField label="CBDCompleteUDate" value={formatDMY(shownUnderDate)} hint={`Before ${config.cutoffs.completion} counts as the previous day`} />
          <Field label="BD Duration (minutes)" error={errors.DurationMinutes}>
            <div className="flex h-9 items-center rounded-md border bg-muted px-3 text-sm tabular-nums text-muted-foreground">
              {duration !== null && duration >= 0 ? duration : '—'}
            </div>
          </Field>
        </FormSection>

        <div className="border-t pt-6">
          <SparesGrid
            rows={spares}
            onChange={(rows) => { setSpares(rows); clearError('Spares'); }}
            errors={errors}
            disabled={disabled}
            sortByName
            emptyText="No spares used. Add a row for each spare; the quantity is taken out of Store Master stock."
          />
        </div>

        {!disabled && (
          <SubmitSummary
            isEdit={isEdit}
            effects={completionEffects({
              isEdit,
              requestId: breakdown?.id ?? null,
              requestDate: breakdown?.date,
              requestStartTime: breakdown?.startTime,
              arrivalDate: breakdown?.arrivalDate,
              arrivalTime: breakdown?.arrivalTime,
              completionDate,
              completionTime,
              duration,
              underDate: shownUnderDate,
              cutoff: config.cutoffs.completion,
              notRepairable: condition === 'NOT_REPAIRABLE',
              savedSpares:
                initialData?.spares.map((s) => ({ itemUID: s.ItemUID, name: s.ItemName, unit: s.UOMName, qty: s.Qty, deducted: !!s.StockDeducted })) ?? [],
              spares: spares.map((s) => ({ itemUID: s.ItemUID, name: s.ItemName, unit: s.UOMName, qty: s.Qty, stock: s.CurrentStock })),
            })}
          />
        )}

        <FormActions
          cancelHref={LIST}
          submitLabel={isEdit ? 'Save Changes' : 'Submit Completion'}
          saving={saving || drafts.saving}
          disabled={disabled}
          extra={
            !isEdit && !disabled && (
              <SaveDraftButton
                saving={drafts.saving}
                disabled={saving}
                onClick={() =>
                  drafts.save(draftTitle(request?.BDRUID, request?.MachineName, completionRemark.slice(0, 60)), {
                    BDRUID: request?.BDRUID ?? '', category, completionDate, workStart, completionTime, doneBy, completionRemark, remark, condition, spares,
                  })
                }
              />
            )
          }
        />
      </form>
    </div>
  );
}
