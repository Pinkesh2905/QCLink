'use client';

import { useEffect, useState } from 'react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

interface EmployeeOption {
  EmployeeUID: string;
  EmployeeName: string;
}

interface EmployeeSelectProps {
  /** EmployeeUID of the chosen employee ('' for none) */
  value: string;
  onChange: (employeeUID: string) => void;
  /** The saved employee's name, so an edited record still shows someone who has since been made inactive */
  savedName?: string | null;
  placeholder?: string;
  disabled?: boolean;
  invalid?: boolean;
  id?: string;
}

/** Choose a person from the Employee Master (active employees only). */
export function EmployeeSelect({ value, onChange, savedName, placeholder = 'Select an employee…', disabled, invalid, id }: EmployeeSelectProps) {
  const [employees, setEmployees] = useState<EmployeeOption[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/employees?active=true&pageSize=200&sortBy=EmployeeName&sortOrder=asc')
      .then((res) => (res.ok ? res.json() : { data: [] }))
      .then((json) => {
        if (!cancelled) setEmployees(json.data ?? []);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const savedMissing = !!value && !!savedName && !employees.some((e) => e.EmployeeUID === value);

  return (
    <Select value={value} onValueChange={onChange} disabled={disabled || loading}>
      <SelectTrigger id={id} className="w-full" aria-invalid={invalid}>
        <SelectValue
          placeholder={
            loading ? 'Loading employees…' : employees.length === 0 ? 'No employees yet — add one in Employee Master' : placeholder
          }
        />
      </SelectTrigger>
      <SelectContent>
        {savedMissing && <SelectItem value={value}>{savedName} (inactive)</SelectItem>}
        {employees.map((e) => (
          <SelectItem key={e.EmployeeUID} value={e.EmployeeUID}>
            {e.EmployeeName}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
