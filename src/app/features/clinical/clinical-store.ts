import { Injectable } from '@angular/core';
import { Subject } from 'rxjs';
import { Patient } from '../patients/patient-store';

export interface Medicine { name: string; dose: string; route: string; frequency: string; duration: string; instructions: string; }

/** A consultation or discharge summary. Finalized records are locked. */
export interface ClinicalRecord {
  /** Server id (Guid). */
  apiId?: string;
  finalizedBy?: string;
  id: string;
  kind: 'Consultation' | 'Discharge summary';
  patient: Patient;
  doctor: string;
  date: string;
  admissionId: string;
  complaint: string;
  history: string;
  allergies: string;
  examination: string;
  diagnosis: string;
  course: string;
  condition: string;
  advice: string;
  followUp: string;
  medicines: Medicine[];
  status: 'Draft' | 'Finalized';
  reviewed: boolean;
  finalizedAt: string;
}

/**
 * Clinical records kept in memory (used by tests). The app provides ApiClinicalStore
 * (clinical-api.ts) in its place, which loads and saves through the API.
 */
@Injectable()
export class ClinicalStore {
  private rows: ClinicalRecord[] = [];
  /** Fires after a record was created, saved or finalized on the server, so the list reads its page again. */
  readonly changed = new Subject<void>();
  /** Turns a server row into a screen record (the API store knows how). */
  recordFromDto(_r: unknown): ClinicalRecord | null { return null; }
  get records(): ClinicalRecord[] { return this.rows; }
  set records(v: ClinicalRecord[]) { this.rows = v; }
  // Change hooks, called after the screen has changed its own copy. The API store saves them.
  created(_r: ClinicalRecord): void {}
  saved(_r: ClinicalRecord): void {}
  finalized(_r: ClinicalRecord): void {}
}
