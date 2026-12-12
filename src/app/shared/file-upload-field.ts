import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output, inject, signal } from '@angular/core';
import { ApiSession, errorMessage } from '../core/services/api-session';
import { StoredFile, uploadFiles } from './stored-file';

const MAX_BYTES = 5 * 1024 * 1024;
const IMAGE = /\.(png|jpe?g|webp|gif)$/i;

/** One upload control with its file list, styled like the doctor Certificates upload. */
@Component({
  selector: 'app-file-upload-field',
  standalone: true,
  imports: [StoredFile],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <label class="form-label small text-muted mb-1" [attr.for]="inputId">{{ label }} ({{ allowImages ? 'PDF or image' : 'PDF only' }})</label>
    <input [id]="inputId" type="file" [multiple]="!single" [accept]="allowImages ? 'application/pdf,.pdf,image/png,image/jpeg,image/webp,image/gif' : 'application/pdf,.pdf'"
      (change)="onFiles($event)" class="form-control mb-2" [disabled]="uploading()" />
    @if (uploading()) { <small class="text-muted d-block mb-2"><i class="pi pi-spin pi-spinner me-1"></i>Uploading…</small> }
    @if (error(); as m) { <small class="field-error text-danger d-block mb-2">{{ m }}</small> }
    @if (keys.length) {
    <div class="row g-2">
      @for (k of keys; track k) {
      <div class="col-12">
        <div class="border rounded p-2 d-flex align-items-center gap-2">
          <div class="flex-grow-1 text-truncate"><app-stored-file [fileKey]="k" /></div>
          <button type="button" class="btn btn-sm btn-outline-danger" (click)="remove(k)" [attr.aria-label]="'Remove file from ' + label"><i class="pi pi-trash" aria-hidden="true"></i></button>
        </div>
      </div>
      }
    </div>
    }
  `,
})
export class FileUploadField {
  private readonly api = inject(ApiSession);
  @Input({ required: true }) label = '';
  @Input({ required: true }) inputId = '';
  @Input({ required: true }) folder = '';
  @Input() allowImages = true;
  /** Only one file is kept: a new upload replaces the current one. */
  @Input() single = false;
  @Input() keys: string[] = [];
  @Output() keysChange = new EventEmitter<string[]>();
  @Output() uploadingChange = new EventEmitter<boolean>();

  readonly uploading = signal(false);
  readonly error = signal('');

  async onFiles(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const files = [...(input.files || [])];
    if (!files.length) return;
    if (this.single && files.length > 1) { this.error.set('Choose one file.'); input.value = ''; return; }
    const bad = files.some(f => f.size > MAX_BYTES || !(f.name.toLowerCase().endsWith('.pdf') || (this.allowImages && IMAGE.test(f.name))));
    if (bad) {
      this.error.set(`Each file must be ${this.allowImages ? 'a PDF or image' : 'a PDF'} under 5 MB.`);
      input.value = '';
      return;
    }
    this.uploading.set(true); this.uploadingChange.emit(true); this.error.set('');
    try {
      const added = await uploadFiles(this.api, files, this.folder);
      this.keysChange.emit(this.single ? added.slice(0, 1) : [...this.keys, ...added]);
    } catch (e) {
      this.error.set(errorMessage(e));
    }
    this.uploading.set(false); this.uploadingChange.emit(false);
    input.value = '';
  }

  remove(key: string): void { this.keysChange.emit(this.keys.filter(k => k !== key)); }
}
