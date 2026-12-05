/** Calendar dates for editable forms use the user's local day, not a UTC timestamp. */
export function localCalendarDate(value = new Date()): string {
  return [value.getFullYear(), String(value.getMonth() + 1).padStart(2, "0"), String(value.getDate()).padStart(2, "0")].join("-");
}

export function localDateAfterDays(days: number, from = new Date()): string {
  const value = new Date(from);
  value.setDate(value.getDate() + days);
  return localCalendarDate(value);
}
