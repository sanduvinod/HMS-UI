import { Injectable, inject } from '@angular/core';
import { Actions, createEffect, ofType } from '@ngrx/effects';
import { Store } from '@ngrx/store';
import { catchError, debounceTime, distinctUntilChanged, exhaustMap, map, of, switchMap, tap, withLatestFrom } from 'rxjs';
import { ui } from '../../../core/services/api-session';
import { activityCenter } from '../../../core/services/activity-center';
import { EmployeeStore } from '../employee-store';
import { EmployeesHttpService } from '../services/employees-http.service';
import { EmployeeActions } from './employee.actions';
import { selectEmployeeFilters } from './employee.selectors';

export const EMPLOYEE_SEARCH_DEBOUNCE_MS = 350;

const message = (e: unknown, fallback: string) => (e as { message?: string })?.message || fallback;

@Injectable()
export class EmployeeEffects {
  private readonly actions$ = inject(Actions);
  private readonly store = inject(Store);
  private readonly api = inject(EmployeesHttpService);
  private readonly legacy = inject(EmployeeStore);

  searchChanged$ = createEffect(() =>
    this.actions$.pipe(
      ofType(EmployeeActions.searchChanged),
      map(({ term }) => term.trim()),
      debounceTime(EMPLOYEE_SEARCH_DEBOUNCE_MS),
      distinctUntilChanged(),
      map(term => EmployeeActions.loadEmployees({ filters: { search: term, page: 1 } }))
    )
  );

  load$ = createEffect(() =>
    this.actions$.pipe(
      ofType(EmployeeActions.loadEmployees, EmployeeActions.refreshEmployees),
      withLatestFrom(this.store.select(selectEmployeeFilters)),
      switchMap(([, filters]) =>
        this.api.getEmployees(filters).pipe(
          map(response => EmployeeActions.loadEmployeesSuccess({ response })),
          catchError(e => of(EmployeeActions.loadEmployeesFailure({ error: message(e, 'Employees could not be loaded.') })))
        )
      )
    )
  );

  loadOne$ = createEffect(() =>
    this.actions$.pipe(
      ofType(EmployeeActions.loadEmployee),
      switchMap(({ apiId }) =>
        this.api.getById(apiId).pipe(
          map(employee => EmployeeActions.loadEmployeeSuccess({ employee })),
          catchError(e => of(EmployeeActions.loadEmployeeFailure({ error: message(e, 'The employee could not be loaded.') })))
        )
      )
    )
  );

  loadHistory$ = createEffect(() =>
    this.actions$.pipe(
      ofType(EmployeeActions.loadHistory),
      switchMap(({ apiId }) =>
        this.api.getHistory(apiId).pipe(
          map(history => EmployeeActions.loadHistorySuccess({ history })),
          catchError(e => of(EmployeeActions.loadHistoryFailure({ error: message(e, 'The history could not be loaded.') })))
        )
      )
    )
  );

  add$ = createEffect(() =>
    this.actions$.pipe(
      ofType(EmployeeActions.addEmployee),
      exhaustMap(({ value, role }) =>
        this.api.create(value, role).pipe(
          map(r => EmployeeActions.saveSuccess({ employee: r.employee, issued: r.issued, message: 'Employee added with a ' + role.name + ' login.' })),
          catchError(e => of(EmployeeActions.saveFailure({ error: message(e, 'The employee could not be added.') })))
        )
      )
    )
  );

  update$ = createEffect(() =>
    this.actions$.pipe(
      ofType(EmployeeActions.updateEmployee),
      exhaustMap(({ apiId, value, previous, role }) =>
        this.api.update(apiId, value, previous, role).pipe(
          map(r => EmployeeActions.saveSuccess({ employee: r.employee, issued: r.issued, message: 'Employee details updated.' })),
          catchError(e => of(EmployeeActions.saveFailure({ error: message(e, 'The employee could not be updated.') })))
        )
      )
    )
  );

  status$ = createEffect(() =>
    this.actions$.pipe(
      ofType(EmployeeActions.changeStatus),
      exhaustMap(({ apiId, reason }) =>
        this.api.toggleStatus(apiId, reason).pipe(
          map(employee => EmployeeActions.saveSuccess({ employee, issued: null, message: `${employee.name} ${employee.active ? 'activated' : 'deactivated'}.` })),
          catchError(e => of(EmployeeActions.saveFailure({ error: message(e, 'The status could not be changed.') })))
        )
      )
    )
  );

  resetLogin$ = createEffect(() =>
    this.actions$.pipe(
      ofType(EmployeeActions.resetLogin),
      exhaustMap(({ employee }) =>
        this.api.resetLogin(employee).pipe(
          map(issued => EmployeeActions.saveSuccess({ employee, issued, message: 'New temporary password issued for ' + employee.name + '.' })),
          catchError(e => of(EmployeeActions.saveFailure({ error: message(e, 'The password could not be reset.') })))
        )
      )
    )
  );

  saved$ = createEffect(() =>
    this.actions$.pipe(
      ofType(EmployeeActions.saveSuccess),
      tap(({ message: text }) => {
        activityCenter.push('Employees', text);
        ui.toast(text);
        const legacy = this.legacy as EmployeeStore & { load?: () => Promise<void> };
        if (typeof legacy.load === 'function') void legacy.load();
      }),
      map(() => EmployeeActions.refreshEmployees())
    )
  );

  failed$ = createEffect(
    () => this.actions$.pipe(ofType(EmployeeActions.saveFailure), map(({ error }) => ui.toast(error, 'error'))),
    { dispatch: false }
  );
}
