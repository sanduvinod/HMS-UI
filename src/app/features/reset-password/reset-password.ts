import { ChangeDetectionStrategy, ChangeDetectorRef, Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { FloatLabel } from 'primeng/floatlabel';
import { InputText } from 'primeng/inputtext';
import { ProgressSpinner } from 'primeng/progressspinner';
import { ApiSession, errorMessage, ui } from '../../core/services/api-session';
import { passwordIssue } from '../../shared/password-policy';

@Component({
  selector: 'app-reset-password',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterLink, InputText, FloatLabel, ProgressSpinner],
  templateUrl: './reset-password.html',
  styleUrl: './reset-password.css',
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class ResetPassword implements OnInit {
  passwordIssue = passwordIssue;
  private readonly api = inject(ApiSession);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly fb = inject(FormBuilder);
  private readonly cdr = inject(ChangeDetectorRef);

  readonly resetForm = this.fb.nonNullable.group({
    identifier: ['', Validators.required],
    resetToken: ['', Validators.required],
    newPassword: ['', [Validators.required, Validators.minLength(10)]],
    confirmPassword: ['', Validators.required],
  });

  get identifier(): string { return this.resetForm.controls.identifier.value; }
  set identifier(v: string) { this.resetForm.controls.identifier.setValue(v); }
  get resetToken(): string { return this.resetForm.controls.resetToken.value; }
  set resetToken(v: string) { this.resetForm.controls.resetToken.setValue(v); }
  get newPassword(): string { return this.resetForm.controls.newPassword.value; }
  set newPassword(v: string) { this.resetForm.controls.newPassword.setValue(v); }
  get confirmPassword(): string { return this.resetForm.controls.confirmPassword.value; }
  set confirmPassword(v: string) { this.resetForm.controls.confirmPassword.setValue(v); }

  formSubmitted = false;
  busy = false;
  error = '';
  success = false;
  successMessage = '';

  ngOnInit(): void {
    this.route.queryParamMap.subscribe(params => {
      const token = params.get('token');
      const identifier = params.get('identifier') || params.get('email');
      if (token) this.resetToken = token;
      if (identifier) this.identifier = identifier;
    });
  }

  async submitReset(): Promise<void> {
    this.error = '';

    if (!this.identifier.trim()) {
      this.error = 'Please enter your username or registered email address.';
      return;
    }
    if (!this.resetToken.trim()) {
      this.error = 'Please enter the reset token received via email/log.';
      return;
    }
    if (passwordIssue(this.newPassword)) {
      this.error = passwordIssue(this.newPassword);
      return;
    }
    if (this.newPassword !== this.confirmPassword) {
      this.error = 'The new passwords do not match.';
      return;
    }

    this.busy = true;
    try {
      const res = await this.api.resetPassword(
        this.identifier.trim(),
        this.resetToken.trim(),
        this.newPassword,
        this.confirmPassword
      );
      this.success = true;
      this.successMessage = res.message || 'Your password has been reset successfully!';
    } catch (e) {
      this.error = errorMessage(e);
    } finally {
      this.busy = false;
      this.cdr.markForCheck();
      ui.redraw();
    }
  }

  goToLogin(): void {
    void this.router.navigate(['/login']);
  }
}
