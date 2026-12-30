import type { Metadata } from 'next';
import { EmployeeForm, type EmployeeDraft } from '@/components/employee-master/employee-form';
import { openDraft } from '@/lib/drafts-server';

export const metadata: Metadata = {
  title: 'Employee Master | New Employee',
  description: 'Add an employee who can review inspection reports',
};

export default async function NewEmployeePage({ searchParams }: { searchParams: Promise<{ draft?: string }> }) {
  const { draft, gone } = await openDraft<EmployeeDraft>('EmployeeMaster', (await searchParams).draft);
  return <EmployeeForm isEdit={false} draft={draft} draftGone={gone} />;
}
