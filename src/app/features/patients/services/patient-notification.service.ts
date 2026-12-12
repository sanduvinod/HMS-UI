import { Injectable } from '@angular/core';
import { ui } from '../../../core/services/api-session';

@Injectable({ providedIn: 'root' })
export class PatientNotificationService {
  showSuccess(message: string): void {
    if (!message) return;
    ui.toast(message);
  }

  showInfo(message: string): void {
    if (!message) return;
    ui.toast(message);
  }

  showWarning(message: string): void {
    if (!message) return;
    ui.toast(message);
  }

  showError(error: unknown, fallbackMessage = 'An unexpected error occurred. Please try again.'): void {
    const message = this.formatErrorMessage(error, fallbackMessage);
    ui.toast(message);
  }

  formatErrorMessage(error: unknown, fallback: string): string {
    if (!error) return fallback;

    if (typeof error === 'string') {
      return error;
    }

    const err = error as { status?: number; code?: string; message?: string; error?: any; body?: any };

    if (err.status === 0 || err.code === 'NETWORK') {
      return 'The hospital server could not be reached. Check your network connection and try again.';
    }

    if (err.status === 400) {
      const serverMsg = err.message || err.body?.message || err.error?.message;
      if (serverMsg && typeof serverMsg === 'string') {
        return serverMsg;
      }
      return 'Please check the form for invalid or missing patient details.';
    }

    if (err.status === 401 || err.code === 'UNAUTHENTICATED') {
      return 'Your session has expired. Please sign in again to continue.';
    }

    if (err.status === 403) {
      return 'You do not have permission to perform this patient management action.';
    }

    if (err.status === 404) {
      return 'The requested patient record could not be found.';
    }

    if (err.status === 409) {
      const serverMsg = err.message || err.body?.message || err.error?.message;
      return serverMsg || 'A patient with matching identification or details already exists.';
    }

    if (err.status === 500) {
      return 'Server error occurred while processing patient records. The engineering team has been alerted.';
    }

    if (err.message && typeof err.message === 'string' && !err.message.includes('Http failure')) {
      return err.message;
    }

    return fallback;
  }
}
