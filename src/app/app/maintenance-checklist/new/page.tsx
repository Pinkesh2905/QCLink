import type { Metadata } from 'next';
import { ChecklistForm } from '@/components/maintenance-checklist/checklist-form';

export const metadata: Metadata = {
  title: 'Maintenance Checklist | New Checklist',
  description: 'Create a maintenance checklist for a machine',
};

export default function NewChecklistPage() {
  return <ChecklistForm isEdit={false} />;
}
