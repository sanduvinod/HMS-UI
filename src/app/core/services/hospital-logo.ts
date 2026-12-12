import { Injectable, inject } from '@angular/core';
import { ApiSession, ui } from './api-session';

@Injectable({ providedIn: 'root' })
export class HospitalLogo {
  private readonly api = inject(ApiSession);
  src = '';
  private lastSeen: string | undefined;

  constructor() {
    this.api.onSignedIn(() => void this.refresh());
    if (this.api.ready) void this.refresh();
  }

  watch(logoValue: string | undefined) {
    const v = logoValue ?? '';
    if (this.lastSeen === undefined) { this.lastSeen = v; return; }
    if (v !== this.lastSeen) { this.lastSeen = v; void this.refresh(); }
  }

  async refresh() {
    const hospital = this.api.profile?.hospital;
    this.release();
    if (!hospital) { ui.redraw(); return; }
    try {
      const blob = await this.api.blob('/settings/hospital-logo', true);
      this.src = URL.createObjectURL(blob);
    } catch {
      this.src = '';
    }
    ui.redraw();
  }

  private release() {
    if (this.src) URL.revokeObjectURL(this.src);
    this.src = '';
  }
}
