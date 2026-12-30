'use client';

// Saving a half-filled new form, and removing the draft once the form is submitted.

import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import type { LoadedDraft } from '@/lib/drafts';
import type { ModuleCode } from '@/lib/modules';

export function useDraft<T>(moduleCode: ModuleCode, loaded?: LoadedDraft<T> | null) {
  const router = useRouter();
  const idRef = useRef<number | null>(loaded?.id ?? null);
  const [isDraft, setIsDraft] = useState(!!loaded);
  const [saving, setSaving] = useState(false);

  async function save(title: string, data: T) {
    setSaving(true);
    try {
      const send = (url: string, method: string) =>
        fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ module: moduleCode, title, data }) });

      let res = idRef.current ? await send(`/api/drafts/${idRef.current}`, 'PUT') : await send('/api/drafts', 'POST');
      // deleted from the list in another tab: keep what is on screen as a new draft
      if (res.status === 404 && idRef.current) {
        idRef.current = null;
        res = await send('/api/drafts', 'POST');
      }
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.details ? Object.values(json.details as Record<string, string[]>)[0]?.[0] : json.error || 'Could not save the draft');
        return;
      }
      const isNew = idRef.current !== json.id;
      idRef.current = json.id;
      setIsDraft(true);
      toast.success('Draft saved. It is not submitted yet.');
      // the address now opens this draft, so a refresh does not lose it
      if (isNew) router.replace(`${window.location.pathname}?draft=${json.id}`, { scroll: false });
      else router.refresh();
    } catch {
      toast.error('A network error occurred. The draft was not saved.');
    } finally {
      setSaving(false);
    }
  }

  /** After a successful submit */
  async function discard() {
    if (!idRef.current) return;
    try {
      const res = await fetch(`/api/drafts/${idRef.current}`, { method: 'DELETE' });
      if (!res.ok && res.status !== 404) throw new Error();
      idRef.current = null;
    } catch {
      toast.warning('Submitted, but its draft could not be removed. Delete the draft so it is not submitted twice.', { duration: 10000 });
    }
  }

  return { isDraft, saving, save, discard };
}
