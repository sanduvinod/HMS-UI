import { HmsIcon } from '../../../shared/ui/icon';
import { ChangeDetectionStrategy, ChangeDetectorRef, Component, DoCheck, HostListener, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { NotificationCenter, ServerNotification } from '../../services/notification-center';
import { Store } from '@ngrx/store';
import { PatientActions } from '../../../features/patients/store/patient.actions';
import { selectTotalAll } from '../../../features/patients/store/patient.selectors';
import { Select } from 'primeng/select';
import { FloatLabel } from 'primeng/floatlabel';
import { ApiSession, NavigationMenuItem } from '../../services/api-session';
import { HospitalConfig } from '../../services/hospital-config';
import { HospitalLogo } from '../../services/hospital-logo';
import { SCREENS, urlOf } from '../../navigation';
import { askThen } from '../../../shared/confirm';

@Component({
  selector: 'app-shell',
  imports: [HmsIcon, RouterOutlet, RouterLink, RouterLinkActive, FormsModule, Select, FloatLabel],
  templateUrl: './shell.html',
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class Shell implements DoCheck {
  readonly api = inject(ApiSession);
  readonly config = inject(HospitalConfig);
  readonly logo = inject(HospitalLogo);
  private readonly router = inject(Router);
  private readonly store = inject(Store);
  private readonly totalPatients = this.store.selectSignal(selectTotalAll);
  private patientCountRequested = false;
  readonly notes = inject(NotificationCenter);
  readonly urlOf = urlOf;
  navOpen = false;
  sidebarCollapsed = typeof matchMedia === 'function' && matchMedia('(min-width: 1024px) and (max-width: 1279.98px)').matches;
  search = '';
  usersMenuOpen = true;
  currentTheme: 'light' | 'dark' | 'midnight' | 'rose-gold' = 'light';
  themeMenuOpen = false;
  notificationsOpen = false;
  notificationModule = '';
  unreadOnly = false;
  section = 'Overview';
  parent: { label: string; url: string } | null = null;
  title = 'Dashboard';
  readonly notificationModules = ['Patients', 'Appointments', 'OP billing', 'IP billing', 'Admissions & beds', 'Laboratory', 'Radiology', 'Pharmacy', 'Nursing', 'Housekeeping', 'Memberships', 'Employees', 'Settings', 'Doctor payments', 'Tasks', 'MRD', 'Insurance / TPA', 'Operation theatre', 'Equipment'];

  constructor() {
    if (typeof matchMedia === 'function') {
      const band = matchMedia('(min-width: 1024px) and (max-width: 1279.98px)');
      const cdr = inject(ChangeDetectorRef);
      const sync = () => { this.sidebarCollapsed = band.matches; cdr.markForCheck(); };
      band.addEventListener('change', sync);
    }
    this.router.events.pipe(takeUntilDestroyed()).subscribe(e => { if (e instanceof NavigationEnd) this.updateTitle(e.urlAfterRedirects); });
    this.updateTitle(this.router.url);
    try {
      const saved = (localStorage.getItem('galen_theme') as any) || 'light';
      this.setTheme(saved, false);
    } catch {
      this.setTheme('light', false);
    }
  }

  setTheme(theme: 'light' | 'dark' | 'midnight' | 'rose-gold', save = true) {
    this.currentTheme = theme;
    this.themeMenuOpen = false;
    if (typeof document !== 'undefined') {
      document.documentElement.setAttribute('data-theme', theme);
    }
    if (save) {
      try { localStorage.setItem('galen_theme', theme); } catch {}
    }
  }

  patientCount = 0;
  private cachedSidebarSource: NavigationMenuItem[] | null = null;
  private cachedSidebarSections: Array<{ section: string; items: NavigationMenuItem[] }> = [];

  ngDoCheck(): void {
    this.logo.watch(this.config.hospital.logoUrl);
    if (!this.api.ready || !this.api.can('patients.read')) {
      if (this.patientCount !== 0) this.patientCount = 0;
      this.patientCountRequested = false;
      return;
    }
    if (!this.patientCountRequested) {
      this.patientCountRequested = true;
      this.store.dispatch(PatientActions.loadPatientCount());
    }
    const count = this.totalPatients();
    if (this.patientCount !== count) {
      this.patientCount = count;
    }
  }
  get notificationRows() { return this.notes.items; }
  get sidebarSections(): Array<{ section: string; items: NavigationMenuItem[] }> {
    const source = this.api.sidebarItems;
    if (source === this.cachedSidebarSource) return this.cachedSidebarSections;
    const groups = new Map<string, NavigationMenuItem[]>();
    for (const item of source) {
      const list = groups.get(item.section);
      if (list) list.push(item);
      else groups.set(item.section, [item]);
    }
    this.cachedSidebarSource = source;
    this.cachedSidebarSections = Array.from(groups.entries()).map(([section, items]) => ({ section, items }));
    return this.cachedSidebarSections;
  }

  canView(key: string) {
    return this.api.hasMenu(key);
  }

  initials(name: string) { return name.split(' ').filter(Boolean).slice(0, 2).map(s => s[0]).join(''); }

  searchPatients() {
    void this.router.navigate(['/patients'], { queryParams: this.search.trim() ? { q: this.search.trim() } : {} });
  }

  refresh() {
    const currentUrl = this.router.url;
    void this.router.navigateByUrl('/', { skipLocationChange: true }).then(() => {
      void this.router.navigateByUrl(currentUrl);
    });
  }

  signOut() {
    askThen('Sign out of the hospital workspace?', () => this.api.signOut('You have signed out.'));
  }

  toggleNotifications() {
    this.notificationsOpen = !this.notificationsOpen;
    if (this.notificationsOpen) {
      void this.notes.load();
      setTimeout(() => document.getElementById('notificationClose')?.focus());
    } else document.getElementById('notificationToggle')?.focus();
  }

  openNotification(n: ServerNotification) {
    this.notificationsOpen = false;
    void this.notes.open(n);
  }

  reloadNotifications() { void this.notes.load(); }

  private updateTitle(url: string) {
    const path = url.split('?')[0].replace(/^\//, '');
    this.parent = null;
    if (path === 'doctor-workspace/visit') {
      this.section = 'Hospital operations';
      this.parent = { label: 'Doctor workspace', url: '/doctor-workspace' };
      this.title = 'Patient visit';
      this.navOpen = false;
      return;
    }
    const patientPage = /^patients\/[^/]+\/(view|edit)$/.exec(path);
    if (patientPage) {
      this.section = 'Front office';
      this.parent = { label: 'Patients', url: '/patients' };
      this.title = patientPage[1] === 'view' ? 'View patient' : 'Edit patient';
      this.navOpen = false;
      return;
    }
    const apptPage = /^appointments\/[^/]+\/(view|reschedule)$/.exec(path);
    if (apptPage) {
      this.section = 'Front office';
      this.parent = { label: 'Appointments', url: '/appointments' };
      this.title = apptPage[1] === 'view' ? 'View appointment' : 'Reschedule appointment';
      this.navOpen = false;
      return;
    }
    const doctorPage = /^doctors\/[^/]+\/(view|edit)$/.exec(path);
    if (doctorPage) {
      this.section = 'Administration';
      this.parent = { label: 'Doctors', url: '/doctors' };
      this.title = doctorPage[1] === 'view' ? 'View doctor' : 'Edit doctor';
      this.navOpen = false;
      return;
    }
    const employeePage = /^employees\/[^/]+\/(view|edit)$/.exec(path);
    if (employeePage) {
      this.section = 'Administration';
      this.parent = { label: 'Employees', url: '/employees' };
      this.title = employeePage[1] === 'view' ? 'View employee' : 'Edit employee';
      this.navOpen = false;
      return;
    }
    const billingPage = /^op-billing\/(new|[^/]+\/view|[^/]+\/invoice)$/.exec(path);
    if (billingPage) {
      this.section = 'Front office';
      this.parent = { label: 'OP billing', url: '/op-billing' };
      this.title = billingPage[1] === 'new' ? 'New OP bill' : billingPage[1].endsWith('/invoice') ? 'Print invoice' : 'OP invoice';
      this.navOpen = false;
      return;
    }
    if (/^ip-billing\/[^/]+\/view$/.test(path)) {
      this.section = 'Front office';
      this.parent = { label: 'IP billing', url: '/ip-billing' };
      this.title = 'IP bill';
      this.navOpen = false;
      return;
    }
    const lookupPath = path.startsWith('settings/') ? 'settings' : path;
    const navMatch = (this.api.profile?.navigationMenu ?? []).find(m => m.path === lookupPath);
    if (navMatch) {
      this.section = navMatch.section;
      this.title = navMatch.label;
      this.navOpen = false;
      return;
    }
    const screen = SCREENS.find(s => s.path === lookupPath) ?? SCREENS[0];
    this.section = screen.section;
    this.title = screen.label;
    this.navOpen = false;
  }

  @HostListener('document:keydown', ['$event']) keys(e: KeyboardEvent) {
    if (!this.notificationsOpen) return;
    if (e.key === 'Escape') { this.toggleNotifications(); return; }
    if (e.key !== 'Tab') return;
    const nodes = Array.from(document.querySelectorAll<HTMLElement>('#notificationPanel button:not([disabled]),#notificationPanel input')).filter(n => n.getClientRects().length > 0);
    const first = nodes[0], last = nodes[nodes.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last?.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first?.focus(); }
  }
}
