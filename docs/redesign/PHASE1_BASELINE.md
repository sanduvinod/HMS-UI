# Phase 1 baseline (in progress)

Status key: PASS / FAIL / PARTIAL / NOT TESTED. Only the first inventory step has been done. Nothing else in Phase 1 is complete.

## 1. Sidebar inventory (source: `hms-backend/Security/NavigationCatalog.cs`, 37 entries)

Hospital, in the sidebar: Dashboard; Patients; Appointments; OP billing; IP billing; Doctor workspace; Admissions & beds; Laboratory; Radiology; Pharmacy; Memberships; Nursing; Housekeeping; Doctors; Employees; Settings; Finance; Doctor payments; Tasks; Employee dashboard; MRD; Insurance / TPA; Operation theatre; Equipment.
Hospital, reachable but not in the sidebar: New registration; Book appointment; New admission; Add doctor; New employee.
Platform admin (7): Dashboard; Hospitals; Subscription plans; Subscriptions & history; Users & roles; Audit & activity logs; Settings.

Modules in your list that have no sidebar entry of their own: Reports (backend `ReportsController` exists), Analytics (backend `AnalyticsController`), IP Management and OP Management (probably Admissions and Appointments). To be confirmed against the routes, not assumed.
Modules in the app that were not in your list: Tasks, Employee dashboard, Insurance / TPA, Equipment.

## 2. Backend controllers found (29)

Access, Admissions, Analytics, Appointments, Auth, Beds, BillableServices, Consultations, Diagnostics, DiscountAuthorities, Doctors, Employees, Housekeeping, LabOrders, Medicines, Memberships, NotificationsAndFloors, Nursing, OpBilling, Operations (multi-controller file), Patients, Pharmacy, PharmacyMasters, Prescriptions, Reports, Rooms, Settings, Storage, SuperAdmin.

## 3. Global table standard (revised on your instruction; implemented, measured)

Your latest instruction replaced the earlier "expandable detail rows" choice: **laptop = every column visible, no scrolling; phone = the same full data table (all column headings and values), scrolling sideways inside the table is fine; never cards.**
The expandable-row code (`responsive-tables.ts`) was built, partly tested, then deleted. The card code (`stack-tables.ts`) was deleted too. Nothing replaces them in TypeScript; it is CSS only, in `src/styles/theme.css`:
- 640 to 1599px: the table fills its container, cells wrap, padding tightens (9px 8px, 13px text). Every column stays. Action buttons stay on one line.
- Below 640px: the table keeps its natural width and scrolls sideways inside its own container. The page never scrolls sideways.
- Laboratory keeps its own tablet rule (row number hidden between 640 and 1329px); that is the one place a column is hidden, and it is a running number, not record data. Decide whether to restore it.

Measured in the real browser on scratch data, 21 routes (Patients, Appointments, Employees, Doctors, Memberships, Admissions, OP billing, IP billing, Laboratory, Pharmacy, Radiology, Finance, Nursing, Housekeeping, MRD, Insurance, Operation theatre, Equipment, Tasks, Doctor payments, Employee dashboard). Each number is a table wider than its container; "page" is sideways scroll of the whole page.
| Width | Tables that scroll sideways | Page sideways scroll |
|---|---|---|
| 1920, 1600, 1440, 1366, 1280, 1024 | 0 | none |
| 768 | 1 (IP billing, 13px, inside the table) | none |
| 430, 360 | all of them, inside their own container (expected on phones) | none |
Nursing has no list table (nothing measured). At 1600 IP billing was 74px over until the compact range was extended from 1599px to 1799px; re-measured clean. The Laboratory order results table on a 360px phone is a real 4-column table (Parameter, Value, Unit, Manual flag) scrolling inside its container, page scroll 0.
Unit tests 24 of 24; production build succeeds.
NOT TESTED: tables with real multi-page data (scratch lists are large for Patients/Appointments but small for the others); sticky header or sticky first column while scrolling on phones; real touch swiping on a device; screens that only show a table after an action (dialogs, detail pages other than the Laboratory order); SuperAdmin tables; the IP billing 13px overflow at 768 (left as a contained scroll).

## 4. Not started

Screen and workflow inventory; API map; roles and permissions matrix (roles must come from the database, not be assumed); validation map; database relationships; technical debt; baseline backend and frontend test runs. Last known: frontend 29/29, backend 185/185 (the backend run was earlier and has not been repeated in this phase).
