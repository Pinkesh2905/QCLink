'use client';

// The "Save Draft" button of a new form, and the note above a form that is still a draft.

import { FileClock, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';

export function SaveDraftButton({ saving, disabled, onClick }: { saving: boolean; disabled?: boolean; onClick: () => void }) {
  return (
    <Button type="button" variant="outline" className="w-full sm:w-auto" onClick={onClick} disabled={saving || disabled}>
      {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <FileClock className="mr-2 h-4 w-4" />}
      Save Draft
    </Button>
  );
}

export function DraftNotice({ isDraft, gone, missing }: { isDraft: boolean; gone?: boolean; missing?: string | null }) {
  if (gone && !isDraft) {
    return (
      <p className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
        That draft is no longer there. It was already submitted or deleted, so check the list before entering it again.
      </p>
    );
  }
  if (!isDraft) return null;
  return (
    <div className="rounded-md border border-sky-200 bg-sky-50 p-3 text-sm text-sky-900">
      <p>This is a draft. Nothing is recorded until you submit it, and only you can see it.</p>
      {missing && <p className="mt-1 font-medium">{missing}</p>}
    </div>
  );
}
