import { activityCenter } from '../../core/services/activity-center';
export interface Indent {
  id: string;
  admissionId: string;
  patient: string;
  bed: string;
  nurse: string;
  department: string;
  item: string;
  quantity: number;
  priority: string;
  reference: string;
  note: string;
  status: string;
  history: string[];
}
export class IndentStore {
  items: Indent[] = [];
  private sequence = 0;
  create(d: Omit<Indent, 'id' | 'status' | 'history'>) {
    if (!['Pharmacy'].includes(d.department) || !['Routine', 'Urgent'].includes(d.priority)) {
      throw Error('Select a valid department and priority.');
    }
    if (!d.admissionId || !d.nurse || !d.item || !d.reference.trim() || !Number.isInteger(d.quantity) || d.quantity < 1 || d.quantity > 999) {
      throw Error('Select an active admission, nurse and item; enter quantity 1–999 and a doctor order reference.');
    }
    if (this.items.some(i => i.admissionId === d.admissionId && i.department === d.department && i.item === d.item && ['Requested', 'Accepted'].includes(i.status))) {
      throw Error('An open indent already exists for this item. Review it before creating another.');
    }
    const i: Indent = { ...d, id: 'IND-' + String(++this.sequence).padStart(4, '0'), status: 'Requested', history: [new Date().toLocaleString('en-IN') + ' · Requested by ' + d.nurse] };
    this.items = [i, ...this.items];
    activityCenter.push(d.department, i.id + ' · New nursing indent · ' + d.priority);
    return i;
  }
  transition(i: Indent, status: string, note: string) {
    const allowed: Record<string, string[]> = { Requested: ['Accepted', 'Rejected', 'Cancelled'], Accepted: ['Completed', 'Rejected'] };
    if (!this.items.includes(i) || !allowed[i.status]?.includes(status)) {
      throw Error('This action is no longer available.');
    }
    if (status !== 'Accepted' && !note.trim()) {
      throw Error(status === 'Completed' ? 'Enter the dispensing reference.' : 'Enter a reason.');
    }
    i.status = status;
    i.history.push(new Date().toLocaleString('en-IN') + ' · ' + status + (note.trim() ? ' · ' + note.trim() : ''));
    activityCenter.push('Nursing', i.id + ' · ' + i.department + ' · ' + status);
  }
}
export const indentStore = new IndentStore();
