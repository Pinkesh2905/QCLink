import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/session';
import type { SessionUser } from '@/types/auth';
import { NoModuleAccess } from './no-module-access';

/** True when this user has not been given the module. Vezapp admins hold every module. */
export function lacksModule(user: SessionUser, moduleCode: string): boolean {
  return user.role !== 'Admin' && !user.modules.includes(moduleCode);
}

/**
 * Wrap a module's layout in this: people without the module see a "no access" screen instead of
 * its pages. (The API refuses them as well — this is what they see, not the protection itself.)
 */
export async function ModuleGate({ module, children }: { module: string; children: React.ReactNode }) {
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  if (lacksModule(user, module)) return <NoModuleAccess moduleCode={module} />;
  return <>{children}</>;
}
