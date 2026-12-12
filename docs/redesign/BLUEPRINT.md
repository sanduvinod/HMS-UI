# HMS redesign blueprint, version 2 (for your approval; no implementation starts until you approve it)

Status: read-only audit plus verification of the points you raised. No code has changed since the table-standard work. Nothing is committed, pushed or deployed. Items marked **Measured** were counted or executed; **Reported** came from a registry or a document and was not run here; **To verify** is a Phase 0 task.

## 0. Your decisions, recorded

| # | Decision | How this blueprint applies it |
|---|---|---|
| 1 | Non-existent modules stay out of scope | Section 1 |
| 2 | Material: measure first, remove nothing yet | Section 9 |
| 3 | ECharts: compare, install nothing until approved | Section 10 |
| 4 | Foundation first, then Patients as the pilot, then every other module; preserve Laboratory and the table standard | Sections 5, 12 |
| 5 | Dev-only browser automation tool allowed, report package, version, licence | Section 11 |
| 6 | Test users only on disposable scratch databases | Section 13 |
| 7 | Synthetic bulk data allowed, document volume, method, cleanup | Section 13 |
| 8 | Hidden routes: investigate before deciding | Section 8 |
| 9 | Reconcile migrations; trace validation before claiming anything | Section 2 |
| 10 | Complete blueprint, then wait for approval | this document |
| 11 | Table scrolling and single-line rules | Section 5 (supersedes my earlier wrap-based table CSS) |

## 1. Scope: the repository is the source of truth

Not in the repository, therefore **not redesigned and not created**: Emergency, Payroll, Human Resources (beyond Employees), Purchase and Vendors, separate Pharmacy or Medical Inventory modules, a separate Analytics module (the landing Dashboard is the analytics screen), a separate Reports module (backend `ReportsController` exists; no screen of its own, **To verify** whether Finance or Dashboard surfaces it).
Existing and in scope: every route in section 8 (37 navigation entries, about 46 routes, 4 public auth screens).

## 2. Corrections to my first audit (verified)

**Migrations (my error: I searched the wrong folder).** Path: `hms-backend/Infrastructure/Migrations`. 46 migration classes (the latest `20261207120000_LiveRowCountIndexes`, `20261207100100_PlatformSettingsPermission`, `20261206170000_NotificationCompaction`) plus `AppDbContextModelSnapshot.cs` and a helper `PlatformPermissionMigrationSql.cs`. Discovery: `ServiceExtensions.cs:53` sets `MigrationsAssembly(typeof(AppDbContext).Assembly.FullName)`, so EF finds them in the API assembly. Application: `dotnet HMS.API migrate` (`Program.cs:8` calls `DatabaseMigrator.RunAsync`) is the deliberate deploy step; at start-up `DbInitializer` applies migrations automatically only in Development (`Database:ApplyMigrationsOnStartup`, default true there), otherwise it verifies the schema and refuses to start with a pending migration. A PostgreSQL advisory lock serialises concurrent migrations and start-up seeding. `/health/ready` reports pending migrations. Tests run `MigrateAsync` on a throwaway database. **Measured.**

**Backend validation (my error: I looked for the wrong mechanism).** There is no FluentValidation package and no DataAnnotations on DTOs. Validation is hand-written guard clauses in the services (513 `AppException` throw sites in `Services` and `Security`, for example `PatientsService` checks name, phone, age against date of birth and duplicate national id) which throw `AppException(statusCode, code, message)`; the API returns it as `{ code, message }` plus optional payload (for example `balanceDue`). The database adds its own enforcement through Fluent API rules in `AppDbContext` (lengths, required, indexes, uniques, foreign keys; about 387 rule lines) and `TenantModelRules` (hospital scoping, 55 query filters). So validation exists; its consistency across all 29 controllers and its coverage by tests are **To verify**, per module, in Phase 3. I make no claim of "missing validation".

## 3. Audit findings (updated)

| # | Finding | Evidence | Impact |
|---|---|---|---|
| F1 | 10+ list components load `patients/patient-list.css`, some also `patient-view.css` | `styleUrls` grep | Lists depend on Patients CSS; module CSS overrides with `!important` and `::ng-deep` |
| F2 | 29 templates configure `<p-table>` separately | grep | No shared table; behaviour fixed so far only through global CSS |
| F3 | 10 templates use raw `<table>` (invoices, print, results) | grep | Legitimate for print; others to review |
| F4 | Shared UI is thin: `page-header`, `state-block`, `lookup-select`, `pick-or-add`, `confirm-dialog`, `toast`, `dictation`, `indents`, 3 chart components. No shared search, filter bar, drawer, badge, form field or pagination | listing | Each module builds its own |
| F5 | Token file has colours, radius (12/8/6), control height (44/36), shadows, `--font`, gutter, sidebar and topbar sizes for 4 themes. **No type scale and no spacing scale tokens** | `tokens.css` | Typography and spacing are set ad hoc in 5,385 lines of global CSS plus component CSS |
| F6 | 179 hard-coded hex colours in component CSS and HTML (worst: pharmacy dashboard 11, patient list 8, housekeeping 7) | grep | Theme inconsistency |
| F7 | NgRx per feature (10+ reducers), 58 files inject the Store, 18 use signals | grep | Sound; mixed style |
| F8 | 53 `.subscribe(` calls vs 65 `takeUntilDestroyed` | grep | Leaks **To verify** per call |
| F9 | Charts are in-house (`bar-chart`, `donut-chart`, `rank-bars`); no line, area or stacked | listing | See section 10 |
| F10 | 5 frontend spec files (about 24 tests); backend 20+ test classes, last full run 185/185 | counts | Most modules have no frontend tests |
| F11 | `Operations` (693 ts + 1,040 html lines) serves Finance, Doctor payments, Tasks, Employee dashboard, MRD, Insurance, Theatre, Equipment | routes | Highest regression risk |
| F12 | Platform admin: 3,446 ts + 3,861 html lines, five large components with their own list patterns | sizes | Same standards apply |
| F13 | **Table CSS I wrote earlier violates your new rule 11**: between 640 and 1799px cells wrap (`white-space: normal !important`) and Laboratory's worklist wraps at every width | `theme.css`, `dx-board.css` | Must be redone under the single-line rule (section 5) |
| F14 | Known pending: patient pickers load the whole patient list; nursing/task pagination not adopted by the UI; logical-restore defect awaiting your approval | memory | Not caused by the redesign |

## 4. Design system specification

Keep the existing 4 themes (`light`, `dark`, `midnight`, `rose-gold`) and the semantic token names; extend, do not rename.

**Colour tokens (light theme values as they exist today; other themes override the same names):**
- Brand: `--primary #0a0a3c`, `--primary-hover #191957`, `--primary-soft #f1f5f9`, `--primary-contrast #fff`, `--primary-ring`; accent `--accent #0284c7` (+ soft), `--accent-indigo`, `--accent-purple`.
- Surfaces and ink: `--bg #f8fafc`, `--surface #fff`, `--surface-2 #f1f5f9`, `--surface-hover`, `--surface-elevated`, `--ink #0f172a`, `--ink-2 #334155`, `--muted #5b6b80`, `--text-disabled`, `--scrim`.
- Borders: `--border #e2e8f0`, `--border-strong`, `--border-soft`, `--divider`.
- Navigation: `--nav`, `--nav-2`, `--nav-text`, `--nav-muted`, `--nav-active`, `--nav-active-bg`, `--nav-hover-bg`, `--nav-border`.
- Status (each with `-hover`, `-soft`, `-border`): `--success #047857`, `--warning #b45309`, `--danger #b91c1c`, `--info #0369a1`, plus `--purple`.
- **To add:** `--table-header-bg`, `--table-row-hover`, `--table-stripe`, `--header-bg`, `--focus-ring` (single 2px ring colour, replacing the library defaults), `--link`, and `--on-*` pairs for every solid fill so contrast is a token property.
- Rule: no hex colour outside `tokens.css`. Enforced by a unit test that scans component CSS/HTML (fails on new hex; the 179 existing ones are fixed module by module and the test's allow-list shrinks).
- Contrast gate: 4.5:1 text, 3:1 UI, checked in all 4 themes with the audit script already in the repo (`scripts/ui-audit.js`).

**Typography (to add; none exists as tokens):** font stays Inter (`--font`). Scale: `--fs-xs 12`, `--fs-sm 13`, `--fs-md 14`, `--fs-lg 16`, `--fs-xl 18`, `--fs-2xl 22`, `--fs-3xl 28`; weights 400/500/600/700; line-heights 1.3 headings, 1.5 body. Roles: page title 22/700, section 16/700, card 14/600, label 12/600 uppercase-optional, input 14, table 13, numeric/financial `font-variant-numeric: tabular-nums` and right-aligned. Minimum rendered text 12px (already audited).

**Spacing, radius, shadow, size (to add spacing; others exist):** spacing `--sp-1 4`, `-2 8`, `-3 12`, `-4 16`, `-5 20`, `-6 24`, `-8 32`; radius 12/8/6 (existing); shadows xs to lg (existing); controls 44 (default) and 36 (compact), touch targets never below 36 and 44 on phone primary actions; gutter `clamp(16px, 2.6vw, 32px)` (existing).

**Breakpoints (one list, used by every component):** 360, 430 (phones), 640, 768 (tablet), 1024, 1280, 1366, 1600, 1920. Layout classes: phone below 640, tablet 640 to 1023, laptop 1024 to 1599, desktop 1600 and up. The sidebar is a drawer at 1023 and below, a 248px column above, with a 76px rail option (all existing). Content is fluid up to 1920px.

## 5. Data table standard (your rule 11)

| Viewport | Horizontal scroll | Cell content |
|---|---|---|
| Laptop and desktop (1024 and up) | **None** | single line; no hidden columns |
| Tablet (640 to 1023) | allowed when many columns | **single line**, no wrapping |
| Phone (below 640) | allowed (kept) | **single line**, no wrapping |
Never cards. All columns always present. Row height constant. The existing approved "full tables, no cards" standard is preserved.

How laptop fits without scroll **and** without wrapping or hiding: (a) column sizing from a declared per-column width/priority in the shared table component rather than from content; (b) compact density on laptop (cell padding 8px, 13px text); (c) long text columns (names, addresses, notes) use a single-line ellipsis with the full value in a tooltip/`title` and available in the row's view screen; numeric, date, id, status and action columns never truncate. This is "controlled truncation" and is a **judgement call I need confirmed (D9)**, because it is the only way to satisfy no-scroll plus no-wrap on a 1024 to 1366px screen when a table has 9 columns. **Measured today:** Patients natural width 1,162px, Employees 1,359px, Appointments 1,149px, IP billing 1,140px against a container of about 1,000 to 1,100px at 1366px, so without truncation or tighter sizing they will scroll. Below an agreed floor (proposal: 1024px) a contained scroll is the fallback; **D9 also asks for that floor.**

Remediation of my earlier work: replace the global wrap rules in `theme.css` (the 640 to 1799px block) and the Laboratory worklist wrap rules with the shared table component. Until then the current CSS (wrapping, no scroll on 21 routes at 1024 and up, measured) stays, because it is the verified behaviour you accepted earlier.

## 6. Shared component specifications

All are standalone components in `shared/ui`, token-only styling, unit-tested, with a visual reference page in the dev build.

| Component | Responsibility | Key contract |
|---|---|---|
| `hms-data-table` | Wraps PrimeNG table: column definitions (`key`, `label`, `width`, `align`, `priority`, `truncate`, `sortable`, `cell` template), server paging (`page`, `pageSize`, `total`, `sort`), selection, row actions slot, loading skeleton, empty state, error row with Retry, density, the section 5 rules, `aria` labels, keyboard row focus | inputs/outputs only; no HTTP inside |
| `hms-search` | Debounced (300ms) search input, clear button, label, min-length, `aria-live` result count | emits `query` |
| `hms-filter-bar` | Row of filters (select, date range, chips), Reset, applied-filter chips, collapses to a labelled panel on phone | filter model in, filter model out |
| `hms-status-badge` | One badge per status vocabulary (maps a status string to a semantic token pair and an icon so colour is never the only signal) | `status`, `domain` |
| `hms-form-field` | Label, control, hint, error text with `aria-describedby`, required marker, async-validation state | wraps any control |
| `hms-drawer` and `hms-dialog` | Focus trap, Escape, scrim, return-focus, width tokens, confirm variant (replaces the Material dialog use) | |
| `hms-kpi-grid` | Responsive `auto-fit` KPI tiles (never a scrolling rail), tile states loading/error | |
| `hms-date-range` | Presets plus custom range; Indian date format (dd/mm/yyyy) accepted as typed (replaces the unused Material date adapter) | |
| `hms-list-page` | Layout: page header, KPI strip, filter bar, table, pagination; replaces the borrowed `patient-list.css` | content projection |
| Kept as is | `page-header`, `state-block`, `toast`, `confirm-dialog`, `lookup-select`, `pick-or-add` | wrapped or restyled only with a documented reason |

## 7. Architecture decisions

1. Keep: standalone components, lazy routes built from the navigation table, NgRx per feature, PrimeNG, guards, interceptors, the backend permission model. No rewrite.
2. Add the shared components (section 6) before any module moves; migrate modules to them one at a time and delete borrowed CSS imports only when the last user has moved.
3. Split `Operations` into one component per module behind the same URLs and permissions, before redesigning those modules.
4. Forms: shared `hms-form-field` plus typed reactive forms; validation messages come from one map (`required`, `maxlength`, `pattern`, server `code`/`message`); the backend stays the authority and its `{code, message}` is shown inline.
5. State: keep NgRx for lists and detail caches; new view-only UI state uses signals.
6. API: no contract changes. Any backend change needs your approval with impact and tests first.
7. No new production dependency. Dev-only: section 11.

## 8. Complete route and screen inventory

Permission keys come from `NavigationCatalog.cs`; "(w)" means the route has an unsaved-changes guard. Status for every row today: **Not started**, except the Laboratory/Radiology screen (**Implemented, partly verified**).

| Area | Route | Screen | Permission | Notes |
|---|---|---|---|---|
| Auth | `/login`, `/superadmin/login`, `/forgot-password`, `/reset-password` | 4 auth screens | public | |
| Overview | `/` | Dashboard (server analytics) | dashboard.view | uses shared charts |
| Overview | `/dashboard/modules` | Module summary (legacy) | dashboard.view | see below |
| Front office | `/patients` | Patients list | patients.read | **pilot** |
| | `/patients/register` (w), `/patients/:id/edit` (w) | register / edit | patients.create, patients.update | |
| | `/patients/:id/view` | Patient view | patients.read | |
| | `/appointments`, `/appointments/book` (w), `/appointments/:id/view`, `/appointments/:id/reschedule` (w) | list, book, view, reschedule | appointments.read, appointments.update_status | edit/reschedule are real workflows: kept |
| | `/op-billing`, `/op-billing/new` (w), `/:id/view`, `/:id/invoice` | list, new bill, view, print | billing.read, billing.create | |
| | `/ip-billing`, `/ip-billing/:id/view`, `/:id/invoice` | list, view, print | admissions.read | |
| Operations | `/doctor-workspace` | Doctor workspace | consultations.read | |
| | `/admissions`, `/admissions/new` (w) | Admissions & beds, new admission | admissions.read, beds.read | |
| | `/laboratory`, `/radiology` | one shared screen (worklist, order, dialogs) | lab_orders.read | already redesigned |
| | `/pharmacy` (w) | Pharmacy (sales, indents, masters) | prescriptions.read, medicines.read | |
| | `/memberships` | Memberships | memberships.read | |
| | `/nursing` | Nursing | nursing.read | |
| Administration | `/housekeeping` | Housekeeping | housekeeping.read | |
| | `/doctors`, `/doctors/new` (w), `/:id/view`, `/:id/edit` (w) | list, form, view | doctors.read, doctors.manage | |
| | `/employees`, `/employees/new` (w), `/:id/view`, `/:id/edit` (w) | list, form, view | employees.read, employees.manage | |
| | `/settings`, `/settings/:tab` | Settings (roles, access, discount authorities, referral doctors, hospital config) | roles.read | tabs: **To verify** full list |
| Management | `/finance`, `/doctor-payments`, `/tasks`, `/employee-dashboard`, `/mrd`, `/insurance`, `/operation-theatre`, `/equipment` | 8 modules in one component today | finance.read, doctor_payments.read, work_tasks.*, employees.read, mrd.*, insurance.*, theatre.*, equipment.* | split first |
| Platform admin | `/superadmin`, `/hospitals`, `/hospitals/onboard`, `/plans`, `/subscriptions`, `/users`, `/audits`, `/settings` | 8 screens | platform.* | platform guard |
| Duplicate | `/superadmin/audit-logs` | same component as `/audits` | platform.audits.view | |

Hidden-route decisions (investigated, **Measured**):
- `/superadmin/audit-logs`: no references in the UI, backend or docs. The navigation and the API use `/audits`. Plan: make `/superadmin/audits` canonical and redirect `/superadmin/audit-logs` to it (keeps old bookmarks working).
- `/dashboard/modules`: reachable only by the "Module summary" link on the Dashboard; a backend audit document records that it was kept deliberately when the dashboard became server-aggregated, because the old page makes 37 API calls and 11.2 MB per load (it counts from full lists). Proposal: keep it until the Dashboard covers everything it shows (a gap analysis is a Phase 0 task), then decide; never delete it on the sidebar evidence alone.
- `edit` and `reschedule` routes: real workflows, kept.

## 9. Angular Material: measured usage

Material is imported in 6 files only: `app.config.ts`, `core/date-adapter.ts`, `shell.ts`, `confirm-dialog.ts`, `dictation.ts`, `toast.ts`. Uses:
- `MatDialog` for the confirm dialog (one component).
- `MatSnackBar` for toasts (one component).
- `<mat-icon>`: 15 uses in 3 files (shell, dictation, app config). The sidebar icons come from icon **names stored in the backend navigation catalogue** (`dashboard`, `group`, `biotech`...) rendered through Material Symbols. That font file is **4.0 MB** (`material-symbols-outlined-*.woff2` in `dist`), loaded for those 15 icons. PrimeIcons (88 KB woff) is already shipped for the rest of the UI.
- `GalenDateAdapter` and `provideNativeDateAdapter`: a Material date adapter that no Material datepicker uses (no `mat-datepicker` anywhere). **Appears to be dead code** (**To verify** that PrimeNG's datepicker does not read it).
- `@angular/cdk`: no direct imports (comes with Material).
- `azure-blue.css` prebuilt theme is added in `angular.json` (7 KB).
Overlap with PrimeNG: dialog, toast, icons, date handling are all available in PrimeNG. Conclusion: Material can probably be removed entirely, which also drops the 4 MB font, provided (1) the sidebar icon names in `NavigationCatalog.cs` are mapped to PrimeIcons (a frontend mapping table, **no backend change needed**), (2) `hms-dialog`/`toast` replace the two Material wrappers, (3) the date adapter is confirmed unused. Not removed now; it happens inside Stage 1 and 2 with tests, after your approval.

## 10. Charts: ECharts versus the in-house implementation

**Reported (npm registry, today):** `echarts` 6.1.0, licence Apache-2.0, depends on `zrender` 6.1.0 and `tslib`; the package unpacks to 60 MB (that is the package, not what ships).
**In-house today (Measured by inspection):** bar, donut and ranked bars; SVG/CSS; theme tokens; unit-tested model (`chart-model.spec.ts`). No line, area or stacked charts; tooltips and legends are basic.

| Criterion | In-house | ECharts | Status |
|---|---|---|---|
| Line, area, stacked | not available; each would be new code | built in | Reported |
| Angular compatibility | native | no official Angular wrapper from Apache; usable directly (`echarts.init` in a component) or via a community directive | Reported, **To verify** against Angular 22 in a spike |
| Responsive | CSS/SVG, works | `resize()` on container observer; needs a small wrapper | To verify |
| Tooltips and interaction | minimal | rich (tooltip, legend toggle, zoom, brush) | Reported |
| Accessibility | text alternatives already done (dashboard exposes per-day text) | has an `aria` option that generates a description; keyboard focus on points is limited | **To verify**; a data-table fallback beside each chart is required either way |
| Bundle size | negligible | large unless tree-shaken (import only used charts/components); **not measured** here | **Not measured** (needs a prototype, which needs your approval to install) |
| Maintenance, licence | ours | very active project, Apache-2.0 is permissive | Reported |
Recommendation (subject to your approval of a spike): do **not** adopt ECharts for everything. Keep the in-house components for bars and donuts, and run a time-boxed spike that adds ECharts, tree-shaken, only for line, area and stacked charts, and decide by measured gzip size, a11y check and theming in 4 themes. If the measured cost is too high, extend the in-house SVG components instead. I install nothing until you approve the spike.

## 11. Browser test tool (dev-only), recommendation

| Tool | Version | Licence | Dependencies | Notes |
|---|---|---|---|---|
| `@playwright/test` | 1.65.2 | Apache-2.0 | `playwright` 1.65.2; downloads browser binaries on first install, outside `node_modules` | multi-browser, built-in test runner, trace/screenshot, viewport emulation (fits the 10-width matrix), TypeScript |
| `cypress` | 16.5.0 | MIT | large binary | single browser engine family, own runner |
Recommendation: Playwright as a **devDependency only**, no paid service, no cloud runner. Registry data is **Reported**, installed size not measured. Install only after you approve this blueprint; I will report the exact package-lock diff.

## 12. Execution order

Stage 0 finish audit (per-screen endpoints, validation per module, roles from the scratch DB, subscription leaks, Material and date-adapter confirmation, `dashboard/modules` gap analysis, Settings tabs, Reports surface).
Stage 1 design system: tokens (type, spacing, table, focus), shared components with tests, hex-colour guard test, Material replacements, table component implementing section 5.
Stage 2 shell and navigation: grouped expandable sidebar, role/permission visibility, breadcrumbs, collapsed rail, PrimeIcons mapping, route redirects (audit URL), keyboard and screen-reader pass.
Stage 3 pilot: **Patients** (list, register, edit, view): full workflow tests against the scratch API, validation, permission and tenant checks, 10-width sweep, before/after, report. Gate: your review.
Stage 4 remaining modules, in this order: Appointments, OP billing, IP billing, Admissions & beds, Doctor workspace, Laboratory/Radiology (align to the new components, keep behaviour), Pharmacy, Nursing, Memberships, Housekeeping, Doctors, Employees, Settings, the 8 split operations modules, Platform admin. Each ends with its own report and gate.
Stage 5 dashboards and analytics on real API data, reconciled with API values; chart decision from section 10.
Stage 6 cross-module regression, tenant isolation, performance.
Stage 7 final audit and honest remaining-issues list.
Preserved throughout: Laboratory work (reviewed against the new components, not discarded), the full-tables-no-cards standard, notification restore documentation, existing security work.

## 13. Testing strategy

- Unit and component tests (Vitest, jsdom, already installed) for every shared component and each migrated screen's logic.
- Browser tests (Playwright, once approved) for each module's workflows against the scratch API, at the 10 widths; screenshots and console logs saved.
- Backend suite (185 tests) run before and after any stage that touches the API; no change without approval.
- Permission tests: non-admin roles created **only on a disposable scratch database** (a fresh database created for the purpose, never an existing local, staging or production one); roles taken from the permission catalogue, not invented; allowed, denied, direct URL, direct API and cross-hospital cases.
- Bulk data: synthetic only, generated by a documented script into a disposable scratch database; I will record volume, method and the cleanup command (drop the scratch database); no existing data touched.
- Table tests assert the section 5 rules mechanically at each width (no sideways scroll at 1024 and up, single-line cells, all columns present).
- Reporting: command, counts, failures, evidence; anything not executed stays NOT TESTED.

## 14. Risks and dependencies

1. Rule 11 (no scroll, no wrap, no hidden data on laptop) cannot be met for every table by CSS alone; needs D9.
2. Shared list CSS and the `Operations` component: one change can break many screens; mitigated by splitting and one-at-a-time migration.
3. Thin frontend tests: Stage 1 adds tests before modules move.
4. Removing Material touches the shell, toasts, confirm dialogs and navigation icons together; done as one tested step.
5. Scale: about 25 screens plus Platform admin; several working sessions.
6. Scratch data is small outside Patients and Appointments; large-data and paging checks depend on the approved synthetic data.
7. Dependencies on you: approval of this blueprint, D9, the ECharts spike, the Playwright install.

## 15. Decisions still needed from you

- **D9** Table rule 11 on laptop: confirm controlled single-line truncation (ellipsis plus tooltip, never for numbers, dates, ids, status or actions) and a floor width (proposal 1024px) below which a contained scroll is the fallback.
- **D10** Approve the ECharts spike (install, tree-shake, measure, decide) or skip line/area/stacked charts.
- **D11** Approve installing Playwright as a devDependency.
- **D12** Confirm the Material removal plan in section 9 (inside Stage 1 and 2, with tests).
- **D13** Confirm the `dashboard/modules` plan (keep until a gap analysis shows the Dashboard covers it) and the audit URL redirect.
- **Overall:** approve this blueprint so Stage 0 and 1 can begin.

## 16. Master checklist (per route)

Every row in section 8 starts at **Not started** and moves through In progress, Implemented, Functionally verified, Regression tested, Completed. The checklist file is created in Stage 0 from section 8 and updated after every stage. Today only `/laboratory` and `/radiology` are above Not started.

## 17. Authorization addendum (final master authorization; D1 to D13 approved)

- Approved: all of D1 to D13. D9 truncation applies to long descriptive text only (names, addresses, notes, descriptions); IDs, numbers, dates, statuses and actions never truncate; the full value is in an accessible tooltip. Tablet 640 to 1023 and phone below 640: contained horizontal scroll, single-line cells. Laptop and desktop 1024 and up: no horizontal table scroll.
- New table tests (viewport, column visibility, single-line cells) are required with the shared table component (Playwright).
- Material removal only after the replacement exists and regression passes. ECharts adoption depends on measured size, performance, accessibility and theme results. `/dashboard/modules` stays until compared with the Dashboard.
- Backend API contract changes: documented separately and approved by you before implementation. Internal frontend refactors proceed without per-component approval.
- Gates per module: A (UX), B (code quality: type check, lint, component/service tests), C (functionality and regression). Patients pilot review is a mandatory stop before Stage 5.
- Stage names now follow the authorization: 0 audit, 1 design system, 2 shell and navigation, 3 shared components, 4 Patients pilot, 5 remaining modules, 6 analytics, 7 cross-module regression, 8 final audit. (Section 12's order is superseded by this.)
- Tracker: `docs/redesign/TRACKER.md`.
- Reconciliation: repository contradicted the blueprint once more. The cash and closing reports (`/reports/cash`, `/reports/closings`) are consumed by the Finance module through `DailyClosing`, not by the legacy `/dashboard/modules`. ReportsController has exactly 3 endpoints. ESLint is not installed (no config, no devDependency): lint is **Blocked until a dev-only ESLint setup is added** (to be reported when done).
