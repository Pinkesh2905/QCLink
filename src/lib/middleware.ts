// ============================================================================
// QCLink — API Route Middleware
// withAuth / withAdmin higher-order functions for route protection.
// ============================================================================

import { NextRequest, NextResponse } from 'next/server';
import { validateSession } from './session';
import { READ_ONLY_MESSAGE } from './tenant';
import { errorResponse } from './errors';
import { hasModuleAccess, moduleForApiPath } from './modules';
import type { SessionUser } from '@/types/auth';


/**
 * validateSession() for route wrappers. A database outage becomes the clean 503 response here, because
 * the session check runs before a handler's own try/catch and would otherwise escape as a bare 500.
 */
async function lookupSession(): Promise<{ user: SessionUser | null } | { failure: NextResponse }> {
  try {
    return { user: await validateSession() };
  } catch (error) {
    return { failure: errorResponse(error) };
  }
}

/**
 * Module access for API calls: a path that belongs to a module (see MODULES in modules.ts) may only
 * be used by someone who has that module. Reading data a module depends on (the item picker in an
 * inspection report) is allowed for the modules that need it, but never exporting or writing it.
 * Vezapp platform admins are never blocked. Paths that belong to no module (lookups, auth,
 * dashboard…) are not affected here.
 */
function moduleDenied(req: NextRequest, user: SessionUser): NextResponse | null {
  if (user.role === 'Admin') return null;
  const pathname = req.nextUrl.pathname;
  const owner = moduleForApiPath(pathname);
  if (!owner) return null;

  const isRead = req.method === 'GET' || req.method === 'HEAD';
  const dependencyRead = isRead && !/\/export(\/|$)/.test(pathname);
  if (hasModuleAccess(user.modules, owner.code, dependencyRead ? 'read' : 'full')) return null;

  return NextResponse.json(
    {
      error: `You do not have access to ${owner.label}. Please contact your Vezapp administrator.`,
      code: 'MODULE_ACCESS_DENIED',
      module: owner.code,
    },
    { status: 403 }
  );
}

type RouteContext<T> = {
  params: Promise<T>;
  user: SessionUser;
};

type RouteHandler<T = any> = (
  req: NextRequest,
  ctx: RouteContext<T>
) => Promise<NextResponse>;

/**
 * Wrap an API route handler to require a valid session.
 * Injects `ctx.user` with the validated session user.
 */
export function withAuth<T = any>(handler: RouteHandler<T>) {
  return async (
    req: NextRequest,
    ctx: { params: Promise<T> }
  ): Promise<NextResponse> => {
    const lookup = await lookupSession();
    if ('failure' in lookup) return lookup.failure;
    const user = lookup.user;

    if (!user) {
      return NextResponse.json(
        { error: 'Authentication required' },
        { status: 401 }
      );
    }

    const denied = moduleDenied(req, user);
    if (denied) return denied;

    return handler(req, { ...ctx, user });
  };
}

/**
 * Wrap a create/update/upload route: requires a valid session, a company, and
 * a current (non-lapsed) QCLink plan. This is the real enforcement of the
 * read-only state — the UI hiding buttons is only a convenience.
 */
export function withWriteAuth<T = any>(handler: RouteHandler<T>) {
  return async (
    req: NextRequest,
    ctx: { params: Promise<T> }
  ): Promise<NextResponse> => {
    const lookup = await lookupSession();
    if ('failure' in lookup) return lookup.failure;
    const user = lookup.user;

    if (!user) {
      return NextResponse.json(
        { error: 'Authentication required' },
        { status: 401 }
      );
    }

    if (!user.companyId) {
      return NextResponse.json(
        { error: 'No company is assigned to your account.' },
        { status: 403 }
      );
    }

    const denied = moduleDenied(req, user);
    if (denied) return denied;

    if (user.readOnly) {
      return NextResponse.json({ error: READ_ONLY_MESSAGE }, { status: 402 });
    }

    return handler(req, { ...ctx, user });
  };
}

/**
 * Wrap an API route handler to require Admin role.
 * Also validates the session (inherits withAuth behavior).
 */
export function withAdmin<T = any>(handler: RouteHandler<T>) {
  return async (
    req: NextRequest,
    ctx: { params: Promise<T> }
  ): Promise<NextResponse> => {
    const lookup = await lookupSession();
    if ('failure' in lookup) return lookup.failure;
    const user = lookup.user;

    if (!user) {
      return NextResponse.json(
        { error: 'Authentication required' },
        { status: 401 }
      );
    }

    if (user.role !== 'Admin') {
      return NextResponse.json(
        { error: 'Admin access required' },
        { status: 403 }
      );
    }

    return handler(req, { ...ctx, user });
  };
}
