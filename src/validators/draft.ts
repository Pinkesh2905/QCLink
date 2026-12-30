// ============================================================================
// QCLink — Saving a draft. The form's contents are NOT checked: being unfinished
// is the point. Only the size and shape are limited.
// ============================================================================

import { z } from 'zod';
import { MAX_DRAFT_CHARS, MAX_DRAFT_TITLE } from '@/lib/drafts';

export const draftContentSchema = z.object({
  title: z.string().trim().min(1, 'A title is required').max(MAX_DRAFT_TITLE),
  data: z
    .record(z.string(), z.unknown())
    .refine((data) => JSON.stringify(data).length <= MAX_DRAFT_CHARS, 'This draft is too large to save'),
});
