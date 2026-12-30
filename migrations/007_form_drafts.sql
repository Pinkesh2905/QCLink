-- ============================================================================
-- QCLink — Save Draft
-- A half-filled new form, kept so the person can finish and submit it later.
-- Run once against the shared "Vezapp" database. Running it changes nothing
-- else: it only creates one empty table. Until it has been run, "Save Draft"
-- says drafts are not switched on, and everything else works as before.
--
-- A draft is NOT a record. It gets no record number, moves no stock, changes no
-- status and sends no email; those happen only when it is submitted, through the
-- same checks as any new entry. It is visible only to the person who saved it.
-- ============================================================================

SET NAMES utf8mb4;

CREATE TABLE FormDrafts (
  DraftID INT NOT NULL AUTO_INCREMENT,
  CompanyID INT NOT NULL,
  UserID INT NOT NULL,
  ModuleCode VARCHAR(40) NOT NULL,
  Title VARCHAR(200) NOT NULL,
  -- what was typed into the form, as JSON
  FormData MEDIUMTEXT NOT NULL,
  CreatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UpdatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (DraftID),
  KEY IX_FormDrafts_Owner (CompanyID, UserID, ModuleCode, UpdatedAt),
  CONSTRAINT FK_FormDrafts_Company FOREIGN KEY (CompanyID) REFERENCES Companies (CompanyID)
) ENGINE=InnoDB;
