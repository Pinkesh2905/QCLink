// ============================================================================
// QCLink — 24-hour "HH:mm" times, for the time picker
// ============================================================================

/** What the box should show as digits are typed: 0730 gives 07:30 */
export function formatTypedTime(raw: string): string {
  // "7:" is how someone types 07:, so keep their colon instead of regrouping the digits
  if (/^\d:\d{0,2}$/.test(raw)) return `0${raw}`;
  const digits = raw.replace(/\D/g, '').slice(0, 4);
  if (raw.endsWith(':') && digits.length === 2) return `${digits}:`;
  // "930" can only mean 9:30, as there is no hour 93
  const hourDigits = digits.length === 3 && Number(digits.slice(0, 2)) > 23 ? 1 : 2;
  return digits.length > 2 ? `${digits.slice(0, hourDigits)}:${digits.slice(hourDigits)}` : digits;
}

/** A half-typed time once the person has moved on: "7" becomes 07:00. A wrong one stays wrong. */
export function completeTime(value: string): string {
  const digits = value.replace(/\D/g, '');
  if (!digits || /^\d{2}:\d{2}$/.test(value)) return value;
  const padded = digits.length <= 2 ? `${digits.padStart(2, '0')}00` : digits.padStart(4, '0');
  return `${padded.slice(0, 2)}:${padded.slice(2, 4)}`;
}

/** The time now in India, as "HH:mm" */
export function nowTimeIST(at: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(at);
}
