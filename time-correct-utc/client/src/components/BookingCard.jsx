import {
  BellRing,
  Briefcase,
  CheckCircle2,
  Clock,
  MessageSquare,
  Send,
  Trash2,
  XCircle,
} from 'lucide-react';
import { getShortCity } from '../utils/time.js';

export default function BookingCard({
  booking,
  perspective = 'dual',
  onTriggerReminder,
  onCancel,
  onDelete,
}) {
  const { views, dayDiffClientToExpert } = booking;
  const isInterview = booking.meetingType === 'interview';
  const isCancelled = booking.status === 'cancelled';

  const statusBadge = isCancelled
    ? { label: 'Đã hủy', cls: 'bg-slate-100 text-slate-600 border-slate-200' }
    : booking.reminderSent
      ? { label: 'Đã gửi nhắc nhở', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' }
      : { label: 'Đang chờ nhắc nhở', cls: 'bg-amber-50 text-amber-700 border-amber-200' };

  const singleView =
    perspective === 'client'
      ? { title: `Góc nhìn Khách hàng (${getShortCity(booking.clientTimezone)})`, data: views.client, tone: 'sky' }
      : perspective === 'expert'
        ? { title: `Góc nhìn Chuyên gia (${getShortCity(booking.expertTimezone)})`, data: views.expert, tone: 'emerald' }
        : perspective === 'utc'
          ? { title: 'Góc nhìn Hệ thống (UTC)', data: views.utc, tone: 'indigo' }
          : null;

  return (
    <div
      className={`bg-white border rounded-2xl p-5 shadow-sm transition ${
        isCancelled ? 'border-slate-200 opacity-70' : 'border-slate-200 hover:border-indigo-200'
      }`}
    >
      {/* Top header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-full border ${
                isInterview
                  ? 'bg-violet-50 text-violet-700 border-violet-200'
                  : 'bg-blue-50 text-blue-700 border-blue-200'
              }`}
            >
              {isInterview ? (
                <Briefcase className="w-3 h-3" />
              ) : (
                <MessageSquare className="w-3 h-3" />
              )}
              {isInterview ? 'Phỏng vấn' : 'Tư vấn'}
            </span>
            <span className={`inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-full border ${statusBadge.cls}`}>
              {booking.reminderSent ? (
                <CheckCircle2 className="w-3 h-3" />
              ) : (
                <Clock className="w-3 h-3" />
              )}
              {statusBadge.label}
            </span>
            {dayDiffClientToExpert !== 0 && (
              <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-200">
                Lệch {dayDiffClientToExpert > 0 ? `+${dayDiffClientToExpert}` : dayDiffClientToExpert} ngày
              </span>
            )}
          </div>
          <h3 className={`text-base font-semibold ${isCancelled ? 'line-through text-slate-500' : 'text-slate-900'}`}>
            {booking.title}
          </h3>
          <p className="text-xs text-slate-500">
            Khách: <span className="font-medium text-slate-700">{booking.clientName}</span> ({booking.clientTimezone}) · Chuyên gia:{' '}
            <span className="font-medium text-slate-700">{booking.expertName}</span> ({booking.expertTimezone})
          </p>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-1.5">
          {!isCancelled && (
            <button
              type="button"
              onClick={() => onTriggerReminder(booking._id)}
              className="inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1.5 rounded-lg bg-indigo-50 text-indigo-700 border border-indigo-200 hover:bg-indigo-100 transition"
              title="Giả lập tới giờ notifyAtUtc và bắn nhắc nhở cho cả 2 bên ngay"
            >
              <Send className="w-3.5 h-3.5" />
              Test nhắc nhở
            </button>
          )}
          {!isCancelled && (
            <button
              type="button"
              onClick={() => onCancel(booking._id)}
              className="p-1.5 rounded-lg text-slate-400 hover:text-amber-600 hover:bg-amber-50 transition"
              title="Hủy lịch"
            >
              <XCircle className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={() => onDelete(booking._id)}
            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition"
            title="Xóa lịch"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Time display */}
      {perspective === 'dual' ? (
        <div className="mt-4 grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="rounded-xl bg-sky-50/70 border border-sky-200/80 p-3">
            <div className="flex items-center justify-between text-[11px] font-medium text-sky-700">
              <span>Khách ({getShortCity(booking.clientTimezone)})</span>
              <span className="font-mono">
                {views.client.start.shortZone} · {views.client.start.offsetLabel}
              </span>
            </div>
            <div className="mt-1 font-mono text-lg font-semibold text-slate-900 tabular-nums">
              {views.client.start.time} – {views.client.end.time}
            </div>
            <div className="flex items-center gap-1.5 text-xs text-slate-600 tabular-nums">
              <span>{views.client.start.date}</span>
              {views.client.start.isInDST && (
                <span className="text-[10px] font-medium px-1.5 py-0.2 rounded bg-amber-100 text-amber-800">
                  DST
                </span>
              )}
            </div>
          </div>

          <div className="rounded-xl bg-indigo-50/70 border border-indigo-200/80 p-3">
            <div className="flex items-center justify-between text-[11px] font-medium text-indigo-700">
              <span>Database (UTC)</span>
              <span className="font-mono">GMT+0</span>
            </div>
            <div className="mt-1 font-mono text-lg font-semibold text-indigo-900 tabular-nums">
              {views.utc.start.time} – {views.utc.end.time}
            </div>
            <div className="text-xs text-indigo-700/80 font-mono truncate" title={booking.startTimeUtcIso}>
              {views.utc.start.date} · {booking.durationMinutes}p
            </div>
          </div>

          <div className="rounded-xl bg-emerald-50/70 border border-emerald-200/80 p-3">
            <div className="flex items-center justify-between text-[11px] font-medium text-emerald-700">
              <span>Chuyên gia ({getShortCity(booking.expertTimezone)})</span>
              <span className="font-mono">{views.expert.start.offsetLabel}</span>
            </div>
            <div className="mt-1 font-mono text-lg font-semibold text-slate-900 tabular-nums">
              {views.expert.start.time} – {views.expert.end.time}
            </div>
            <div className="flex items-center gap-1.5 text-xs text-slate-600 tabular-nums">
              <span>{views.expert.start.date}</span>
              {dayDiffClientToExpert !== 0 && (
                <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-200 text-amber-900">
                  {dayDiffClientToExpert > 0 ? `+${dayDiffClientToExpert} ngày` : `${dayDiffClientToExpert} ngày`}
                </span>
              )}
            </div>
          </div>
        </div>
      ) : (
        <div
          className={`mt-4 rounded-xl border p-4 flex flex-wrap items-center justify-between gap-3 ${
            singleView.tone === 'sky'
              ? 'bg-sky-50 border-sky-200'
              : singleView.tone === 'emerald'
                ? 'bg-emerald-50 border-emerald-200'
                : 'bg-indigo-50 border-indigo-200'
          }`}
        >
          <div>
            <div className="text-xs font-medium text-slate-600">{singleView.title}</div>
            <div className="font-mono text-2xl font-bold text-slate-900 tabular-nums mt-0.5">
              {singleView.data.start.time} – {singleView.data.end.time}{' '}
              <span className="text-sm font-medium text-slate-600">({singleView.data.start.date})</span>
            </div>
          </div>
          <span className="font-mono text-xs font-medium px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-slate-700">
            {singleView.data.start.shortZone} · {singleView.data.start.offsetLabel}
            {singleView.data.start.isInDST ? ' · DST' : ''}
          </span>
        </div>
      )}

      {/* Reminder strip */}
      <div className="mt-3 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
        <div className="flex items-center gap-1.5">
          <BellRing className="w-3.5 h-3.5 text-amber-500" />
          <span>
            Nhắc trước <strong className="text-slate-800">{booking.reminderMinutesBefore} phút</strong> →{' '}
            <span className="font-mono text-indigo-700">{views.utc.notifyAt.full} UTC</span>
            <span className="hidden sm:inline text-slate-400">
              {' '}
              (Khách: {views.client.notifyAt.time} {views.client.notifyAt.shortZone} | VN: {views.expert.notifyAt.time})
            </span>
          </span>
        </div>
        <span className="font-mono text-[11px] text-slate-400">
          DB ISO: {booking.startTimeUtcIso}
        </span>
      </div>

      {booking.notes && (
        <p className="mt-2 text-xs text-slate-500 italic bg-slate-50 rounded-lg px-3 py-1.5">
          {booking.notes}
        </p>
      )}
    </div>
  );
}
