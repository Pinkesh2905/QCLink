// ============================================================================
// QCLink — Database Types
// TypeScript interfaces matching the Vezapp MySQL schema exactly.
// These are read-only type definitions — no schema mutations.
// ============================================================================

// ---------------------------------------------------------------------------
// Lookup / Reference Tables
// ---------------------------------------------------------------------------

export interface Category {
  CategoryID: number;
  CategoryName: string;
  IsActive: number; // tinyint(1)
}

export interface UnitOfStock {
  UOMID: number;
  UOMName: string;
  IsActive: number;
}

export interface SubCategory {
  SubCategoryID: number;
  SubCategoryName: string;
  IsActive: number;
}

export interface SpecificationCriteria {
  CriteriaID: number;
  CriteriaName: string;
  IsActive: number;
}

export interface MethodOfInspection {
  MethodID: number;
  MethodName: string;
  IsActive: number;
}

export interface InspectionFrequency {
  FrequencyID: number;
  FrequencyName: string;
  IsActive: number;
}

export interface Responsibility {
  ResponsibilityID: number;
  ResponsibilityName: string;
  IsActive: number;
}

export interface ReactionPlan {
  ReactionPlanID: number;
  ReactionPlanName: string;
  IsActive: number;
}

export interface ResultStatus {
  ResultStatusID: number;
  ResultStatusName: string;
  StatusName?: string;
  // No IsActive column on this table
}

// ---------------------------------------------------------------------------
// Auth Tables
// ---------------------------------------------------------------------------

export type UserRole = 'Admin' | 'User';
export type UserStatus = 'Pending' | 'Active' | 'Rejected' | 'Deactivated';

export interface User {
  UserID: number;
  Name: string;
  Email: string;
  PasswordHash: string;
  Role: UserRole;
  CompanyID: number | null;
  Status: UserStatus;
  CreatedAt: Date;
  UpdatedAt: Date;
}

/** Safe subset of User to send to the client (no password hash). */
export type SafeUser = Omit<User, 'PasswordHash'>;

export interface UserSession {
  SessionID: number;
  UserID: number;
  TokenHash: string;
  CreatedAt: Date;
  ExpiresAt: Date;
  RevokedAt: Date | null;
}

export interface PasswordResetToken {
  ResetID: number;
  UserID: number;
  TokenHash: string;
  CreatedAt: Date;
  ExpiresAt: Date;
  UsedAt: Date | null;
}

// ---------------------------------------------------------------------------
// Tenancy & Subscriptions
// ---------------------------------------------------------------------------

export interface Company {
  CompanyID: number;
  CompanyName: string;
  ContactName: string | null;
  ContactEmail: string | null;
  ContactPhone: string | null;
  Address: string | null;
  GoogleSheetID: string | null;
  IsActive: number;
  CreatedAt: Date;
  UpdatedAt: Date;
}

export interface Subscription {
  SubscriptionID: number;
  CompanyID: number;
  AppCode: string;
  PlanCode: string;
  StartDate: string; // YYYY-MM-DD
  EndDate: string; // YYYY-MM-DD, inclusive
  Source: 'Admin' | 'Payment';
  CreatedByUserID: number;
  CreatedAt: Date;
}

export interface SubscriptionPayment {
  PaymentID: number;
  SubscriptionID: number;
  CompanyID: number;
  AppCode: string;
  Amount: number;
  Currency: string;
  Gateway: string;
  GatewayReference: string;
  Status: 'Success' | 'Failed';
  PaidByUserID: number;
  PaidAt: Date;
}

// ---------------------------------------------------------------------------
// Core Module Tables (every row belongs to one company; UIDs repeat per company)
// ---------------------------------------------------------------------------

export interface Item {
  CompanyID: number;
  ItemUID: string;       // e.g. "Item01"
  ItemName: string;
  CategoryID: number;
  UOMID: number;
  SubCategoryID: number | null;
  Make: string | null;
  Size: number | null;
  CurrentStock: number | null;
  MPQ: number | null;
  MinLevel: number | null;
  SubmissionID: string | null;
  OwnerUserID: number;
  CreatedAt: Date;
  UpdatedAt: Date;
}

export interface QCMaster {
  CompanyID: number;
  QCUID: string;        // e.g. "QC01"
  ItemUID: string;
  ItemName: string;      // denormalized
  /** Name that tells this template from other templates of the same item. Null on templates made before it existed. */
  MasterAlias: string | null;
  ImagePath: string | null;
  SubmissionID: string | null;
  OwnerUserID: number;
  CreatedAt: Date;
  UpdatedAt: Date;
}

export interface QCSpecification {
  SpecID: number;
  CompanyID: number;
  QCUID: string;
  SrNo: number;          // 1–30
  Parameter: string;
  CriteriaID: number;
  MinVal: number | null;
  MaxVal: number | null;
  OtherValue: string | null;
  MethodID: number;
  FrequencyID: number;
  ResponsibilityID: number;
  ReactionPlanID: number;
  Specification: string;  // computed field
  CreatedAt: Date;
  UpdatedAt: Date;
}

export interface InspectionReport {
  CompanyID: number;
  IIRUID: string;        // e.g. "IIR01"
  InspectionDate: Date;
  ItemUID: string;
  ItemName: string;       // denormalized
  QCUID: string;
  GRNNo: string;
  InvoicePath: string | null;
  InspectionRemark: string | null;
  /** The Employee Master entry asked to review this report (null on reports made before reviews existed). */
  ReviewerEmployeeUID: string | null;
  ReviewerName: string | null;
  ReviewerEmail: string | null;
  /** null = never sent for review (older reports). */
  ReviewStatus: ReviewStatus | null;
  /** Only ever sent to the reviewer — the API strips it for everyone else. */
  ReviewerRemark: string | null;
  ReviewedAt: Date | null;
  ReviewEmailSentAt: Date | null;
  InspectionStatusID: number;
  SubmissionID: string | null;
  OwnerUserID: number;
  CreatedAt: Date;
  UpdatedAt: Date;
}

export type ReviewStatus = 'Review Pending' | 'Review Done' | 'Review Rejected';

export interface Employee {
  CompanyID: number;
  EmployeeUID: string;   // e.g. "Emp01"
  EmployeeName: string;
  Email: string;
  Department: string | null;
  Designation: string | null;
  Phone: string | null;
  IsActive: number;
  OwnerUserID: number;
  CreatedAt: Date;
  UpdatedAt: Date;
}

export interface InspectionResult {
  ResultID: number;
  CompanyID: number;
  IIRUID: string;
  SrNo: number;
  Parameter: string;
  CriteriaID: number;
  MinVal: number | null;
  MaxVal: number | null;
  OtherValue: string | null;
  MethodID: number;
  FrequencyID: number;
  ResponsibilityID: number;
  ReactionPlanID: number;
  Specification: string;
  Actual: number | null;
  ResultStatusID: number | null;
  ObservedRemark: string | null;
  CreatedAt: Date;
  UpdatedAt: Date;
}

// ---------------------------------------------------------------------------
// System Tables
// ---------------------------------------------------------------------------

export interface UIDCounter {
  EntityPrefix: string;
  CurrentValue: number;
  PadWidth: number;
}

export type AuditActionType = 'CREATE' | 'UPDATE' | 'DELETE';

export interface AuditLog {
  AuditID: number;
  TableName: string;
  RecordID: string;
  CompanyID: number | null;
  ActionType: AuditActionType;
  FieldName: string | null;
  OldValue: string | null;
  NewValue: string | null;
  ChangedByUserID: number;
  ChangedAt: Date;
}

export type PermissionModuleName =
  | 'Items'
  | 'QCMaster'
  | 'QCSpecifications'
  | 'InspectionReports'
  | 'InspectionResults'
  | 'Employees'
  | 'MaintMachines'
  | 'MaintChecklists'
  | 'MaintTaskPlans'
  | 'MaintTaskReports';

export interface FieldPermission {
  FieldPermissionID: number;
  ModuleName: PermissionModuleName;
  FieldName: string;
  MinimumRole: 'User' | 'Admin';
  UpdatedAt: Date;
}

// ---------------------------------------------------------------------------
// Joined / View Types (for API responses)
// ---------------------------------------------------------------------------

export interface ItemWithLookups extends Item {
  CategoryName: string;
  UOMName: string;
  SubCategoryName: string | null;
  OwnerName: string;
}

export interface QCMasterWithLookups extends QCMaster {
  OwnerName: string;
  SpecCount: number;
}

export interface QCSpecificationWithLookups extends QCSpecification {
  CriteriaName: string;
  MethodName: string;
  FrequencyName: string;
  ResponsibilityName: string;
  ReactionPlanName: string;
}

export interface InspectionReportWithLookups extends InspectionReport {
  OwnerName: string;
  InspectionStatusName: string;
  /** True when the signed-in user is this report's reviewer. Set by the API, never stored. */
  IsReviewer?: boolean;
}

export interface EmployeeWithOwner extends Employee {
  OwnerName: string;
}

// ---------------------------------------------------------------------------
// Maintenance modules (migration 005)
// ---------------------------------------------------------------------------

export interface MaintMachine {
  CompanyID: number;
  MUID: string;            // e.g. "MUID01"
  MachineName: string;
  MachineIdNo: string;
  Make: string | null;
  Department: string;
  InstallationDate: string | null;
  MachineStatus: string;
  Criticality: string;
  Remark: string | null;
  OwnerUserID: number;
  CreatedAt: Date;
  UpdatedAt: Date;
}

/** Machine fields copied onto every record that points at a machine. */
export interface MachineSnapshot {
  MUID: string;
  MachineName: string;
  MachineIdNo: string;
  Make: string | null;
  Department: string;
}

export interface MaintChecklist extends MachineSnapshot {
  CompanyID: number;
  ChecklistUID: string;    // e.g. "CH01"
  ChecklistType: string;
  FrequencyDays: number;
  ChecklistName: string;
  RefNo: string | null;
  LastMaintenanceDate: string | null;
  DueDate: string | null;
  SupervisorEmployeeUID: string;
  SupervisorName: string;
  OwnerUserID: number;
  CreatedAt: Date;
  UpdatedAt: Date;
}

export interface MaintChecklistPoint {
  PointID: number;
  CompanyID: number;
  ChecklistUID: string;
  SrNo: number;
  CheckPoint: string;
  Parameter: string;
  DefinedValue: string | null;
  DefinedMin: number | null;
  DefinedMax: number | null;
}

export interface MaintTaskPlan extends MachineSnapshot {
  CompanyID: number;
  MTPUID: string;          // e.g. "MTP01"
  PlanDate: string;
  CheckPointDescription: string;
  MaxTimeMinutes: number;
  AssignedToEmployeeUID: string;
  AssignedToName: string;
  TaskStatus: string;
  /** Set once a Maintenance Task Report has completed the task; the task is then locked. */
  CompletedByReportUID: string | null;
  OwnerUserID: number;
  CreatedAt: Date;
  UpdatedAt: Date;
}

export interface MaintTaskReport {
  CompanyID: number;
  MTRUID: string;          // e.g. "MTR01"
  ReportDate: string;
  TimeTakenMinutes: number;
  CompletedByEmployeeUID: string;
  CompletedByName: string;
  MTPUID: string;
  PlanDate: string;
  MUID: string;
  MachineName: string;
  MachineIdNo: string;
  Department: string;
  CheckPointDescription: string;
  MaxTimeMinutes: number;
  AssignedToName: string;
  Remark: string | null;
  OwnerUserID: number;
  CreatedAt: Date;
  UpdatedAt: Date;
}

export interface MaintReportSpare {
  SpareID: number;
  CompanyID: number;
  MTRUID: string;
  SrNo: number;
  ItemUID: string;
  ItemName: string;
  CategoryName: string | null;
  GroupName: string | null;
  UOMName: string | null;
  Qty: number;
}

export interface InspectionResultWithLookups extends InspectionResult {
  CriteriaName: string;
  MethodName: string;
  FrequencyName: string;
  ResponsibilityName: string;
  ReactionPlanName: string;
  ResultStatusName: string | null;
}

export interface AuditLogWithUser extends AuditLog {
  ChangedByName: string;
  CompanyName?: string | null;
}

export interface CompanyWithStats extends Company {
  UserCount: number;
  PlanEndDate: string | null;
}

export interface UserWithCompany extends SafeUser {
  CompanyName: string | null;
}

// ---------------------------------------------------------------------------
// Breakdown modules (migration 006). "…Key" is the stable value rules match on;
// "…Label" is the name the option had when the record was saved.
// ---------------------------------------------------------------------------

export interface BreakdownRequest extends MachineRef {
  CompanyID: number;
  BDRUID: string;          // e.g. "BDREQ01"
  EntryOfKey: string;
  EntryOfLabel: string;
  CriticalityKeys: string | null;    // comma separated
  CriticalityLabels: string | null;
  BDDate: string;
  StartTime: string;
  ShiftKey: string;
  ShiftLabel: string;
  EndTime: string | null;
  ArrivalDate: string | null;
  ArrivalTime: string | null;
  ReasonKey: string | null;
  ReasonLabel: string | null;
  OtherReason: string | null;
  Nature: string;
  RaisedByEmployeeUID: string;
  RaisedByName: string;
  UnderDate: string;
  DurationMinutes: number;
  Status: string;          // SUBMITTED | COMPLETED
  OwnerUserID: number;
  CreatedAt: Date;
  UpdatedAt: Date;
}

interface MachineRef {
  MUID: string;
  MachineName: string;
  MachineIdNo: string;
  Department: string;
}

export interface BreakdownCompletion {
  CompanyID: number;
  BDCUID: string;          // e.g. "BDC01"
  BDRUID: string;
  CategoryKey: string;
  CategoryLabel: string;
  CompletionDate: string;
  WorkStartTime: string;
  CompletionTime: string;
  MachineName: string;
  MachineIdNo: string;
  Department: string;
  RequestDate: string;
  RequestStartTime: string;
  RequestUnderDate: string;
  ShiftKey: string;
  ShiftLabel: string;
  CriticalityKeys: string | null;
  CriticalityLabels: string | null;
  ArrivalDate: string | null;
  ArrivalTime: string | null;
  BreakdownDescription: string;
  DoneByEmployeeUID: string;
  DoneByName: string;
  CompletionRemark: string;
  Remark: string | null;
  MachineConditionKey: string;
  MachineConditionLabel: string;
  UnderDate: string;
  DurationMinutes: number;
  Status: string;          // SUBMITTED | IN_PROGRESS | ANALYSIS_DONE
  OwnerUserID: number;
  CreatedAt: Date;
  UpdatedAt: Date;
}

export interface BreakdownSpare {
  SrNo: number;
  ItemUID: string;
  ItemName: string;
  UOMName: string | null;
  Qty: number;
  /** 1 when this quantity was taken out of the item's stock */
  StockDeducted?: number;
}

export interface BreakdownPreventiveAction {
  SrNo: number;
  ActionPlan: string | null;
  TargetDate: string | null;
  ActualDate: string | null;
  ResponsibleEmployeeUID: string | null;
  ResponsibleName: string | null;
  CompletionDetails: string | null;
}

export interface BreakdownAnalysis {
  CompanyID: number;
  BDAUID: string;          // e.g. "BDA01"
  BDCUID: string;
  BDRUID: string;
  AnalysisStatusKey: string;
  AnalysisStatusLabel: string;
  RequestDate: string;
  RequestStartTime: string;
  UnderDate: string;
  CriticalityKeys: string | null;
  CriticalityLabels: string | null;
  MachineName: string;
  MachineIdNo: string;
  Department: string;
  CompletionDate: string;
  WorkStartTime: string;
  CompletionTime: string;
  DurationMinutes: number;
  DoneByName: string;
  MachineConditionLabel: string;
  BreakdownDescription: string;
  CompletionRemark: string;
  Remark: string | null;
  AnalysisRemark: string;
  FinalActionKey: string;
  FinalActionLabel: string;
  Phenomenon: string;
  Symptom: string;
  Why1: string | null;
  Why2: string | null;
  Why3: string | null;
  Why4: string | null;
  Why5: string | null;
  RootCauseTypeKey: string | null;
  RootCauseTypeLabel: string | null;
  RootCause: string | null;
  OwnerUserID: number;
  CreatedAt: Date;
  UpdatedAt: Date;
}
