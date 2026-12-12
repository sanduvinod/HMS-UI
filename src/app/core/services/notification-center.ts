import { Injectable, inject } from '@angular/core';
import { Router } from '@angular/router';
import { ApiSession, ui } from './api-session';

export interface ServerNotification {
  id: string;
  module: string;
  menuKey: string;
  title: string;
  message: string;
  link: string | null;
  actorName: string | null;
  createdAtUtc: string;
  read: boolean;
}

interface NotificationList { items: ServerNotification[]; unreadCount: number; modules: string[] }

@Injectable({ providedIn: 'root' })
export class NotificationCenter {
  private readonly api = inject(ApiSession);
  private readonly router = inject(Router);

  items: ServerNotification[] = [];
  modules: string[] = [];
  unreadCount = 0;
  module = '';
  readonly unreadOnly = true;
  loading = false;
  error = '';
  private timer: ReturnType<typeof setInterval> | null = null;

  constructor() {
    this.api.onSignedIn(() => this.start());
    if (this.api.ready) this.start();
  }

  private start() {
    void this.refreshCount();
    if (this.timer) clearInterval(this.timer);
    this.timer = setInterval(() => {
      if (!this.api.ready) { if (this.timer) clearInterval(this.timer); this.timer = null; return; }
      if (document.visibilityState === 'visible') void this.refreshCount();
    }, 30_000);
  }

  get badge(): string {
    return this.unreadCount <= 0 ? '' : this.unreadCount > 99 ? '99+' : String(this.unreadCount);
  }

  async refreshCount() {
    if (!this.api.ready) return;
    try {
      const r = await this.api.request<{ count: number }>('GET', '/notifications/unread-count');
      if (r.count !== this.unreadCount) { this.unreadCount = r.count; ui.redraw(); }
    } catch {  }
  }

  async load() {
    if (!this.api.ready) return;
    this.loading = true;
    this.error = '';
    ui.redraw();
    try {
      const q = new URLSearchParams({ take: '100', unreadOnly: String(this.unreadOnly) });
      if (this.module) q.set('module', this.module);
      const r = await this.api.request<NotificationList>('GET', '/notifications?' + q.toString());
      this.items = r.items;
      this.unreadCount = r.unreadCount;
      this.modules = r.modules;
    } catch (e) {
      this.error = 'Notifications could not be loaded.';
    }
    this.loading = false;
    ui.redraw();
  }

  async markRead(n: ServerNotification) {
    if (n.read) return;
    const at = this.items.indexOf(n);
    n.read = true;
    this.items = this.items.filter(x => x !== n);
    this.unreadCount = Math.max(0, this.unreadCount - 1);
    ui.redraw();
    try {
      const r = await this.api.request<{ unread: number }>('POST', '/notifications/read', { ids: [n.id] });
      this.unreadCount = r.unread;
    } catch {
      n.read = false;
      this.items = [...this.items.slice(0, at), n, ...this.items.slice(at)];
    }
    ui.redraw();
  }

  async markAll() {
    try {
      const r = await this.api.request<{ unread: number }>('POST', '/notifications/read', { all: true });
      this.items = [];
      this.unreadCount = r.unread;
    } catch {
      this.error = 'Could not mark notifications as read.';
    }
    ui.redraw();
  }

  async open(n: ServerNotification) {
    await this.markRead(n);
    if (n.link) void this.router.navigateByUrl(n.link);
  }

  when(n: ServerNotification): string {
    const d = new Date(n.createdAtUtc.endsWith('Z') ? n.createdAtUtc : n.createdAtUtc + 'Z');
    return d.toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  }
}
