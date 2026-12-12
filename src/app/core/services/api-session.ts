import { HttpClient, HttpContext, HttpContextToken, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface PlatformBranding {
  platformName: string;
  organizationName: string;
  supportEmail: string;
  supportPhone: string;
  logoUrl?: string;
  heroHeadline?: string;
  heroDescription?: string;
}

export interface NavigationMenuItem {
  id: string;
  key: string;
  path: string;
  label: string;
  section: string;
  icon: string;
  sortOrder: number;
  showInSidebar: boolean;
  requiredPermissions: string[];
}

export interface AccessProfile {
  userId: string;
  username: string;
  email: string;
  isPlatformAdmin: boolean;
  mustChangePassword: boolean;
  hospital: { id: string; code: string | null; name: string | null } | null;
  subscription: { planName: string | null; status: string; startDateUtc: string | null; endDateUtc: string | null; gracePeriodEndUtc: string | null; isExpired: boolean } | null;
  department?: string | null;
  roles: string[];
  permissions: string[];
  navigationMenu?: NavigationMenuItem[];
}

export interface ApiError { status: number; code: string; message: string; body: unknown }

export const SKIP_AUTH = new HttpContextToken<boolean>(() => false);
export const SILENT_HTTP_ERROR = new HttpContextToken<boolean>(() => false);

export type ToastType = 'success' | 'error' | 'warning' | 'info';

export const ui = {
  redraw: () => {},
  toast: (_message: string, _type?: ToastType) => {},
  error: (message: string) => { ui.toast(message, 'error'); },
  success: (message: string) => { ui.toast(message, 'success'); },
};

@Injectable({ providedIn: 'root' })
export class ApiSession {
  private readonly http = inject(HttpClient);
  private accessToken = '';
  profile: AccessProfile | null = null;
  platformBranding: PlatformBranding = {
    platformName: '',
    organizationName: '',
    supportEmail: '',
    supportPhone: '',
    heroHeadline: 'Next-generation cloud OS for hospitals and clinics.',
    heroDescription: 'Enterprise multi-hospital platform delivering patient records, clinical workflows, diagnostics, inpatient beds, pharmacy, automated billing, and multi-tenant subscription management.',
  };
  notice = '';
  subscriptionExpired = false;
  private signedInListeners: Array<() => void> = [];
  private stateListeners: Array<() => void> = [];

  constructor() {
    this.restoreTokenOnly();
  }

  private static readonly IDLE_MS = 30 * 60_000;
  private static readonly RENEW_MS = 10 * 60_000;
  private static readonly RENEW_BELOW_MS = 20 * 60_000;
  private static readonly RENEW_GAP_MS = 60_000;
  private lastActivity = Date.now();
  private lastRenewed = Date.now();
  private guardTimer: ReturnType<typeof setInterval> | null = null;
  private activityBound = false;
  private renewing = false;

  private tokenMsLeft(): number | null {
    try {
      const part = this.accessToken.split('.')[1];
      const exp = JSON.parse(atob(part.replace(/-/g, '+').replace(/_/g, '/'))).exp;
      return typeof exp === 'number' ? exp * 1000 - Date.now() : null;
    } catch { return null; }
  }

  private needsRenewal(): boolean {
    const now = Date.now();
    if (now - this.lastRenewed < ApiSession.RENEW_GAP_MS) return false;
    const left = this.tokenMsLeft();
    return now - this.lastRenewed > ApiSession.RENEW_MS || (left !== null && left < ApiSession.RENEW_BELOW_MS);
  }

  private startSessionGuard() {
    if (typeof window === 'undefined') return;
    this.lastActivity = Date.now();
    this.lastRenewed = this.tokenMsLeft() !== null && (this.tokenMsLeft() as number) < ApiSession.RENEW_BELOW_MS ? 0 : Date.now();
    if (this.needsRenewal()) void this.renewToken();
    if (!this.activityBound) {
      this.activityBound = true;
      let lastCheck = 0;
      const onActivity = () => {
        if (!this.accessToken) return;
        const now = Date.now();
        this.lastActivity = now;
        if (now - lastCheck < 5_000) return;
        lastCheck = now;
        if (this.needsRenewal()) void this.renewToken();
      };
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && this.accessToken && this.needsRenewal()) void this.renewToken(); });
      for (const e of ['pointerdown', 'keydown', 'touchstart', 'scroll', 'wheel', 'mousemove']) window.addEventListener(e, onActivity, { passive: true, capture: true });
    }
    if (this.guardTimer) clearInterval(this.guardTimer);
    this.guardTimer = setInterval(() => {
      if (!this.accessToken) return;
      if (Date.now() - this.lastActivity > ApiSession.IDLE_MS) { this.signOut('You were signed out after 30 minutes of inactivity.'); return; }
      if (this.needsRenewal()) void this.renewToken();
    }, 30_000);
  }

  private stopSessionGuard() {
    if (this.guardTimer) { clearInterval(this.guardTimer); this.guardTimer = null; }
  }

  private async renewToken() {
    if (this.renewing || !this.accessToken) return;
    this.renewing = true;
    try {
      const res = await this.request<{ token: string }>('POST', '/auth/refresh');
      if (res?.token && this.accessToken) {
        this.accessToken = res.token;
        this.lastRenewed = Date.now();
        try { sessionStorage.setItem('hms_token', res.token); } catch {}
      }
    } catch {
    } finally {
      this.renewing = false;
    }
  }

  private restoreTokenOnly() {
    try {
      if (typeof window !== 'undefined' && window.sessionStorage) {
        sessionStorage.removeItem('hms_profile');
        const token = sessionStorage.getItem('hms_token');
        if (token) {
          this.accessToken = token;
        }
      }
    } catch {
    }
  }

  async init(): Promise<void> {
    this.restoring = !!this.accessToken;
    void this.loadPlatformBranding();
    if (!this.accessToken) return;
    try {
      const profile = await this.request<AccessProfile>('GET', '/auth/me');
      this.profile = profile;
      this.subscriptionExpired = !!profile.subscription?.isExpired;
      this.restoring = false;
      if (this.ready) this.signedInListeners.forEach(l => l());
      this.startSessionGuard();
      this.changed();
    } catch {
      this.restoring = false;
      this.accessToken = '';
      this.profile = null;
      try { sessionStorage.removeItem('hms_token'); } catch {}
      this.changed();
    }
  }

  async loadPlatformBranding(): Promise<void> {
    try {
      this.platformBranding = await this.request<PlatformBranding>('GET', '/auth/platform-branding', undefined, false);
      this.changed();
    } catch {
    }
  }

  hasMenu(key: string): boolean {
    const menu = this.profile?.navigationMenu;
    if (!menu || menu.length === 0) return false;
    return menu.some(m => m.key === key);
  }

  private cachedMenuSource: NavigationMenuItem[] | undefined;
  private cachedSidebarItems: NavigationMenuItem[] = [];

  get sidebarItems(): NavigationMenuItem[] {
    const menu = this.profile?.navigationMenu;
    if (menu === this.cachedMenuSource) return this.cachedSidebarItems;
    this.cachedMenuSource = menu;
    this.cachedSidebarItems = (menu ?? [])
      .filter(m => m.showInSidebar)
      .slice()
      .sort((a, b) => a.sortOrder - b.sortOrder);
    return this.cachedSidebarItems;
  }

  get token() { return this.accessToken; }
  get signedIn() { return !!this.profile; }
  get ready() { return !!this.profile && !this.profile.mustChangePassword && !this.subscriptionExpired; }
  can(...codes: string[]) {
    if (!this.profile) return false;
    if (this.profile.isPlatformAdmin) {
      if (!this.profile.hospital) {
        return codes.some(c => c.startsWith('platform.') || this.profile!.permissions.includes(c));
      }
      return true;
    }
    return codes.some(c => this.profile!.permissions.includes(c));
  }
  get isHospitalAdmin() { return !!this.profile?.hospital && (!!this.profile?.isPlatformAdmin || (this.can('roles.manage') && this.can('users.manage'))); }

  onSignedIn(listener: () => void) { this.signedInListeners.push(listener); }
  onStateChange(listener: () => void) { this.stateListeners.push(listener); }

  async login(username: string, password: string) {
    const body = await this.request<{ token: string; profile: AccessProfile }>('POST', '/auth/login', { username, password }, false);
    this.start(body.token, body.profile);
  }

  async superAdminLogin(username: string, password: string) {
    const body = await this.request<{ token: string; profile: AccessProfile }>('POST', '/auth/superadmin/login', { username, password }, false);
    this.start(body.token, body.profile);
  }

  async forgotPassword(identifier: string) {
    return await this.request<{ success: boolean; message: string; temporaryPassword?: string }>('POST', '/auth/forgot-password', { identifier }, false);
  }

  async resetPassword(identifier: string, resetToken: string, newPassword: string, confirmPassword: string) {
    return await this.request<{ success: boolean; message: string }>('POST', '/auth/reset-password', {
      identifier,
      resetToken,
      newPassword,
      confirmPassword,
    }, false);
  }

  async changePassword(currentPassword: string, newPassword: string) {
    const body = await this.request<{ token: string; profile: AccessProfile }>('POST', '/auth/change-password', { currentPassword, newPassword });
    this.start(body.token, body.profile);
  }

  async refreshProfile() {
    this.profile = await this.request<AccessProfile>('GET', '/auth/me');
    this.subscriptionExpired = !!this.profile.subscription?.isExpired;
    this.changed();
  }

  resume() {
    if (this.ready) this.signedInListeners.forEach(l => l());
    this.startSessionGuard();
    this.changed();
  }

  signOut(notice = '') {
    this.stopSessionGuard();
    this.accessToken = '';
    this.profile = null;
    this.subscriptionExpired = false;
    this.notice = notice;
    try {
      if (typeof window !== 'undefined' && window.sessionStorage) {
        sessionStorage.removeItem('hms_token');
        sessionStorage.removeItem('hms_profile');
      }
    } catch {}
    this.changed();
  }

  markSubscriptionExpired() { if (!this.subscriptionExpired) { this.subscriptionExpired = true; this.changed(); } }
  markPasswordChangeRequired() { if (this.profile && !this.profile.mustChangePassword) { this.profile.mustChangePassword = true; this.changed(); } }

  private start(token: string, profile: AccessProfile) {
    this.accessToken = token;
    this.profile = profile;
    this.notice = '';
    this.subscriptionExpired = !!profile.subscription?.isExpired;
    try {
      if (typeof window !== 'undefined' && window.sessionStorage) {
        sessionStorage.setItem('hms_token', token);
        sessionStorage.removeItem('hms_profile');
      }
    } catch {}
    if (this.ready) this.signedInListeners.forEach(l => l());
    this.changed();
  }

  private restoring = false;

  private changed() {
    if (!this.restoring) this.stateListeners.forEach(l => l());
    ui.redraw();
  }

  async request<T>(method: string, path: string, body?: unknown, authenticated = true): Promise<T> {
    try {
      return await firstValueFrom(this.http.request<T>(method, environment.apiUrl + path, {
        body: body ?? null,
        context: new HttpContext().set(SKIP_AUTH, !authenticated),
        responseType: 'json',
      }));
    } catch (e) {
      throw toApiError(e);
    }
  }

  async upload(file: File, folder: string): Promise<{ fileKey: string; fileName: string; contentType: string }> {
    const form = new FormData();
    form.append('file', file, file.name);
    form.append('folder', folder);
    try {
      return await firstValueFrom(this.http.post<{ fileKey: string; fileName: string; contentType: string }>(environment.apiUrl + '/storage/upload', form));
    } catch (e) {
      throw toApiError(e);
    }
  }

  async blob(path: string, silent = false): Promise<Blob> {
    try {
      return await firstValueFrom(this.http.get(environment.apiUrl + path, { responseType: 'blob', context: new HttpContext().set(SILENT_HTTP_ERROR, silent) }));
    } catch (e) {
      throw toApiError(e);
    }
  }
}

export function toApiError(e: unknown): ApiError {
  if (!(e instanceof HttpErrorResponse)) return { status: 0, code: 'UNKNOWN', message: 'Something went wrong. Please try again.', body: null };
  if (e.status === 0) return { status: 0, code: 'NETWORK', message: 'Unable to connect to the server. Please check your network connection and try again.', body: null };
  const payload = (e.error && typeof e.error === 'object' ? e.error : {}) as { code?: string; message?: string };
  const code = payload.code || (e.status === 401 ? 'UNAUTHENTICATED' : 'HTTP_' + e.status);

  let message = payload.message;
  if (!message) {
    switch (e.status) {
      case 401:
        message = 'Invalid username or password, or your session has expired. Please sign in again.';
        break;
      case 403:
        message = 'You do not have permission to access or modify this record.';
        break;
      case 404:
        message = 'The requested record or resource could not be found.';
        break;
      case 409:
        message = 'A record with matching details already exists. Please verify and try again.';
        break;
      case 422:
        message = 'Please correct the highlighted fields and try again.';
        break;
      case 429:
        message = 'Too many requests were sent. Please wait a moment before trying again.';
        break;
      case 500:
        message = 'An internal server error occurred while processing your request. Please try again or contact support.';
        break;
      case 502:
      case 503:
      case 504:
        message = 'The hospital service is temporarily unavailable or restarting. Please try again in a few moments.';
        break;
      default:
        message = 'An unexpected error occurred. Please try again.';
        break;
    }
  }

  return { status: e.status, code, message, body: e.error };
}

export function errorMessage(e: unknown) {
  return (e as ApiError)?.message || 'Something went wrong. Try again.';
}
