// ============================================================================
// QCLink — Modules
// The list of modules a Vezapp admin can switch on or off per company and per
// user, and the pure rules about them (no database access here, so the browser
// can use it too).
//
// ADDING A NEW MODULE
//   1. Add an entry to MODULES below (code, name, page path, API paths, audit tables).
//   2. Build its pages under that path and wrap its layout in <ModuleGate module="…">
//      (see src/components/shared/module-gate.tsx). Its API routes that use
//      withAuth / withWriteAuth are protected automatically through `apiPrefixes`.
//   3. Add it to the sidebar list in src/components/layout/nav-config.tsx with the
//      same `module` code.
//   4. It is OFF for everybody until a Vezapp admin switches it on for a company
//      (Admin Panel → Companies → the company → Module access) — unless you set
//      `defaultForNewCompanies`, which only affects companies created afterwards.
// ============================================================================

export interface ModuleDef {
  /** Stored in the database — never rename one once it is in use */
  code: string;
  label: string;
  description: string;
  /** The module's section of the app (page path) */
  href: string;
  /** API paths that belong to the module; the whole sub-tree is covered */
  apiPrefixes: readonly string[];
  /** AuditLog table names whose history only people with the module may read */
  auditTables: readonly string[];
  /**
   * Other modules whose data this one reads (read-only), because its screens cannot work without
   * them: Inspection Reports pick an item, a QC template and a reviewer. Having this module is
   * enough to READ those; it never grants writing, exporting or opening their screens.
   */
  readDependencies: readonly string[];
  /** Given to companies created from now on (existing companies are set by the migration) */
  defaultForNewCompanies: boolean;
}

export const MODULES = [
  {
    code: 'StoreMaster',
    label: 'Store Master',
    description: 'Inventory items, stock levels and categories',
    href: '/app/store-master',
    apiPrefixes: ['/api/items'],
    auditTables: ['Items'],
    readDependencies: [],
    defaultForNewCompanies: true,
  },
  {
    code: 'QCMaster',
    label: 'QC Master',
    description: 'Quality specification templates for items',
    href: '/app/qc-master',
    apiPrefixes: ['/api/qc-master'],
    auditTables: ['QCMaster', 'QCSpecifications'],
    readDependencies: ['StoreMaster'],
    defaultForNewCompanies: true,
  },
  {
    code: 'InspectionReports',
    label: 'Inspection Reports',
    description: 'Incoming inspection reports, review and PDF',
    href: '/app/inspection-report',
    apiPrefixes: ['/api/inspection-reports'],
    auditTables: ['InspectionReports', 'InspectionResults'],
    readDependencies: ['StoreMaster', 'QCMaster', 'EmployeeMaster'],
    defaultForNewCompanies: true,
  },
  {
    code: 'EmployeeMaster',
    label: 'Employee Master',
    description: 'People who can review inspection reports',
    href: '/app/employee-master',
    apiPrefixes: ['/api/employees'],
    auditTables: ['Employees'],
    readDependencies: [],
    defaultForNewCompanies: true,
  },
  // ---- Maintenance modules: off for everybody until an admin switches them on for a company ----
  {
    code: 'MachineMaster',
    label: 'Machine Master',
    description: 'Machines with their department, status and criticality',
    href: '/app/machine-master',
    apiPrefixes: ['/api/machines'],
    auditTables: ['MaintMachines'],
    readDependencies: [],
    defaultForNewCompanies: false,
  },
  {
    code: 'MaintenanceChecklist',
    label: 'Maintenance Checklist Master',
    description: 'Predictive and preventive checklists for each machine',
    href: '/app/maintenance-checklist',
    apiPrefixes: ['/api/maintenance-checklists'],
    auditTables: ['MaintChecklists', 'MaintChecklistPoints'],
    readDependencies: ['MachineMaster', 'EmployeeMaster'],
    defaultForNewCompanies: false,
  },
  {
    code: 'MaintenancePlanning',
    label: 'Maintenance Task Planning',
    description: 'Plan maintenance tasks for machines and assign them to people',
    href: '/app/maintenance-planning',
    apiPrefixes: ['/api/maintenance-plans'],
    auditTables: ['MaintTaskPlans'],
    readDependencies: ['MachineMaster', 'EmployeeMaster'],
    defaultForNewCompanies: false,
  },
  {
    code: 'MaintenanceReporting',
    label: 'Maintenance Task Reporting',
    description: 'Report planned maintenance tasks as done, with the spares used',
    href: '/app/maintenance-reporting',
    apiPrefixes: ['/api/maintenance-reports'],
    auditTables: ['MaintTaskReports', 'MaintReportSpares'],
    readDependencies: ['MaintenancePlanning', 'MachineMaster', 'EmployeeMaster', 'StoreMaster'],
    defaultForNewCompanies: false,
  },
  // ---- Breakdown modules ----
  {
    code: 'BreakdownRequest',
    label: 'Breakdown Request',
    description: 'Raise a breakdown, self-resolved stoppage or no-production entry',
    href: '/app/breakdown-request',
    apiPrefixes: ['/api/breakdown-requests'],
    auditTables: ['BreakdownRequests'],
    readDependencies: ['MachineMaster', 'EmployeeMaster'],
    defaultForNewCompanies: false,
  },
  {
    code: 'BreakdownCompletion',
    label: 'Breakdown Completion',
    description: 'Record how a breakdown was fixed, with the spares used',
    href: '/app/breakdown-completion',
    apiPrefixes: ['/api/breakdown-completions'],
    auditTables: ['BreakdownCompletions'],
    readDependencies: ['BreakdownRequest', 'EmployeeMaster', 'StoreMaster'],
    defaultForNewCompanies: false,
  },
  {
    code: 'BreakdownAnalysis',
    label: 'Breakdown Analysis',
    description: 'Why-why analysis and preventive actions for a completed breakdown',
    href: '/app/breakdown-analysis',
    apiPrefixes: ['/api/breakdown-analyses'],
    auditTables: ['BreakdownAnalyses'],
    readDependencies: ['BreakdownCompletion', 'EmployeeMaster'],
    defaultForNewCompanies: false,
  },
] as const satisfies readonly ModuleDef[];

export type ModuleCode = (typeof MODULES)[number]['code'];

export const MODULE_CODES: readonly string[] = MODULES.map((m) => m.code);

/**
 * What every company had before module access existed. Used as the fallback if the module tables are
 * missing. Deliberately a fixed list and NOT "all modules": modules added later must stay off in that state.
 */
export const LEGACY_MODULE_CODES: readonly string[] = ['StoreMaster', 'QCMaster', 'InspectionReports', 'EmployeeMaster'];

export type ModuleAccessMode = 'AllUsers' | 'SelectedUsers';
export const MODULE_ACCESS_MODES: readonly ModuleAccessMode[] = ['AllUsers', 'SelectedUsers'];

export function getModule(code: string): ModuleDef | undefined {
  return MODULES.find((m) => m.code === code);
}

export function isModuleCode(value: unknown): value is ModuleCode {
  return typeof value === 'string' && MODULE_CODES.includes(value);
}

function underPath(pathname: string, prefix: string): boolean {
  return pathname === prefix || pathname.startsWith(prefix + '/');
}

/** The module an API path belongs to, or undefined for shared paths (lookups, auth, dashboard…). */
export function moduleForApiPath(pathname: string): ModuleDef | undefined {
  return MODULES.find((m) => m.apiPrefixes.some((p) => underPath(pathname, p)));
}

/** The module a page path belongs to (a detail or print page counts for its module). */
export function moduleForPagePath(pathname: string): ModuleDef | undefined {
  return MODULES.find((m) => underPath(pathname, m.href));
}

export function moduleForAuditTable(table: string): ModuleDef | undefined {
  return MODULES.find((m) => (m.auditTables as readonly string[]).includes(table));
}

/**
 * Whether someone holding `held` modules may use `code`.
 *  - 'full': they must hold the module itself.
 *  - 'read': holding it, or holding a module that depends on it, is enough (the Inspection Report
 *    form can search items without the user having the Store Master screens).
 */
export function hasModuleAccess(held: readonly string[], code: string, mode: 'full' | 'read' = 'full'): boolean {
  if (held.includes(code)) return true;
  if (mode === 'read') {
    return MODULES.some((m) => held.includes(m.code) && (m.readDependencies as readonly string[]).includes(code));
  }
  return false;
}

/** Modules that a company must also have, for `code` to work properly (used for the admin's hint). */
export function dependenciesOf(code: string): ModuleDef[] {
  const def = getModule(code);
  if (!def) return [];
  return (def.readDependencies as readonly string[]).map((c) => getModule(c)).filter((m): m is ModuleDef => !!m);
}
