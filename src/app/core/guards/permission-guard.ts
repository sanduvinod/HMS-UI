import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { ApiSession, ui } from '../services/api-session';

export const permissionGuard: CanActivateFn = route => {
  const session = inject(ApiSession);
  const key = route.data?.['key'] as string | undefined;
  const permissions: string[] = route.data?.['permissions'] ?? [];
  if (key && session.profile?.navigationMenu?.length) {
    if (session.hasMenu(key)) return true;
  } else if (!permissions.length || session.can(...permissions)) {
    return true;
  }
  const router = inject(Router);
  if (session.profile?.isPlatformAdmin) return router.createUrlTree(['/superadmin']);
  const first = session.sidebarItems.find(m => m.key !== 'dashboard');
  if (key === 'dashboard') return first ? router.createUrlTree(['/' + first.path]) : false;
  ui.toast('You do not have access to that screen.');
  return session.hasMenu('dashboard') ? router.createUrlTree(['/']) : first ? router.createUrlTree(['/' + first.path]) : false;
};
