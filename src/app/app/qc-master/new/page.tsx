import type { Metadata } from 'next';
import { QCForm, type QCDraft } from '@/components/qc-master/qc-form';
import { openDraft } from '@/lib/drafts-server';

export const metadata: Metadata = {
  title: 'QC Master | New Template',
  description: 'Create a new QC specification template for an item',
};

export default async function NewQCPage({ searchParams }: { searchParams: Promise<{ draft?: string }> }) {
  const { draft, gone } = await openDraft<QCDraft>('QCMaster', (await searchParams).draft);
  return <QCForm isEdit={false} draft={draft} draftGone={gone} />;
}
