import type { Metadata } from 'next';
import { IRForm, type InspectionDraft } from '@/components/inspection-report/ir-form';
import { openDraft } from '@/lib/drafts-server';

export const metadata: Metadata = {
  title: 'Inspection Report | New Report',
  description: 'Create a new incoming quality inspection report against QC specifications',
};

export default async function NewInspectionReportPage({ searchParams }: { searchParams: Promise<{ draft?: string }> }) {
  const { draft, gone } = await openDraft<InspectionDraft>('InspectionReports', (await searchParams).draft);
  return <IRForm isEdit={false} draft={draft} draftGone={gone} />;
}
