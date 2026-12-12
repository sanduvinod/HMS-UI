import { ErrorHandler, Injectable } from '@angular/core';
import { ui } from '../services/api-session';

let lastClientErrorTime = 0;
let lastClientErrorMsg = '';

@Injectable()
export class GlobalErrorHandler implements ErrorHandler {
  handleError(error: unknown): void {
    console.error('[GlobalErrorHandler] Unhandled runtime error:', error);

    const now = Date.now();
    const rawMsg = error instanceof Error ? error.message : String(error);

    if (rawMsg.includes('ResizeObserver') || rawMsg.includes('canceled') || rawMsg.includes('aborted')) {
      return;
    }

    if (rawMsg === lastClientErrorMsg && now - lastClientErrorTime < 3000) {
      return;
    }
    lastClientErrorTime = now;
    lastClientErrorMsg = rawMsg;

    ui.toast('An unexpected interface error occurred. Please refresh or try again.', 'error');
  }
}
