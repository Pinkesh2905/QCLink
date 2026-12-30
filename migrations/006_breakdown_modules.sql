-- ============================================================================
-- QCLink — Breakdown modules
--   Breakdown Request, Breakdown Completion, Breakdown Analysis, and the
--   per-company option lists / cut-off times a Vezapp admin can change.
-- Run once against the shared "Vezapp" database, AFTER 004 and 005, and BEFORE
-- a Vezapp admin switches any of these modules on for a company. Running it
-- changes nothing for anyone by itself: it only creates empty tables, and the
-- three modules stay OFF for every company until an admin enables them.
--
-- Details pulled from other modules (machine, employee and item names, the
-- chosen option's label) are copied onto the record and are deliberately NOT
-- refreshed when the master changes, so old records keep saying what they said.
-- ============================================================================

SET NAMES utf8mb4;

-- 1. Admin-editable option lists. A company with no rows for a list uses the built-in defaults.
CREATE TABLE ModuleOptions (
  CompanyID INT NOT NULL,
  ListKey VARCHAR(40) NOT NULL,
  OptionKey VARCHAR(40) NOT NULL,
  Label VARCHAR(100) NOT NULL,
  SortOrder INT NOT NULL DEFAULT 0,
  PRIMARY KEY (CompanyID, ListKey, OptionKey),
  CONSTRAINT FK_ModuleOptions_Company FOREIGN KEY (CompanyID) REFERENCES Companies (CompanyID)
) ENGINE=InnoDB;

CREATE TABLE ModuleSettings (
  CompanyID INT NOT NULL,
  SettingKey VARCHAR(40) NOT NULL,
  SettingValue VARCHAR(100) NOT NULL,
  PRIMARY KEY (CompanyID, SettingKey),
  CONSTRAINT FK_ModuleSettings_Company FOREIGN KEY (CompanyID) REFERENCES Companies (CompanyID)
) ENGINE=InnoDB;

-- 2. Breakdown Request / No Production -----------------------------------------
CREATE TABLE BreakdownRequests (
  CompanyID INT NOT NULL,
  BDRUID VARCHAR(20) NOT NULL,
  EntryOfKey VARCHAR(40) NOT NULL,
  EntryOfLabel VARCHAR(100) NOT NULL,
  MUID VARCHAR(20) NOT NULL,
  MachineName VARCHAR(150) NOT NULL,
  MachineIdNo VARCHAR(80) NOT NULL,
  Department VARCHAR(60) NOT NULL,
  CriticalityKeys VARCHAR(850) NULL,
  CriticalityLabels VARCHAR(2100) NULL,
  BDDate DATE NOT NULL,
  StartTime CHAR(5) NOT NULL,
  ShiftKey VARCHAR(40) NOT NULL,
  ShiftLabel VARCHAR(100) NOT NULL,
  EndTime CHAR(5) NULL,
  ArrivalDate DATE NULL,
  ArrivalTime CHAR(5) NULL,
  ReasonKey VARCHAR(40) NULL,
  ReasonLabel VARCHAR(100) NULL,
  OtherReason VARCHAR(500) NULL,
  Nature TEXT NOT NULL,
  RaisedByEmployeeUID VARCHAR(20) NOT NULL,
  RaisedByName VARCHAR(150) NOT NULL,
  UnderDate DATE NOT NULL,
  DurationMinutes INT NOT NULL DEFAULT 0,
  Status VARCHAR(20) NOT NULL DEFAULT 'SUBMITTED',
  OwnerUserID INT NOT NULL,
  CreatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UpdatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (CompanyID, BDRUID),
  KEY IX_BreakdownRequests_Status (CompanyID, Status, EntryOfKey),
  KEY IX_BreakdownRequests_Date (CompanyID, UnderDate),
  CONSTRAINT FK_BreakdownRequests_Machine FOREIGN KEY (CompanyID, MUID) REFERENCES MaintMachines (CompanyID, MUID)
) ENGINE=InnoDB;

-- 3. Breakdown Completion (+ spares used) ---------------------------------------
CREATE TABLE BreakdownCompletions (
  CompanyID INT NOT NULL,
  BDCUID VARCHAR(20) NOT NULL,
  BDRUID VARCHAR(20) NOT NULL,
  CategoryKey VARCHAR(40) NOT NULL,
  CategoryLabel VARCHAR(100) NOT NULL,
  CompletionDate DATE NOT NULL,
  WorkStartTime CHAR(5) NOT NULL,
  CompletionTime CHAR(5) NOT NULL,
  MachineName VARCHAR(150) NOT NULL,
  MachineIdNo VARCHAR(80) NOT NULL,
  Department VARCHAR(60) NOT NULL,
  RequestDate DATE NOT NULL,
  RequestStartTime CHAR(5) NOT NULL,
  RequestUnderDate DATE NOT NULL,
  ShiftKey VARCHAR(40) NOT NULL,
  ShiftLabel VARCHAR(100) NOT NULL,
  CriticalityKeys VARCHAR(850) NULL,
  CriticalityLabels VARCHAR(2100) NULL,
  ArrivalDate DATE NULL,
  ArrivalTime CHAR(5) NULL,
  BreakdownDescription TEXT NOT NULL,
  DoneByEmployeeUID VARCHAR(20) NOT NULL,
  DoneByName VARCHAR(150) NOT NULL,
  CompletionRemark TEXT NOT NULL,
  Remark TEXT NULL,
  MachineConditionKey VARCHAR(40) NOT NULL,
  MachineConditionLabel VARCHAR(100) NOT NULL,
  UnderDate DATE NOT NULL,
  DurationMinutes INT NOT NULL,
  Status VARCHAR(20) NOT NULL DEFAULT 'SUBMITTED',
  OwnerUserID INT NOT NULL,
  CreatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UpdatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (CompanyID, BDCUID),
  UNIQUE KEY UQ_BreakdownCompletions_Request (CompanyID, BDRUID),
  KEY IX_BreakdownCompletions_Status (CompanyID, Status),
  CONSTRAINT FK_BreakdownCompletions_Request FOREIGN KEY (CompanyID, BDRUID) REFERENCES BreakdownRequests (CompanyID, BDRUID)
) ENGINE=InnoDB;

CREATE TABLE BreakdownSpares (
  SpareRowID INT AUTO_INCREMENT PRIMARY KEY,
  CompanyID INT NOT NULL,
  BDCUID VARCHAR(20) NOT NULL,
  SrNo INT NOT NULL,
  ItemUID VARCHAR(20) NOT NULL,
  ItemName VARCHAR(255) NOT NULL,
  UOMName VARCHAR(100) NULL,
  Qty DECIMAL(18,4) NOT NULL,
  -- 1 = this quantity was taken out of the item's stock (0 when the item has no stock figure)
  StockDeducted TINYINT(1) NOT NULL DEFAULT 0,
  CreatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY IX_BreakdownSpares_Completion (CompanyID, BDCUID),
  CONSTRAINT FK_BreakdownSpares_Completion FOREIGN KEY (CompanyID, BDCUID) REFERENCES BreakdownCompletions (CompanyID, BDCUID)
) ENGINE=InnoDB;

-- 4. Breakdown Analysis (+ preventive actions) ----------------------------------
CREATE TABLE BreakdownAnalyses (
  CompanyID INT NOT NULL,
  BDAUID VARCHAR(20) NOT NULL,
  BDCUID VARCHAR(20) NOT NULL,
  BDRUID VARCHAR(20) NOT NULL,
  AnalysisStatusKey VARCHAR(40) NOT NULL,
  AnalysisStatusLabel VARCHAR(100) NOT NULL,
  RequestDate DATE NOT NULL,
  RequestStartTime CHAR(5) NOT NULL,
  UnderDate DATE NOT NULL,
  CriticalityKeys VARCHAR(850) NULL,
  CriticalityLabels VARCHAR(2100) NULL,
  MachineName VARCHAR(150) NOT NULL,
  MachineIdNo VARCHAR(80) NOT NULL,
  Department VARCHAR(60) NOT NULL,
  CompletionDate DATE NOT NULL,
  WorkStartTime CHAR(5) NOT NULL,
  CompletionTime CHAR(5) NOT NULL,
  DurationMinutes INT NOT NULL,
  DoneByName VARCHAR(150) NOT NULL,
  MachineConditionLabel VARCHAR(100) NOT NULL,
  BreakdownDescription TEXT NOT NULL,
  CompletionRemark TEXT NOT NULL,
  Remark TEXT NULL,
  AnalysisRemark TEXT NOT NULL,
  FinalActionKey VARCHAR(40) NOT NULL,
  FinalActionLabel VARCHAR(100) NOT NULL,
  Phenomenon TEXT NOT NULL,
  Symptom TEXT NOT NULL,
  Why1 TEXT NULL,
  Why2 TEXT NULL,
  Why3 TEXT NULL,
  Why4 TEXT NULL,
  Why5 TEXT NULL,
  RootCauseTypeKey VARCHAR(40) NULL,
  RootCauseTypeLabel VARCHAR(100) NULL,
  RootCause TEXT NULL,
  OwnerUserID INT NOT NULL,
  CreatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UpdatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (CompanyID, BDAUID),
  UNIQUE KEY UQ_BreakdownAnalyses_Completion (CompanyID, BDCUID),
  CONSTRAINT FK_BreakdownAnalyses_Completion FOREIGN KEY (CompanyID, BDCUID) REFERENCES BreakdownCompletions (CompanyID, BDCUID)
) ENGINE=InnoDB;

CREATE TABLE BreakdownPreventiveActions (
  ActionRowID INT AUTO_INCREMENT PRIMARY KEY,
  CompanyID INT NOT NULL,
  BDAUID VARCHAR(20) NOT NULL,
  SrNo INT NOT NULL,
  ActionPlan TEXT NULL,
  TargetDate DATE NULL,
  ActualDate DATE NULL,
  ResponsibleEmployeeUID VARCHAR(20) NULL,
  ResponsibleName VARCHAR(150) NULL,
  CompletionDetails TEXT NULL,
  CreatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY IX_BreakdownActions_Analysis (CompanyID, BDAUID),
  CONSTRAINT FK_BreakdownActions_Analysis FOREIGN KEY (CompanyID, BDAUID) REFERENCES BreakdownAnalyses (CompanyID, BDAUID)
) ENGINE=InnoDB;
