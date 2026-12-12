import { Injectable, inject } from '@angular/core';
import { Actions, createEffect, ofType } from '@ngrx/effects';
import { Store } from '@ngrx/store';
import { EMPTY, catchError, debounceTime, distinctUntilChanged, exhaustMap, map, of, switchMap, withLatestFrom } from 'rxjs';
import { activityCenter } from '../../../core/services/activity-center';
import { PatientStore } from '../patient-store';
import { PatientsApiService } from '../services/patients-api.service';
import { PatientNotificationService } from '../services/patient-notification.service';
import { PatientActions } from './patient.actions';
import { selectPatientFilters } from './patient.selectors';

export const SEARCH_DEBOUNCE_MS = 350;

@Injectable()
export class PatientEffects {
  private readonly actions$ = inject(Actions);
  private readonly store = inject(Store);
  private readonly apiService = inject(PatientsApiService);
  private readonly notificationService = inject(PatientNotificationService);
  private readonly legacyPatientStore = inject(PatientStore, { optional: true });

  searchChanged$ = createEffect(() =>
    this.actions$.pipe(
      ofType(PatientActions.searchChanged),
      map(({ term }) => term.trim()),
      debounceTime(SEARCH_DEBOUNCE_MS),
      distinctUntilChanged(),
      map(term => PatientActions.loadPatients({ filters: { search: term, page: 1 } }))
    )
  );

  loadPatients$ = createEffect(() =>
    this.actions$.pipe(
      ofType(PatientActions.loadPatients),
      withLatestFrom(this.store.select(selectPatientFilters)),
      switchMap(([, filters]) =>
        this.apiService.getPatients(filters).pipe(
          map(response => PatientActions.loadPatientsSuccess({ response })),
          catchError(error => {
            const msg = this.notificationService.formatErrorMessage(error, 'Failed to load patients.');
            this.notificationService.showError(msg);
            return of(PatientActions.loadPatientsFailure({ error: msg }));
          })
        )
      )
    )
  );

  refreshPatients$ = createEffect(() =>
    this.actions$.pipe(
      ofType(PatientActions.refreshPatients),
      withLatestFrom(this.store.select(selectPatientFilters)),
      switchMap(([, filters]) =>
        this.apiService.getPatients(filters).pipe(
          map(response => PatientActions.refreshPatientsSuccess({ response })),
          catchError(error => {
            const msg = this.notificationService.formatErrorMessage(error, 'Failed to refresh patient list.');
            this.notificationService.showError(msg);
            return of(PatientActions.refreshPatientsFailure({ error: msg }));
          })
        )
      )
    )
  );

  loadPatientCount$ = createEffect(() =>
    this.actions$.pipe(
      ofType(PatientActions.loadPatientCount),
      switchMap(() =>
        this.apiService
          .getPatients({ search: '', gender: '', page: 1, pageSize: 1 })
          .pipe(
            map(response => PatientActions.loadPatientCountSuccess({ totalAll: response.totalAll ?? response.totalCount })),
            catchError(() => EMPTY)
          )
      )
    )
  );

  loadPatient$ = createEffect(() =>
    this.actions$.pipe(
      ofType(PatientActions.loadPatient),
      switchMap(({ apiId }) =>
        this.apiService.getPatientById(apiId).pipe(
          map(patient => PatientActions.loadPatientSuccess({ patient })),
          catchError(error =>
            of(PatientActions.loadPatientFailure({
              error: this.notificationService.formatErrorMessage(error, 'The patient could not be loaded.'),
            }))
          )
        )
      )
    )
  );

  loadHistory$ = createEffect(() =>
    this.actions$.pipe(
      ofType(PatientActions.loadHistory),
      switchMap(({ apiId }) =>
        this.apiService.getHistory(apiId).pipe(
          map(history => PatientActions.loadHistorySuccess({ history })),
          catchError(error =>
            of(PatientActions.loadHistoryFailure({
              error: this.notificationService.formatErrorMessage(error, 'The history could not be loaded.'),
            }))
          )
        )
      )
    )
  );

  registerPatient$ = createEffect(() =>
    this.actions$.pipe(
      ofType(PatientActions.registerPatient),
      exhaustMap(({ patient }) =>
        this.apiService.createPatient(patient).pipe(
          map(savedPatient => {
            activityCenter.push('Patients', `${savedPatient.name} registered as ${savedPatient.id}.`);
            this.notificationService.showSuccess(
              `Patient ${savedPatient.name} registered successfully with ID ${savedPatient.id}.`
            );
            this.legacyPatientStore?.upsertLocal(savedPatient);
            return PatientActions.registerPatientSuccess({ patient: savedPatient });
          }),
          catchError(error => {
            const errorMsg = this.notificationService.formatErrorMessage(
              error,
              `Registration of ${patient.name} could not be completed.`
            );
            this.notificationService.showError(errorMsg);
            return of(PatientActions.registerPatientFailure({ error: errorMsg }));
          })
        )
      )
    )
  );

  updatePatient$ = createEffect(() =>
    this.actions$.pipe(
      ofType(PatientActions.updatePatient),
      exhaustMap(({ patient }) => {
        const idToUpdate = patient.apiId || patient.id;
        return this.apiService.updatePatient(idToUpdate, patient).pipe(
          map(updatedPatient => {
            activityCenter.push('Patients', `${updatedPatient.name} details updated.`);
            this.notificationService.showSuccess(`Patient ${updatedPatient.name} updated successfully.`);
            this.legacyPatientStore?.upsertLocal(updatedPatient);
            return PatientActions.updatePatientSuccess({ patient: updatedPatient });
          }),
          catchError(error => {
            const errorMsg = this.notificationService.formatErrorMessage(
              error,
              `Changes to ${patient.name} could not be saved.`
            );
            this.notificationService.showError(errorMsg);
            return of(PatientActions.updatePatientFailure({ error: errorMsg }));
          })
        );
      })
    )
  );
}
