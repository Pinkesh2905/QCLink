import type { Metadata } from 'next';
import { RequestForm } from '@/components/breakdown/request-form';

export const metadata: Metadata = {
  title: 'Breakdown Request | New',
  description: 'Raise a breakdown or no-production entry',
};

export default function NewBreakdownRequestPage() {
  return <RequestForm />;
}
