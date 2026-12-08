'use client';

import { AlertCircle, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { NumberInput } from '@/components/ui/number-input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  CHECKPOINT_PARAMETERS,
  DEFINED_VALUE_MODES,
  MAX_CHECK_POINTS,
  definedMaxApplies,
  duplicateRows,
  definedMinApplies,
} from '@/lib/maintenance';

/** One row of "Check Point Details" while it is being filled in. */
export interface CheckPointDraft {
  CheckPoint: string;
  Parameter: string;
  /** '' = none chosen */
  DefinedValue: string;
  DefinedMin: number | null;
  DefinedMax: number | null;
}

export const emptyCheckPoint = (): CheckPointDraft => ({
  CheckPoint: '',
  Parameter: '',
  DefinedValue: '',
  DefinedMin: null,
  DefinedMax: null,
});

const NONE = '__none__';

interface CheckPointGridProps {
  rows: CheckPointDraft[];
  onChange: (rows: CheckPointDraft[]) => void;
  /** Error messages keyed like "CheckPoints.2.DefinedMin" */
  errors?: Record<string, string>;
  disabled?: boolean;
}

export function CheckPointGrid({ rows, onChange, errors = {}, disabled = false }: CheckPointGridProps) {
  const maxReached = rows.length >= MAX_CHECK_POINTS;
  const err = (i: number, field: string) => errors[`CheckPoints.${i}.${field}`];
  // a check point written twice: shown on the later row as it is typed
  const repeats = duplicateRows(rows.map((r) => r.CheckPoint));
  const pointError = (i: number) => err(i, 'CheckPoint') || (i in repeats ? `Same as check point #${repeats[i] + 1}. Each check point should appear once.` : '');

  const update = (i: number, patch: Partial<CheckPointDraft>) => onChange(rows.map((r, idx) => (idx === i ? { ...r, ...patch } : r)));

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <h3 className="text-base font-semibold">Check Point Details</h3>
        <span className="rounded-full bg-muted px-2 py-0.5 font-mono text-xs text-muted-foreground">
          {rows.length} / {MAX_CHECK_POINTS} rows
        </span>
      </div>

      {errors.CheckPoints && <p className="text-sm text-destructive">{errors.CheckPoints}</p>}

      <div className="space-y-3">
        {rows.map((row, i) => {
          const showMin = definedMinApplies(row.DefinedValue);
          const showMax = definedMaxApplies(row.DefinedValue);
          // shown the moment it happens, not only when the form is saved
          const maxBelowMin =
            row.DefinedValue === 'Min-Max' && row.DefinedMin !== null && row.DefinedMax !== null && row.DefinedMax < row.DefinedMin;
          const minError = err(i, 'DefinedMin');
          const maxError = err(i, 'DefinedMax') || (maxBelowMin ? 'Max cannot be less than Min' : '');
          return (
            <div key={i} className="relative space-y-3 rounded-lg border bg-card/60 p-4 shadow-xs">
              <div className="flex items-center justify-between gap-2 border-b pb-2">
                <div className="flex items-center gap-2">
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">{i + 1}</span>
                  <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Check point #{i + 1}</span>
                </div>
                {!disabled && rows.length > 1 && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-7 text-destructive hover:bg-destructive/10 hover:text-destructive"
                    onClick={() => onChange(rows.filter((_, idx) => idx !== i))}
                  >
                    <Trash2 className="mr-1 h-3.5 w-3.5" />
                    Remove
                  </Button>
                )}
              </div>

              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div className="space-y-1 sm:col-span-2">
                  <label className="text-xs font-medium">
                    Check Point <span className="text-destructive">*</span>
                  </label>
                  <Input
                    value={row.CheckPoint}
                    onChange={(e) => update(i, { CheckPoint: e.target.value })}
                    placeholder="e.g. Oil level, Belt tension"
                    maxLength={500}
                    disabled={disabled}
                    aria-invalid={!!pointError(i)}
                    className="h-9 text-sm"
                  />
                  {pointError(i) && <p className="text-xs text-destructive">{pointError(i)}</p>}
                </div>

                <div className="space-y-1 sm:col-span-2">
                  <label className="text-xs font-medium">
                    Parameter <span className="text-destructive">*</span>
                  </label>
                  <Select value={row.Parameter} onValueChange={(v) => update(i, { Parameter: v })} disabled={disabled}>
                    <SelectTrigger className="h-9 w-full text-sm" aria-invalid={!!err(i, 'Parameter')}>
                      <SelectValue placeholder="Select parameter" />
                    </SelectTrigger>
                    <SelectContent>
                      {CHECKPOINT_PARAMETERS.map((p) => (
                        <SelectItem key={p} value={p}>
                          {p}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {err(i, 'Parameter') && <p className="text-xs text-destructive">{err(i, 'Parameter')}</p>}
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-medium">Defined Value</label>
                  <Select
                    value={row.DefinedValue || NONE}
                    onValueChange={(v) => {
                      const mode = v === NONE ? '' : v;
                      // a Min or Max that no longer applies is cleared, so it cannot ride along unseen
                      update(i, {
                        DefinedValue: mode,
                        DefinedMin: definedMinApplies(mode) ? row.DefinedMin : null,
                        DefinedMax: definedMaxApplies(mode) ? row.DefinedMax : null,
                      });
                    }}
                    disabled={disabled}
                  >
                    <SelectTrigger className="h-9 w-full text-sm">
                      <SelectValue placeholder="None" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={NONE}>None</SelectItem>
                      {DEFINED_VALUE_MODES.map((m) => (
                        <SelectItem key={m} value={m}>
                          {m}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {showMin && (
                  <div className="space-y-1">
                    <label className="text-xs font-medium">
                      Defined Min <span className="text-destructive">*</span>
                    </label>
                    <NumberInput
                      value={row.DefinedMin}
                      maxDecimals={4}
                      onValueChange={(v) => update(i, { DefinedMin: v })}
                      placeholder="Min"
                      disabled={disabled}
                      aria-invalid={!!minError || maxBelowMin}
                      className="h-9 text-sm"
                    />
                    {minError && <p className="text-xs text-destructive">{minError}</p>}
                  </div>
                )}

                {showMax && (
                  <div className="space-y-1">
                    <label className="text-xs font-medium">
                      Defined Max <span className="text-destructive">*</span>
                    </label>
                    <NumberInput
                      value={row.DefinedMax}
                      maxDecimals={4}
                      onValueChange={(v) => update(i, { DefinedMax: v })}
                      placeholder="Max"
                      disabled={disabled}
                      aria-invalid={!!maxError}
                      className="h-9 text-sm"
                    />
                    {maxError && <p className="text-xs text-destructive">{maxError}</p>}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {maxReached && (
        <div className="flex items-center gap-2 rounded-md border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
          <AlertCircle className="h-4 w-4 shrink-0 text-amber-600" />
          <span>Maximum of {MAX_CHECK_POINTS} check points reached.</span>
        </div>
      )}

      {!disabled && (
        <Button
          type="button"
          variant="outline"
          className="w-full border-black bg-black text-white hover:bg-black/85 hover:text-white"
          onClick={() => onChange([...rows, emptyCheckPoint()])}
          disabled={maxReached}
        >
          <Plus className="mr-1.5 h-4 w-4" />
          Add Check Point
        </Button>
      )}
    </div>
  );
}
