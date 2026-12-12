import { ChangeDetectionStrategy, ChangeDetectorRef, Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { FloatLabel } from 'primeng/floatlabel';
import { InputText } from 'primeng/inputtext';
import { ProgressSpinner } from 'primeng/progressspinner';
import { ApiSession, errorMessage, ui } from '../../core/services/api-session';

@Component({
  selector: 'app-forgot-password',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterLink, InputText, FloatLabel, ProgressSpinner],
  templateUrl: './forgot-password.html',
  styleUrl: './forgot-password.css',
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class ForgotPassword {
  private readonly api = inject(ApiSession);
  private readonly router = inject(Router);
  private readonly fb = inject(FormBuilder);
  private readonly cdr = inject(ChangeDetectorRef);

  readonly forgotForm = this.fb.nonNullable.group({
    identifier: ['', Validators.required],
  });

  get identifier(): string { return this.forgotForm.controls.identifier.value; }
  set identifier(v: string) { this.forgotForm.controls.identifier.setValue(v); }

  formSubmitted = false;
  busy = false;
  error = '';
  submitted = false;
  successMessage = '';

  async submitRequest(): Promise<void> {
    this.formSubmitted = true;
    this.forgotForm.markAllAsTouched();
    if (!this.identifier.trim()) {
      this.error = 'Please enter your username or registered email address.';
      return;
    }

    this.busy = true;
    this.error = '';
    try {
      const res = await this.api.forgotPassword(this.identifier.trim());
      this.submitted = true;
      this.successMessage = res.message || 'If an account matches our records, a secure reset token has been sent to the registered email address.';
    } catch (e) {
      this.error = errorMessage(e);
    } finally {
      this.busy = false;
      this.cdr.markForCheck();
      ui.redraw();
    }
  }

  goToResetScreen(): void {
    void this.router.navigate(['/reset-password'], {
      queryParams: { identifier: this.identifier.trim() },
    });
  }
}
