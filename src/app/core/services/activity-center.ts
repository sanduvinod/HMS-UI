import { day } from '../../features/operations/operations-model';
export interface Activity {
  date: string;
  id: number;
  module: string;
  text: string;
  at: string;
  read: boolean;
}
export class ActivityCenter {
  items: Activity[] = [];
  private sequence = 0;
  push(module: string, text: string) {
    if (!text.trim()) {
      return;
    }
    this.items = [{ date: day(), id: ++this.sequence, module, text, at: new Date().toLocaleString('en-IN'), read: false }, ...this.items].slice(0, 300);
  }
  get unread() {
    return this.items.filter(n => !n.read).length;
  }
  markAll() {
    this.items.forEach(n => n.read = true);
  }
}
export const activityCenter = new ActivityCenter();
