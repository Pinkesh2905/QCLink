'use client';

import { RemoteCombobox } from '@/components/shared/remote-combobox';
import { machineLabel } from '@/lib/maintenance';
import type { MaintMachine } from '@/types/db';

interface MachineComboboxProps {
  /** MUID of the chosen machine ('' for none) */
  value: string;
  /** The saved machine's label, for a record that is being edited */
  selectedLabel?: string;
  onSelect: (machine: MaintMachine) => void;
  disabled?: boolean;
  invalid?: boolean;
  id?: string;
}

/**
 * Pick a machine. The list shows "Machine name — ID number" and leaves out scrapped machines; the other machine details
 * (MUID, make, department) are pulled by the server when the form is saved, so they are not asked for here.
 */
export function MachineCombobox({ value, selectedLabel, onSelect, disabled, invalid, id }: MachineComboboxProps) {
  return (
    <RemoteCombobox<MaintMachine>
      id={id}
      value={value}
      selectedLabel={selectedLabel}
      buildUrl={(search) => `/api/machines?selectable=true&pageSize=20&sortBy=MachineName&sortOrder=asc&search=${encodeURIComponent(search)}`}
      toOption={(m) => ({ id: m.MUID, label: machineLabel(m), sublabel: m.Department })}
      onSelect={onSelect}
      placeholder="Select a machine…"
      searchPlaceholder="Search by machine name or ID no…"
      emptyText="No machines found."
      disabled={disabled}
      invalid={invalid}
    />
  );
}
