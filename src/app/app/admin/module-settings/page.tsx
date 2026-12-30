'use client';

import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Loader2, Lock, Plus, Save, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { TimeInput } from '@/components/breakdown/common';
import { OPTION_LISTS, isTime, type BreakdownConfig, type ListKey } from '@/lib/breakdown';

interface Company {
  CompanyID: number;
  CompanyName: string;
}

/** One option while being edited. New ones have no key yet; `row` only keeps the inputs apart. */
interface Draft {
  row: string;
  key?: string;
  label: string;
}

type Drafts = Record<ListKey, Draft[]>;

const toDrafts = (config: BreakdownConfig) =>
  Object.fromEntries(OPTION_LISTS.map((l) => [l.key, config.lists[l.key].map((o) => ({ row: o.key, key: o.key, label: o.label }))])) as Drafts;

export default function ModuleSettingsPage() {
  const [companies, setCompanies] = useState<Company[]>([]);
  const [companyId, setCompanyId] = useState('');
  // the settings on screen, and which company they belong to: while the two differ we are loading
  const [loaded, setLoaded] = useState<{ companyId: string; lists: Drafts; cutoffs: { request: string; completion: string } } | null>(null);
  const [version, setVersion] = useState(0);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetch('/api/admin/companies')
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => setCompanies(json?.data ?? json ?? []))
      .catch(() => toast.error('Could not load the companies'));
  }, []);

  useEffect(() => {
    if (!companyId) return;
    let cancelled = false;
    fetch(`/api/admin/module-settings?companyId=${companyId}`)
      .then(async (res) => {
        const json = await res.json();
        if (!res.ok) throw new Error(json.error);
        if (!cancelled) setLoaded({ companyId, lists: toDrafts(json), cutoffs: json.cutoffs });
      })
      .catch((e) => toast.error(e.message || 'Could not load the settings'));
    return () => {
      cancelled = true;
    };
  }, [companyId, version]);

  const current = loaded && loaded.companyId === companyId ? loaded : null;

  const setList = (key: ListKey, rows: Draft[]) => setLoaded((prev) => prev && { ...prev, lists: { ...prev.lists, [key]: rows } });

  const save = async () => {
    if (!current) return;
    if (!isTime(current.cutoffs.request) || !isTime(current.cutoffs.completion)) {
      toast.error('Enter both cut-off times as HH:mm');
      return;
    }
    setSaving(true);
    try {
      const res = await fetch('/api/admin/module-settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          companyId: Number(companyId),
          cutoffs: current.cutoffs,
          lists: Object.fromEntries(Object.entries(current.lists).map(([key, rows]) => [key, rows.map((r) => ({ key: r.key, label: r.label }))])),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        const detail = json.details ? Object.values(json.details as Record<string, string[]>)[0]?.[0] : null;
        toast.error(detail || json.error || 'Could not save');
        return;
      }
      toast.success(json.message);
      setVersion((v) => v + 1);
    } catch {
      toast.error('A network error occurred. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h3 className="text-lg font-semibold">Module Settings</h3>
        <p className="text-sm text-muted-foreground">
          Dropdown options and day cut-off times of the Breakdown modules, per company. Records already saved keep the names they were saved with. A changed cut-off applies to new records; a saved one is worked out again only if its date or time is edited.
        </p>
      </div>

      <div className="max-w-sm space-y-2">
        <Label htmlFor="company">Company</Label>
        <Select value={companyId} onValueChange={setCompanyId}>
          <SelectTrigger id="company" className="w-full">
            <SelectValue placeholder="Select a company…" />
          </SelectTrigger>
          <SelectContent>
            {companies.map((c) => (
              <SelectItem key={c.CompanyID} value={String(c.CompanyID)}>
                {c.CompanyName}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {companyId && !current && (
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" />
          Loading…
        </div>
      )}

      {current && (
        <>
          <div className="space-y-3 rounded-lg border bg-card p-4">
            <div>
              <h4 className="font-semibold">Day cut-off times</h4>
              <p className="text-xs text-muted-foreground">A time before the cut-off counts as the previous day.</p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {(
                [
                  ['request', 'Breakdown Request'],
                  ['completion', 'Breakdown Completion'],
                ] as const
              ).map(([key, label]) => (
                <div key={key} className="space-y-2">
                  <Label htmlFor={`cutoff-${key}`}>{label}</Label>
                  <TimeInput
                    id={`cutoff-${key}`}
                    value={current.cutoffs[key]}
                    onChange={(v) => setLoaded((prev) => prev && { ...prev, cutoffs: { ...prev.cutoffs, [key]: v } })}
                  />
                </div>
              ))}
            </div>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            {OPTION_LISTS.map((def) => {
              const rows = current.lists[def.key];
              return (
                <div key={def.key} className="space-y-2 rounded-lg border bg-card p-4">
                  <h4 className="font-semibold">{def.title}</h4>
                  {rows.map((r, i) => {
                    const system = !!r.key && def.system.includes(r.key);
                    return (
                      <div key={r.row} className="flex items-center gap-2">
                        <Input
                          value={r.label}
                          maxLength={100}
                          aria-label={`${def.title} option ${i + 1}`}
                          onChange={(e) => setList(def.key, rows.map((x, idx) => (idx === i ? { ...x, label: e.target.value } : x)))}
                        />
                        {system || !def.allowAdd ? (
                          <span className="flex h-9 w-9 shrink-0 items-center justify-center text-muted-foreground" title="The app relies on this option: it can be renamed, not removed">
                            <Lock className="h-4 w-4" />
                          </span>
                        ) : (
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="shrink-0 text-destructive hover:bg-destructive/10 hover:text-destructive"
                            aria-label={`Remove ${r.label || 'option'}`}
                            onClick={() => setList(def.key, rows.filter((_, idx) => idx !== i))}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        )}
                      </div>
                    );
                  })}
                  {def.allowAdd && (
                    <Button type="button" variant="outline" size="sm" onClick={() => setList(def.key, [...rows, { row: `new-${Date.now()}`, label: '' }])}>
                      <Plus className="mr-1.5 h-3.5 w-3.5" />
                      Add option
                    </Button>
                  )}
                </div>
              );
            })}
          </div>

          <div className="flex justify-end">
            <Button onClick={save} disabled={saving} className="w-full sm:w-auto">
              {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
              Save settings
            </Button>
          </div>
        </>
      )}
    </div>
  );
}
