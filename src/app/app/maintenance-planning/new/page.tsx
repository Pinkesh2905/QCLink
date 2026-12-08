import type { Metadata } from 'next';
import { PlanForm } from '@/components/maintenance-planning/plan-form';

export const metadata: Metadata = {
  title: 'Maintenance Planning | Plan a Task',
  description: 'Plan a maintenance task for a machine',
};

export default function NewPlanPage() {
  return <PlanForm isEdit={false} />;
}
