import {
  LayoutDashboard,
  Package,
  ClipboardCheck,
  FileText,
  Users,
  CreditCard,
  Shield,
  Cog,
  ListChecks,
  CalendarClock,
  Wrench,
  TriangleAlert,
  CircleCheckBig,
  SearchCheck,
  type LucideIcon,
} from 'lucide-react';

// ============================================================================
// QCLink — Navigation items
// The single list behind the desktop sidebar, the mobile bottom bar and the
// mobile "More" sheet, so they always agree on what exists, who sees it and
// which one is active.
// ============================================================================

export interface NavItem {
  label: string;
  /** Shorter label for the narrow mobile bottom bar */
  shortLabel: string;
  href: string;
  icon: LucideIcon;
  /** Only Vezapp platform admins */
  adminOnly?: boolean;
  /** Only company users (hidden from platform admins) */
  userOnly?: boolean;
  /** Module code (see src/lib/modules.ts): shown only to people who have that module. Omit for core pages. */
  module?: string;
  /** On phones: a tab in the bottom bar, or tucked into the "More" sheet */
  mobile: 'tab' | 'more';
}

export const NAV_ITEMS: NavItem[] = [
  { label: 'Dashboard', shortLabel: 'Dashboard', href: '/app/dashboard', icon: LayoutDashboard, mobile: 'tab' },
  { label: 'Store Master', shortLabel: 'Store', href: '/app/store-master', icon: Package, module: 'StoreMaster', mobile: 'tab' },
  { label: 'Employee Master', shortLabel: 'Employees', href: '/app/employee-master', icon: Users, module: 'EmployeeMaster', mobile: 'more' },
  { label: 'QC Master', shortLabel: 'QC', href: '/app/qc-master', icon: ClipboardCheck, module: 'QCMaster', mobile: 'tab' },
  { label: 'Inspection Report', shortLabel: 'Inspections', href: '/app/inspection-report', icon: FileText, module: 'InspectionReports', mobile: 'tab' },
  { label: 'Machine Master', shortLabel: 'Machines', href: '/app/machine-master', icon: Cog, module: 'MachineMaster', mobile: 'more' },
  { label: 'Maintenance Checklist', shortLabel: 'Checklists', href: '/app/maintenance-checklist', icon: ListChecks, module: 'MaintenanceChecklist', mobile: 'more' },
  { label: 'Maintenance Planning', shortLabel: 'Planning', href: '/app/maintenance-planning', icon: CalendarClock, module: 'MaintenancePlanning', mobile: 'more' },
  { label: 'Maintenance Reporting', shortLabel: 'Reporting', href: '/app/maintenance-reporting', icon: Wrench, module: 'MaintenanceReporting', mobile: 'more' },
  { label: 'Breakdown Request', shortLabel: 'BD Request', href: '/app/breakdown-request', icon: TriangleAlert, module: 'BreakdownRequest', mobile: 'more' },
  { label: 'Breakdown Completion', shortLabel: 'BD Completion', href: '/app/breakdown-completion', icon: CircleCheckBig, module: 'BreakdownCompletion', mobile: 'more' },
  { label: 'Breakdown Analysis', shortLabel: 'BD Analysis', href: '/app/breakdown-analysis', icon: SearchCheck, module: 'BreakdownAnalysis', mobile: 'more' },
  { label: 'Subscription', shortLabel: 'Subscription', href: '/app/subscription', icon: CreditCard, userOnly: true, mobile: 'more' },
  { label: 'Admin Panel', shortLabel: 'Admin', href: '/app/admin/companies', icon: Shield, adminOnly: true, mobile: 'more' },
];

/** The items this user may see, in menu order. `modules` is the user's module list (Vezapp admins have them all). */
export function visibleNavItems(isAdmin: boolean, modules: readonly string[]): NavItem[] {
  return NAV_ITEMS.filter(
    (item) =>
      (!item.adminOnly || isAdmin) &&
      (!item.userOnly || !isAdmin) &&
      (!item.module || isAdmin || modules.includes(item.module))
  );
}

/** Whether `href` is the section the current page belongs to (a detail page counts for its list). */
export function isNavActive(pathname: string, href: string): boolean {
  if (href === '/app/dashboard') return pathname === href;
  if (href.startsWith('/app/admin')) return pathname.startsWith('/app/admin');
  return pathname.startsWith(href);
}
