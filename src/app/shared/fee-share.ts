import { AbstractControl, FormControl, ValidationErrors } from '@angular/forms';
import { Subscription } from 'rxjs';

/**
 * One reusable fee / doctor-share / hospital-share calculation.
 *   doctor % = doctor amount / fee * 100      hospital amount = fee - doctor amount      hospital % = 100 - doctor %
 * Pure functions with no per-doctor or per-row constants: every row (OP, IP, any other) uses the same code.
 */
export interface FeeSplit { doctorAmount: number; hospitalAmount: number; doctorPercent: number; hospitalPercent: number }

const money = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

export function splitFromAmount(fee: number, doctorAmount: number): FeeSplit | null {
  if (!(fee >= 0) || !(doctorAmount >= 0) || doctorAmount > fee) return null;
  const doctorPercent = fee === 0 ? 0 : money(doctorAmount / fee * 100);
  return { doctorAmount: money(doctorAmount), hospitalAmount: money(fee - doctorAmount), doctorPercent, hospitalPercent: money(100 - doctorPercent) };
}

export function splitFromPercent(fee: number, doctorPercent: number): FeeSplit | null {
  if (!(fee >= 0) || !(doctorPercent >= 0) || doctorPercent > 100) return null;
  const doctorAmount = money(fee * doctorPercent / 100);
  return { doctorAmount, hospitalAmount: money(fee - doctorAmount), doctorPercent: money(doctorPercent), hospitalPercent: money(100 - doctorPercent) };
}

type NumControl = FormControl<number | null>;

export interface FeeShareControls {
  fee: NumControl;
  doctorPercent: NumControl;
  doctorAmount: NumControl;
  hospitalPercent: NumControl;
  hospitalAmount: NumControl;
}

export const toNumber = (v: unknown): number | null => (v === null || v === undefined || v === '' || isNaN(Number(v)) ? null : Number(v));

/** An amount can never exceed the fee. */
export function amountWithinFee(fee: AbstractControl): (c: AbstractControl) => ValidationErrors | null {
  return c => {
    const a = toNumber(c.value), f = toNumber(fee.value);
    return a !== null && f !== null && a > f ? { exceedsFee: true } : null;
  };
}

/**
 * Keeps one row of five controls in sync. Each row only touches the controls it was given, so rows are independent.
 * Returns a Subscription to unsubscribe on destroy.
 */
export function linkFeeShareRow(c: FeeShareControls): Subscription {
  const others = [c.doctorPercent, c.doctorAmount, c.hospitalPercent, c.hospitalAmount];
  const set = (ctrl: NumControl, v: number | null) => {
    if (ctrl.value !== v) ctrl.setValue(v, { emitEvent: false });
    ctrl.updateValueAndValidity({ emitEvent: false });
  };
  // Calculated values are never marked dirty, so only those are cleared when the typed source is emptied.
  const clearCalculated = (keep: NumControl) => { for (const k of others) if (k !== keep && k.pristine) set(k, null); };
  const apply = (s: FeeSplit | null, source: NumControl | null) => {
    if (!s) return;
    if (source !== c.doctorPercent) set(c.doctorPercent, s.doctorPercent);
    if (source !== c.doctorAmount) set(c.doctorAmount, s.doctorAmount);
    if (source !== c.hospitalPercent) set(c.hospitalPercent, s.hospitalPercent);
    if (source !== c.hospitalAmount) set(c.hospitalAmount, s.hospitalAmount);
  };
  const fee = () => toNumber(c.fee.value);
  const subs = new Subscription();

  subs.add(c.doctorPercent.valueChanges.subscribe(v => {
    const p = toNumber(v), f = fee();
    if (p === null) return clearCalculated(c.doctorPercent);
    if (f === null) { if (p >= 0 && p <= 100) set(c.hospitalPercent, money(100 - p)); return; }
    apply(splitFromPercent(f, p), c.doctorPercent);
  }));
  subs.add(c.doctorAmount.valueChanges.subscribe(v => {
    const a = toNumber(v), f = fee();
    if (a === null) return clearCalculated(c.doctorAmount);
    if (f !== null) apply(splitFromAmount(f, a), c.doctorAmount);
  }));
  subs.add(c.hospitalPercent.valueChanges.subscribe(v => {
    const h = toNumber(v), f = fee();
    if (h === null) return clearCalculated(c.hospitalPercent);
    if (h < 0 || h > 100) return;
    if (f === null) { set(c.doctorPercent, money(100 - h)); return; }
    apply(splitFromPercent(f, money(100 - h)), c.hospitalPercent);
  }));
  subs.add(c.hospitalAmount.valueChanges.subscribe(v => {
    const h = toNumber(v), f = fee();
    if (h === null) return clearCalculated(c.hospitalAmount);
    if (f !== null && h >= 0 && h <= f) apply(splitFromAmount(f, f - h), c.hospitalAmount);
  }));
  // Fee changed: keep the configured doctor share (percent, else amount) and recompute the rest.
  subs.add(c.fee.valueChanges.subscribe(() => {
    for (const k of others) k.updateValueAndValidity({ emitEvent: false });
    const f = fee();
    if (f === null) return;
    const p = toNumber(c.doctorPercent.value), a = toNumber(c.doctorAmount.value);
    if (p !== null) apply(splitFromPercent(f, p), null);
    else if (a !== null) apply(splitFromAmount(f, a), null);
  }));
  return subs;
}
