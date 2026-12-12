import { Injectable } from '@angular/core';

export type AppointmentStatus = 'Booked' | 'Checked in' | 'Completed' | 'Cancelled';

export interface Appointment {
  id: string;
  patientId: string;
  patientName: string;
  doctorId: string;
  doctorName: string;
  date: string;
  time: string;
  duration: number;
  status: AppointmentStatus;
  reason: string;
  history: string[];
}

@Injectable()
export class AppointmentStore {
  private items: Appointment[] = [];
  list(): Appointment[] { return this.items; }
  replaceAll(items: Appointment[]): void { this.items = items; }
  statusChanged(_item: Appointment): void {}
}
