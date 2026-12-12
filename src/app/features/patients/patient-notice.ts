import { Injectable } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class PatientNotice {
  private message = '';
  set(message: string) { this.message = message; }
  take() { const m = this.message; this.message = ''; return m; }
}
