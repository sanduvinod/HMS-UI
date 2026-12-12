import { CanDeactivateFn } from '@angular/router';

export interface LeaveCheck {
  canLeave(): boolean | Promise<boolean>;
}

export const unsavedChangesGuard: CanDeactivateFn<LeaveCheck> = component => component?.canLeave?.() ?? true;
