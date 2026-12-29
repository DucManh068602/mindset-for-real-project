import { DateTime } from 'luxon';

export const DEFAULT_TIMEZONES = [
  { id: 'America/Los_Angeles', label: 'Pacific Time — Los Angeles (PST/PDT)' },
  { id: 'America/New_York', label: 'Eastern Time — New York (EST/EDT)' },
  { id: 'America/Chicago', label: 'Central Time — Chicago (CST/CDT)' },
  { id: 'Asia/Ho_Chi_Minh', label: 'Việt Nam — TP.HCM / Hà Nội (GMT+7)' },
  { id: 'Asia/Singapore', label: 'Singapore (GMT+8)' },
  { id: 'Asia/Tokyo', label: 'Tokyo (GMT+9)' },
  { id: 'Europe/London', label: 'London (GMT/BST)' },
  { id: 'Europe/Paris', label: 'Paris (CET/CEST)' },
  { id: 'Australia/Sydney', label: 'Sydney (AEST/AEDT)' },
  { id: 'UTC', label: 'UTC (GMT+0)' },
];

export function detectBrowserTimezone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Ho_Chi_Minh';
  } catch {
    return 'Asia/Ho_Chi_Minh';
  }
}

export function getInitials(name = '') {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function formatBookingForZone(booking, zone) {
  const start = DateTime.fromISO(booking.startTimeUtcIso || booking.startTimeUtc, { zone: 'utc' }).setZone(zone);
  const end = DateTime.fromISO(booking.endTimeUtcIso || booking.endTimeUtc, { zone: 'utc' }).setZone(zone);
  const offsetHours = start.offset / 60;
  const offsetLabel = `GMT${offsetHours >= 0 ? `+${offsetHours}` : offsetHours}`;
  return {
    weekdayDate: start.setLocale('vi').toFormat('cccc, dd/MM/yyyy'),
    shortDate: start.toFormat('dd/MM/yyyy'),
    dayNum: start.toFormat('dd'),
    monthShort: `Th${start.month}`,
    weekdayShort: start.setLocale('vi').toFormat('ccc'),
    timeRange: `${start.toFormat('HH:mm')} – ${end.toFormat('HH:mm')}`,
    startTime: start.toFormat('HH:mm'),
    shortZone: start.offsetNameShort || offsetLabel,
    offsetLabel,
    isPast: end < DateTime.utc(),
  };
}

export function getNextDays(count = 14, zone = 'Asia/Ho_Chi_Minh') {
  const today = DateTime.now().setZone(zone).startOf('day');
  return Array.from({ length: count }, (_, i) => {
    const dt = today.plus({ days: i });
    return {
      isoDate: dt.toISODate(),
      dayNum: dt.toFormat('dd'),
      weekday: i === 0 ? 'Hôm nay' : i === 1 ? 'Ngày mai' : dt.setLocale('vi').toFormat('ccc'),
      month: `Th${dt.month}`,
    };
  });
}

export function shortCity(zone) {
  if (!zone) return '';
  if (zone === 'Asia/Ho_Chi_Minh') return 'Việt Nam';
  if (zone === 'America/Los_Angeles') return 'Los Angeles';
  if (zone === 'America/New_York') return 'New York';
  return zone.split('/').pop().replaceAll('_', ' ');
}

export function relativeTime(iso) {
  if (!iso) return '';
  return DateTime.fromISO(iso, { zone: 'utc' }).setLocale('vi').toRelative() || '';
}
