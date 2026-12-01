export function formatDate(value: string, options: Intl.DateTimeFormatOptions = { dateStyle: 'medium' }) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Unknown';
  return new Intl.DateTimeFormat('en', { timeZone: 'UTC', ...options }).format(date);
}

export function formatTimestamp(value: string) {
  return formatDate(value, { dateStyle: 'medium', timeStyle: 'short' });
}

export function formatPercent(value: number | null, digits = 1) {
  return value === null ? 'Not available' : `${(value * 100).toFixed(digits)}%`;
}

export function titleCase(value: string) {
  return value.toLowerCase().replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export function cx(...values: Array<string | false | null | undefined>) {
  return values.filter(Boolean).join(' ');
}
