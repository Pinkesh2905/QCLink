# Task: add 3 Breakdown modules to QCLink

Add three modules to the existing QCLink app: **Breakdown Request**, **Breakdown Completion** and **Breakdown Analysis**. The flow is Request → Completion → Analysis.

## Before writing code

Read how the existing Machine Master, Maintenance Planning, Maintenance Reporting, Store Master and Employee Master modules are built. Reuse their patterns for database tables and migrations, company scoping, roles and permissions, audit log, UID generation, list page (title, subtitle, status chips, search, sortable columns, record count, Export, New button), form cards, searchable pickers, repeatable rows (as in "Spares Used") and responsive layout. Add the three modules to the sidebar after Maintenance Reporting. Then show me a short plan before you change anything.

Legend below: **R** = required, **RO** = read only (auto-filled), **stored** = saved in the database but not shown on the form.

Dates cannot be later than today wherever "max today" is written. Times are HH:mm. Attachments accept images (camera or gallery), videos and documents, up to 10 files unless stated.

---

## Module 1: Breakdown Request / No Prod (route `breakdown-request`)

Form ref no: `F/ MNT /01/A`. UID: `BDRUID`, prefix `BDREQ`, auto, starts at 1.

| # | Field | Type | Rules |
|---|---|---|---|
| 1 | Entry Of | select, R | Breakdown / Self Resolved / No Production |
| 2 | Select Machine | picker from Machine Master, R | Show machine name and department. Sort by machine name |
| 3 | Department | RO | From the selected machine |
| 4 | Criticality | multi-select, R | Normal / Urgent. Show only when Entry Of = Breakdown |
| 5 | Date | date, R | max today |
| 6 | Start Time | time, R | |
| 7 | Shift | select, R | Shift 1 / Shift 2 / Shift 3 |
| 8 | End Time | time, R | Show only when Entry Of is Self Resolved or No Production |
| 9 | Maintenance Person Arrival Date | date | Show only on an existing record with status Submitted. max today |
| 10 | Maintenance Person Arrival Time | time | Same condition as 9 |
| 11 | Reasons for No Production | select, R | Show only when Entry Of = No Production. Options listed below |
| 12 | Other Reason | text | Show only when reason = Other |
| 13 | Nature of Breakdown / Problem / No Production Remark | textarea, R | |
| 14 | Raised By | picker from Employee Master, R | Sort by name |
| 15 | Attachment | files | |
| 16 | Consider BD Under Date | calculated, RO, DD-MM-YYYY | If Start Time is earlier than the Request day cut-off (default 07:00), Date minus 1 day, else Date |
| 17 | Duration for Self Resolved & No Production (minutes) | calculated, RO | Breakdown: 0. Else End Time minus Start Time; if Start is later than End, add 1440 (crosses midnight) |

Reason options: Box Fallen on Line, Chill Preparation, Core Shortage, Heat Code Time, Hoist Breakdown, Knockout Hold, Line is Full, Manpower Late Arrival, Manpower Shortage, Material Shortage, Metal Delay, MHS Breakdown, No Power/Electricity, No Production Schedule, Pattern Change Time, Pattern Shop Delay, Punchut Breakdown, Sand Delay, Sand Plant Breakdown, Sand Shortage, Other.

Stored: machine record ID, MUID, machine name, machine identification no, department, raised-by name, under-date in database format. (The source app also copies a Sub Department from the machine. Add it only if Machine Master already has one.)

Criticality here (Normal / Urgent) is separate from Machine Criticality in Machine Master. Do not mix them.

**Statuses:** Submitted (blue), Completed (green). Every new request is **Submitted**, whatever its Entry Of. This module runs nothing on save: no status automation, no notification, no email. Only Breakdown Completion changes the status.

---

## Module 2: Breakdown Completion (route `breakdown-completion`)

Form ref no: `F/ MNT /01/B`. UID: `BDCUID`, prefix `BDC`.

### Section: Breakdown Details

| # | Field | Type | Rules |
|---|---|---|---|
| 1 | Category | select, R | Electrical / Mechanical |
| 2 | BD Completion Date | date, R | max today |
| 3 | Work Start Time | time, R | |
| 4 | BD Completion Time | time, R | |
| 5 | Select Breakdown Request | picker, R | Only requests with Entry Of = Breakdown **and** status Submitted. List shows BDRUID, machine name, date |
| 6 | Department | RO | From request |
| 7 | BDReq Attachment | files, RO | Request's attachment |
| 8 | Maintenance Done By | picker from Employee Master, R | Sort by name |
| 9 | Breakdown Description | textarea, R, RO | Request's "Nature of Breakdown" |
| 10 | Breakdown Details (read-only summary table) | display | Breakdown Start Date, Breakdown Start Time, Shift, Department, Criticality, Machine Name, Machine Identification No, Breakdown Description |
| 11 | Breakdown Completion Remark | textarea, R | |
| 12 | Remark | textarea | |
| 13 | Machine Condition | chips, R | Machine OK / Machine Not Repairable |
| 14 | CBDCompleteUDate | calculated, RO | If BD Completion Time is earlier than the Completion day cut-off (default 08:00), Completion Date minus 1 day, else Completion Date |
| 15 | BD Duration (minutes) | calculated, RO | (Completion date + completion time) minus (request date + request start time), in minutes |
| 16 | Breakdown Attachment | files | |

Validation: if BD Duration is below 0, block saving with an error.

Stored from the request: request record ID, BDRUID, sub department (if present), machine name, machine identification no, request date, start time, shift, criticality, request under-date, maintenance person arrival date and time.

### Section: Spares Used (repeatable, max 10 rows)

| Field | Type |
|---|---|
| SrNo | auto |
| Select Spare | picker from Store Master (show item name, sort by name); store item UID and name |
| Qty Used | number, greater than 0 when a spare is selected |
| Spare Attachment | files |

The section is optional.

**Statuses:** Submitted (blue), In Progress (red-orange), Analysis Done (green). New completion = Submitted.

**On save:** set the linked request to **Completed**.

**Stock:** deduct each spare's Qty Used from that item's stock in Store Master.
- New completion: subtract Qty Used.
- Edit: apply only the difference between the old and new quantity. If the item in a row changes, add the old quantity back to the old item and subtract from the new one.
- Row removed or completion deleted: add the quantity back.

Save the completion, the request status and the stock change in one database transaction.

---

## Module 3: Breakdown Analysis (route `breakdown-analysis`)

Form ref no: `F/ MNT /01/C`. UID: `BDAUID`, prefix `BDA`.

### Section: Breakdown Details

| # | Field | Type | Rules |
|---|---|---|---|
| 1 | Analysis Status | select, R | In Progress / Analysis Done |
| 2 | Select Breakdown | picker, R | Completions with status Submitted. List shows completion date and breakdown description |
| 3 | BDReqDate | RO | From completion |
| 4 | BD Start Time | RO | |
| 5 | BD Duration (minutes) | RO | |
| 6 | Remark | RO | Completion's "Remark" |
| 7 | Attachment | files, RO | Completion's BDReq Attachment |
| 8 | Machine Condition | RO | Help text: "If not repairable, send a request" |
| 9 | Employee Name | RO | Maintenance Done By |
| 10 | Work Start Time | RO | |
| 11 | Breakdown Completion ID | RO | |
| 12 | Completion Date | RO | |
| 13 | BD Completion Time | RO | |
| 14 | Breakdown Description | RO | |
| 15 | Breakdown Completion Remark | RO | |
| 16 | Breakdown Analysis Remark | textarea, R | |
| 17 | What is Your Final Action | select, R | In Case of Spare Parts Replacement / In Case of No Spare Parts Replacement |

Stored: criticality, request date in database format, under-date, completion record ID, BDCUID.

### Section: Why Why Analysis

| Field | Type |
|---|---|
| Breakdown Physical Phenomenon | textarea, R |
| What was the symptom before Breakdown | textarea, R |
| Why 1, Why 2, Why 3, Why 4, Why 5 | textarea each |
| Root Cause is always one of the following reasons (select whichever is applicable) | select: Poor basic condition / Poor Operating Condition / Deterioration / Weak Design / Poor Skill / Repetitive Breakdown Observed / Other |
| Root Cause | textarea, R, show only when the select is Other |

### Section: Preventive Actions (repeatable, max 3 rows)

| Field | Type |
|---|---|
| SrNo | auto |
| Preventive Action Plan | textarea |
| Target Date for Preventive Action | date (future allowed) |
| Actual Date for Preventive Action | date |
| Responsible Person | picker from Employee Master; store the name too |
| Preventive Action Completion Details | textarea |
| Kaizen Attachment - Before | files, max 2 |
| Kaizen Attachment - After | files, max 2 |

**On save:** set the linked completion's status to the selected Analysis Status (In Progress or Analysis Done). An In Progress analysis is finished by editing the same record, not by creating a new one.

---

## Admin-editable settings

QCLink already lets an admin edit dropdown options and logic from the Admin Panel. Use that same mechanism for these modules, per company:
- Every dropdown, chip and multi-select option list above (the listed values are the defaults).
- The two day cut-off times, set separately: Request (default 07:00) and Completion (default 08:00).
- Other logic of the same kind that existing modules already expose to admins.

Some values drive logic: Entry Of = Breakdown, Reason = Other, Root Cause = Other, and the Analysis Status values. Match these by a stable internal key, not the label, so renaming an option does not break a rule, and do not let them be deleted.

---

## Rules for all three modules

- Every picker and query is limited to the logged-in user's company.
- One request can have only one completion; one completion only one analysis. Enforce this on the server, not only in the picker.
- Deleting a completion returns its request to Submitted. Deleting an analysis returns its completion to Submitted. Block deleting a request that has a completion, or a completion that has an analysis.
- When a row is removed from a repeatable section during edit, delete it from the database too.
- Validate required fields, conditional fields and the duration rule on the server as well. Hidden fields are not required.
- Auto-filled values are saved with the record, so later master changes do not alter old records.
- List columns:
  - Request: BDRUID, Date, Entry Of, Machine, Department, Shift, Criticality, Raised By, Status
  - Completion: BDCUID, Completion Date, BDRUID, Machine, Category, Done By, Duration (min), Status
  - Analysis: BDAUID, Completion Date, BDCUID, Machine, Analysis Status, Final Action
- Add tests for the status changes, the stock adjustments, both under-date calculations just before and at the configured cut-off, and durations that cross midnight.
