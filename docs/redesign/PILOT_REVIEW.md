# Patients pilot: review document

Scope: `/patients` (list), `/patients/register`, `/patients/:id/edit`, `/patients/:id/view`. Status values follow the ladder in TRACKER.md. Only executed checks are marked as passed.

## What changed
- The list table now uses the shared `hms-data-table` (real table at every width, server paging, sortable columns, `hmsCell` templates, skeleton / empty / error states). The page-level error is the shared `hms-state-block`.
- The stylesheet that eight other screens imported from `patient-list.css` through `styleUrls` (appointments, beds, clinical board, dx board, register board, OP billing, IP billing, pharmacy indents) is now one shared `src/styles/list-page.css`, wrapped in `:root` to keep its old specificity. Doctors, employees, housekeeping and the settings tabs use the same classes and now get them globally. A few CSS comments still mention the old file name.
- Hex colours in that sheet (10) are still tracked by `check:tokens`.
- Register, edit and view screens were not restructured: they already follow the shared labels, validation and layout (reviewed, see below).

## Executed evidence
| Check | Result |
|---|---|
| Unit tests | 34 of 34 pass |
| Production build | succeeds |
| `e2e/patients.spec.ts` (4) | list headers, 10 rows, search, reset, paging text, sort, register validation messages, create, find, view, edit, no scroll at 1366 |
| `e2e/patients-security.spec.ts` (2) | unauthenticated GET/POST on patients = 401; hospital A cannot GET, PUT or DELETE hospital B's patient (403 or 404) and never sees it in a search |
| `e2e/tables.spec.ts` | 10 of 10 widths over 20 routes in the full run (one later repeat of 1920px failed with a machine network suspension) |
| Screenshots | `docs/redesign/pilot/` (patients and register at 1366, 768, 390; six screens that shared the old stylesheet) |

## Defect found and fixed during the pilot
Moving the shared stylesheet from component scope to global changed specificity and made the `/doctors` table 17px wider than its container at 1024px. Wrapping the sheet in `:root` restored it (probe: scroll width equals client width). The table sweep caught it; no screen shipped with it.

## Not covered (say so plainly)
- A view-only role in the UI (Register and Edit hidden) was not exercised: needs a scratch role and login created through the access API. The guard is `api.can('patients.create'|'patients.update')`; the API enforcement is covered by the backend tests (185 of 185, run earlier in the project, not repeated now).
- Lint: ESLint is not installed.
- Real touch devices, screen-reader passes and keyboard-only walkthrough of the register form.
- Register and edit forms still use their own markup; `hms-form-field`, `hms-filter-bar`, `hms-kpi-grid` are not built yet, so the dashboard cards and filter bar on the list are the original markup.

## Decisions for the reviewer
1. Accept the shared components as the base for Stage 5, or request design changes first.
2. Build `hms-filter-bar`, `hms-kpi-grid` and `hms-form-field` now (recommended, small) or as each module needs them.
3. Create a scratch view-only role for a UI permission check.
