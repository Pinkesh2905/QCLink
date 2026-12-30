'use client';

// "My drafts" above a module's list: this person's half-filled entries, to finish or throw away.

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import { FileClock, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useSession } from '@/hooks/use-session';
import { formatDateTimeIST } from '@/lib/datetime';
import type { DraftSummary } from '@/lib/drafts';
import type { ModuleCode } from '@/lib/modules';

export function DraftList({ module: moduleCode, newHref }: { module: ModuleCode; newHref: string }) {
  const { user } = useSession();
  const [drafts, setDrafts] = useState<DraftSummary[]>([]);
  const [deleting, setDeleting] = useState<DraftSummary | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/drafts?module=${moduleCode}`, { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : { data: [] }))
      .then((json) => {
        if (!cancelled) setDrafts(json.data ?? []);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [moduleCode]);

  const remove = async (draft: DraftSummary) => {
    setBusy(true);
    try {
      const res = await fetch(`/api/drafts/${draft.id}`, { method: 'DELETE' });
      if (!res.ok && res.status !== 404) {
        const json = await res.json().catch(() => null);
        toast.error(json?.error || 'Could not delete the draft');
        return;
      }
      setDrafts((all) => all.filter((d) => d.id !== draft.id));
      setDeleting(null);
    } catch {
      toast.error('A network error occurred. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  if (drafts.length === 0) return null;

  return (
    <section aria-label="My drafts" className="rounded-lg border border-sky-200 bg-sky-50/60 p-3 sm:p-4">
      <h3 className="flex items-center gap-2 text-sm font-semibold text-sky-950">
        <FileClock className="h-4 w-4" />
        My drafts ({drafts.length})
      </h3>
      <p className="text-xs text-muted-foreground">Not submitted yet. Only you can see these.</p>
      <ul className="mt-2 max-h-64 divide-y overflow-y-auto rounded-md border bg-card">
        {drafts.map((draft) => (
          <li key={draft.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{draft.title}</p>
              <p className="text-xs text-muted-foreground">Saved {formatDateTimeIST(draft.updatedAt)}</p>
            </div>
            {!user?.ReadOnly && (
              <div className="flex shrink-0 items-center gap-1">
                <Button asChild size="sm" variant="outline">
                  <Link href={`${newHref}?draft=${draft.id}`} prefetch={false}>
                    Continue
                  </Link>
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                  onClick={() => setDeleting(draft)}
                  aria-label={`Delete draft ${draft.title}`}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            )}
          </li>
        ))}
      </ul>

      <Dialog open={!!deleting} onOpenChange={(open) => !open && !busy && setDeleting(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete this draft?</DialogTitle>
            <DialogDescription className="break-words">“{deleting?.title}” will be removed. This cannot be undone.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setDeleting(null)} disabled={busy}>
              Cancel
            </Button>
            <Button type="button" variant="destructive" onClick={() => deleting && remove(deleting)} disabled={busy}>
              Delete draft
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
