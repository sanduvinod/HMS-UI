import { ChangeDetectionStrategy, Component, Input, inject } from '@angular/core';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { Select } from 'primeng/select';
import { InputText } from 'primeng/inputtext';
import { Textarea } from 'primeng/textarea';
import { FloatLabel } from 'primeng/floatlabel';
import { Indent, indentStore } from './indent-store';
import { exportToCsv } from '../export-csv';
import { Column, DataTable, HmsCell } from '../ui/data-table';
import { FilterBar } from '../ui/filter-bar';
import { Toast } from '../toast/toast';

export interface IndentAdmission { id: string; patient: { name: string }; bedId: string; status: string; }

@Component({
  selector: 'app-indents',
  imports: [FormsModule, ReactiveFormsModule, Toast, Select, InputText, Textarea, FloatLabel, DataTable, HmsCell, FilterBar],
  templateUrl: './indents.html',
  styleUrl: './indents.css',
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class Indents {
  readonly columns: Column[] = [
    { field: 'id', header: 'Indent', sortable: true }, { field: 'patient', header: 'Patient / Bed', sortable: true }, { field: 'item', header: 'Item & Qty', sortable: true },
    { field: 'priority', header: 'Priority', sortable: true }, { field: 'status', header: 'Status', sortable: true }, { field: 'history', header: 'History' }, { field: 'note', header: 'Note' },
  ];

  private readonly fb = inject(FormBuilder);

  @Input() department = 'Pharmacy';
  @Input() sender = false;
  @Input() admission: IndentAdmission | undefined;
  @Input() nurse = '';
  @Input() options: string[] = [];

  store = indentStore;
  readonly indentForm = this.fb.nonNullable.group({
    item: ['', Validators.required],
    quantity: [1, [Validators.required, Validators.min(1)]],
    priority: ['Routine', Validators.required],
    reference: [''],
    note: [''],
  });

  get item(): string { return this.indentForm.controls.item.value; }
  set item(v: string) { this.indentForm.controls.item.setValue(v); }
  get quantity(): number { return this.indentForm.controls.quantity.value; }
  set quantity(v: number) { this.indentForm.controls.quantity.setValue(v); }
  get priority(): string { return this.indentForm.controls.priority.value; }
  set priority(v: string) { this.indentForm.controls.priority.setValue(v); }
  get reference(): string { return this.indentForm.controls.reference.value; }
  set reference(v: string) { this.indentForm.controls.reference.setValue(v); }
  get note(): string { return this.indentForm.controls.note.value; }
  set note(v: string) { this.indentForm.controls.note.setValue(v); }

  formSubmitted = false;
  error = '';
  feedback = '';
  filter = '';
  search = '';
  actionNotes: Record<string, string> = {};
  readonly priorityOptions = ['Routine', 'Urgent'];
  readonly statusFilterOptions = ['Requested', 'Accepted', 'Completed', 'Rejected', 'Cancelled'];

  get rows() {
    return this.store.items.filter(i => i.department === this.department && (!this.sender || i.admissionId === this.admission?.id)
      && (!this.filter || i.status === this.filter) && [i.id, i.patient, i.item, i.bed].join(' ').toLowerCase().includes(this.search.toLowerCase()));
  }

  resetFilters() {
    this.search = '';
    this.filter = '';
  }

  exportCsv() {
    exportToCsv(`${this.department.toLowerCase()}-indents.csv`, this.rows.map(r => ({
      IndentId: r.id,
      Patient: r.patient,
      AdmissionId: r.admissionId,
      Bed: r.bed,
      Item: r.item,
      Quantity: r.quantity,
      Priority: r.priority,
      Status: r.status,
      Nurse: r.nurse,
      Reference: r.reference,
      Note: r.note,
    })));
  }

  send() {
    this.formSubmitted = true;
    this.indentForm.markAllAsTouched();
    this.error = '';
    this.feedback = '';
    try {
      const a = this.admission;
      if (!a || a.status !== 'Admitted' || !this.nurse) throw Error('Select an active admission and active recording nurse.');
      if (!this.options.includes(this.item)) throw Error('Choose an item from the current catalogue.');
      const i = this.store.create({
        admissionId: a.id, patient: a.patient.name, bed: a.bedId, nurse: this.nurse, department: this.department, item: this.item,
        quantity: Number(this.quantity), priority: this.priority, reference: this.reference.trim(), note: this.note.trim(),
      });
      this.feedback = i.item + ' indent sent to ' + this.department + '.';
      Object.assign(this, { item: '', quantity: 1, reference: '', note: '' });
      this.formSubmitted = false;
      this.indentForm.markAsPristine();
      this.indentForm.markAsUntouched();
    } catch (e) {
      this.error = (e as Error).message;
      this.feedback = this.error;
    }
  }

  update(i: Indent, status: string) {
    this.error = '';
    try {
      if (!this.sender && i.department !== this.department) throw Error('This request belongs to another department.');
      if (this.sender && (this.admission?.status !== 'Admitted' || status !== 'Cancelled' || !this.nurse || i.admissionId !== this.admission?.id)) throw Error('Select the requesting admission and active nurse.');
      this.store.transition(i, status, this.actionNotes[i.id] || '');
      this.actionNotes[i.id] = '';
      this.feedback = i.id + ' · ' + status;
    } catch (e) {
      this.error = (e as Error).message;
      this.feedback = this.error;
    }
  }
}
