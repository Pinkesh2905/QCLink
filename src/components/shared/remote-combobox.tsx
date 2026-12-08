'use client';

import { useEffect, useState } from 'react';
import { Check, ChevronsUpDown, Loader2, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { useDebounce } from '@/hooks/use-debounce';
import { cn } from '@/lib/utils';

export interface ComboOption {
  id: string;
  label: string;
  sublabel?: string;
}

interface RemoteComboboxProps<T> {
  /** The id of the chosen row ('' for none) */
  value: string;
  /** What to show for the chosen row before the user picks anything (an edited record's saved choice) */
  selectedLabel?: string;
  /** The search text -> the API address that lists matching rows (answering { data: T[] }) */
  buildUrl: (search: string) => string;
  toOption: (row: T) => ComboOption;
  onSelect: (row: T) => void;
  placeholder: string;
  searchPlaceholder: string;
  emptyText: string;
  disabled?: boolean;
  invalid?: boolean;
  id?: string;
  className?: string;
}

/** A dropdown with a search box that asks the server for matching rows as you type (same look as the item picker). */
export function RemoteCombobox<T>({
  value,
  selectedLabel,
  buildUrl,
  toOption,
  onSelect,
  placeholder,
  searchPlaceholder,
  emptyText,
  disabled = false,
  invalid = false,
  id,
  className,
}: RemoteComboboxProps<T>) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  // The rows that came back, and which search text they are for: while the search text has moved on, we are loading
  const [result, setResult] = useState<{ key: string; rows: T[] } | null>(null);
  const [pickedLabel, setPickedLabel] = useState<{ id: string; label: string } | null>(null);
  const debounced = useDebounce(search, 300);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    fetch(buildUrl(debounced))
      .then((res) => (res.ok ? res.json() : { data: [] }))
      .then((json) => {
        if (!cancelled) setResult({ key: debounced, rows: json.data ?? [] });
      })
      .catch(() => {
        if (!cancelled) setResult({ key: debounced, rows: [] });
      });
    return () => {
      cancelled = true;
    };
    // buildUrl is a stable description of the query; the search text is what changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, debounced]);

  const rows = result?.rows ?? [];
  const loading = open && result?.key !== debounced;
  const label = pickedLabel && pickedLabel.id === value ? pickedLabel.label : selectedLabel;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          id={id}
          type="button"
          variant="outline"
          role="combobox"
          aria-expanded={open}
          aria-invalid={invalid}
          disabled={disabled}
          className={cn(
            'w-full justify-between font-normal text-left truncate',
            !value && 'text-muted-foreground',
            invalid && 'border-destructive',
            className
          )}
        >
          <span className="truncate">{value && label ? label : placeholder}</span>
          <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[calc(100vw-2rem)] sm:w-[420px] max-w-[420px] p-2" align="start">
        <div className="flex items-center border-b px-2 pb-2 mb-2">
          <Search className="mr-2 h-4 w-4 shrink-0 text-muted-foreground" />
          <Input
            placeholder={searchPlaceholder}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="h-8 border-0 focus-visible:ring-0 focus-visible:ring-offset-0 px-1"
            autoFocus
          />
        </div>
        <div className="max-h-60 overflow-y-auto space-y-1">
          {loading ? (
            <div className="flex items-center justify-center py-6 text-sm text-muted-foreground">
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Searching…
            </div>
          ) : rows.length === 0 ? (
            <div className="py-6 text-center text-sm text-muted-foreground">{emptyText}</div>
          ) : (
            rows.map((row) => {
              const opt = toOption(row);
              return (
                <button
                  key={opt.id}
                  type="button"
                  className={cn(
                    'flex w-full items-center justify-between rounded-md px-2 py-1.5 text-sm text-left transition-colors hover:bg-accent hover:text-accent-foreground cursor-pointer',
                    value === opt.id && 'bg-accent/50 font-medium'
                  )}
                  onClick={() => {
                    setPickedLabel({ id: opt.id, label: opt.label });
                    onSelect(row);
                    setOpen(false);
                  }}
                >
                  <div className="flex flex-col truncate pr-2">
                    <span className="truncate">{opt.label}</span>
                    {opt.sublabel && <span className="truncate text-xs text-muted-foreground">{opt.sublabel}</span>}
                  </div>
                  {value === opt.id && <Check className="h-4 w-4 shrink-0 text-primary" />}
                </button>
              );
            })
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
