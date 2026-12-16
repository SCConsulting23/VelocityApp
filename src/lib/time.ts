/** True if the given date/time is already in the past. */
export function isPast(date: string | null | undefined): boolean {
  if (!date) return true;
  return new Date(date).getTime() < Date.now();
}
