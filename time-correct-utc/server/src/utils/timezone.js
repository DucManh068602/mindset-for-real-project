import { DateTime, IANAZone } from 'luxon';

export const COMMON_TIMEZONES = [
  { id: 'America/Los_Angeles', label: 'Mỹ - Pacific (PST/PDT)' },
  { id: 'America/New_York', label: 'Mỹ - Eastern (EST/EDT)' },
  { id: 'America/Chicago', label: 'Mỹ - Central (CST/CDT)' },
  { id: 'Asia/Ho_Chi_Minh', label: 'Việt Nam (GMT+7)' },
  { id: 'Asia/Tokyo', label: 'Nhật Bản (GMT+9)' },
  { id: 'Asia/Singapore', label: 'Singapore (GMT+8)' },
  { id: 'Europe/London', label: 'Anh - London (GMT/BST)' },
  { id: 'Europe/Paris', label: 'Châu Âu - Paris (CET/CEST)' },
  { id: 'Australia/Sydney', label: 'Úc - Sydney (AEST/AEDT)' },
  { id: 'UTC', label: 'UTC (GMT+0)' },
];

export function isValidTimezone(tz) {
  return typeof tz === 'string' && IANAZone.isValidZone(tz);
}

/**
 * Chuyen doi gio dia phuong (tu form nguoi dung) + IANA timezone -> Date UTC tuyet doi.
 * @param {string} localDateTime - Dang 'YYYY-MM-DDTHH:mm'
 * @param {string} zone - Ten IANA timezone, vi du 'America/Los_Angeles'
 */
export function localToUtcDate(localDateTime, zone) {
  if (!isValidTimezone(zone)) {
    throw new Error(`Mui gio IANA khong hop le: ${zone}`);
  }
  const dt = DateTime.fromISO(localDateTime, { zone });
  if (!dt.isValid) {
    throw new Error(`Thoi gian dia phuong khong hop le: ${localDateTime} (${dt.invalidReason})`);
  }
  return dt.toUTC().toJSDate();
}

export function formatZoneView(utcDate, zone) {
  const dt = DateTime.fromJSDate(new Date(utcDate), { zone: 'utc' }).setZone(zone);
  const offsetHours = dt.offset / 60;
  const sign = offsetHours >= 0 ? '+' : '';
  return {
    timezone: zone,
    iso: dt.toISO(),
    date: dt.toFormat('dd/MM/yyyy'),
    isoDate: dt.toFormat('yyyy-MM-dd'),
    time: dt.toFormat('HH:mm'),
    full: dt.toFormat('HH:mm dd/MM/yyyy'),
    shortZone: dt.offsetNameShort,
    offsetLabel: `UTC${sign}${offsetHours}`,
    isInDST: dt.isInDST,
  };
}

/**
 * Tinh do lech ngay theo lich (calendar day) giua hai mui gio tai cung mot thoi diem UTC.
 * Khong diff truc tiep hai startOf('day') vi se bi sai lech do chenh mui gio (VD: 9h -> 0 ngay).
 */
export function getDayDiff(utcDate, fromZone, toZone) {
  const fromDt = DateTime.fromJSDate(new Date(utcDate), { zone: 'utc' }).setZone(fromZone);
  const toDt = DateTime.fromJSDate(new Date(utcDate), { zone: 'utc' }).setZone(toZone);
  const fromCal = DateTime.utc(fromDt.year, fromDt.month, fromDt.day);
  const toCal = DateTime.utc(toDt.year, toDt.month, toDt.day);
  return Math.round(toCal.diff(fromCal, 'days').days);
}

/**
 * Bo sung thong tin hien thi cho ca 3 goc nhin: client, utc, expert.
 */
export function enrichBooking(bookingDoc) {
  const b = typeof bookingDoc.toObject === 'function' ? bookingDoc.toObject() : bookingDoc;
  const clientStart = formatZoneView(b.startTimeUtc, b.clientTimezone);
  const expertStart = formatZoneView(b.startTimeUtc, b.expertTimezone);
  const utcStart = formatZoneView(b.startTimeUtc, 'UTC');
  const clientNotify = formatZoneView(b.notifyAtUtc, b.clientTimezone);
  const expertNotify = formatZoneView(b.notifyAtUtc, b.expertTimezone);
  const utcNotify = formatZoneView(b.notifyAtUtc, 'UTC');

  return {
    ...b,
    startTimeUtcIso: new Date(b.startTimeUtc).toISOString(),
    endTimeUtcIso: new Date(b.endTimeUtc).toISOString(),
    notifyAtUtcIso: new Date(b.notifyAtUtc).toISOString(),
    dayDiffClientToExpert: getDayDiff(b.startTimeUtc, b.clientTimezone, b.expertTimezone),
    dayDiffClientToUtc: getDayDiff(b.startTimeUtc, b.clientTimezone, 'UTC'),
    views: {
      client: {
        start: clientStart,
        end: formatZoneView(b.endTimeUtc, b.clientTimezone),
        notifyAt: clientNotify,
      },
      expert: {
        start: expertStart,
        end: formatZoneView(b.endTimeUtc, b.expertTimezone),
        notifyAt: expertNotify,
      },
      utc: {
        start: utcStart,
        end: formatZoneView(b.endTimeUtc, 'UTC'),
        notifyAt: utcNotify,
      },
    },
  };
}
