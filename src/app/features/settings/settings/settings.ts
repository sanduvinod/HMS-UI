import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { Access } from '../access/access';
import { DiscountAuthorities } from '../discount-authorities/discount-authorities';
import { HospitalDetails } from '../hospital-details/hospital-details';
import { SettingsHistory } from '../history/settings-history';
import { ServiceCatalogue } from '../service-catalogue/service-catalogue';
import { ReferenceValues } from '../../diagnostics/reference-values';

import { PageHeader } from '../../../shared/ui/page-header';
type Tab = 'hospital' | 'access' | 'authorities' | 'services' | 'values';
const TABS: Tab[] = ['hospital', 'access', 'authorities', 'services', 'values'];

@Component({
  selector: 'app-settings',
  standalone: true,
  imports: [PageHeader, Access, DiscountAuthorities, HospitalDetails, ServiceCatalogue, ReferenceValues, SettingsHistory],
  templateUrl: './settings.html',
  styleUrl: './settings.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Settings {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  readonly tab = signal<Tab>('hospital');

  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed(inject(DestroyRef))).subscribe(params => {
      const t = params.get('tab');
      if (t === 'doctors') { void this.router.navigate(['/doctors'], { replaceUrl: true }); return; }
      if (t === 'referrals') { void this.router.navigate(['/referral-doctors'], { replaceUrl: true }); return; }
      if (t === 'departments') { void this.router.navigate(['/settings', 'access'], { replaceUrl: true }); return; }
      if (t && (TABS as string[]).includes(t)) this.tab.set(t as Tab);
    });
  }

  setTab(t: Tab) { this.tab.set(t); void this.router.navigate(['/settings', t], { replaceUrl: true }); }
}
