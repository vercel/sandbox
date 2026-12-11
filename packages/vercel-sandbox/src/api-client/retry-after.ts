export function retryAfterSeconds(value: string | null): number {
  const seconds = Number(value);
  if (!Number.isNaN(seconds)) return seconds;

  if (!value || !/^(Mon|Tue|Wed|Thu|Fri|Sat|Sun)/i.test(value)) return 0;
  const date = Date.parse(value);
  return Math.max(0, (date - Date.now()) / 1000) || 0;
}
