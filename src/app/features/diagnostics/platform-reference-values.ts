import { ChangeDetectionStrategy, Component } from '@angular/core';
import { PageHeader } from '../../shared/ui/page-header';
import { ReferenceValues } from './reference-values';

@Component({
  selector: 'app-platform-reference-values',
  standalone: true,
  imports: [PageHeader, ReferenceValues],
  template: `<hms-page-header title="Reference values" subtitle="The default laboratory and radiology tests, units and minimum / maximum values every hospital starts with." icon="pi-sliders-h"></hms-page-header>
    <app-reference-values scope="platform" />`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PlatformReferenceValues {}
