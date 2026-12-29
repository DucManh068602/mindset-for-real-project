import { useMemo, useState } from 'react';
import { DateTime } from 'luxon';
import {
  ArrowRight,
  Bell,
  CalendarPlus,
  Clock,
  Sparkles,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react';
import { DEFAULT_TIMEZONES, getShortCity, previewBookingTimes } from '../utils/time.js';

function getInitialLocalTime(zone) {
  return DateTime.now()
    .setZone(zone)
    .plus({ days: 1 })
    .set({ hour: 20, minute: 0, second: 0, millisecond: 0 })
    .toFormat("yyyy-MM-dd'T'HH:mm");
}

export default function BookingForm({ timezones = DEFAULT_TIMEZONES, onCreated }) {
  const [form, setForm] = useState({
    title: 'Tư vấn hệ thống đặt lịch đa múi giờ',
    meetingType: 'consultation',
    clientName: 'Alex Miller',
    clientEmail: 'alex.miller@example.com',
    clientTimezone: 'America/Los_Angeles',
    expertName: 'Nguyễn Minh Quân',
    expertEmail: 'quan.nguyen@example.vn',
    expertTimezone: 'Asia/Ho_Chi_Minh',
    bookingTimezone: 'America/Los_Angeles',
    localDateTime: getInitialLocalTime('America/Los_Angeles'),
    durationMinutes: 60,
    reminderMinutesBefore: 15,
    notes: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const preview = useMemo(
    () =>
      previewBookingTimes({
        localDateTime: form.localDateTime,
        sourceZone: form.bookingTimezone,
        clientTimezone: form.clientTimezone,
        expertTimezone: form.expertTimezone,
        durationMinutes: form.durationMinutes,
        reminderMinutesBefore: form.reminderMinutesBefore,
      }),
    [form]
  );

  const update = (field, value) => {
    setError('');
    setSuccess('');
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  const applyPreset = (preset) => {
    setError('');
    setSuccess('');
    if (preset === 'winter_pst') {
      setForm((prev) => ({
        ...prev,
        title: 'Tư vấn kiến trúc (Case PST mùa đông)',
        meetingType: 'consultation',
        clientTimezone: 'America/Los_Angeles',
        expertTimezone: 'Asia/Ho_Chi_Minh',
        bookingTimezone: 'America/Los_Angeles',
        localDateTime: '2026-12-30T20:00',
        reminderMinutesBefore: 15,
      }));
    } else if (preset === 'summer_pdt') {
      setForm((prev) => ({
        ...prev,
        title: 'Phỏng vấn React Dev (Case PDT mùa hè)',
        meetingType: 'interview',
        clientTimezone: 'America/Los_Angeles',
        expertTimezone: 'Asia/Ho_Chi_Minh',
        bookingTimezone: 'America/Los_Angeles',
        localDateTime: '2027-07-15T20:00',
        reminderMinutesBefore: 20,
      }));
    } else if (preset === 'soon_reminder') {
      const soon = DateTime.now().setZone('America/Los_Angeles').plus({ minutes: 16 });
      setForm((prev) => ({
        ...prev,
        title: 'Demo nhắc nhở tự động (sau 16 phút)',
        meetingType: 'consultation',
        clientTimezone: 'America/Los_Angeles',
        expertTimezone: 'Asia/Ho_Chi_Minh',
        bookingTimezone: 'America/Los_Angeles',
        localDateTime: soon.toFormat("yyyy-MM-dd'T'HH:mm"),
        durationMinutes: 30,
        reminderMinutesBefore: 15,
      }));
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    setSuccess('');
    try {
      const result = await onCreated({
        ...form,
        durationMinutes: Number(form.durationMinutes),
        reminderMinutesBefore: Number(form.reminderMinutesBefore),
      });
      setSuccess(
        `Đã lưu lịch thành công! Mốc UTC trong MongoDB: ${result.startTimeUtcIso}`
      );
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Left: Form inputs */}
      <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">Tạo lịch hẹn mới</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Nhập theo giờ địa phương bất kỳ — backend sẽ tự quy đổi sang UTC để lưu MongoDB.
            </p>
          </div>
          <div className="inline-flex rounded-lg border border-slate-200 p-0.5 bg-slate-50">
            {[
              { id: 'consultation', label: 'Tư vấn' },
              { id: 'interview', label: 'Phỏng vấn' },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => update('meetingType', t.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition ${
                  form.meetingType === t.id
                    ? 'bg-white text-indigo-700 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {/* Quick presets */}
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500">
            <Sparkles className="w-3.5 h-3.5 text-amber-500" />
            Thử nhanh:
          </span>
          <button
            type="button"
            onClick={() => applyPreset('winter_pst')}
            className="text-[11px] font-medium px-2.5 py-1 rounded-full bg-sky-50 text-sky-700 border border-sky-200 hover:bg-sky-100 transition"
          >
            PST Mùa đông (UTC-8, lệch 15h)
          </button>
          <button
            type="button"
            onClick={() => applyPreset('summer_pdt')}
            className="text-[11px] font-medium px-2.5 py-1 rounded-full bg-amber-50 text-amber-700 border border-amber-200 hover:bg-amber-100 transition"
          >
            PDT Mùa hè (UTC-7, lệch 14h)
          </button>
          <button
            type="button"
            onClick={() => applyPreset('soon_reminder')}
            className="text-[11px] font-medium px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 transition"
          >
            Test nhắc nhở sau 1 phút
          </button>
        </div>

        <div className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Tiêu đề cuộc hẹn
            </label>
            <input
              type="text"
              required
              value={form.title}
              onChange={(e) => update('title', e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100"
              placeholder="VD: Tư vấn kiến trúc backend / Phỏng vấn Node.js"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="p-3.5 rounded-xl bg-sky-50/60 border border-sky-100 space-y-2.5">
              <div className="text-xs font-semibold text-sky-800">Khách hàng / Ứng viên</div>
              <input
                type="text"
                required
                value={form.clientName}
                onChange={(e) => update('clientName', e.target.value)}
                placeholder="Tên khách hàng"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm focus:border-sky-500 focus:outline-none"
              />
              <input
                type="email"
                required
                value={form.clientEmail}
                onChange={(e) => update('clientEmail', e.target.value)}
                placeholder="email@domain.com"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm focus:border-sky-500 focus:outline-none"
              />
              <select
                value={form.clientTimezone}
                onChange={(e) => update('clientTimezone', e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:border-sky-500 focus:outline-none"
              >
                {timezones.map((tz) => (
                  <option key={tz.id} value={tz.id}>
                    {tz.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="p-3.5 rounded-xl bg-emerald-50/60 border border-emerald-100 space-y-2.5">
              <div className="text-xs font-semibold text-emerald-800">Chuyên gia / Người phỏng vấn</div>
              <input
                type="text"
                required
                value={form.expertName}
                onChange={(e) => update('expertName', e.target.value)}
                placeholder="Tên chuyên gia"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm focus:border-emerald-500 focus:outline-none"
              />
              <input
                type="email"
                required
                value={form.expertEmail}
                onChange={(e) => update('expertEmail', e.target.value)}
                placeholder="expert@domain.vn"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm focus:border-emerald-500 focus:outline-none"
              />
              <select
                value={form.expertTimezone}
                onChange={(e) => update('expertTimezone', e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:border-emerald-500 focus:outline-none"
              >
                {timezones.map((tz) => (
                  <option key={tz.id} value={tz.id}>
                    {tz.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Chọn ngày & giờ bắt đầu
              </label>
              <input
                type="datetime-local"
                required
                value={form.localDateTime}
                onChange={(e) => update('localDateTime', e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Giờ bạn vừa chọn tính theo múi giờ nào?
              </label>
              <select
                value={form.bookingTimezone}
                onChange={(e) => update('bookingTimezone', e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100"
              >
                {timezones.map((tz) => (
                  <option key={tz.id} value={tz.id}>
                    {tz.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Thời lượng
              </label>
              <select
                value={form.durationMinutes}
                onChange={(e) => update('durationMinutes', e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              >
                <option value={30}>30 phút</option>
                <option value={45}>45 phút</option>
                <option value={60}>60 phút</option>
                <option value={90}>90 phút</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Nhắc nhở tự động (UTC - N phút)
              </label>
              <select
                value={form.reminderMinutesBefore}
                onChange={(e) => update('reminderMinutesBefore', e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              >
                <option value={15}>Trước 15 phút (UTC - 15p)</option>
                <option value={20}>Trước 20 phút (UTC - 20p)</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Ghi chú (tuỳ chọn)
            </label>
            <textarea
              rows={2}
              value={form.notes}
              onChange={(e) => update('notes', e.target.value)}
              placeholder="Nội dung trao đổi, yêu cầu chuẩn bị..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            />
          </div>
        </div>

        {error && (
          <div className="flex items-start gap-2 rounded-lg bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs text-rose-700">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}
        {success && (
          <div className="flex items-start gap-2 rounded-lg bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-xs text-emerald-700">
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{success}</span>
          </div>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white font-medium text-sm px-4 py-2.5 shadow-sm transition"
        >
          <CalendarPlus className="w-4 h-4" />
          {submitting ? 'Đang quy đổi UTC & lưu MongoDB...' : 'Xác nhận đặt lịch (Lưu theo UTC)'}
        </button>
      </div>

      {/* Right: Live UTC conversion preview */}
      <div className="lg:col-span-5 space-y-4">
        <div className="bg-slate-900 text-white rounded-2xl p-6 shadow-sm space-y-5">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold flex items-center gap-2">
              <Clock className="w-4 h-4 text-indigo-400" />
              Xem trước quy đổi thời gian thực
            </h3>
            {preview && (
              <span className="text-[11px] font-mono bg-slate-800 text-slate-300 px-2 py-0.5 rounded">
                Chênh {preview.hourDiffClientToExpert > 0 ? `+${preview.hourDiffClientToExpert}` : preview.hourDiffClientToExpert}h
              </span>
            )}
          </div>

          {!preview ? (
            <p className="text-xs text-slate-400">
              Chọn ngày và giờ hợp lệ để xem trước cách hệ thống lưu UTC và hiển thị cho hai bên.
            </p>
          ) : (
            <>
              {/* 3 clocks */}
              <div className="space-y-3">
                {/* Client */}
                <div className="rounded-xl bg-sky-500/10 border border-sky-400/25 p-3.5">
                  <div className="flex items-center justify-between text-[11px] text-sky-300 mb-1">
                    <span>Khách hàng · {getShortCity(form.clientTimezone)}</span>
                    <span className="font-mono">
                      {preview.client.start.shortZone} ({preview.client.start.offsetLabel})
                    </span>
                  </div>
                  <div className="flex items-baseline justify-between">
                    <span className="font-mono text-2xl font-semibold tabular-nums text-white">
                      {preview.client.start.time}
                      <span className="text-sm text-sky-200/80 font-normal">
                        {' '}– {preview.client.end.time}
                      </span>
                    </span>
                    <span className="text-xs text-sky-200 tabular-nums">
                      {preview.client.start.date}
                    </span>
                  </div>
                  {preview.client.start.isInDST && (
                    <div className="mt-1.5 inline-block text-[10px] font-medium px-2 py-0.5 rounded bg-amber-400/20 text-amber-200 border border-amber-300/30">
                      Đang áp dụng giờ mùa hè (DST)
                    </div>
                  )}
                </div>

                {/* UTC */}
                <div className="rounded-xl bg-indigo-500/15 border border-indigo-400/35 p-3.5">
                  <div className="flex items-center justify-between text-[11px] text-indigo-300 mb-1">
                    <span>Lưu trong MongoDB (UTC)</span>
                    <span className="font-mono">GMT+0</span>
                  </div>
                  <div className="flex items-baseline justify-between">
                    <span className="font-mono text-xl font-semibold tabular-nums text-indigo-100">
                      {preview.utc.start.time} – {preview.utc.end.time}
                    </span>
                    <span className="text-xs text-indigo-200 tabular-nums">
                      {preview.utc.start.date}
                    </span>
                  </div>
                  <div className="mt-1.5 font-mono text-[11px] text-indigo-300/90 break-all">
                    startTimeUtc: &quot;{preview.startUtcIso}&quot;
                  </div>
                </div>

                {/* Expert */}
                <div className="rounded-xl bg-emerald-500/10 border border-emerald-400/25 p-3.5">
                  <div className="flex items-center justify-between text-[11px] text-emerald-300 mb-1">
                    <span>Chuyên gia · {getShortCity(form.expertTimezone)}</span>
                    <span className="font-mono">
                      {preview.expert.start.shortZone} ({preview.expert.start.offsetLabel})
                    </span>
                  </div>
                  <div className="flex items-baseline justify-between">
                    <span className="font-mono text-2xl font-semibold tabular-nums text-white">
                      {preview.expert.start.time}
                      <span className="text-sm text-emerald-200/80 font-normal">
                        {' '}– {preview.expert.end.time}
                      </span>
                    </span>
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs text-emerald-200 tabular-nums">
                        {preview.expert.start.date}
                      </span>
                      {preview.dayDiffClientToExpert !== 0 && (
                        <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-400 text-slate-900">
                          {preview.dayDiffClientToExpert > 0
                            ? `+${preview.dayDiffClientToExpert} ngày`
                            : `${preview.dayDiffClientToExpert} ngày`}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* Reminder calculation */}
              <div className="pt-3 border-t border-slate-800 space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-medium text-amber-300">
                  <Bell className="w-3.5 h-3.5" />
                  <span>Thời điểm gửi nhắc nhở (UTC - {form.reminderMinutesBefore} phút)</span>
                </div>
                <div className="rounded-lg bg-slate-800/80 p-3 space-y-1.5 text-xs font-mono tabular-nums">
                  <div className="flex items-center justify-between text-indigo-300">
                    <span>UTC Trigger</span>
                    <span>{preview.utc.notifyAt.full} UTC</span>
                  </div>
                  <div className="flex items-center justify-between text-slate-300">
                    <span>Khách hàng nhận lúc</span>
                    <span>
                      {preview.client.notifyAt.full} ({preview.client.notifyAt.shortZone})
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-slate-300">
                    <span>Chuyên gia nhận lúc</span>
                    <span>
                      {preview.expert.notifyAt.full} ({preview.expert.notifyAt.offsetLabel})
                    </span>
                  </div>
                </div>
              </div>
            </>
          )}
        </div>

        {/* Mini visual formula card */}
        <div className="bg-white border border-slate-200 rounded-2xl p-4 text-xs text-slate-600 space-y-2 shadow-sm">
          <div className="font-semibold text-slate-800">Luồng xử lý chuẩn UTC</div>
          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            <span className="px-2 py-1 rounded bg-sky-50 text-sky-700 border border-sky-200 font-medium">
              Giờ địa phương
            </span>
            <ArrowRight className="w-3 h-3 text-slate-400" />
            <span className="px-2 py-1 rounded bg-indigo-50 text-indigo-700 border border-indigo-200 font-medium">
              Lưu MongoDB (UTC)
            </span>
            <ArrowRight className="w-3 h-3 text-slate-400" />
            <span className="px-2 py-1 rounded bg-amber-50 text-amber-700 border border-amber-200 font-medium">
              notifyAt = UTC - 15p/20p
            </span>
            <ArrowRight className="w-3 h-3 text-slate-400" />
            <span className="px-2 py-1 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 font-medium">
              Hiển thị theo IANA TZ
            </span>
          </div>
        </div>
      </div>
    </form>
  );
}
