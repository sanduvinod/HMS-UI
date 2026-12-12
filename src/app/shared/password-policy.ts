export const PASSWORD_HINT = 'Use 10 or more characters with an upper-case letter, a lower-case letter and a number.';

export function passwordIssue(password: string): string {
  if (!password || password.length < 10) return 'Use at least 10 characters.';
  if (!/[a-z]/.test(password) || !/[A-Z]/.test(password) || !/d/.test(password)) return PASSWORD_HINT;
  return '';
}
