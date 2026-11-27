-- ============================================================================
-- QCLink — Module access (which company / which users may use which module)
-- Run once against the shared "Vezapp" database, BEFORE (or right after) the app
-- version that reads these tables is deployed.
--
-- 1. CompanyModules: a module a company has been given, and whether every user of
--    that company may use it ('AllUsers') or only the users picked for it
--    ('SelectedUsers').
-- 2. UserModules: the picked users of a 'SelectedUsers' module.
--
-- No row in CompanyModules = the company does not have the module. Vezapp
-- platform admins always see every module.
--
-- EXISTING COMPANIES KEEP EVERYTHING: the INSERT at the bottom gives every company
-- that exists today all four current modules for all of its users, so nothing
-- changes for anyone until a Vezapp admin switches something off.
--
-- Safety net: if the app is deployed before this script is run, it falls back to
-- "every company has the four current modules" until the tables exist.
-- ============================================================================

SET NAMES utf8mb4;

CREATE TABLE CompanyModules (
  CompanyID INT NOT NULL,
  ModuleCode VARCHAR(40) NOT NULL,
  AccessMode VARCHAR(20) NOT NULL DEFAULT 'AllUsers',
  GrantedByUserID INT NULL,
  CreatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UpdatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (CompanyID, ModuleCode),
  CONSTRAINT FK_CompanyModules_Company FOREIGN KEY (CompanyID) REFERENCES Companies (CompanyID)
) ENGINE=InnoDB;

CREATE TABLE UserModules (
  UserID INT NOT NULL,
  ModuleCode VARCHAR(40) NOT NULL,
  CompanyID INT NOT NULL,
  GrantedByUserID INT NULL,
  CreatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (UserID, ModuleCode),
  KEY IX_UserModules_CompanyModule (CompanyID, ModuleCode),
  CONSTRAINT FK_UserModules_Company FOREIGN KEY (CompanyID) REFERENCES Companies (CompanyID)
) ENGINE=InnoDB;

-- Everyone who has the app today keeps all four modules, for all users.
INSERT INTO CompanyModules (CompanyID, ModuleCode, AccessMode)
SELECT c.CompanyID, m.ModuleCode, 'AllUsers'
FROM Companies c
CROSS JOIN (
  SELECT 'StoreMaster' AS ModuleCode
  UNION ALL SELECT 'QCMaster'
  UNION ALL SELECT 'InspectionReports'
  UNION ALL SELECT 'EmployeeMaster'
) m;

-- Check afterwards:
--   SELECT CompanyID, ModuleCode, AccessMode FROM CompanyModules ORDER BY CompanyID, ModuleCode;
--   (every company should show 4 rows, all 'AllUsers')
--
-- To undo:
--   DROP TABLE UserModules;
--   DROP TABLE CompanyModules;
