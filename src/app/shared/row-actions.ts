/**
 * Which action buttons a list row offers is decided by the API and sent with the row as `allowedActions`.
 * Screens only ask this question; they never test a status or a permission themselves.
 */
export interface HasActions { allowedActions?: string[] | null }
export const hasAction = (row: HasActions | null | undefined, action: string): boolean => !!row?.allowedActions?.includes(action);
