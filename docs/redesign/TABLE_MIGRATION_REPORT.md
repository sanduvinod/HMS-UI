# Legacy table removal and enterprise table standard — validation report

Scope: every PrimeNG `p-table` and hand-built list table in the application now renders through `hms-data-table`
(`src/app/shared/ui/data-table.ts`), with `hms-filter-bar`, `hms-kpi-grid` and `hms-state-block` where a screen has filters, figures or error states.
Nothing was committed, pushed or deployed. No backend, schema or API change.

## 1. Modules migrated
- Settings: Access (roles, audit trail), Referral doctors, Discount authorities, Service catalogue (hand table and custom pager removed).
- Platform admin: Hospitals, Plans, Users, Subscription history, Audit logs, Super-admin dashboard (2 tables).
- Memberships (members, plans), Housekeeping, Nursing (floors, care tasks, nursing record).
- Diagnostics: laboratory and radiology boards (worklist, ward requests, outside tests).
- Clinical board, Register boards (MRD, insurance, equipment ...), Operations (vendors, vendor bills, patient accounts, doctor entitlements, staff roster, employee tasks), Daily closing history.
- Pharmacy (ward requests, catalogue lists, sales/returns, stock), shared Indents, home dashboard (recent appointments, admissions), Doctor view (IP charges, server paging).

## 2. Files removed / dead code
- Removed from every migrated screen: `p-table` markup, `pTemplate`/`pSortableColumn`, custom skeleton rows, icon-field search boxes, hand-written pagers, `onLazyLoad` handlers, `track*` functions, unused PrimeNG imports (`TableModule`, `Skeleton`, `IconField`, `InputIcon`, `InputText` where unused).
- Removed 7 unused `skeletonRows` fields in earlier-migrated list components; `.svc-table` and the local `.status` rules in `service-catalogue.css`.
- Repository-wide search: no `<p-table`, `pSortableColumn` or `pTemplate` remains in any template; `TableModule` is imported only by `data-table.ts`.

## 3. Components reused / created
Reused: `DataTable` + `HmsCell`, `FilterBar`, `KpiGrid`, `StateBlock`. No new table component was needed.
Changed shared code: `filter-bar.ts` (actions column is full width on phones), `list-page.css` (records header wraps on phones), `dx-board.css` (tab counts), `table-fit.ts` (`features` is a truncatable header).

## 4. Functionality preserved
Search, filters, server and client sorting, paging, page size, CSV export, create/edit/view/delete/status buttons, permission gating (`canWrite`, `canWork`, `canManagePlans` ...), history dialogs, per-row note inputs and `<details>` history. Same store actions and API calls; the lazy screens translate `PageRequest` to the same page/sort parameters.
Row buttons are now text `pt-btn` buttons instead of icon-only ones (labels were added for accessibility).

## 5. Responsive (e2e/tables.spec.ts, 10 widths: 1920, 1600, 1440, 1366, 1280, 1024, 768, 430, 390, 360)
Passed at all 10 widths for 28 routes after two fixes found by the sweep: the records header and the filter-bar actions overflowed the page at 360–430 px. At 320 px no automated check was run (the sweep has no 320 width). Below 1024 px tables scroll inside their container; the page itself never scrolls sideways.

## 6. Light / dark
`e2e/table-a11y.spec.ts` runs 12 screens in light, dark, midnight and rose-gold (theme confirmed on `<html>`): contrast of header and body text at least 4.5:1, no problems found.

## 7. Accessibility
Automated: every header has `scope="col"`, every table has an accessible name, all in-table buttons and links are at least 24 px, sortable headers are keyboard-operable (Enter sets `aria-sort`). Not done: screen-reader testing and a manual keyboard walk-through of every dialog.

## 8. Unit tests
`ng test`: 37/37 passed (9 files).

## 9. E2E
See the run summary line at the end of this file. New: `lists.spec.ts` (diagnostics tabs; 20 routes: no table outside `hms-data-table`, no console error, no failed API call), `platform.spec.ts`, `table-a11y.spec.ts`. The only allowed resource error is the scratch hospital's missing logo (404 by design).

## 10. Remaining issues / blockers
- Intentional non-list tables kept as document layouts: invoice print and sheet tables, clinical print medicines, diagnostics result entry/report, pharmacy cart, OP bill form lines.
- Not tested: dialog create/edit/delete mutation flows on the migrated screens, per-role visibility beyond the earlier RBAC audit, 320 px width, row rendering for screens whose scratch data is empty (referrals, authorities, pharmacy indents show the empty state only).
- ESLint is not installed, so lint was not run.
- Memberships dashboard summary cards still use the old card markup (not a table).

## 11. Files
Modified about 113, created about 16 paths (new e2e specs, shared UI, docs), deleted 4 (`date-adapter.ts`, `patient-list.css`, `confirm-dialog.{html,ts}`, from earlier work) — see `git status`.

## 12. Legacy tables in targeted modules
None remain: confirmed by the repository search above and by the 20-route runtime check.

## Run summary
Final run (executed): `ng test` 37/37 passed; `npx playwright test` 79/79 passed (10.0 min, scratch API/DB). An earlier full run had 3 failures in the 360/390/430 px sweep; they were caused by this migration (records header and filter-bar actions overflowing the page), were fixed, and the sweep now passes. No pre-existing failures were seen.
