// ============================================================================
// QCLink — Drafts: what is shared by the browser and the server
// ============================================================================

export const MAX_DRAFTS_PER_MODULE = 25;
export const MAX_DRAFT_CHARS = 200_000;
export const MAX_DRAFT_TITLE = 200;

export interface DraftSummary {
  id: number;
  title: string;
  updatedAt: string;
}

/** A draft opened again: what was typed, exactly as the form saved it */
export interface LoadedDraft<T> {
  id: number;
  updatedAt: string;
  data: Partial<T>;
}

/** What the draft is called in the list, from whichever of these has been filled in */
export function draftTitle(...parts: (string | null | undefined)[]): string {
  const text = parts
    .map((p) => (p ?? '').replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .join(' · ');
  if (!text) return 'Untitled draft';
  return text.length > MAX_DRAFT_TITLE ? `${text.slice(0, MAX_DRAFT_TITLE - 1)}…` : text;
}

/** "?draft=12" from a page address; anything that is not a draft number is no draft */
export function parseDraftId(value: string | string[] | undefined): number | null {
  if (typeof value !== 'string' || !/^[1-9]\d{0,9}$/.test(value)) return null;
  return Number(value);
}
