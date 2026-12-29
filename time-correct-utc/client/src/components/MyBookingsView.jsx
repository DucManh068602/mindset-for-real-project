import { useState } from 'react';
import {
  Bell,
  Calendar,
  CalendarClock,
  CalendarPlus,
  CheckCircle2,
  ExternalLink,
  Plus,
  Video,
} from 'lucide-react';
import { formatBookingForZone, shortCity } from '../utils/time.js';
import {
  buildGoogleCalendarUrl,
  getRelativeDayBadge,
  getTodayRelativeLabel,
} from '../utils/calendar.js';

export default function MyBookingsView({
  bookings,
  user,
  onCancel,
  onComplete,
  onReschedule,
  onExplore,
  onNewBooking,
}) {
  const [statusTab, setStatusTab] = useState('scheduled');
  const myZone = user.timezone;

  const filtered = bookings.filter((b) => b.status === statusTab);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Lịch hẹn của tôi</h1>
          <p className="text-sm text-slate-500 mt-1">
            Hiển thị theo múi giờ cá nhân: <span className="font-medium text-slate-700">{myZone}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-xs">
            {[
              { id: 'scheduled', label: 'Sắp tới' },
              { id: 'completed', label: 'Đã xong' },
              { id: 'cancelled', label: 'Đã hủy' },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setStatusTab(t.id)}
                className={`px-3.5 py-1.5 rounded-md font-medium transition ${
                  statusTab === t.id
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {t.label} ({bookings.filter((b) => b.status === t.id).length})
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={onNewBooking}
            className="inline-flex items-center gap-1.5 text-xs font-medium bg-slate-900 hover:bg-slate-800 text-white px-3.5 py-2 rounded-lg transition"
          >
            <Plus className="w-3.5 h-3.5" />
            Đặt lịch mới
          </button>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white border border-dashed border-slate-200 rounded-2xl p-12 text-center space-y-3">
          <Calendar className="w-8 h-8 text-slate-300 mx-auto" />
          <p className="text-sm font-medium text-slate-700">
            {statusTab === 'scheduled'
              ? 'Bạn chưa có lịch hẹn nào sắp tới'
              : 'Không có lịch hẹn trong mục này'}
          </p>
          {statusTab === 'scheduled' && (
            <button
              type="button"
              onClick={onExplore}
              className="px-4 py-2 text-xs font-medium rounded-lg bg-slate-900 text-white hover:bg-slate-800 transition"
            >
              Khám phá chuyên gia
            </button>
          )}
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-2xl divide-y divide-slate-100 overflow-hidden">
          {filtered.map((b) => {
            const mine = formatBookingForZone(b, myZone);
            const isExpert = b.expertEmail === user.email || b.expertId === user.id;
            const otherName = isExpert ? b.clientName : b.expertName;
            const otherZone = isExpert ? b.clientTimezone : b.expertTimezone;
            const otherTime = formatBookingForZone(b, otherZone);
            const diffZone = otherZone !== myZone;
            const dayBadge = diffZone
              ? getRelativeDayBadge(b.startTimeUtcIso || b.startTimeUtc, myZone, otherZone)
              : null;
            const todayLabel = getTodayRelativeLabel(b.startTimeUtcIso || b.startTimeUtc, myZone);

            return (
              <div key={b._id} className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-slate-50/50 transition">
                <div className="flex items-start gap-4">
                  {/* Date block */}
                  <div className="w-14 shrink-0 text-center rounded-xl border border-slate-200 bg-slate-50 py-2">
                    <div className="text-[10px] font-medium text-slate-500 uppercase">{mine.weekdayShort}</div>
                    <div className="text-xl font-bold text-slate-900 leading-tight tabular-nums">{mine.dayNum}</div>
                    <div className="text-[10px] text-slate-500">{mine.monthShort}</div>
                  </div>

                  {/* Info */}
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-slate-900">{b.title}</span>
                      <span
                        className={`text-[10px] font-medium px-2 py-0.5 rounded-full ${
                          b.meetingType === 'interview'
                            ? 'bg-violet-50 text-violet-700'
                            : 'bg-sky-50 text-sky-700'
                        }`}
                      >
                        {b.meetingType === 'interview' ? 'Phỏng vấn' : 'Tư vấn'}
                      </span>
                      {todayLabel && b.status === 'scheduled' && (
                        <span className={`text-[10px] font-medium px-2 py-0.5 rounded-full border ${todayLabel.cls}`}>
                          {todayLabel.label}
                        </span>
                      )}
                    </div>

                    <div className="text-xs text-slate-700 font-medium tabular-nums">
                      {mine.timeRange} ({mine.shortZone}) · với <span className="text-slate-900">{otherName}</span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5 text-[11px] text-slate-500">
                      {diffZone && (
                        <span className="inline-flex items-center gap-1.5">
                          <span>
                            Giờ {shortCity(otherZone)}: {otherTime.startTime} ({otherTime.shortDate})
                          </span>
                          {dayBadge && dayBadge.diff !== 0 && (
                            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800">
                              {dayBadge.label}
                            </span>
                          )}
                        </span>
                      )}
                      <span className="inline-flex items-center gap-1">
                        <Bell className="w-3 h-3" />
                        Nhắc trước {b.reminderMinutesBefore}p
                      </span>
                      {b.reminderSent && (
                        <span className="inline-flex items-center gap-1 text-emerald-600 font-medium">
                          <CheckCircle2 className="w-3 h-3" />
                          Đã nhắc
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Actions */}
                <div className="flex flex-wrap items-center gap-1.5 lg:shrink-0">
                  {b.status === 'scheduled' && (
                    <>
                      <a
                        href={buildGoogleCalendarUrl(b)}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 transition"
                        title="Thêm lịch vào Google Calendar"
                      >
                        <CalendarPlus className="w-3.5 h-3.5 text-sky-600" />
                        Google Calendar
                      </a>
                      <a
                        href={b.meetingLink}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 transition"
                      >
                        <Video className="w-3.5 h-3.5" />
                        Meet
                        <ExternalLink className="w-3 h-3 text-slate-400" />
                      </a>
                      <button
                        type="button"
                        onClick={() => onReschedule(b)}
                        className="inline-flex items-center gap-1 text-xs font-medium px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 transition"
                      >
                        <CalendarClock className="w-3.5 h-3.5" />
                        Đổi lịch
                      </button>
                      {isExpert && (
                        <button
                          type="button"
                          onClick={() => onComplete(b._id)}
                          className="text-xs font-medium px-2.5 py-1.5 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100 transition"
                        >
                          Xong
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onCancel(b._id)}
                        className="text-xs font-medium px-2.5 py-1.5 rounded-lg text-rose-600 hover:bg-rose-50 transition"
                      >
                        Hủy
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
