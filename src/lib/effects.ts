// ============================================================================
// QCLink — "What happens when you submit": the shape of what a form says it will do
// ============================================================================

export interface Effect {
  text: string;
  /** Worth a second look before saving */
  warn?: boolean;
}

export interface Effects {
  /** What happens with the values on the screen now */
  now: Effect[];
  /** What always applies to this kind of entry */
  rules: string[];
}
