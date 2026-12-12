import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { ApiSession } from '../services/api-session';

export const authGuard: CanActivateFn = (_route, state) => {
  const session = inject(ApiSession);
  if (!session.ready) {
    const loginPath = state.url.startsWith('/superadmin') ? '/superadmin/login' : '/login';
    return inject(Router).createUrlTree([loginPath], { queryParams: state.url && state.url !== '/' ? { returnUrl: state.url } : {} });
  }
  if (session.profile?.isPlatformAdmin && (state.url === '/' || state.url === '')) {
    return inject(Router).createUrlTree(['/superadmin']);
  }
  return true;
};
