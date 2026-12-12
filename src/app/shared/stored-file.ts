import { ChangeDetectionStrategy, ChangeDetectorRef, Component, Input, OnChanges, OnDestroy, inject } from '@angular/core';
import { ApiSession, errorMessage } from '../core/services/api-session';

const IMAGE_EXT = /\.(png|jpe?g|webp|gif)$/i;

export function isStoredKey(value: string): boolean { return value.startsWith('h_'); }

export function storedFileName(value: string): string {
  if (!isStoredKey(value)) return value.startsWith('data:') ? 'Certificate' : value;
  const last = value.split('/').pop() ?? value;
  const underscore = last.indexOf('_');
  return underscore > 0 && underscore <= 36 ? last.slice(underscore + 1) : last;
}

export async function uploadFiles(api: ApiSession, files: File[], folder: string): Promise<string[]> {
  const keys: string[] = [];
  for (const f of files) {
    try {
      const res = await api.upload(f, folder);
      if (!res?.fileKey) throw new Error('The server did not return the stored file.');
      keys.push(res.fileKey);
    } catch (e) {
      throw new Error(f.name + ' could not be uploaded: ' + errorMessage(e));
    }
  }
  return keys;
}

export async function openStoredFile(api: ApiSession, key: string): Promise<void> {
  const win = window.open('', '_blank');
  try {
    const blob = await api.blob('/storage/file/' + key.split('/').map(encodeURIComponent).join('/'));
    const url = URL.createObjectURL(blob);
    if (win) win.location.href = url; else window.open(url, '_blank');
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  } catch (e) {
    win?.close();
    throw e;
  }
}

@Component({
  selector: 'app-stored-file',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="d-flex align-items-center gap-2 text-truncate">
      @if (thumb) {
        <img [src]="thumb" alt="" class="rounded border" [style.width.px]="large ? 220 : 44" [style.height.px]="large ? 220 : 44" style="object-fit:cover;flex:none" />
      } @else {
        <i class="pi" [class.pi-file-pdf]="isPdf" [class.pi-file]="!isPdf" [class.text-danger]="isPdf" [class.text-primary]="!isPdf" style="font-size:1.4rem;flex:none" aria-hidden="true"></i>
      }
      <span class="small text-truncate" [title]="name">{{ name }}</span>
      @if (canOpen) {
        <button type="button" class="btn btn-sm btn-light border ms-auto" (click)="open()" [attr.aria-label]="'Open ' + name">Open</button>
      }
    </div>
    @if (error) { <small class="text-danger d-block">{{ error }}</small> }
  `,
})
export class StoredFile implements OnChanges, OnDestroy {
  @Input({ required: true }) fileKey = '';
  @Input() large = false;
  private readonly api = inject(ApiSession);
  private readonly cdr = inject(ChangeDetectorRef);
  thumb = '';
  error = '';
  private objectUrl = '';

  get name() { return storedFileName(this.fileKey); }
  get isPdf() { return /\.pdf$/i.test(this.fileKey); }
  get canOpen() { return isStoredKey(this.fileKey); }

  ngOnChanges() {
    this.release();
    this.thumb = '';
    this.error = '';
    if (this.fileKey.startsWith('data:image')) { this.thumb = this.fileKey; return; }
    if (isStoredKey(this.fileKey) && IMAGE_EXT.test(this.fileKey)) {
      const key = this.fileKey;
      this.api.blob('/storage/file/' + key.split('/').map(encodeURIComponent).join('/'))
        .then(b => { if (key !== this.fileKey) return; this.objectUrl = URL.createObjectURL(b); this.thumb = this.objectUrl; this.cdr.markForCheck(); })
        .catch(() => { this.error = 'Preview not available.'; this.cdr.markForCheck(); });
    }
  }

  open() {
    openStoredFile(this.api, this.fileKey).catch(e => { this.error = errorMessage(e); this.cdr.markForCheck(); });
  }

  private release() { if (this.objectUrl) { URL.revokeObjectURL(this.objectUrl); this.objectUrl = ''; } }
  ngOnDestroy() { this.release(); }
}
