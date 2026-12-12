import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

export const ICON_MAP: Record<string, string> = {
  account_balance: 'pi-building-columns', airline_seat_individual_suite: 'pi-warehouse', assignment: 'pi-clipboard', badge: 'pi-id-card',
  bed: 'pi-warehouse', biotech: 'pi-filter', calendar_month: 'pi-calendar', card_membership: 'pi-credit-card', cleaning_services: 'pi-sparkles',
  currency_rupee: 'pi-indian-rupee', dashboard: 'pi-objects-column', domain: 'pi-building', event: 'pi-calendar-plus', folder_shared: 'pi-folder-open',
  group: 'pi-users', history: 'pi-history', local_hospital: 'pi-plus-circle', medical_services: 'pi-heart', medication: 'pi-box',
  payments: 'pi-wallet', person_add: 'pi-user-plus', precision_manufacturing: 'pi-wrench', radiology: 'pi-image', receipt_long: 'pi-receipt',
  settings: 'pi-cog', stethoscope: 'pi-heart-fill', verified_user: 'pi-shield', work_outline: 'pi-briefcase', workspace_premium: 'pi-star',
  menu: 'pi-bars', menu_open: 'pi-align-left', expand_less: 'pi-angle-up', expand_more: 'pi-angle-down', refresh: 'pi-refresh',
  palette: 'pi-palette', check: 'pi-check', notifications: 'pi-bell', mic: 'pi-microphone', stop: 'pi-stop-circle', close: 'pi-times',
};

@Component({
  selector: 'hms-icon',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<i class="pi" [class]="glyph()" aria-hidden="true"></i>`,
  styles: `:host{display:inline-flex;align-items:center;justify-content:center;line-height:1}i{font-size:inherit}`,
})
export class HmsIcon {
  readonly name = input.required<string>();
  protected readonly glyph = computed(() => ICON_MAP[this.name()] ?? 'pi-circle-fill');
}
