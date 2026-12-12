import { ApplicationConfig, ApplicationRef, ErrorHandler, inject, provideAppInitializer, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideHttpClient, withFetch, withInterceptors } from '@angular/common/http';
import { Router, provideRouter, withComponentInputBinding } from '@angular/router';
import { providePrimeNG } from 'primeng/config';
import { GalenThemePreset } from './core/theme.preset';
import { provideStore } from '@ngrx/store';
import { provideEffects } from '@ngrx/effects';
import { patientFeatureKey, patientReducer, PatientEffects } from './features/patients/store';
import { appointmentFeatureKey, appointmentReducer, AppointmentEffects } from './features/appointments/store';
import { doctorFeatureKey, doctorReducer } from './features/doctors/store/doctor.reducer';
import { employeeFeatureKey, employeeReducer } from './features/employees/store/employee.reducer';
import { EmployeeEffects } from './features/employees/store/employee.effects';
import { opInvoiceFeatureKey, opInvoiceReducer } from './features/op-billing/store/op-invoice.reducer';
import { ipBillFeatureKey, ipBillReducer } from './features/ip-billing/store/ip-bill.reducer';
import { IpBillEffects } from './features/ip-billing/store/ip-bill.effects';
import { bedFeatureKey, bedReducer } from './features/beds/store/bed.reducer';
import { BedEffects } from './features/beds/store/bed.effects';
import { hkFeatureKey, hkReducer } from './features/housekeeping/store/hk.reducer';
import { HkEffects } from './features/housekeeping/store/hk.effects';
import { settingsFeatureKey, settingsReducer } from './features/settings/store/settings.reducer';
import { SettingsEffects } from './features/settings/store/settings.effects';
import { clinicalFeatureKey, clinicalReducer } from './features/clinical/store/clinical.reducer';
import { ClinicalEffects } from './features/clinical/store/clinical.effects';
import { ClinicalStore } from './features/clinical/clinical-store';
import { ApiClinicalStore } from './features/clinical/clinical-api';
import { dxFeatureKey, dxReducer } from './features/pharmacy/indents/store/dx.reducer';
import { DxEffects } from './features/pharmacy/indents/store/dx.effects';
import { membershipFeatureKey, membershipReducer } from './features/memberships/store/membership.reducer';
import { pmFeatureKey, pmReducer } from './features/pharmacy/masters/store/pm.reducer';
import { PmEffects } from './features/pharmacy/masters/store/pm.effects';
import { stockFeatureKey, stockReducer } from './features/pharmacy/stock/store/stock.reducer';
import { StockEffects } from './features/pharmacy/stock/store/stock.effects';
import { pdFeatureKey, pdReducer } from './features/pharmacy/sales-dash/store/pd.reducer';
import { PdEffects } from './features/pharmacy/sales-dash/store/pd.effects';
import { MembershipEffects } from './features/memberships/store/membership.effects';
import { registerFeatureKey, registerReducer } from './features/operations/register-store/register.reducer';
import { RegisterEffects } from './features/operations/register-store/register.effects';
import { discountAuthorityFeature, DiscountAuthorityEffects } from './features/settings/discount-authorities/discount-authority.store';
import { OpInvoiceEffects } from './features/op-billing/store/op-invoice.effects';
import { DoctorEffects } from './features/doctors/store/doctor.effects';
import { GlobalErrorHandler } from './core/errors/global-error-handler';
import { Overlay } from './shared/ui/overlay';
import { routes } from './app.routes';
import { authInterceptor } from './core/interceptors/auth-interceptor';
import { duplicateSubmissionInterceptor } from './core/interceptors/duplicate-submission-interceptor';
import { errorInterceptor } from './core/interceptors/error-interceptor';
import { ApiSession, ui } from './core/services/api-session';
import { PatientStore } from './features/patients/patient-store';
import { AppointmentStore } from './features/appointments/appointment-store';
import { HospitalConfig } from './core/services/hospital-config';
import { InvoiceStore } from './features/op-billing/invoice-store';
import { InpatientStore } from './features/inpatient/inpatient-store';
import { PharmacyStore } from './features/pharmacy/pharmacy-store';
import { HousekeepingStore } from './features/housekeeping/housekeeping-store';
import { EmployeeStore } from './features/employees/employee-store';
import { MembershipStore } from './features/memberships/membership-store';
import { OperationsStore } from './features/operations/operations-store';
import { NursingStore } from './features/nursing/nursing-store';
import { startTableFit } from './core/layout/table-fit';
import { ApiPatientStore } from './features/patients/patients-api';
import { ApiAppointmentStore } from './features/appointments/appointments-api';
import { ApiInvoiceStore } from './features/op-billing/op-billing-api';
import { ApiInpatientStore } from './features/inpatient/inpatient-api';
import { ApiPharmacyStore } from './features/pharmacy/pharmacy-api';
import { ApiNursingStore, connectIndents } from './features/nursing/nursing-api';
import { ApiHousekeepingStore } from './features/housekeeping/housekeeping-api';
import { ApiMembershipStore } from './features/memberships/memberships-api';
import { ApiEmployeeStore } from './features/employees/employees-api';
import { ApiDoctorSync } from './features/settings/doctors-api';
import { ApiSettingsSync } from './features/settings/settings-api';
import { ApiOperationsStore } from './features/operations/operations-api';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    { provide: ErrorHandler, useClass: GlobalErrorHandler },
    provideRouter(routes, withComponentInputBinding()),
    provideHttpClient(withFetch(), withInterceptors([authInterceptor, duplicateSubmissionInterceptor, errorInterceptor])),
    providePrimeNG({
      theme: {
        preset: GalenThemePreset,
        options: {
          darkModeSelector: '[data-theme="dark"], [data-theme="midnight"]'
        }
      }
    }),
    provideStore({
      [patientFeatureKey]: patientReducer,
      [appointmentFeatureKey]: appointmentReducer,
      [doctorFeatureKey]: doctorReducer,
      [employeeFeatureKey]: employeeReducer,
      [opInvoiceFeatureKey]: opInvoiceReducer,
      [ipBillFeatureKey]: ipBillReducer,
      [bedFeatureKey]: bedReducer,
      [hkFeatureKey]: hkReducer,
      [settingsFeatureKey]: settingsReducer,
      [dxFeatureKey]: dxReducer,
      [clinicalFeatureKey]: clinicalReducer,
      [membershipFeatureKey]: membershipReducer,
      [pmFeatureKey]: pmReducer,
      [stockFeatureKey]: stockReducer,
      [pdFeatureKey]: pdReducer,
      [registerFeatureKey]: registerReducer,
      [discountAuthorityFeature.name]: discountAuthorityFeature.reducer,
    }),
    provideEffects(PatientEffects, AppointmentEffects, DoctorEffects, EmployeeEffects, OpInvoiceEffects, IpBillEffects, BedEffects, HkEffects, SettingsEffects, DiscountAuthorityEffects, DxEffects, ClinicalEffects, MembershipEffects, RegisterEffects, PmEffects, StockEffects, PdEffects),

    { provide: PatientStore, useFactory: () => new ApiPatientStore(inject(ApiSession)) },
    { provide: ApiDoctorSync, useFactory: () => new ApiDoctorSync(inject(ApiSession), inject(HospitalConfig)) },
    { provide: AppointmentStore, useFactory: () => new ApiAppointmentStore(inject(ApiSession), inject(PatientStore) as ApiPatientStore, inject(ApiDoctorSync)) },
    { provide: InvoiceStore, useFactory: () => new ApiInvoiceStore(inject(ApiSession), inject(PatientStore) as ApiPatientStore, inject(ApiDoctorSync)) },
    { provide: InpatientStore, useFactory: () => new ApiInpatientStore(inject(ApiSession), inject(PatientStore) as ApiPatientStore, inject(ApiDoctorSync)) },
    { provide: PharmacyStore, useFactory: () => new ApiPharmacyStore(inject(ApiSession), inject(PatientStore) as ApiPatientStore) },
    { provide: HousekeepingStore, useFactory: () => new ApiHousekeepingStore(inject(ApiSession), inject(InpatientStore) as ApiInpatientStore) },
    { provide: EmployeeStore, useFactory: () => new ApiEmployeeStore(inject(ApiSession)) },
    { provide: ClinicalStore, useFactory: () => new ApiClinicalStore(inject(ApiSession), inject(PatientStore) as ApiPatientStore, inject(ApiDoctorSync), inject(InpatientStore) as ApiInpatientStore) },
    { provide: MembershipStore, useFactory: () => new ApiMembershipStore(inject(ApiSession), inject(PatientStore) as ApiPatientStore) },
    { provide: OperationsStore, useFactory: () => new ApiOperationsStore(inject(ApiSession), inject(PatientStore) as ApiPatientStore, inject(EmployeeStore) as ApiEmployeeStore, inject(ApiDoctorSync)) },
    { provide: NursingStore, useFactory: () => new ApiNursingStore(inject(ApiSession), inject(InpatientStore) as ApiInpatientStore, inject(EmployeeStore) as ApiEmployeeStore) },

    provideAppInitializer(() => { startTableFit(); }),
    provideAppInitializer(async () => {
      const appRef = inject(ApplicationRef);
      const session = inject(ApiSession);
      const router = inject(Router);
      const config = inject(HospitalConfig);
      const overlay = inject(Overlay);

      let redrawScheduled = false;
      let redrawRunning = false;
      const runRedraw = () => {
        redrawScheduled = false;
        if (redrawRunning) return;
        redrawRunning = true;
        try {
          for (const c of appRef.components) {
            c.changeDetectorRef.detectChanges();
          }
        } finally {
          redrawRunning = false;
        }
      };
      ui.redraw = () => {
        if (redrawScheduled || redrawRunning) return;
        redrawScheduled = true;
        queueMicrotask(runRedraw);
      };
      const OVERLAYS = '.p-select-overlay, .p-multiselect-overlay, .p-autocomplete-overlay, .p-datepicker-panel, .p-cascadeselect-overlay, .p-treeselect-overlay';
      const OWNERS = 'p-select, p-multiselect, p-autocomplete, p-datepicker, p-cascadeselect, p-treeselect';
      const closeOutside = (e: Event) => {
        const target = e.target as Node | null;
        const open = document.querySelectorAll(OVERLAYS);
        if (!target || !open.length || [...open].some(o => o.contains(target))) return;
        document.querySelectorAll<HTMLElement>('[aria-expanded="true"][role="combobox"], input[aria-expanded="true"]').forEach(owner => {
          if (owner.closest(OWNERS)?.contains(target)) return;
          owner.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true }));
        });
        setTimeout(() => ui.redraw());
      };
      for (const type of ['pointerdown', 'mousedown', 'touchstart'] as const) {
        window.addEventListener(type, closeOutside, { capture: true, passive: true });
      }
      ui.toast = (message, type) => {
        const isError = type === 'error' || (!type && /error|failed|unavailable|timeout|timed out|could not|cannot|rejected|required|missing|invalid|must |select |enter |choose |please |check |not saved|not valid|unable|denied|expired|only /i.test(message));
        overlay.toast(message, isError ? 'error' : 'success');
        ui.redraw();
      };
      ui.error = message => ui.toast(message, 'error');
      ui.success = message => ui.toast(message, 'success');

      [PatientStore, ApiDoctorSync, AppointmentStore, EmployeeStore, InvoiceStore, InpatientStore, PharmacyStore, ClinicalStore,
        NursingStore, HousekeepingStore, MembershipStore, OperationsStore].forEach(token => inject(token as never));
      connectIndents(session, inject(InpatientStore) as ApiInpatientStore);
      session.onSignedIn(() => {
        const h = session.profile?.hospital;
        if (h) config.hospital = { ...config.hospital, name: h.name || config.hospital.name, address: 'Hospital code ' + (h.code || '') };
      });
      new ApiSettingsSync(session, config);

      session.onStateChange(() => {
        if (!session.ready && !router.url.startsWith('/login') && !router.url.startsWith('/superadmin/login')) {
          const currentPath = router.url && router.url !== '/' ? router.url : (typeof window !== 'undefined' ? window.location.pathname : '');
          const loginPath = currentPath.startsWith('/superadmin') ? '/superadmin/login' : '/login';
          const returnUrl = currentPath && currentPath !== '/' ? currentPath : undefined;
          void router.navigate([loginPath], { queryParams: returnUrl ? { returnUrl } : {} });
        }
      });

      const g = globalThis as { galenConfirm?: (message: string, onYes: () => void) => void; galenConfirmAsync?: (message: string) => Promise<boolean> };
      g.galenConfirm = (message, onYes) => {
        void overlay.confirm(message).then(ok => { if (ok) onYes(); ui.redraw(); });
      };
      g.galenConfirmAsync = message => overlay.confirm(message).then(ok => { ui.redraw(); return ok; });
      await session.init();
    }),
  ],
};
