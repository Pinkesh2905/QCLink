-- ============================================================================
-- QCLink — Maintenance modules
--   Machine Master, Maintenance Checklist Master, Maintenance Task Planning,
--   Maintenance Task Reporting.
-- Run once against the shared "Vezapp" database BEFORE a Vezapp admin switches
-- any of these modules on for a company (Admin Panel -> Companies -> the company
-- -> Module access). Running it changes nothing for anyone by itself: it only
-- creates empty tables, and the four modules stay OFF for every company until
-- an admin enables them.
--
-- Pulled fields (machine name, department, employee names, item category ...)
-- are copied onto the record that uses them, the same way an Inspection Report
-- keeps its reviewer's name. They are shown in the saved record and in exports,
-- not in the entry form.
--
-- The new tables link to each other (so a checklist cannot point at a machine
-- that does not exist) but deliberately NOT to Items / Employees by their text
-- IDs: the app checks those, and a collation difference between old and new
-- tables must not be able to make this script fail.
-- ============================================================================

SET NAMES utf8mb4;

-- 1. Machine Master ----------------------------------------------------------
CREATE TABLE MaintMachines (
  CompanyID INT NOT NULL,
  MUID VARCHAR(20) NOT NULL,
  MachineName VARCHAR(150) NOT NULL,
  MachineIdNo VARCHAR(80) NOT NULL,
  Make VARCHAR(100) NULL,
  Department VARCHAR(60) NOT NULL,
  InstallationDate DATE NULL,
  MachineStatus VARCHAR(30) NOT NULL DEFAULT 'In Use',
  Criticality VARCHAR(20) NOT NULL,
  Remark TEXT NULL,
  OwnerUserID INT NOT NULL,
  CreatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UpdatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (CompanyID, MUID),
  UNIQUE KEY UQ_MaintMachines_IdNo (CompanyID, MachineIdNo),
  CONSTRAINT FK_MaintMachines_Company FOREIGN KEY (CompanyID) REFERENCES Companies (CompanyID)
) ENGINE=InnoDB;

-- 2. Maintenance Checklist Master (+ its Check Point Details rows) -------------
CREATE TABLE MaintChecklists (
  CompanyID INT NOT NULL,
  ChecklistUID VARCHAR(20) NOT NULL,
  MUID VARCHAR(20) NOT NULL,
  MachineName VARCHAR(150) NOT NULL,
  MachineIdNo VARCHAR(80) NOT NULL,
  Make VARCHAR(100) NULL,
  Department VARCHAR(60) NOT NULL,
  ChecklistType VARCHAR(20) NOT NULL,
  FrequencyDays INT NOT NULL,
  ChecklistName VARCHAR(200) NOT NULL,
  RefNo VARCHAR(100) NULL,
  LastMaintenanceDate DATE NULL,
  DueDate DATE NULL,
  SupervisorEmployeeUID VARCHAR(20) NOT NULL,
  SupervisorName VARCHAR(150) NOT NULL,
  OwnerUserID INT NOT NULL,
  CreatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UpdatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (CompanyID, ChecklistUID),
  KEY IX_MaintChecklists_Machine (CompanyID, MUID),
  KEY IX_MaintChecklists_Due (CompanyID, DueDate),
  CONSTRAINT FK_MaintChecklists_Machine FOREIGN KEY (CompanyID, MUID) REFERENCES MaintMachines (CompanyID, MUID)
) ENGINE=InnoDB;

CREATE TABLE MaintChecklistPoints (
  PointID INT AUTO_INCREMENT PRIMARY KEY,
  CompanyID INT NOT NULL,
  ChecklistUID VARCHAR(20) NOT NULL,
  SrNo INT NOT NULL,
  CheckPoint VARCHAR(500) NOT NULL,
  Parameter VARCHAR(40) NOT NULL,
  DefinedValue VARCHAR(20) NULL,
  DefinedMin DECIMAL(18,4) NULL,
  DefinedMax DECIMAL(18,4) NULL,
  CreatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UpdatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY UQ_MaintChecklistPoints_SrNo (CompanyID, ChecklistUID, SrNo),
  CONSTRAINT FK_MaintChecklistPoints_Checklist FOREIGN KEY (CompanyID, ChecklistUID) REFERENCES MaintChecklists (CompanyID, ChecklistUID)
) ENGINE=InnoDB;

-- 3. Maintenance Task Planning ------------------------------------------------
CREATE TABLE MaintTaskPlans (
  CompanyID INT NOT NULL,
  MTPUID VARCHAR(20) NOT NULL,
  PlanDate DATE NOT NULL,
  MUID VARCHAR(20) NOT NULL,
  MachineName VARCHAR(150) NOT NULL,
  MachineIdNo VARCHAR(80) NOT NULL,
  Make VARCHAR(100) NULL,
  Department VARCHAR(60) NOT NULL,
  CheckPointDescription VARCHAR(1000) NOT NULL,
  MaxTimeMinutes INT NOT NULL,
  AssignedToEmployeeUID VARCHAR(20) NOT NULL,
  AssignedToName VARCHAR(150) NOT NULL,
  TaskStatus VARCHAR(20) NOT NULL DEFAULT 'Pending',
  -- set when a Maintenance Task Report completes this task; the task is then locked
  CompletedByReportUID VARCHAR(20) NULL,
  OwnerUserID INT NOT NULL,
  CreatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UpdatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (CompanyID, MTPUID),
  KEY IX_MaintTaskPlans_Status (CompanyID, TaskStatus, PlanDate),
  KEY IX_MaintTaskPlans_Machine (CompanyID, MUID),
  CONSTRAINT FK_MaintTaskPlans_Machine FOREIGN KEY (CompanyID, MUID) REFERENCES MaintMachines (CompanyID, MUID)
) ENGINE=InnoDB;

-- 4. Maintenance Task Reporting (+ its Spares Used rows) -----------------------
CREATE TABLE MaintTaskReports (
  CompanyID INT NOT NULL,
  MTRUID VARCHAR(20) NOT NULL,
  ReportDate DATE NOT NULL,
  TimeTakenMinutes INT NOT NULL,
  CompletedByEmployeeUID VARCHAR(20) NOT NULL,
  CompletedByName VARCHAR(150) NOT NULL,
  MTPUID VARCHAR(20) NOT NULL,
  PlanDate DATE NOT NULL,
  MUID VARCHAR(20) NOT NULL,
  MachineName VARCHAR(150) NOT NULL,
  MachineIdNo VARCHAR(80) NOT NULL,
  Department VARCHAR(60) NOT NULL,
  CheckPointDescription VARCHAR(1000) NOT NULL,
  MaxTimeMinutes INT NOT NULL,
  AssignedToName VARCHAR(150) NOT NULL,
  Remark TEXT NULL,
  OwnerUserID INT NOT NULL,
  CreatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UpdatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (CompanyID, MTRUID),
  -- a planned task can be reported once
  UNIQUE KEY UQ_MaintTaskReports_Plan (CompanyID, MTPUID),
  KEY IX_MaintTaskReports_Machine (CompanyID, MUID),
  CONSTRAINT FK_MaintTaskReports_Plan FOREIGN KEY (CompanyID, MTPUID) REFERENCES MaintTaskPlans (CompanyID, MTPUID)
) ENGINE=InnoDB;

CREATE TABLE MaintReportSpares (
  SpareID INT AUTO_INCREMENT PRIMARY KEY,
  CompanyID INT NOT NULL,
  MTRUID VARCHAR(20) NOT NULL,
  SrNo INT NOT NULL,
  ItemUID VARCHAR(20) NOT NULL,
  ItemName VARCHAR(255) NOT NULL,
  CategoryName VARCHAR(100) NULL,
  GroupName VARCHAR(100) NULL,
  UOMName VARCHAR(100) NULL,
  Qty DECIMAL(18,4) NOT NULL,
  CreatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UpdatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY UQ_MaintReportSpares_SrNo (CompanyID, MTRUID, SrNo),
  CONSTRAINT FK_MaintReportSpares_Report FOREIGN KEY (CompanyID, MTRUID) REFERENCES MaintTaskReports (CompanyID, MTRUID)
) ENGINE=InnoDB;

-- Check afterwards:
--   SHOW TABLES LIKE 'Maint%';   -- 6 tables
--
-- To undo (children first):
--   DROP TABLE MaintReportSpares;
--   DROP TABLE MaintTaskReports;
--   DROP TABLE MaintTaskPlans;
--   DROP TABLE MaintChecklistPoints;
--   DROP TABLE MaintChecklists;
--   DROP TABLE MaintMachines;
