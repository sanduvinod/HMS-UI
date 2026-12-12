import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, throwError } from 'rxjs';
import { ApiSession, SILENT_HTTP_ERROR, SKIP_AUTH, ui } from '../services/api-session';

export { SILENT_HTTP_ERROR };

let lastErrorMessage = '';
let lastErrorTimestamp = 0;

export function notifyUserError(message: string): void {
  const now = Date.now();
  if (message === lastErrorMessage && now - lastErrorTimestamp < 3500) {
    return;
  }
  lastErrorMessage = message;
  lastErrorTimestamp = now;
  ui.toast(message, 'error');
}

export function getFriendlyErrorMessage(err: HttpErrorResponse): string {
  if (err.status === 0) {
    return 'The hospital server could not be reached. Check your network connection and try again.';
  }

  const payload = err.error && typeof err.error === 'object' ? (err.error as Record<string, unknown>) : null;
  const serverMsg = typeof payload?.['message'] === 'string' ? (payload['message'] as string) : undefined;

  switch (err.status) {
    case 400:
      return serverMsg || 'Invalid request. Please check the entered information and try again.';
    case 401:
      return 'Your session has ended. Please sign in again.';
    case 403:
      return serverMsg || 'You do not have permission to access or modify this record.';
    case 404:
      return serverMsg || 'The requested resource or record could not be found.';
    case 409:
      return serverMsg || 'A conflict occurred. Another record with matching details may already exist.';
    case 422:
      return serverMsg || 'Validation failed. Please correct the highlighted errors.';
    case 429:
      return 'Too many requests were sent. Please wait a moment before trying again.';
    case 500:
      return 'An internal server error occurred while processing your request. Please try again or contact support.';
    case 502:
    case 503:
    case 504:
      return 'The hospital service is temporarily unavailable or restarting. Please try again in a few moments.';
    default:
      return serverMsg || 'An unexpected error occurred. Please try again.';
  }
}

export const errorInterceptor: HttpInterceptorFn = (req, next) => {
  const session = inject(ApiSession);
  return next(req).pipe(
    catchError((e: unknown) => {
      if (e instanceof HttpErrorResponse) {
        const code = (e.error && typeof e.error === 'object' ? (e.error as { code?: string }).code : undefined) ?? '';

        if (e.status === 401 && !req.context.get(SKIP_AUTH) && session.signedIn) {
          session.signOut('Your session has ended. Sign in again.');
        } else if (code === 'HOSPITAL_SUBSCRIPTION_EXPIRED') {
          session.markSubscriptionExpired();
        } else if (code === 'PASSWORD_CHANGE_REQUIRED') {
          session.markPasswordChangeRequired();
        }

        if (!req.context.get(SILENT_HTTP_ERROR) && !req.context.get(SKIP_AUTH)) {
          const userMessage = getFriendlyErrorMessage(e);
          notifyUserError(userMessage);
        }
      }
      return throwError(() => e);
    }),
  );
};
