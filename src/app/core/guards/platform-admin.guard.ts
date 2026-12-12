import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { ApiSession, ui } from '../services/api-session';

export const platformAdminGuard: CanActivateFn = (_route, state) => {
  const session = inject(ApiSession);
  const router = inject(Router);

  if (!session.ready) {
    return router.createUrlTree(['/superadmin/login'], {
      queryParams: state.url && state.url !== '/' ? { returnUrl: state.url } : {},
    });
  }

  if (session.profile?.isPlatformAdmin) {
    return true;
  }

  ui.toast('Access restricted to Platform Administrators.');
  return router.createUrlTree(['/']);
};
