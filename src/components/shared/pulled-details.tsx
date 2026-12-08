import { FormSection } from '@/components/shared/form-section';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

export interface PulledField {
  label: string;
  value: string | number | null | undefined;
}

/**
 * The details a record copied from another module (machine name, department, the plan's check point…).
 * They are kept out of the entry form so it stays short, and shown here, read-only, on the saved record.
 */
export function PulledDetails({ title, description, fields }: { title: string; description: string; fields: PulledField[] }) {
  return (
    <FormSection title={title} description={description}>
      {fields.map((f) => (
        <div key={f.label} className="space-y-2">
          <Label className="text-muted-foreground">{f.label}</Label>
          <Input value={f.value === null || f.value === undefined || f.value === '' ? '—' : String(f.value)} disabled className="bg-muted text-muted-foreground" />
        </div>
      ))}
    </FormSection>
  );
}
