'use client';

import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Loader2, Save, TriangleAlert, Undo2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Switch } from '@/components/ui/switch';
import { cn } from '@/lib/utils';
import { dependenciesOf, type ModuleAccessMode } from '@/lib/modules';
import type { CompanyModulesResponse } from '@/lib/module-access';

interface ModuleState {
  enabled: boolean;
  mode: ModuleAccessMode;
  userIds: number[];
}

type StateByCode = Record<string, ModuleState>;

function toState(response: CompanyModulesResponse): StateByCode {
  const out: StateByCode = {};
  for (const m of response.modules) out[m.code] = { enabled: m.enabled, mode: m.mode, userIds: [...m.userIds] };
  return out;
}

function sameState(a: ModuleState, b: ModuleState): boolean {
  if (a.enabled !== b.enabled) return false;
  if (!a.enabled) return true;
  if (a.mode !== b.mode) return false;
  if (a.mode === 'AllUsers') return true;
  const x = [...a.userIds].sort((p, q) => p - q);
  const y = [...b.userIds].sort((p, q) => p - q);
  return x.length === y.length && x.every((id, i) => id === y[i]);
}

/**
 * Admin Panel → a company: which modules it may use, and whether every user of the company or only
 * some picked ones can open each module.
 */
export function ModuleAccessCard({ companyId }: { companyId: string }) {
  const [data, setData] = useState<CompanyModulesResponse | null>(null);
  const [state, setState] = useState<StateByCode>({});
  const [saved, setSaved] = useState<StateByCode>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Load the company's settings once per company
  useEffect(() => {
    let cancelled = false;
    fetch(`/api/admin/companies/${companyId}/modules`)
      .then(async (res) => {
        if (!res.ok) throw new Error('load failed');
        return (await res.json()) as CompanyModulesResponse;
      })
      .then((json) => {
        if (cancelled) return;
        setData(json);
        setState(toState(json));
        setSaved(toState(json));
      })
      .catch(() => {
        if (!cancelled) toast.error('Failed to load module access');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [companyId]);

  const changedCodes = useMemo(
    () => Object.keys(state).filter((code) => saved[code] && !sameState(state[code], saved[code])),
    [state, saved]
  );
  const dirty = changedCodes.length > 0;

  const update = (code: string, patch: Partial<ModuleState>) =>
    setState((prev) => ({ ...prev, [code]: { ...prev[code], ...patch } }));

  const toggleUser = (code: string, userId: number, checked: boolean) => {
    const current = state[code].userIds;
    update(code, { userIds: checked ? [...current, userId] : current.filter((id) => id !== userId) });
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const res = await fetch(`/api/admin/companies/${companyId}/modules`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          modules: changedCodes.map((code) => ({
            code,
            enabled: state[code].enabled,
            mode: state[code].mode,
            userIds: state[code].mode === 'SelectedUsers' ? state[code].userIds : [],
          })),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || 'Failed to save module access');
        return;
      }
      toast.success(json.message || 'Module access saved');
      setData(json);
      setState(toState(json));
      setSaved(toState(json));
    } catch {
      toast.error('Network error. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Module access</CardTitle>
        <CardDescription>
          Choose which modules this company can use, and whether all of its users or only selected users can open
          each one. Changes apply from each person&apos;s next page load.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {loading || !data ? (
          <div className="flex items-center gap-2 py-6 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" />
            Loading module access…
          </div>
        ) : (
          <>
            {!data.tablesReady && (
              <div className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
                <TriangleAlert className="mt-0.5 size-4 shrink-0" />
                <span>
                  Module access has not been set up in the database yet (migration 004). Until it is, every company has
                  every module and these settings cannot be saved.
                </span>
              </div>
            )}

            <ul className="divide-y rounded-lg border">
              {data.modules.map((m) => {
                const s = state[m.code];
                if (!s) return null;
                const picked = new Set(s.userIds);
                const deps = dependenciesOf(m.code);
                const changed = changedCodes.includes(m.code);

                return (
                  <li key={m.code} className="p-4">
                    <div className="flex items-start justify-between gap-4">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-medium">{m.label}</span>
                          {changed && (
                            <Badge variant="outline" className="border-amber-300 bg-amber-50 text-[10px] text-amber-800">
                              Unsaved
                            </Badge>
                          )}
                        </div>
                        <p className="text-xs text-muted-foreground">{m.description}</p>
                        {s.enabled && deps.length > 0 && (
                          <p className="mt-1 text-[11px] text-muted-foreground">
                            Also lets these users <em>read</em> {deps.map((d) => d.label).join(', ')} (to pick items,
                            templates or reviewers) — not open or change them.
                          </p>
                        )}
                      </div>
                      <Switch
                        checked={s.enabled}
                        disabled={!data.tablesReady || saving}
                        onCheckedChange={(checked) => update(m.code, { enabled: checked })}
                        aria-label={`${m.label} enabled for this company`}
                      />
                    </div>

                    {s.enabled && (
                      <div className="mt-3 space-y-3">
                        <div
                          role="radiogroup"
                          aria-label={`Who can use ${m.label}`}
                          className="inline-flex rounded-lg border bg-muted/40 p-0.5 text-xs"
                        >
                          {(['AllUsers', 'SelectedUsers'] as const).map((mode) => (
                            <button
                              key={mode}
                              type="button"
                              role="radio"
                              aria-checked={s.mode === mode}
                              disabled={!data.tablesReady || saving}
                              onClick={() => update(m.code, { mode })}
                              className={cn(
                                'rounded-md px-3 py-1.5 font-medium transition-colors',
                                s.mode === mode
                                  ? 'bg-background text-foreground shadow-xs'
                                  : 'text-muted-foreground hover:text-foreground'
                              )}
                            >
                              {mode === 'AllUsers' ? 'All users' : 'Selected users'}
                            </button>
                          ))}
                        </div>

                        {s.mode === 'SelectedUsers' && (
                          <div className="rounded-lg border">
                            <div className="flex items-center justify-between gap-2 border-b bg-muted/30 px-3 py-2 text-xs">
                              <span className="text-muted-foreground">
                                {picked.size} of {data.users.length} user{data.users.length === 1 ? '' : 's'} selected
                              </span>
                              <span className="flex gap-1">
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  className="h-7 px-2 text-xs"
                                  onClick={() => update(m.code, { userIds: data.users.map((u) => u.UserID) })}
                                >
                                  Select all
                                </Button>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  className="h-7 px-2 text-xs"
                                  onClick={() => update(m.code, { userIds: [] })}
                                >
                                  Clear
                                </Button>
                              </span>
                            </div>

                            {data.users.length === 0 ? (
                              <p className="px-3 py-4 text-xs text-muted-foreground">
                                This company has no users yet. Add users first, then pick who gets this module.
                              </p>
                            ) : (
                              <ul className="max-h-56 divide-y overflow-y-auto">
                                {data.users.map((u) => (
                                  <li key={u.UserID}>
                                    <label className="flex cursor-pointer items-center gap-3 px-3 py-2 text-sm transition-colors hover:bg-muted/40">
                                      <Checkbox
                                        checked={picked.has(u.UserID)}
                                        onCheckedChange={(checked) => toggleUser(m.code, u.UserID, checked === true)}
                                        aria-label={`${u.Name} can use ${m.label}`}
                                      />
                                      <span className="min-w-0 flex-1">
                                        <span className="block truncate font-medium">{u.Name}</span>
                                        <span className="block truncate text-xs text-muted-foreground">{u.Email}</span>
                                      </span>
                                      {u.Status !== 'Active' && (
                                        <Badge variant="outline" className="text-[10px]">
                                          {u.Status}
                                        </Badge>
                                      )}
                                    </label>
                                  </li>
                                ))}
                              </ul>
                            )}

                            {picked.size === 0 && data.users.length > 0 && (
                              <p className="flex items-center gap-1.5 border-t bg-amber-50 px-3 py-2 text-xs text-amber-900">
                                <TriangleAlert className="size-3.5 shrink-0" />
                                Nobody can use {m.label} until you select at least one user.
                              </p>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>

            <div className="flex items-center justify-end gap-2">
              {dirty && (
                <Button type="button" variant="ghost" size="sm" onClick={() => setState(saved)} disabled={saving}>
                  <Undo2 className="mr-1.5 size-4" />
                  Discard changes
                </Button>
              )}
              <Button type="button" onClick={handleSave} disabled={!dirty || saving || !data.tablesReady}>
                {saving ? <Loader2 className="mr-2 size-4 animate-spin" /> : <Save className="mr-2 size-4" />}
                Save module access
              </Button>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
