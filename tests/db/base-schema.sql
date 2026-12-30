-- Minimal copy of the existing tables the Breakdown modules touch, for the flow test only.
-- Built from the app's own types and migrations; it is NOT a copy of the live database.
CREATE TABLE Companies (CompanyID INT PRIMARY KEY, CompanyName VARCHAR(255) NOT NULL) ENGINE=InnoDB;
CREATE TABLE Users (UserID INT PRIMARY KEY, Name VARCHAR(255) NOT NULL) ENGINE=InnoDB;
CREATE TABLE CompanyUIDCounters (
  CompanyID INT NOT NULL, EntityPrefix VARCHAR(10) NOT NULL, CurrentValue INT NOT NULL DEFAULT 0, PadWidth TINYINT NOT NULL DEFAULT 2,
  PRIMARY KEY (CompanyID, EntityPrefix)
) ENGINE=InnoDB;
CREATE TABLE AuditLog (
  AuditID INT AUTO_INCREMENT PRIMARY KEY, TableName VARCHAR(60) NOT NULL, RecordID VARCHAR(60) NOT NULL, CompanyID INT NULL,
  ActionType ENUM('CREATE','UPDATE') NOT NULL, FieldName VARCHAR(80) NULL, OldValue TEXT NULL, NewValue TEXT NULL,
  ChangedByUserID INT NOT NULL, ChangedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;
CREATE TABLE Categories (CategoryID INT PRIMARY KEY, CategoryName VARCHAR(100) NOT NULL) ENGINE=InnoDB;
CREATE TABLE SubCategories (SubCategoryID INT PRIMARY KEY, SubCategoryName VARCHAR(100) NOT NULL) ENGINE=InnoDB;
CREATE TABLE UnitOfStock (UOMID INT PRIMARY KEY, UOMName VARCHAR(100) NOT NULL) ENGINE=InnoDB;
CREATE TABLE Items (
  CompanyID INT NOT NULL, ItemUID VARCHAR(20) NOT NULL, ItemName VARCHAR(255) NOT NULL, CategoryID INT NOT NULL, UOMID INT NOT NULL,
  SubCategoryID INT NULL, CurrentStock DECIMAL(18,4) NULL, UpdatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (CompanyID, ItemUID)
) ENGINE=InnoDB;

CREATE TABLE Employees (
  CompanyID INT NOT NULL,
  EmployeeUID VARCHAR(20) NOT NULL,
  EmployeeName VARCHAR(150) NOT NULL,
  Email VARCHAR(255) NOT NULL,
  Department VARCHAR(100) NULL,
  Designation VARCHAR(100) NULL,
  Phone VARCHAR(30) NULL,
  IsActive TINYINT(1) NOT NULL DEFAULT 1,
  OwnerUserID INT NOT NULL,
  CreatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UpdatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (CompanyID, EmployeeUID),
  UNIQUE KEY UQ_Employees_Email (CompanyID, Email),
  CONSTRAINT FK_Employees_Company FOREIGN KEY (CompanyID) REFERENCES Companies (CompanyID)
) ENGINE=InnoDB;
--   SHOW CREATE TABLE Employees;
--
-- If an ALTER fails with "Duplicate column name", it was already run.
-- To undo:
--   ALTER TABLE InspectionResults DROP COLUMN ObservedRemark;
--   ALTER TABLE InspectionReports DROP INDEX IX_IIR_ReviewerEmail,
--     DROP COLUMN InspectionRemark, DROP COLUMN ReviewerEmployeeUID, DROP COLUMN ReviewerName,
--     DROP COLUMN ReviewerEmail, DROP COLUMN ReviewStatus, DROP COLUMN ReviewerRemark,
--     DROP COLUMN ReviewedAt, DROP COLUMN ReviewEmailSentAt;
--   DROP TABLE Employees;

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
