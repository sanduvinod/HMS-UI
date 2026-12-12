# Roles, permissions and tenant isolation: audit results

Environment: disposable scratch API (port 5101) and scratch PostgreSQL only. All requests are real HTTP calls. The scratch user holds a role named "E2E Viewer" (permissions `patients.read`, `appointments.read`, `dashboard.view`), created through the access API; its password is generated and never printed. Commands: `npx playwright test e2e/rbac.spec.ts e2e/rbac-ui.spec.ts e2e/patients-security.spec.ts`.

## Method
1. `python endpoints.py` (kept outside the repo) statically inventories every controller action: **232 endpoints**, 169 with an explicit `[RequirePermission]`, 6 anonymous, 57 with no attribute that my parser could see. The result is saved as `e2e/api-endpoints.json`. Static parsing is only a worklist; the verdicts below come from live calls.
2. Live probes use that list.

## Results (executed)
| Check | Result |
|---|---|
| All 226 non-anonymous endpoints, no token | PASS: every one answered 401 (GET, POST, PUT, DELETE; JSON or empty multipart) |
| 163 endpoints needing a permission the scratch role lacks | PASS: all 163 answered 403 (includes upload endpoints, retried as multipart after a 415) |
| Same role on what it is granted | PASS: `GET /patients`, `GET /appointments` 200; `POST /patients` 403 (read-only cannot create) |
| 27 platform (`/superadmin/*`) endpoints, called by the narrow hospital user and by the hospital administrator | PASS: 0 of 54 calls got anything but 401/403 |
| The 23 GET endpoints with no visible permission attribute (settings, memberships, registers, floors, nursing indents, work-tasks, notifications, storage, billing services) called by the narrow role | PASS: all 403 except `/auth/me` and `/auth/navigation`, which are meant for any signed-in user. They are protected by something my parser does not see (policy or service-level check); the behaviour is fail-closed |
| Cross-hospital: hospital A reading, updating, deleting hospital B's patient; A's search never lists it | PASS (e2e/patients-security.spec.ts) |
| UI, read-only role: menu shows Dashboard, Patients, Appointments only; no Register or Edit buttons on Patients; no check-in, reschedule or cancel on Appointments | PASS |
| UI, read-only role: direct URLs `/patients/register`, `/doctors`, `/employees`, `/finance`, `/settings`, `/op-billing`, `/superadmin` do not render the screen and redirect | PASS |

## Not covered
- Every hospital-user module was tested for **one** narrow role, not for each real role or each action (approve, reject, cancel, export, print). Roles in the database: only "Hospital Administrator" (78 permissions) plus the scratch role.
- Cross-hospital isolation was tested for patients only. Other modules (appointments, billing, laboratory, files, reports, searches, background jobs) are covered by the backend suite (see below) but not by new live probes here.
- Permission cache behaviour after a role change, token expiry and refresh, field-level access, rate limiting, CORS and security headers: NOT TESTED.
- 403 proves the permission gate, not that every business-rule validation exists behind it.

## Backend suite (run now, `dotnet test HMS.Tests`)
**185 passed, 0 failed.** `SubscriptionExpiryConcurrencyTests.Concurrent_runs_raise_each_alert_once` had failed (1 of 2 rows counted). Cause: the test's SQL formatted `EndDate` in the DB session time zone while the notifier keys in UTC, so the key differed by a day on a non-UTC machine. Fixed in the test only (`at time zone 'UTC'`); the notifier is unchanged. Status: PASS.
