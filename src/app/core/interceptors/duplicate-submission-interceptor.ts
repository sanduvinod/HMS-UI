import {
  HttpEvent,
  HttpHandlerFn,
  HttpRequest,
  HttpContextToken,
} from '@angular/common/http';
import { Observable } from 'rxjs';
import { finalize, shareReplay } from 'rxjs/operators';

export const BYPASS_DUPLICATE_SUBMISSION = new HttpContextToken<boolean>(() => false);

const inFlightMutations = new Map<string, Observable<HttpEvent<unknown>>>();

function getMutationKey(req: HttpRequest<unknown>): string {
  let bodyStr = '';
  try {
    bodyStr = req.body ? JSON.stringify(req.body) : '';
  } catch {
    bodyStr = String(req.body || '');
  }
  return `${req.method}:${req.urlWithParams}:${bodyStr}`;
}

export const duplicateSubmissionInterceptor = (
  req: HttpRequest<unknown>,
  next: HttpHandlerFn
): Observable<HttpEvent<unknown>> => {
  const isMutation = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method.toUpperCase());
  if (!isMutation || req.context.get(BYPASS_DUPLICATE_SUBMISSION)) {
    return next(req);
  }

  const key = getMutationKey(req);

  const existing$ = inFlightMutations.get(key);
  if (existing$) {
    console.warn(`[DuplicateSubmissionInterceptor] Blocked duplicate in-flight ${req.method} request to ${req.url}`);
    return existing$;
  }

  const shared$ = next(req).pipe(
    finalize(() => {
      inFlightMutations.delete(key);
    }),
    shareReplay({ bufferSize: 1, refCount: true })
  );

  inFlightMutations.set(key, shared$);
  return shared$;
};
