// ============================================================================
// QCLink — shared Zod building blocks for the maintenance modules
// ============================================================================

import { z } from 'zod';
import { todayIST } from '@/lib/plans';

/** Free text that may be left empty: blank becomes null, otherwise trimmed and length-checked. */
export function optionalText(max: number) {
  return z
    .string()
    .nullish()
    .transform((val) => (val == null || val.trim() === '' ? null : val.trim()))
    .refine((val) => val === null || val.length <= max, { message: `Must be at most ${max} characters` });
}

/** Required text: trimmed, at least one character. */
export function requiredText(label: string, max: number) {
  return z.string({ message: `${label} is required` }).trim().min(1, `${label} is required`).max(max, `${label} must be at most ${max} characters`);
}

function isRealDate(ymd: string): boolean {
  const [y, m, d] = ymd.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

const ymd = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Enter a valid date')
  .refine(isRealDate, { message: 'Enter a valid date' });

/** A required calendar date "YYYY-MM-DD". */
export function requiredDate(label: string) {
  return z
    .string({ message: `${label} is required` })
    .min(1, `${label} is required`)
    .pipe(ymd);
}

/** A calendar date that may be left empty (blank becomes null). */
export const optionalDate = z
  .string()
  .nullish()
  .transform((v) => (v == null || v.trim() === '' ? null : v.trim()))
  .pipe(ymd.nullable());

/** Today in India (the app's calendar) — dates "not in the future" are checked against this. */
export function notInFuture<T extends z.ZodType<string | null>>(schema: T, label: string) {
  return schema.refine((v) => v === null || v <= todayIST(), { message: `${label} cannot be in the future` });
}

/** A whole number within a range; accepts a number or a numeric string, rejects anything else. */
export function wholeNumber(label: string, min: number, max: number) {
  return z
    .union([z.number(), z.string()], { message: `${label} is required` })
    .transform((v) => (typeof v === 'string' && v.trim() === '' ? NaN : Number(v)))
    .refine((n) => Number.isInteger(n), { message: `${label} must be a whole number` })
    .refine((n) => n >= min && n <= max, { message: `${label} must be between ${min} and ${max}` });
}

/** A decimal number the database can keep exactly: at most 4 decimals (DECIMAL(18,4)). null when empty. */
export const decimalNullable = z
  .union([z.number(), z.string(), z.null(), z.undefined()])
  .transform((v) => {
    if (v === null || v === undefined || v === '') return null;
    const n = Number(v);
    return Number.isFinite(n) ? n : NaN;
  })
  .refine((n) => n === null || !Number.isNaN(n), { message: 'Enter a valid number' })
  .refine((n) => n === null || Math.abs(Math.round(n * 1e4) / 1e4 - n) < 1e-9, { message: 'Use at most 4 decimal places' })
  .refine((n) => n === null || Math.abs(n) < 1e13, { message: 'Number is too large' });
