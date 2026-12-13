export interface Patient {
  apiId?: string;
  age?: number | null;
  aadhaar?: string;
  email?: string;
  occupation?: string;
  registrationId?: string;
  registrationName?: string;
  registrationPhone?: string;
  postalCode?: string;
  id: string;
  name: string;
  dob: string;
  /** Mr., Mrs., Ms. or Master. Picking one pre-fills the gender below. */
  title: string;
  /** Male, Female or Other. Starts from the title but can be changed. */
  sex: string;
  phone: string;
  altPhone?: string;
  city?: string;
  address: string;
  emergencyName: string;
  emergencyPhone: string;
  registered: string;
}

export class PatientStore {
  private items: Patient[] = [];

  list(): Patient[] {
    return this.items;
  }

  save(p: Patient): void {
    this.items = this.items.some(x => x.id === p.id)
      ? this.items.map(x => (x.id === p.id ? p : x))
      : [p, ...this.items];
  }

  replaceAll(items: Patient[]): void {
    this.items = items;
  }

  upsertLocal(p: Patient): void {
    this.items = this.items.some(x => x.id === p.id)
      ? this.items.map(x => (x.id === p.id ? p : x))
      : [p, ...this.items];
  }
}
