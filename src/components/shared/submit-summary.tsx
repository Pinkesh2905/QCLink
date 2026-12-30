import { Info } from 'lucide-react';
import type { Effects } from '@/lib/effects';

/** Above the Submit button: what saving will do with what is on the screen, and the rules that apply. */
export function SubmitSummary({ effects, isEdit }: { effects: Effects; isEdit: boolean }) {
  return (
    <section aria-label="What saving will do" className="space-y-3 rounded-lg border border-sky-200 bg-sky-50 p-4 text-sm text-sky-950">
      <h3 className="flex items-center gap-2 font-semibold">
        <Info className="h-4 w-4 shrink-0" />
        {isEdit ? 'What happens when you save' : 'What happens when you submit'}
      </h3>
      <ul className="list-disc space-y-1 pl-5">
        {effects.now.map((e, i) => (
          <li key={i} className={e.warn ? 'font-medium text-amber-800' : undefined}>
            {e.text}
          </li>
        ))}
      </ul>
      <div className="border-t border-sky-200 pt-3">
        <p className="mb-1 font-medium">Good to know</p>
        <ul className="list-disc space-y-1 pl-5 text-sky-900/80">
          {effects.rules.map((rule) => (
            <li key={rule}>{rule}</li>
          ))}
        </ul>
      </div>
    </section>
  );
}
