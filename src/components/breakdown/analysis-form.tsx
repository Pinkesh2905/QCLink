'use client';

import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DatePicker } from '@/components/ui/date-picker';
import { Textarea } from '@/components/ui/textarea';
import { EmployeeSelect } from '@/components/shared/employee-select';
import { FormSection } from '@/components/shared/form-section';
import { RemoteCombobox } from '@/components/shared/remote-combobox';
import { SubmitSummary } from '@/components/shared/submit-summary';
import {
  BreakdownStatusBadge,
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
import { MAX_PREVENTIVE_ACTIONS, ROOT_CAUSE_OTHER, formatDMY, labelOf, statusLabel } from '@/lib/breakdown';
import { analysisEffects } from '@/lib/breakdown-effects';
import { todayIST } from '@/lib/plans';
import { createAnalysisSchema, updateAnalysisSchema } from '@/validators/breakdown';
import type { BreakdownAnalysis, BreakdownCompletion, BreakdownPreventiveAction } from '@/types/db';
import { DraftNotice, SaveDraftButton } from '@/components/shared/draft-controls';
import { useDraft } from '@/hooks/use-draft';
import { draftTitle, type LoadedDraft } from '@/lib/drafts';

const LIST = '/app/breakdown-analysis';

export type AnalysisDetail = BreakdownAnalysis & { OwnerName?: string; actions: BreakdownPreventiveAction[] };

export interface AnalysisDraft {
  BDCUID: string;
  status: string;
  analysisRemark: string;
  finalAction: string;
  phenomenon: string;
  symptom: string;
  whys: string[];
  rootCauseType: string;
  rootCause: string;
  actions: ActionDraft[];
}

interface AnalysisFormProps {
  /** A saved draft being finished */
  draft?: LoadedDraft<AnalysisDraft> | null;
  draftGone?: boolean;
  draftMissing?: string | null;
  initialData?: AnalysisDetail;
  /** A completion to start with (the "Analyse this breakdown" button) */
  preselectedCompletion?: BreakdownCompletion;
}

interface ActionDraft {
  ActionPlan: string;
  TargetDate: string;
  ActualDate: string;
  ResponsibleEmployeeUID: string;
  ResponsibleName: string;
  CompletionDetails: string;
}

const emptyAction = (): ActionDraft => ({ ActionPlan: '', TargetDate: '', ActualDate: '', ResponsibleEmployeeUID: '', ResponsibleName: '', CompletionDetails: '' });

/** "30-12-2026 · Motor tripped on overload" — what the breakdown list shows */
function completionLabel(completionDate: string, description: string, id: string) {
  const text = description.length > 60 ? `${description.slice(0, 60)}…` : description;
  return `${formatDMY(completionDate)} · ${text} (${id})`;
}

export function AnalysisForm({ initialData, preselectedCompletion, draft, draftGone, draftMissing }: AnalysisFormProps) {
  const drafts = useDraft<AnalysisDraft>('BreakdownAnalysis', draft);
  const { user } = useSession();
  const { config, failed } = useBreakdownConfig();
  const { saving, errors, generalError, clearError, submit } = useRecordForm(LIST);
  const isEdit = !!initialData;

  const [completion, setCompletion] = useState<BreakdownCompletion | null>(preselectedCompletion ?? null);
  const [status, setStatus] = useState(draft?.data.status ?? initialData?.AnalysisStatusKey ?? '');
  const [analysisRemark, setAnalysisRemark] = useState(draft?.data.analysisRemark ?? initialData?.AnalysisRemark ?? '');
  const [finalAction, setFinalAction] = useState(draft?.data.finalAction ?? initialData?.FinalActionKey ?? '');
  const [phenomenon, setPhenomenon] = useState(draft?.data.phenomenon ?? initialData?.Phenomenon ?? '');
  const [symptom, setSymptom] = useState(draft?.data.symptom ?? initialData?.Symptom ?? '');
  const [whys, setWhys] = useState<string[]>(draft?.data.whys ?? [1, 2, 3, 4, 5].map((n) => initialData?.[`Why${n}` as 'Why1'] ?? ''));
  const [rootCauseType, setRootCauseType] = useState(draft?.data.rootCauseType ?? initialData?.RootCauseTypeKey ?? '');
  const [rootCause, setRootCause] = useState(draft?.data.rootCause ?? initialData?.RootCause ?? '');
  const [actions, setActions] = useState<ActionDraft[]>(
    draft?.data.actions ?? initialData?.actions.map((a) => ({
      ActionPlan: a.ActionPlan ?? '',
      TargetDate: a.TargetDate ?? '',
      ActualDate: a.ActualDate ?? '',
      ResponsibleEmployeeUID: a.ResponsibleEmployeeUID ?? '',
      ResponsibleName: a.ResponsibleName ?? '',
      CompletionDetails: a.CompletionDetails ?? '',
    })) ?? []
  );

  if (!config) return <ConfigLoading failed={failed} />;

  const disabled = !!user?.ReadOnly;
  // copied onto a saved analysis, otherwise taken from the chosen completion
  const source = initialData ?? completion;

  const filledActions = actions.filter((a) =>
    [a.ActionPlan, a.TargetDate, a.ActualDate, a.ResponsibleEmployeeUID, a.CompletionDetails].some((v) => v.trim())
  ).length;

  const updateAction = (i: number, patch: Partial<ActionDraft>) => {
    setActions((rows) => rows.map((r, idx) => (idx === i ? { ...r, ...patch } : r)));
    clearError(`Actions.${i}`);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const values = {
      AnalysisStatus: status,
      AnalysisRemark: analysisRemark,
      FinalAction: finalAction,
      Phenomenon: phenomenon,
      Symptom: symptom,
      Why1: whys[0],
      Why2: whys[1],
      Why3: whys[2],
      Why4: whys[3],
      Why5: whys[4],
      RootCauseType: rootCauseType,
      RootCause: rootCauseType === ROOT_CAUSE_OTHER ? rootCause : '',
      Actions: actions.map((a) => ({
        ActionPlan: a.ActionPlan,
        TargetDate: a.TargetDate,
        ActualDate: a.ActualDate,
        ResponsibleEmployeeUID: a.ResponsibleEmployeeUID,
        CompletionDetails: a.CompletionDetails,
      })),
    };
    submit({
      schema: isEdit ? updateAnalysisSchema : createAnalysisSchema,
      values: isEdit ? values : { BDCUID: completion?.BDCUID ?? '', ...values },
      url: isEdit ? `/api/breakdown-analyses/${initialData.BDAUID}` : '/api/breakdown-analyses',
      method: isEdit ? 'PUT' : 'POST',
      onSaved: drafts.discard,
    });
  };

  const textarea = (id: string, label: string, value: string, set: (v: string) => void, required = false) => (
    <Field label={label} htmlFor={id} required={required} error={errors[id]} className="sm:col-span-2 lg:col-span-3">
      <Textarea
        id={id}
        value={value}
        rows={2}
        maxLength={2000}
        onChange={(e) => { set(e.target.value); clearError(id); }}
        disabled={disabled}
        aria-invalid={!!errors[id]}
      />
    </Field>
  );

  return (
    <div className="space-y-6">
      <FormHeader
        title={isEdit ? `Breakdown Analysis: ${initialData.BDAUID}` : 'Analyse a Breakdown'}
        subtitle={isEdit ? 'View or update this analysis' : 'Why-why analysis and preventive actions for a completed breakdown'}
        formRef="F/ MNT /01/C"
        backHref={LIST}
        backLabel="Back to breakdown analyses"
        status={isEdit && <BreakdownStatusBadge status={initialData.AnalysisStatusKey} label={statusLabel(initialData.AnalysisStatusKey, config.lists)} />}
        history={
          isEdit
            ? { tableName: 'BreakdownAnalyses', recordId: initialData.BDAUID, title: `History — ${initialData.BDAUID}` }
            : undefined
        }
      />

      {isEdit && user?.Role === 'Admin' && (
        <div className="flex justify-end">
          <DeleteRecordButton
            url={`/api/breakdown-analyses/${initialData.BDAUID}`}
            what={initialData.BDAUID}
            effect={`The analysis and its preventive actions are removed, and ${initialData.BDCUID} returns to Submitted.`}
            doneHref={LIST}
          />
        </div>
      )}

      <ErrorBanner message={generalError} />

      <DraftNotice isDraft={drafts.isDraft} gone={draftGone} missing={draftMissing} />

      <form onSubmit={handleSubmit} noValidate className="space-y-6 sm:space-y-8 rounded-lg border bg-card p-4 sm:p-6 shadow-sm min-w-0 max-w-full">
        {isEdit && <SystemInfo idLabel="BDAUID" id={initialData.BDAUID} record={initialData} />}

        <FormSection title="Breakdown Details" description="Choose the completed breakdown; its details are filled in for you">
          <Field label="Analysis Status" htmlFor="AnalysisStatus" required error={errors.AnalysisStatus}>
            <OptionSelect
              id="AnalysisStatus"
              value={status}
              options={withSaved(config.lists.analysisStatus, initialData && { key: initialData.AnalysisStatusKey, label: initialData.AnalysisStatusLabel })}
              onChange={(v) => { setStatus(v); clearError('AnalysisStatus'); }}
              disabled={disabled}
              invalid={!!errors.AnalysisStatus}
            />
          </Field>
          <Field label="Select Breakdown" htmlFor="BDCUID" required error={errors.BDCUID} className="lg:col-span-2">
            <RemoteCombobox<BreakdownCompletion>
              id="BDCUID"
              value={source?.BDCUID ?? ''}
              selectedLabel={source ? completionLabel(source.CompletionDate, source.BreakdownDescription, source.BDCUID) : undefined}
              buildUrl={(search) =>
                `/api/breakdown-completions?forAnalysis=true&pageSize=20&sortBy=CompletionDate&sortOrder=desc&search=${encodeURIComponent(search)}`
              }
              toOption={(c) => ({ id: c.BDCUID, label: completionLabel(c.CompletionDate, c.BreakdownDescription, c.BDCUID), sublabel: c.MachineName })}
              onSelect={(c) => { setCompletion(c); clearError('BDCUID'); }}
              placeholder="Select a completed breakdown…"
              searchPlaceholder="Search by ID, machine, description…"
              emptyText="No completions waiting for analysis."
              disabled={isEdit || disabled}
              invalid={!!errors.BDCUID}
            />
          </Field>

          {source && (
            <>
              <ReadOnlyField label="BDReqDate" value={formatDMY(source.RequestDate)} />
              <ReadOnlyField label="BD Start Time" value={source.RequestStartTime} />
              <ReadOnlyField label="BD Duration (minutes)" value={source.DurationMinutes} />
              <ReadOnlyField label="Machine Condition" value={source.MachineConditionLabel} hint="If not repairable, send a request" />
              <ReadOnlyField label="Employee Name" value={source.DoneByName} />
              <ReadOnlyField label="Work Start Time" value={source.WorkStartTime} />
              <ReadOnlyField label="Breakdown Completion ID" value={source.BDCUID} />
              <ReadOnlyField label="Completion Date" value={formatDMY(source.CompletionDate)} />
              <ReadOnlyField label="BD Completion Time" value={source.CompletionTime} />
              <ReadOnlyText label="Breakdown Description" value={source.BreakdownDescription} className="sm:col-span-2 lg:col-span-3" />
              <ReadOnlyText label="Breakdown Completion Remark" value={source.CompletionRemark} className="sm:col-span-2 lg:col-span-3" />
              <ReadOnlyText label="Remark" value={source.Remark} className="sm:col-span-2 lg:col-span-3" />
            </>
          )}

          {textarea('AnalysisRemark', 'Breakdown Analysis Remark', analysisRemark, setAnalysisRemark, true)}
          <Field label="What is Your Final Action" htmlFor="FinalAction" required error={errors.FinalAction} className="lg:col-span-2">
            <OptionSelect
              id="FinalAction"
              value={finalAction}
              options={withSaved(config.lists.finalAction, initialData && { key: initialData.FinalActionKey, label: initialData.FinalActionLabel })}
              onChange={(v) => { setFinalAction(v); clearError('FinalAction'); }}
              disabled={disabled}
              invalid={!!errors.FinalAction}
            />
          </Field>
        </FormSection>

        <div className="border-t pt-6">
          <FormSection title="Why Why Analysis" description="Ask why until you reach the root cause">
            {textarea('Phenomenon', 'Breakdown Physical Phenomenon', phenomenon, setPhenomenon, true)}
            {textarea('Symptom', 'What was the symptom before Breakdown', symptom, setSymptom, true)}
            {whys.map((why, i) => (
              <Field key={i} label={`Why ${i + 1}`} htmlFor={`Why${i + 1}`} className="sm:col-span-2 lg:col-span-3">
                <Textarea
                  id={`Why${i + 1}`}
                  value={why}
                  rows={2}
                  maxLength={2000}
                  onChange={(e) => setWhys((all) => all.map((w, idx) => (idx === i ? e.target.value : w)))}
                  disabled={disabled}
                />
              </Field>
            ))}
            <Field
              label="Root Cause is always one of the following reasons (select whichever is applicable)"
              htmlFor="RootCauseType"
              error={errors.RootCauseType}
              className="sm:col-span-2 lg:col-span-3"
            >
              <OptionSelect
                id="RootCauseType"
                value={rootCauseType}
                options={withSaved(config.lists.rootCause, initialData && { key: initialData.RootCauseTypeKey, label: initialData.RootCauseTypeLabel })}
                onChange={(v) => { setRootCauseType(v); clearError('RootCause'); clearError('RootCauseType'); }}
                disabled={disabled}
              />
            </Field>
            {rootCauseType === ROOT_CAUSE_OTHER && textarea('RootCause', 'Root Cause', rootCause, setRootCause, true)}
          </FormSection>
        </div>

        <div className="space-y-4 border-t pt-6">
          <div className="flex items-center gap-2">
            <h3 className="text-base font-semibold">Preventive Actions</h3>
            <span className="rounded-full bg-muted px-2 py-0.5 font-mono text-xs text-muted-foreground">
              {actions.length} / {MAX_PREVENTIVE_ACTIONS} rows
            </span>
          </div>
          {errors.Actions && <p className="text-sm text-destructive">{errors.Actions}</p>}
          {actions.length === 0 && (
            <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">No preventive actions yet.</p>
          )}

          {actions.map((row, i) => (
            <div key={i} className="space-y-3 rounded-lg border bg-card/60 p-4 shadow-xs">
              <div className="flex items-center justify-between gap-2 border-b pb-2">
                <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Preventive action #{i + 1}</span>
                {!disabled && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-7 text-destructive hover:bg-destructive/10 hover:text-destructive"
                    onClick={() => { setActions((rows) => rows.filter((_, idx) => idx !== i)); clearError('Actions'); }}
                  >
                    <Trash2 className="mr-1 h-3.5 w-3.5" />
                    Remove
                  </Button>
                )}
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <Field label="Preventive Action Plan" htmlFor={`ActionPlan${i}`} error={errors[`Actions.${i}.ActionPlan`]} className="sm:col-span-3">
                  <Textarea id={`ActionPlan${i}`} value={row.ActionPlan} rows={2} maxLength={2000} onChange={(e) => updateAction(i, { ActionPlan: e.target.value })} disabled={disabled} />
                </Field>
                <Field label="Target Date for Preventive Action" htmlFor={`TargetDate${i}`} error={errors[`Actions.${i}.TargetDate`]}>
                  <DatePicker id={`TargetDate${i}`} value={row.TargetDate} onChange={(v) => updateAction(i, { TargetDate: v })} clearable placeholder="Select date" disabled={disabled} />
                </Field>
                <Field label="Actual Date for Preventive Action" htmlFor={`ActualDate${i}`} error={errors[`Actions.${i}.ActualDate`]}>
                  <DatePicker id={`ActualDate${i}`} value={row.ActualDate} onChange={(v) => updateAction(i, { ActualDate: v })} max={todayIST()} clearable placeholder="Select date" disabled={disabled} />
                </Field>
                <Field label="Responsible Person" htmlFor={`Responsible${i}`} error={errors[`Actions.${i}.ResponsibleEmployeeUID`]}>
                  <EmployeeSelect
                    id={`Responsible${i}`}
                    value={row.ResponsibleEmployeeUID}
                    savedName={row.ResponsibleName}
                    onChange={(v) => updateAction(i, { ResponsibleEmployeeUID: v, ResponsibleName: '' })}
                    disabled={disabled}
                  />
                </Field>
                <Field label="Preventive Action Completion Details" htmlFor={`Details${i}`} error={errors[`Actions.${i}.CompletionDetails`]} className="sm:col-span-3">
                  <Textarea id={`Details${i}`} value={row.CompletionDetails} rows={2} maxLength={2000} onChange={(e) => updateAction(i, { CompletionDetails: e.target.value })} disabled={disabled} />
                </Field>
              </div>
            </div>
          ))}

          {!disabled && (
            <Button
              type="button"
              variant="outline"
              className="w-full border-black bg-black text-white hover:bg-black/85 hover:text-white"
              onClick={() => setActions((rows) => [...rows, emptyAction()])}
              disabled={actions.length >= MAX_PREVENTIVE_ACTIONS}
            >
              <Plus className="mr-1.5 h-4 w-4" />
              Add Preventive Action
            </Button>
          )}
        </div>

        {!disabled && (
          <SubmitSummary
            isEdit={isEdit}
            effects={analysisEffects({
              isEdit,
              completionId: source?.BDCUID ?? null,
              statusLabel: status ? statusLabel(status, config.lists) : null,
              filledActions,
              emptyActions: actions.length - filledActions,
              otherLabel: labelOf(config.lists.rootCause, ROOT_CAUSE_OTHER) ?? 'Other',
            })}
          />
        )}

        <FormActions
          cancelHref={LIST}
          submitLabel={isEdit ? 'Save Changes' : 'Submit Analysis'}
          saving={saving || drafts.saving}
          disabled={disabled}
          extra={
            !isEdit && !disabled && (
              <SaveDraftButton
                saving={drafts.saving}
                disabled={saving}
                onClick={() =>
                  drafts.save(draftTitle(completion?.BDCUID, completion?.MachineName, analysisRemark.slice(0, 60)), {
                    BDCUID: completion?.BDCUID ?? '', status, analysisRemark, finalAction, phenomenon, symptom, whys, rootCauseType, rootCause, actions,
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
