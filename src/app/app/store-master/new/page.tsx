import type { Metadata } from 'next';
import { ItemForm, type ItemDraft } from '@/components/store-master/item-form';
import { openDraft } from '@/lib/drafts-server';

export const metadata: Metadata = {
  title: 'Store Master | New Item',
  description: 'Add a new inventory item to Store Master',
};

export default async function NewItemPage({ searchParams }: { searchParams: Promise<{ draft?: string }> }) {
  const { draft, gone } = await openDraft<ItemDraft>('StoreMaster', (await searchParams).draft);
  return <ItemForm isEdit={false} draft={draft} draftGone={gone} />;
}
