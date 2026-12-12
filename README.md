# Galen HMS UI

Angular 22 standalone app (Angular Material, Angular Router, HttpClient). It talks to the Galen HMS API under `/api/v1`.

## Commands

| What | Command |
|---|---|
| Run in development (proxy to the API on http://localhost:5000) | `npx ng serve --port 4310` |
| Production build (output in `dist/hms`) | `npx ng build` |
| New component / service | `npx ng g c features/<name>` · `npx ng g s features/<name>/<name>-api` |

The whole system (database, API, UI) starts with `D:\hms-backend\scripts\start-local.ps1`.

## Structure

```
src/
  main.ts                 bootstrapApplication(App, appConfig)
  index.html, styles.css  page shell and global theme
  environments/           apiUrl per build (environment.development.ts is used by ng serve)
  app/
    app.ts/.html/.css     root component: <router-outlet>
    app.config.ts         router, HttpClient + interceptors, Material date handling, data stores, start-up wiring
    app.routes.ts         /login, then the shell with one guarded route per screen
    core/
      navigation.ts       every screen: key, URL, menu label, section, permissions
      services/           api-session (sign-in state, HttpClient calls), hospital-config (doctors, lists, hospital details),
                          activity-center (notifications), member-benefit, finance-sources (bills, accounts, cash in/out)
      date-adapter.ts     Material dates shown and typed as dd/mm/yyyy
      interceptors/       auth-interceptor (token), error-interceptor (401, expired subscription, password change)
      guards/             auth-guard (usable session), permission-guard (route data.permissions)
      layout/shell/       side menu, top bar, notifications, page outlet
    shared/
      confirm.ts          askThen / confirmAsk (in-app confirmation)
      api-format.ts       paise, local day, date-time input values
      confirm-dialog/     the confirmation dialog
      date-fields/        date-field, time-field, datetime-field (Material pickers bound to text values)
      dictation/          voice entry for registration
      indents/            indent requests panel (nursing, pharmacy, lab, radiology) and indent-store
      searchable-select/  type-to-search for every mat-select (attribute hmsSearchable)
      table/              rows and sortPage pipes, Material table re-exports
      toast/              saved/cancelled messages as a snack bar
    features/
      login/              sign-in, first-login password change, subscription expired
      patients/           patient-list, patient-register (also edit); patient-store, patients-api
      appointments/       appointment-list; appointment-store, appointments-api
      op-billing/         op-billing (bill, payment, OP billing list); billing-model, invoice-store, op-billing-api
      inpatient/          inpatient (beds, admissions, IP billing tabs); inpatient-model, inpatient-store, inpatient-api, bed-cleaning
      diagnostics/        diagnostics (laboratory and radiology, by URL); diagnostics-model, diagnostics-store, diagnostics-api
      pharmacy/           pharmacy (stock, dispensing, sales, returns); pharmacy-model, pharmacy-store, pharmacy-api
      clinical/           clinical (doctor workspace: consultations, discharge summaries); clinical-store, clinical-api
      nursing/            nursing (vitals, notes, handovers, care tasks, medication, indents); nursing-store, nursing-api (with indent sync)
      housekeeping/       housekeeping (cleaning tasks, checklist, photos, review); housekeeping-store, housekeeping-api
      memberships/        memberships (plans, purchase, renewal, cancellation); membership-model, membership-store, memberships-api
      employees/          employees (staff list, form, activation); employee-store, employees-api
      settings/           settings (doctors, hospital details, lists, sidebar access, categories, referrals) and access (roles & users); doctors-api, settings-api
      operations/         operations (finance, doctor payments, tasks, employee dashboard, MRD, insurance, theatre, equipment, by URL); operations-model, operations-store, operations-api
      dashboard/          dashboard (overview tiles and charts) with reports (financial summary, daily closing); reporting-store, reporting-api
```

## Migration

Phase 0 is done: routing, HttpClient, interceptors, guards, environments, the shell and the sign-in page follow the standard Angular layout, and every screen has its own URL.

Phase 1 is done: patients, appointments, OP billing and inpatient (admissions and IP billing) are feature components on their own routes. Each `*-store.ts` holds the data types and an in-memory store used by the specs; the app provides the `*-api.ts` store in its place (`app.config.ts`). A moved screen is created again each time you open it, so OP billing and patient registration ask before you leave with unsaved details.

Phase 2 is done: laboratory, radiology, pharmacy and the doctor workspace are feature components. Pharmacy asks before you leave with items in the dispensing draft.

Phase 3 is done: nursing, housekeeping and memberships are feature components, and the indents panel is a shared component. Bed cleaning requests go straight to the housekeeping store, so they reach housekeeping whichever screen is open.

Phase 4 is done: employees and settings (with roles & access) are feature components.

Phase 5 is done: the management screens and the dashboard with its reports are feature components, and the temporary workspace, `api-stores.ts`, `api.ts` and `patients.ts` are gone. Every screen is a lazy-loaded route.

The final clean-up is done: `src/` holds only `main.ts`, `index.html`, the environments and the global styles; everything else is in `src/app/core`, `src/app/shared` or a feature folder. Every component has its own `.ts`, `.html`, `.css` and `.spec.ts`, uses the `app-` selector prefix, and has no `Component` suffix (as `ng g c` generates). The shared configuration class is now `HospitalConfig`. Global styles stay in `src/styles/`; styles used by one screen only are in that screen's `.css`.
