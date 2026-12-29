import { useEffect, useMemo, useState } from 'react';
import { DateTime } from 'luxon';
import { CalendarClock, Check, Globe, Loader2, X } from 'lucide-react';
import { api } from '../api.js';
import { getNextDays, shortCity } from '../utils/time.js';
import { getRelativeDayBadge } from '../utils/calendar.js';

export default function RescheduleModal({ booking, user, onClose, onRescheduled }) {
  const myZone = user?.timezone || 'Asia/Ho_Chi_Minh';
  const isExpert = booking && (booking.expertId === user?.id || booking.expertEmail === user?.email);
  const otherZone = booking ? (isExpert ? booking.clientTimezone : booking.expertTimezone) : myZone;

  const days = useMemo(() => getNextDays(14, myZone), [myZone]);
  const [selectedDate, setSelectedDate] = useState(days[1]?.isoDate || days[0].isoDate);
  const [slots, setSlots] = useState([]);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [selectedSlot, setSelectedSlot] = useState(null);
  const [customLocalTime, setCustomLocalTime] = useState(() =>
    DateTime.now().setZone(myZone).plus({ days: 2 }).set({ hour: 10, minute: 0 }).toFormat("yyyy-MM-dd'T'HH:mm")
  );
  const [useCustom, setUseCustom] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!booking || !booking.expertId || useCustom) return;
    let active = true;
    setLoadingSlots(true);
    setSelectedSlot(null);
    setError('');

    api
      .getAvailability(booking.expertId, {
        date: selectedDate,
        viewerTimezone: myZone,
        durationMinutes: booking.durationMinutes || 60,
      })
      .then((res) => {
        if (active) setSlots(res.slots || []);
      })
      .catch((err) => {
        if (active) setError(err.message);
      })
      .finally(() => {
        if (active) setLoadingSlots(false);
      });

    return () => {
      active = false;
    };
  }, [booking, selectedDate, myZone, useCustom]);

  if (!booking) return null;

  const previewUtcIso = useCustom
    ? DateTime.fromISO(customLocalTime, { zone: myZone }).toUTC().toISO()
    : selectedSlot?.startTimeUtcIso;

  const previewBadge = previewUtcIso ? getRelativeDayBadge(previewUtcIso, myZone, otherZone) : null;
  const previewOtherTime = previewUtcIso
    ? DateTime.fromISO(previewUtcIso, { zone: 'utc' }).setZone(otherZone)
    : null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      const payload = useCustom
        ? { localDateTime: customLocalTime, bookingTimezone: myZone }
        : { startTimeUtcIso: selectedSlot?.startTimeUtcIso };
      if (!payload.startTimeUtcIso && !payload.localDateTime) {
        setError('Vui lòng chọn thời gian mới.');
        setSubmitting(false);
        return;
      }
      await api.rescheduleBooking(booking._id, payload);
      onRescheduled();
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 backdrop-blur-[2px] p-4 overflow-y-auto">
      <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-2xl shadow-2xl overflow-hidden my-auto">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <CalendarClock className="w-5 h-5 text-slate-700" />
            <div>
              <h2 className="text-base font-semibold text-slate-900">Đổi lịch hẹn</h2>
              <p className="text-xs text-slate-500 mt-0.5 truncate max-w-md">{booking.title}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          {isExpert && (
            <div className="grid grid-cols-2 gap-1.5 bg-slate-100 p-1 rounded-lg text-xs max-w-sm">
              <button
                type="button"
                onClick={() => setUseCustom(false)}
                className={`py-1.5 rounded-md font-medium transition ${
                  !useCustom ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'
                }`}
              >
                Chọn slot theo lịch
              </button>
              <button
                type="button"
                onClick={() => setUseCustom(true)}
                className={`py-1.5 rounded-md font-medium transition ${
                  useCustom ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'
                }`}
              >
                Nhập giờ tùy chỉnh
              </button>
            </div>
          )}

          {!useCustom ? (
            <div className="space-y-4">
              <div className="flex gap-2 overflow-x-auto pb-1">
                {days.map((d) => {
                  const active = d.isoDate === selectedDate;
                  return (
                    <button
                      key={d.isoDate}
                      type="button"
                      onClick={() => setSelectedDate(d.isoDate)}
                      className={`shrink-0 w-[68px] rounded-xl border py-2 px-1.5 text-center transition ${
                        active
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white text-slate-700 border-slate-200 hover:border-slate-400'
                      }`}
                    >
                      <div className={`text-[10px] font-medium ${active ? 'text-slate-300' : 'text-slate-500'}`}>
                        {d.weekday}
                      </div>
                      <div className="text-base font-bold leading-tight mt-0.5 tabular-nums">{d.dayNum}</div>
                      <div className={`text-[10px] ${active ? 'text-slate-300' : 'text-slate-400'}`}>{d.month}</div>
                    </button>
                  );
                })}
              </div>

              {loadingSlots ? (
                <div className="h-28 flex items-center justify-center text-xs text-slate-500 gap-2">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Đang tải khung giờ trống...
                </div>
              ) : slots.length === 0 ? (
                <div className="h-28 flex items-center justify-center text-xs text-slate-500 border border-dashed border-slate-200 rounded-xl">
                  Không có slot trống trong ngày này.
                </div>
              ) : (
                <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 max-h-48 overflow-y-auto pr-1">
                  {slots.map((s) => {
                    const selected = selectedSlot?.startTimeUtcIso === s.startTimeUtcIso;
                    return (
                      <button
                        key={s.startTimeUtcIso}
                        type="button"
                        disabled={!s.available}
                        onClick={() => setSelectedSlot(s)}
                        className={`rounded-lg border px-2.5 py-2 text-center transition tabular-nums ${
                          !s.available
                            ? 'bg-slate-50 text-slate-300 border-slate-100 line-through cursor-not-allowed'
                            : selected
                              ? 'bg-slate-900 text-white border-slate-900'
                              : 'bg-white text-slate-800 border-slate-200 hover:border-slate-900'
                        }`}
                      >
                        <div className="text-sm font-semibold">{s.viewerTime}</div>
                        <div className={`text-[10px] ${selected ? 'text-slate-300' : 'text-slate-400'}`}>
                          {s.viewerShortZone}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Chọn ngày giờ mới ({myZone})
              </label>
              <input
                type="datetime-local"
                required
                value={customLocalTime}
                onChange={(e) => setCustomLocalTime(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums focus:border-slate-900 focus:outline-none"
              />
            </div>
          )}

          {previewOtherTime && otherZone !== myZone && (
            <div className="rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-700">
              <div className="flex items-center gap-2">
                <Globe className="w-4 h-4 text-slate-400" />
                <span>
                  Giờ phía {shortCity(otherZone)}:{' '}
                  <strong className="text-slate-900">
                    {previewOtherTime.toFormat('HH:mm dd/MM/yyyy')} ({previewOtherTime.offsetNameShort})
                  </strong>
                </span>
              </div>
              {previewBadge && previewBadge.diff !== 0 && (
                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">
                  {previewBadge.label}
                </span>
              )}
            </div>
          )}

          {previewUtcIso && (
            <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
              <Check className="w-3.5 h-3.5 text-emerald-600" />
              <span>Hệ thống sẽ tự động đặt lại nhắc nhở trước {booking.reminderMinutesBefore} phút và gửi thông báo cho cả 2 bên.</span>
            </div>
          )}

          {error && (
            <div className="text-xs text-rose-600 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg transition"
            >
              Đóng
            </button>
            <button
              type="submit"
              disabled={submitting || (!useCustom && !selectedSlot)}
              className="inline-flex items-center gap-2 px-5 py-2 text-xs font-medium rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white transition"
            >
              {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              Xác nhận đổi lịch
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
