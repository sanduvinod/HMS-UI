import { ChangeDetectionStrategy, ChangeDetectorRef, Component, inject } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { FloatLabel } from 'primeng/floatlabel';
import { InputText } from 'primeng/inputtext';
import { ProgressSpinner } from 'primeng/progressspinner';
import { ApiSession, errorMessage } from '../../core/services/api-session';
import { HospitalConfig } from '../../core/services/hospital-config';
import { PASSWORD_HINT, passwordIssue } from '../../shared/password-policy';

@Component({
  selector: 'app-login',
  imports: [ReactiveFormsModule, RouterLink, InputText, FloatLabel, ProgressSpinner],
  templateUrl: './login.html',
  styleUrl: './login.css',
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class Login {
  readonly passwordHint = PASSWORD_HINT;
  passwordIssue = passwordIssue;
  readonly api = inject(ApiSession);
  readonly config = inject(HospitalConfig);

  get brandingFooter(): string {
    const b = this.api.platformBranding;
    return [b.platformName, b.supportEmail, b.supportPhone].map(s => (s || '').trim()).filter(Boolean).join(' · ');
  }
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly fb = inject(FormBuilder);
  private readonly cdr = inject(ChangeDetectorRef);

  readonly signInForm = this.fb.nonNullable.group({
    username: ['', Validators.required],
    password: ['', Validators.required],
  });

  readonly forgotForm = this.fb.nonNullable.group({
    forgotIdentifier: ['', Validators.required],
  });

  readonly changeForm = this.fb.nonNullable.group({
    current: ['', Validators.required],
    next: ['', [Validators.required, Validators.minLength(10)]],
    repeat: ['', Validators.required],
  });

  get username() { return this.signInForm.controls.username.value; }
  set username(v: string) { this.signInForm.controls.username.setValue(v); }
  get password() { return this.signInForm.controls.password.value; }
  set password(v: string) { this.signInForm.controls.password.setValue(v); }
  get current() { return this.changeForm.controls.current.value; }
  set current(v: string) { this.changeForm.controls.current.setValue(v); }
  get next() { return this.changeForm.controls.next.value; }
  set next(v: string) { this.changeForm.controls.next.setValue(v); }
  get repeat() { return this.changeForm.controls.repeat.value; }
  set repeat(v: string) { this.changeForm.controls.repeat.setValue(v); }
  get forgotIdentifier() { return this.forgotForm.controls.forgotIdentifier.value; }
  set forgotIdentifier(v: string) { this.forgotForm.controls.forgotIdentifier.setValue(v); }

  signInSubmitted = false;
  forgotSubmitted = false;
  changeSubmitted = false;
  busy = false; error = '';
  showForgotPassword = false;
  forgotSuccess = '';
  forgotError = '';

  constructor() {
    if (this.api.ready) {
      this.continueIfReady();
    }
  }

  openForgotPassword() {
    this.showForgotPassword = true;
    this.forgotIdentifier = this.username || '';
    this.forgotSuccess = '';
    this.forgotError = '';
  }

  closeForgotPassword() {
    this.showForgotPassword = false;
    this.forgotSuccess = '';
    this.forgotError = '';
  }

  async sendPasswordReset() {
    if (!this.forgotIdentifier.trim()) {
      this.forgotError = 'Please enter your username or registered email.';
      return;
    }
    this.busy = true;
    this.forgotError = '';
    this.forgotSuccess = '';
    try {
      const res = await this.api.forgotPassword(this.forgotIdentifier.trim());
      if (res.success) {
        this.forgotSuccess = res.message;
        if (res.temporaryPassword) {
          this.password = res.temporaryPassword;
          this.username = this.forgotIdentifier.trim();
        }
      } else {
        this.forgotError = res.message || 'Unable to reset password.';
      }
    } catch (e) {
      this.forgotError = errorMessage(e);
    } finally {
      this.busy = false;
      this.cdr.markForCheck();
    }
  }

  get isSuperAdminPortal(): boolean {
    return this.route.snapshot.data?.['portal'] === 'superadmin';
  }

  async signIn() {
    const ok = await this.run(() =>
      this.isSuperAdminPortal
        ? this.api.superAdminLogin(this.username.trim(), this.password)
        : this.api.login(this.username.trim(), this.password)
    );
    this.password = '';
    this.cdr.markForCheck();
    if (ok) this.continueIfReady();
  }

  async change() {
    const ok = await this.run(() => this.api.changePassword(this.current, this.next));
    this.current = this.next = this.repeat = '';
    this.cdr.markForCheck();
    if (ok) this.continueIfReady();
  }

  async recheck() {
    const ok = await this.run(async () => {
      await this.api.refreshProfile();
      if (!this.api.subscriptionExpired) this.api.resume();
    });
    this.cdr.markForCheck();
    if (ok) this.continueIfReady();
  }

  day(iso: string) { return new Date(iso).toLocaleDateString('en-IN'); }

  continueIfReady() {
    if (!this.api.ready) return;
    const target = this.route.snapshot.queryParamMap.get('returnUrl');
    if (target && target.startsWith('/') && !target.startsWith('//')) {
      void this.router.navigateByUrl(target);
      return;
    }
    if (this.api.profile?.isPlatformAdmin) {
      void this.router.navigateByUrl('/superadmin');
      return;
    }
    void this.router.navigateByUrl('/');
  }

  private async run(action: () => Promise<void>): Promise<boolean> {
    this.busy = true; this.error = ''; this.cdr.markForCheck();
    try { await action(); return true; } catch (e) { this.error = errorMessage(e); return false; }
    finally { this.busy = false; this.cdr.markForCheck(); }
  }
}
