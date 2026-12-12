import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { OverlayHost } from './shared/ui/overlay-host';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, OverlayHost],
  template: '<router-outlet /><hms-overlay-host />',
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class App {}
