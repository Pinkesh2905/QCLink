'use client';

import { AlertCircle, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { NumberInput } from '@/components/ui/number-input';
import { ItemCombobox } from '@/components/shared/item-combobox';
import { MAX_SPARES, duplicateRows } from '@/lib/maintenance';

/** One row of "Spares Used" while it is being filled in. The details under the item are shown once it is chosen. */
export interface SpareDraft {
  ItemUID: string;
  ItemName: string;
  CategoryName: string | null;
  GroupName: string | null;
  UOMName: string | null;
  Qty: number | null;
  /** Stock when the item was picked (null = the item has no stock figure) */
  CurrentStock?: number | null;
}

export const emptySpare = (): SpareDraft => ({ ItemUID: '', ItemName: '', CategoryName: null, GroupName: null, UOMName: null, Qty: null });

interface SparesGridProps {
  rows: SpareDraft[];
  onChange: (rows: SpareDraft[]) => void;
  /** Error messages keyed like "Spares.1.Qty" */
  errors?: Record<string, string>;
  disabled?: boolean;
  /** Shown while there are no rows */
  emptyText?: string;
  /** List the Store Master items A–Z */
  sortByName?: boolean;
}

export function SparesGrid({
  rows,
  onChange,
  errors = {},
  disabled = false,
  emptyText = 'No spares used. Add a row for each spare part or consumable used on this task.',
  sortByName,
}: SparesGridProps) {
  const maxReached = rows.length >= MAX_SPARES;
  const err = (i: number, field: string) => errors[`Spares.${i}.${field}`];
  // an item picked twice: shown on the later row the moment it is picked
  const repeats = duplicateRows(rows.map((r) => r.ItemUID));
  const itemError = (i: number) => err(i, 'ItemUID') || (i in repeats ? `This item is already added in spare #${repeats[i] + 1}. Use one row per item.` : '');
  const update = (i: number, patch: Partial<SpareDraft>) => onChange(rows.map((r, idx) => (idx === i ? { ...r, ...patch } : r)));

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <h3 className="text-base font-semibold">Spares Used</h3>
        <span className="rounded-full bg-muted px-2 py-0.5 font-mono text-xs text-muted-foreground">
          {rows.length} / {MAX_SPARES} rows
        </span>
      </div>

      {errors.Spares && <p className="text-sm text-destructive">{errors.Spares}</p>}

      {rows.length === 0 && (
        <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
          {emptyText}
        </p>
      )}

      <div className="space-y-3">
        {rows.map((row, i) => (
          <div key={i} className="space-y-3 rounded-lg border bg-card/60 p-4 shadow-xs">
            <div className="flex items-center justify-between gap-2 border-b pb-2">
              <div className="flex items-center gap-2">
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">{i + 1}</span>
                <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Spare #{i + 1}</span>
              </div>
              {!disabled && (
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

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1 sm:col-span-2">
                <label className="text-xs font-medium">
                  Item / Spare <span className="text-destructive">*</span>
                </label>
                <ItemCombobox
                  value={row.ItemUID}
                  onSelect={() => {}}
                  onSelectFull={(item) =>
                    update(i, {
                      ItemUID: item.ItemUID,
                      ItemName: item.ItemName,
                      CategoryName: item.CategoryName ?? null,
                      GroupName: item.SubCategoryName ?? null,
                      UOMName: item.UOMName ?? null,
                      CurrentStock: item.CurrentStock == null ? item.CurrentStock : Number(item.CurrentStock),
                    })
                  }
                  disabled={disabled}
                  sortByName={sortByName}
                  placeholder="Select an item from the Store Master…"
                />
                {row.ItemUID && (row.CategoryName || row.GroupName) && (
                  <p className="text-xs text-muted-foreground">{[row.ItemUID, row.CategoryName, row.GroupName].filter(Boolean).join(' • ')}</p>
                )}
                {itemError(i) && <p className="text-xs text-destructive">{itemError(i)}</p>}
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium">
                  Qty{row.UOMName ? <span className="font-normal text-muted-foreground"> ({row.UOMName})</span> : null} <span className="text-destructive">*</span>
                </label>
                <NumberInput
                  value={row.Qty}
                  maxDecimals={4}
                  onValueChange={(v) => update(i, { Qty: v })}
                  placeholder={row.UOMName ? `in ${row.UOMName}` : 'Quantity'}
                  disabled={disabled}
                  aria-invalid={!!err(i, 'Qty')}
                  className="h-9 text-sm"
                />
                {err(i, 'Qty') && <p className="text-xs text-destructive">{err(i, 'Qty')}</p>}
              </div>
            </div>
          </div>
        ))}
      </div>

      {maxReached && (
        <div className="flex items-center gap-2 rounded-md border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
          <AlertCircle className="h-4 w-4 shrink-0 text-amber-600" />
          <span>Maximum of {MAX_SPARES} spares reached.</span>
        </div>
      )}

      {!disabled && (
        <Button
          type="button"
          variant="outline"
          className="w-full border-black bg-black text-white hover:bg-black/85 hover:text-white"
          onClick={() => onChange([...rows, emptySpare()])}
          disabled={maxReached}
        >
          <Plus className="mr-1.5 h-4 w-4" />
          Add Spare
        </Button>
      )}
    </div>
  );
}
