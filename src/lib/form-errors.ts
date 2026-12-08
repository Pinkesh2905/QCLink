// ============================================================================
// QCLink — turning validation / API errors into one message per field
// ============================================================================

/** Zod issues -> { "Field.0.Sub": "message" } (the first message of each field wins). */
export function issuesToErrors(issues: { path: PropertyKey[]; message: string }[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of issues) {
    const key = issue.path.map(String).join('.') || '_form';
    if (!out[key]) out[key] = issue.message;
  }
  return out;
}

/** An API error body -> the same shape, from its `details` (validation) or its single `field`. */
export function apiErrorsToFields(json: {
  error?: string;
  field?: string;
  details?: Record<string, string[] | string>;
}): Record<string, string> {
  const out: Record<string, string> = {};
  if (json.details) {
    for (const [key, value] of Object.entries(json.details)) {
      out[key] = Array.isArray(value) ? String(value[0]) : String(value);
    }
  }
  if (json.field && json.error) out[json.field] = json.error;
  return out;
}
