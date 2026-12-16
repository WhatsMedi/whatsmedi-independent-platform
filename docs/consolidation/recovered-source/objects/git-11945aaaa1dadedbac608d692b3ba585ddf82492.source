export function isOpenNow(hours: string | undefined, at = new Date()): boolean | null {
  if (!hours) return null;
  if (/^24\s*(hours?|\/7)$/i.test(hours.trim())) return true;
  const match = /^(\d{1,2}):(\d{2})\s*[-–]\s*(\d{1,2}):(\d{2})$/.exec(hours.trim());
  if (!match) return null;
  const [, sh, sm, eh, em] = match.map(Number);
  if (sh > 23 || eh > 23 || sm > 59 || em > 59) return null;
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(at);
  const now = Number(parts.find((part) => part.type === 'hour')?.value) * 60 + Number(parts.find((part) => part.type === 'minute')?.value);
  const start = sh * 60 + sm;
  const end = eh * 60 + em;
  if (start === end) return null;
  return start < end ? now >= start && now < end : now >= start || now < end;
}

/** Distance is a display helper only; it never makes a provider discoverable. */
export function distanceKm(a: { latitude: number; longitude: number }, b: { latitude: number; longitude: number }): number | null {
  if ([a, b].some((point) => !Number.isFinite(point.latitude) || !Number.isFinite(point.longitude) || Math.abs(point.latitude) > 90 || Math.abs(point.longitude) > 180))
    return null;
  const radians = (value: number) => (value * Math.PI) / 180;
  const latitude = radians(b.latitude - a.latitude);
  const longitude = radians(b.longitude - a.longitude);
  const distance = Math.sin(latitude / 2) ** 2 + Math.cos(radians(a.latitude)) * Math.cos(radians(b.latitude)) * Math.sin(longitude / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(distance), Math.sqrt(Math.max(0, 1 - distance)));
}
