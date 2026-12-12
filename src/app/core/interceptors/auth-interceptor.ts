import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { ApiSession, SKIP_AUTH } from '../services/api-session';
import { environment } from '../../../environments/environment';

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const token = inject(ApiSession).token;
  if (!token || req.context.get(SKIP_AUTH) || !req.url.startsWith(environment.apiUrl)) return next(req);
  return next(req.clone({ setHeaders: { Authorization: 'Bearer ' + token } }));
};
