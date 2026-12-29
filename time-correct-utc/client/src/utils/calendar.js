import { DateTime } from 'luxon';

function toGCalUtc(iso) {
  return DateTime.fromISO(iso, { zone: 'utc' }).toFormat("yyyyMMdd'T'HHmmss'Z'");
}

/**
 * Tao duong dan "Add to Google Calendar" chuan UTC.
 * Google Calendar se tu dong hien thi dung mui gio dia phuong cua tung nguoi dung!
 */
export function buildGoogleCalendarUrl(booking) {
  const startIso = booking.startTimeUtcIso || booking.startTimeUtc;
  const endIso = booking.endTimeUtcIso || booking.endTimeUtc;
  const dates = `${toGCalUtc(startIso)}/${toGCalUtc(endIso)}`;

  const details = [
    booking.meetingType === 'interview' ? 'Buổi phỏng vấn' : 'Buổi tư vấn 1-1',
    `Khách hàng: ${booking.clientName} (${booking.clientEmail})`,
    `Chuyên gia: ${booking.expertName} (${booking.expertEmail})`,
    booking.meetingLink ? `Link tham gia: ${booking.meetingLink}` : '',
    booking.notes ? `Ghi chú: ${booking.notes}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: booking.title,
    dates,
    details,
    location: booking.meetingLink || 'Google Meet',
  });

  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

/**
 * Tinh nhan lech ngay theo lich (calendar day) giua mui gio cua minh va doi phuong.
 * Tra ve: { diff, label } — vi du { diff: 1, label: 'Ngày mai' } hoac { diff: -1, label: 'Hôm qua' }.
 */
export function getRelativeDayBadge(utcIso, myZone, otherZone) {
  const mine = DateTime.fromISO(utcIso, { zone: 'utc' }).setZone(myZone);
  const other = DateTime.fromISO(utcIso, { zone: 'utc' }).setZone(otherZone);
  const myCal = DateTime.utc(mine.year, mine.month, mine.day);
  const otherCal = DateTime.utc(other.year, other.month, other.day);
  const diff = Math.round(otherCal.diff(myCal, 'days').days);

  if (diff === 0) return { diff: 0, label: 'Cùng ngày' };
  if (diff === 1) return { diff: 1, label: 'Ngày mai' };
  if (diff === -1) return { diff: -1, label: 'Hôm qua' };
  return { diff, label: diff > 0 ? `+${diff} ngày` : `${diff} ngày` };
}

/**
 * Nhan gan cho ngay cua buoi hen so voi hom nay o mui gio ca nhan.
 */
export function getTodayRelativeLabel(utcIso, myZone) {
  const target = DateTime.fromISO(utcIso, { zone: 'utc' }).setZone(myZone);
  const now = DateTime.now().setZone(myZone);
  const tCal = DateTime.utc(target.year, target.month, target.day);
  const nCal = DateTime.utc(now.year, now.month, now.day);
  const diff = Math.round(tCal.diff(nCal, 'days').days);

  if (diff === 0) return { label: 'Hôm nay', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' };
  if (diff === 1) return { label: 'Ngày mai', cls: 'bg-amber-50 text-amber-700 border-amber-200' };
  if (diff === -1) return { label: 'Hôm qua', cls: 'bg-slate-100 text-slate-600 border-slate-200' };
  return null;
}
