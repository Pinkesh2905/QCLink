'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { CircleCheckBig } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DatePicker } from '@/components/ui/date-picker';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { TimePicker } from '@/components/ui/time-picker';
import { EmployeeSelect } from '@/components/shared/employee-select';
import { FormSection } from '@/components/shared/form-section';
import { MachineCombobox } from '@/components/shared/machine-combobox';
import { SubmitSummary } from '@/components/shared/submit-summary';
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
  SystemInfo,
  useBreakdownConfig,
  withSaved,
} from './common';
import { useRecordForm } from './use-record-form';
import { useSession } from '@/hooks/use-session';
import {
  ENTRY_BREAKDOWN,
  ENTRY_NO_PRODUCTION,
  REASON_OTHER,
  STATUS_SUBMITTED,
  arrivalErrors,
  formatDMY,
  isTime,
  needsEndTime,
  requestDuration,
  underDate,
} from '@/lib/breakdown';
import { requestEffects } from '@/lib/breakdown-effects';
import { machineLabel } from '@/lib/maintenance';
import { todayIST } from '@/lib/plans';
import { breakdownRequestSchema } from '@/validators/breakdown';
import type { BreakdownRequest, MaintMachine } from '@/types/db';
import { DraftNotice, SaveDraftButton } from '@/components/shared/draft-controls';
import { useDraft } from '@/hooks/use-draft';
import { draftTitle, type LoadedDraft } from '@/lib/drafts';

const LIST = '/app/breakdown-request';

export interface RequestDraft {
  entryOf: string;
  muid: string;
  criticality: string[];
  date: string;
  startTime: string;
  shift: string;
  endTime: string;
  reason: string;
  otherReason: string;
  nature: string;
  raisedBy: string;
}

interface RequestFormProps {
  /** A saved draft being finished */
  draft?: LoadedDraft<RequestDraft> | null;
  draftGone?: boolean;
  /** The draft's machine, read again when the draft was opened */
  draftMachine?: MaintMachine | null;
  draftMissing?: string | null;
  initialData?: BreakdownRequest & { OwnerName?: string };
  /** The completion that closed this request, if any */
  completionUID?: string | null;
  /** Whether this person may go on to complete the breakdown */
  canComplete?: boolean;
}

export function RequestForm({ initialData, completionUID, canComplete, draft, draftGone, draftMachine, draftMissing }: RequestFormProps) {
  const drafts = useDraft<RequestDraft>('BreakdownRequest', draft);
  const router = useRouter();
  const { user } = useSession();
  const { config, failed } = useBreakdownConfig();
  const { saving, errors, generalError, clearError, submit } = useRecordForm(LIST);
  const isEdit = !!initialData;

  const [entryOf, setEntryOf] = useState(draft?.data.entryOf ?? initialData?.EntryOfKey ?? '');
  const [machine, setMachine] = useState<MaintMachine | null>(draftMachine ?? null);
  const [criticality, setCriticality] = useState<string[]>(draft?.data.criticality ?? initialData?.CriticalityKeys?.split(',') ?? []);
  const [date, setDate] = useState(draft?.data.date ?? initialData?.BDDate ?? todayIST());
  const [startTime, setStartTime] = useState(draft?.data.startTime ?? initialData?.StartTime ?? '');
  const [shift, setShift] = useState(draft?.data.shift ?? initialData?.ShiftKey ?? '');
  const [endTime, setEndTime] = useState(draft?.data.endTime ?? initialData?.EndTime ?? '');
  const [arrivalDate, setArrivalDate] = useState(initialData?.ArrivalDate ?? '');
  const [arrivalTime, setArrivalTime] = useState(initialData?.ArrivalTime ?? '');
  const [reason, setReason] = useState(draft?.data.reason ?? initialData?.ReasonKey ?? '');
  const [otherReason, setOtherReason] = useState(draft?.data.otherReason ?? initialData?.OtherReason ?? '');
  const [nature, setNature] = useState(draft?.data.nature ?? initialData?.Nature ?? '');
  const [raisedBy, setRaisedBy] = useState(draft?.data.raisedBy ?? initialData?.RaisedByEmployeeUID ?? '');

  if (!config) return <ConfigLoading failed={failed} />;

  const locked = isEdit && initialData.Status !== STATUS_SUBMITTED;
  const disabled = locked || !!user?.ReadOnly;
  const isBreakdown = entryOf === ENTRY_BREAKDOWN;
  const showEnd = needsEndTime(entryOf);
  const isNoProduction = entryOf === ENTRY_NO_PRODUCTION;
  const showArrival = isEdit && !locked;

  const muid = machine?.MUID ?? initialData?.MUID ?? '';
  const department = machine?.Department ?? initialData?.Department ?? '';

  // the saved under-date stays until the date or start time is changed
  const shownUnderDate =
    initialData && initialData.BDDate === date && initialData.StartTime === startTime
      ? initialData.UnderDate
      : date && isTime(startTime)
      ? underDate(date, startTime, config.cutoffs.request)
      : null;
  const duration = requestDuration(entryOf, startTime, endTime);
  const arrival = showArrival ? arrivalErrors({ date, startTime, arrivalDate, arrivalTime }) : {};

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    submit({
      schema: breakdownRequestSchema,
      // what is not on the screen for this entry type is not sent
      values: {
        EntryOf: entryOf,
        MUID: muid,
        Criticality: isBreakdown ? criticality : [],
        BDDate: date,
        StartTime: startTime,
        Shift: shift,
        EndTime: showEnd ? endTime : '',
        ArrivalDate: showArrival ? arrivalDate : initialData?.ArrivalDate ?? '',
        ArrivalTime: showArrival ? arrivalTime : initialData?.ArrivalTime ?? '',
        Reason: isNoProduction ? reason : '',
        OtherReason: isNoProduction && reason === REASON_OTHER ? otherReason : '',
        Nature: nature,
        RaisedByEmployeeUID: raisedBy,
      },
      liveErrors: arrival,
      url: isEdit ? `/api/breakdown-requests/${initialData.BDRUID}` : '/api/breakdown-requests',
      method: isEdit ? 'PUT' : 'POST',
      onSaved: drafts.discard,
    });
  };

  return (
    <div className="space-y-6">
      <FormHeader
        title={isEdit ? `Breakdown Request: ${initialData.BDRUID}` : 'New Breakdown Request'}
        subtitle={isEdit ? 'View or update this entry' : 'Raise a breakdown, a self-resolved stoppage or a no-production entry'}
        formRef="F/ MNT /01/A"
        backHref={LIST}
        backLabel="Back to breakdown requests"
        status={isEdit && <BreakdownStatusBadge status={initialData.Status} />}
        history={isEdit ? { tableName: 'BreakdownRequests', recordId: initialData.BDRUID, title: `History — ${initialData.BDRUID}` } : undefined}
      />

      {isEdit && (
        <div className="flex flex-wrap items-center justify-end gap-2">
          {canComplete && !locked && !user?.ReadOnly && initialData.EntryOfKey === ENTRY_BREAKDOWN && (
            <Button onClick={() => router.push(`/app/breakdown-completion/new?request=${initialData.BDRUID}`)}>
              <CircleCheckBig className="mr-2 h-4 w-4" />
              Complete this breakdown
            </Button>
          )}
          {user?.Role === 'Admin' && (
            <DeleteRecordButton
              url={`/api/breakdown-requests/${initialData.BDRUID}`}
              what={initialData.BDRUID}
              effect="The request is removed."
              doneHref={LIST}
            />
          )}
        </div>
      )}

      {locked && (
        <p className="rounded-md border border-emerald-300 bg-emerald-50 p-3 text-sm text-emerald-800">
          This breakdown has been completed{completionUID ? ` (${completionUID})` : ''}, so the request can no longer be changed.
        </p>
      )}

      <ErrorBanner message={generalError} />

      <DraftNotice isDraft={drafts.isDraft} gone={draftGone} missing={draftMissing} />

      <form onSubmit={handleSubmit} noValidate className="space-y-6 sm:space-y-8 rounded-lg border bg-card p-4 sm:p-6 shadow-sm min-w-0 max-w-full">
        {isEdit && <SystemInfo idLabel="BDRUID" id={initialData.BDRUID} record={initialData} />}

        <FormSection title="Entry" description="What happened, and on which machine">
          <Field label="Entry Of" htmlFor="EntryOf" required error={errors.EntryOf}>
            <OptionSelect
              id="EntryOf"
              value={entryOf}
              options={withSaved(config.lists.entryOf, initialData && { key: initialData.EntryOfKey, label: initialData.EntryOfLabel })}
              onChange={(v) => { setEntryOf(v); clearError('EntryOf'); }}
              disabled={disabled}
              invalid={!!errors.EntryOf}
            />
          </Field>
          <Field label="Select Machine" htmlFor="MUID" required error={errors.MUID}>
            <MachineCombobox
              id="MUID"
              value={muid}
              selectedLabel={machine ? machineLabel(machine) : initialData ? machineLabel(initialData) : undefined}
              onSelect={(m) => { setMachine(m); clearError('MUID'); }}
              disabled={disabled}
              invalid={!!errors.MUID}
            />
          </Field>
          <ReadOnlyField label="Department" value={department} />

          {isBreakdown && (
            <Field label="Criticality" required error={errors.Criticality} className="sm:col-span-2 lg:col-span-3">
              <Chips
                label="Criticality"
                multiple
                options={config.lists.criticality}
                selected={criticality}
                onChange={(v) => { setCriticality(v); clearError('Criticality'); }}
                disabled={disabled}
              />
            </Field>
          )}
        </FormSection>

        <FormSection title="Date and time" description="24-hour clock, for example 07:30 or 22:15">
          <Field label="Date" htmlFor="BDDate" required error={errors.BDDate}>
            <DatePicker id="BDDate" value={date} onChange={(v) => { setDate(v); clearError('BDDate'); }} max={todayIST()} placeholder="Select date" disabled={disabled} />
          </Field>
          <Field label="Start Time" htmlFor="StartTime" required error={errors.StartTime}>
            <TimePicker id="StartTime" value={startTime} onChange={(v) => { setStartTime(v); clearError('StartTime'); }} disabled={disabled} invalid={!!errors.StartTime} />
          </Field>
          <Field label="Shift" htmlFor="Shift" required error={errors.Shift}>
            <OptionSelect
              id="Shift"
              value={shift}
              options={withSaved(config.lists.shift, initialData && { key: initialData.ShiftKey, label: initialData.ShiftLabel })}
              onChange={(v) => { setShift(v); clearError('Shift'); }}
              disabled={disabled}
              invalid={!!errors.Shift}
            />
          </Field>
          {showEnd && (
            <Field label="End Time" htmlFor="EndTime" required error={errors.EndTime}>
              <TimePicker id="EndTime" value={endTime} onChange={(v) => { setEndTime(v); clearError('EndTime'); }} disabled={disabled} invalid={!!errors.EndTime} />
            </Field>
          )}
          {showArrival && (
            <>
              <Field label="Maintenance Person Arrival Date" htmlFor="ArrivalDate" error={errors.ArrivalDate || arrival.ArrivalDate}>
                <DatePicker
                  id="ArrivalDate"
                  value={arrivalDate}
                  onChange={(v) => { setArrivalDate(v); clearError('ArrivalDate'); clearError('ArrivalTime'); }}
                  min={date || undefined}
                  max={todayIST()}
                  clearable
                  placeholder="Select date"
                  disabled={disabled}
                />
              </Field>
              <Field label="Maintenance Person Arrival Time" htmlFor="ArrivalTime" error={errors.ArrivalTime || arrival.ArrivalTime}>
                <TimePicker
                  id="ArrivalTime"
                  value={arrivalTime}
                  onChange={(v) => { setArrivalTime(v); clearError('ArrivalTime'); }}
                  disabled={disabled}
                  invalid={!!(errors.ArrivalTime || arrival.ArrivalTime)}
                />
              </Field>
            </>
          )}
        </FormSection>

        <FormSection title="Details" description="Describe the problem and who is raising it">
          {isNoProduction && (
            <Field label="Reasons for No Production" htmlFor="Reason" required error={errors.Reason}>
              <OptionSelect
                id="Reason"
                value={reason}
                options={withSaved(config.lists.reason, initialData && { key: initialData.ReasonKey, label: initialData.ReasonLabel })}
                onChange={(v) => { setReason(v); clearError('Reason'); }}
                disabled={disabled}
                invalid={!!errors.Reason}
              />
            </Field>
          )}
          {isNoProduction && reason === REASON_OTHER && (
            <Field label="Other Reason" htmlFor="OtherReason" error={errors.OtherReason} className="lg:col-span-2">
              <Input id="OtherReason" value={otherReason} maxLength={500} onChange={(e) => setOtherReason(e.target.value)} disabled={disabled} />
            </Field>
          )}
          <Field label="Nature of Breakdown / Problem / No Production Remark" htmlFor="Nature" required error={errors.Nature} className="sm:col-span-2 lg:col-span-3">
            <Textarea
              id="Nature"
              value={nature}
              rows={3}
              maxLength={2000}
              onChange={(e) => { setNature(e.target.value); clearError('Nature'); }}
              disabled={disabled}
              aria-invalid={!!errors.Nature}
            />
          </Field>
          <Field label="Raised By" htmlFor="RaisedByEmployeeUID" required error={errors.RaisedByEmployeeUID}>
            <EmployeeSelect
              id="RaisedByEmployeeUID"
              value={raisedBy}
              savedName={initialData?.RaisedByName}
              onChange={(v) => { setRaisedBy(v); clearError('RaisedByEmployeeUID'); }}
              invalid={!!errors.RaisedByEmployeeUID}
              disabled={disabled}
            />
          </Field>
          <ReadOnlyField label="Consider BD Under Date" value={formatDMY(shownUnderDate)} hint={`Before ${config.cutoffs.request} counts as the previous day`} />
          <ReadOnlyField
            label="Duration for Self Resolved & No Production (minutes)"
            value={duration}
            hint={isBreakdown ? 'A breakdown’s duration is measured when it is completed' : undefined}
          />
        </FormSection>

        {!disabled && (
          <SubmitSummary
            isEdit={isEdit}
            effects={requestEffects({
              isEdit,
              entryKey: entryOf,
              date,
              startTime,
              endTime,
              underDate: shownUnderDate,
              cutoff: config.cutoffs.request,
              duration,
            })}
          />
        )}

        <FormActions
          cancelHref={LIST}
          submitLabel={isEdit ? 'Save Changes' : 'Submit Request'}
          saving={saving || drafts.saving}
          disabled={disabled}
          extra={
            !isEdit && !disabled && (
              <SaveDraftButton
                saving={drafts.saving}
                disabled={saving}
                onClick={() =>
                  drafts.save(draftTitle(machine?.MachineName, nature.slice(0, 60)), {
                    entryOf, muid, criticality, date, startTime, shift, endTime, reason, otherReason, nature, raisedBy,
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
