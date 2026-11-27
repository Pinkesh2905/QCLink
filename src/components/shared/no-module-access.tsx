import Link from 'next/link';
import { Lock } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { getModule } from '@/lib/modules';

/** Shown instead of a module's page when the signed-in user has not been given that module. */
export function NoModuleAccess({ moduleCode }: { moduleCode: string }) {
  const label = getModule(moduleCode)?.label ?? 'this module';

  return (
    <div className="mx-auto flex max-w-md flex-col items-center px-4 py-16 text-center">
      <div className="mb-4 flex size-12 items-center justify-center rounded-full bg-muted text-muted-foreground">
        <Lock className="size-5" />
      </div>
      <h2 className="text-lg font-semibold tracking-tight">You don&apos;t have access to {label}</h2>
      <p className="mt-2 text-sm text-muted-foreground">
        {label} hasn&apos;t been enabled for your account. If you need it, please ask your Vezapp administrator to
        give you access.
      </p>
      <Button asChild className="mt-6">
        <Link href="/app/dashboard">Back to dashboard</Link>
      </Button>
    </div>
  );
}
