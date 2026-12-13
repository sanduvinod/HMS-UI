/** The titles a patient can have. Picking one pre-fills the gender, which is still stored and can be changed. */
export const PATIENT_TITLES = ['Mr.', 'Mrs.', 'Ms.', 'Master'] as const;
export type PatientTitle = (typeof PATIENT_TITLES)[number];

export function genderOfTitle(title: string | null | undefined): 'Male' | 'Female' | 'Other' {
  return title === 'Mr.' || title === 'Master' ? 'Male' : title === 'Mrs.' || title === 'Ms.' ? 'Female' : 'Other';
}

/** "Mr. Ravi Kumar": the patient's name with the title in front, as shown on every patient screen. */
export function titledName(p: { title?: string | null; name: string }): string {
  return [p.title, p.name].filter(Boolean).join(' ');
}
