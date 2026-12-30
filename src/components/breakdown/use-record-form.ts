'use client';

// Saving a Breakdown form: field errors, the message at the top, and the request itself.

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { apiErrorsToFields, issuesToErrors } from '@/lib/form-errors';

interface Schema {
  safeParse: (value: unknown) => { success: true; data: unknown } | { success: false; error: { issues: { path: PropertyKey[]; message: string }[] } };
}

export function useRecordForm(listHref: string) {
  const router = useRouter();
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [generalError, setGeneralError] = useState<string | null>(null);

  /** Drops the error of a field (or of every field starting with the prefix) once it is edited. */
  const clearError = (prefix: string) =>
    setErrors((prev) => {
      const keys = Object.keys(prev).filter((k) => k === prefix || k.startsWith(`${prefix}.`));
      if (keys.length === 0) return prev;
      const copy = { ...prev };
      for (const k of keys) delete copy[k];
      return copy;
    });

  const describe = (fields: Record<string, string>): string | null => {
    const first = Object.entries(fields)[0];
    if (!first) return null;
    const row = first[0].match(/^(Spares|Actions)\.(\d+)\./);
    return row ? `${row[1] === 'Spares' ? 'Spare' : 'Preventive action'} ${Number(row[2]) + 1}: ${first[1]}` : first[1];
  };

  async function submit(input: {
    schema: Schema;
    values: unknown;
    /** Problems already shown live on the form */
    liveErrors?: Record<string, string | undefined>;
    url: string;
    method: 'POST' | 'PUT';
    /** Runs after the server accepted the entry */
    onSaved?: () => Promise<void>;
  }) {
    setErrors({});
    setGeneralError(null);

    const parsed = input.schema.safeParse(input.values);
    const live = Object.fromEntries(Object.entries(input.liveErrors ?? {}).filter(([, v]) => v)) as Record<string, string>;
    if (!parsed.success || Object.keys(live).length > 0) {
      const fields = { ...(parsed.success ? {} : issuesToErrors(parsed.error.issues)), ...live };
      setErrors(fields);
      setGeneralError(describe(fields) ?? 'Please check the form');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    setSaving(true);
    try {
      // The values go as typed; the server applies the same rules again
      const res = await fetch(input.url, {
        method: input.method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input.values),
      });
      const json = await res.json();
      if (!res.ok) {
        const fields = apiErrorsToFields(json);
        setErrors(fields);
        const message = describe(fields) ?? json.error ?? 'Failed to save';
        setGeneralError(message);
        toast.error(message);
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
      toast.success(json.message);
      for (const warning of json.warnings ?? []) toast.warning(warning, { duration: 10000 });
      await input.onSaved?.();
      router.push(listHref);
      router.refresh();
    } catch {
      const message = 'A network error occurred. Please try again.';
      setGeneralError(message);
      toast.error(message);
    } finally {
      setSaving(false);
    }
  }

  return { saving, errors, generalError, clearError, submit };
}
