import { useEffect, useMemo, useState } from 'react';
import { Bell, Calendar, Check, Clock, Globe, Loader2, Video, X } from 'lucide-react';
import { api } from '../api.js';
import { DEFAULT_TIMEZONES, getInitials, getNextDays, shortCity } from '../utils/time.js';

export default function BookingModal({
  expert,
  user,
  viewerTimezone,
  onClose,
  onRequireAuth,
  onBooked,
}) {
  const [zone, setZone] = useState(viewerTimezone || 'America/Los_Angeles');
  const [duration, setDuration] = useState(60);
  const [meetingType, setMeetingType] = useState('consultation');
  const [reminder, setReminder] = useState(user?.defaultReminderMinutes || 15);
  const days = useMemo(() => getNextDays(14, zone), [zone]);
  const [selectedDate, setSelectedDate] = useState(days[1]?.isoDate || days[0].isoDate);
  const [slots, setSlots] = useState([]);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [selectedSlot, setSelectedSlot] = useState(null);
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!days.some((d) => d.isoDate === selectedDate)) {
      setSelectedDate(days[0].isoDate);
    }
  }, [days, selectedDate]);

  useEffect(() => {
    if (!expert) return;
    let active = true;
    setLoadingSlots(true);
    setSelectedSlot(null);
    setError('');

    api
      .getAvailability(expert.id, {
        date: selectedDate,
        viewerTimezone: zone,
        durationMinutes: duration,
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
  }, [expert, selectedDate, zone, duration]);

  if (!expert) return null;

  const handleConfirm = async (e) => {
    e.preventDefault();
    if (!user) {
      onRequireAuth();
      return;
    }
    if (!selectedSlot) {
      setError('Vui lòng chọn một khung giờ còn trống.');
      return;
    }

    setSubmitting(true);
    setError('');
    try {
      const finalTitle =
        title.trim() ||
        (meetingType === 'interview'
          ? `Phỏng vấn với ${expert.name}`
          : `Tư vấn 1-1 với ${expert.name}`);
      await api.createBooking({
        expertId: expert.id,
        title: finalTitle,
        meetingType,
        startTimeUtcIso: selectedSlot.startTimeUtcIso,
        durationMinutes: duration,
        reminderMinutesBefore: reminder,
        notes,
      });
      onBooked();
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 backdrop-blur-[2px] p-4 overflow-y-auto">
      <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-4xl shadow-2xl overflow-hidden my-auto">
        <div className="grid grid-cols-1 md:grid-cols-12">
          {/* Left info column */}
          <div className="md:col-span-4 bg-slate-50 border-b md:border-b-0 md:border-r border-slate-200 p-6 flex flex-col justify-between gap-6">
            <div className="space-y-4">
              <div className="flex items-center gap-3">
                <div
                  className={`w-11 h-11 rounded-full ${expert.avatarColor || 'bg-slate-800'} text-white font-semibold text-sm flex items-center justify-center`}
                >
                  {getInitials(expert.name)}
                </div>
                <div>
                  <div className="text-sm font-semibold text-slate-900">{expert.name}</div>
                  <div className="text-xs text-slate-500">{expert.specialty}</div>
                </div>
              </div>

              <h2 className="text-lg font-bold text-slate-900 leading-snug">
                {meetingType === 'interview' ? 'Đặt lịch phỏng vấn' : 'Đặt lịch tư vấn 1-1'}
              </h2>

              <div className="space-y-3 text-xs text-slate-600">
                <div className="flex items-center gap-2">
                  <Video className="w-4 h-4 text-slate-400" />
                  <span>Google Meet (tạo tự động sau khi đặt)</span>
                </div>
                <div className="flex items-center gap-2">
                  <Clock className="w-4 h-4 text-slate-400" />
                  <span>{duration} phút</span>
                </div>
                <div className="flex items-center gap-2">
                  <Bell className="w-4 h-4 text-slate-400" />
                  <span>Nhắc trước {reminder} phút cho cả 2 bên</span>
                </div>
              </div>

              <div className="pt-2 space-y-3">
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">
                    Loại buổi hẹn
                  </label>
                  <div className="grid grid-cols-2 gap-1.5">
                    {[
                      { id: 'consultation', label: 'Tư vấn' },
                      { id: 'interview', label: 'Phỏng vấn' },
                    ].map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setMeetingType(t.id)}
                        className={`py-1.5 text-xs font-medium rounded-lg border transition ${
                          meetingType === t.id
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">
                      Thời lượng
                    </label>
                    <select
                      value={duration}
                      onChange={(e) => setDuration(Number(e.target.value))}
                      className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs focus:outline-none focus:border-slate-900"
                    >
                      <option value={30}>30 phút</option>
                      <option value={45}>45 phút</option>
                      <option value={60}>60 phút</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">
                      Nhắc nhở
                    </label>
                    <select
                      value={reminder}
                      onChange={(e) => setReminder(Number(e.target.value))}
                      className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs focus:outline-none focus:border-slate-900"
                    >
                      <option value={15}>Trước 15p</option>
                      <option value={20}>Trước 20p</option>
                    </select>
                  </div>
                </div>
              </div>
            </div>

            <div>
              <label className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500 mb-1">
                <Globe className="w-3.5 h-3.5" />
                Múi giờ hiển thị của bạn
              </label>
              <select
                value={zone}
                onChange={(e) => setZone(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 focus:outline-none focus:border-slate-900"
              >
                {DEFAULT_TIMEZONES.map((tz) => (
                  <option key={tz.id} value={tz.id}>
                    {tz.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Right slot picker */}
          <div className="md:col-span-8 p-6 flex flex-col">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <Calendar className="w-4 h-4 text-slate-500" />
                <span>Chọn ngày & giờ</span>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* 14-day strip */}
            <div className="flex gap-2 overflow-x-auto pb-2">
              {days.map((d) => {
                const active = d.isoDate === selectedDate;
                return (
                  <button
                    key={d.isoDate}
                    type="button"
                    onClick={() => setSelectedDate(d.isoDate)}
                    className={`shrink-0 w-[72px] rounded-xl border py-2.5 px-2 text-center transition ${
                      active
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-white text-slate-700 border-slate-200 hover:border-slate-400'
                    }`}
                  >
                    <div className={`text-[10px] font-medium ${active ? 'text-slate-300' : 'text-slate-500'}`}>
                      {d.weekday}
                    </div>
                    <div className="text-lg font-bold leading-tight mt-0.5 tabular-nums">{d.dayNum}</div>
                    <div className={`text-[10px] ${active ? 'text-slate-300' : 'text-slate-400'}`}>
                      {d.month}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Slots grid */}
            <div className="mt-4 flex-1 min-h-[160px]">
              {loadingSlots ? (
                <div className="h-36 flex items-center justify-center text-xs text-slate-500 gap-2">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Đang tải khung giờ trống...
                </div>
              ) : slots.length === 0 ? (
                <div className="h-36 flex items-center justify-center text-xs text-slate-500 border border-dashed border-slate-200 rounded-xl">
                  Không có khung giờ trống trong ngày này. Vui lòng chọn ngày khác.
                </div>
              ) : (
                <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 max-h-56 overflow-y-auto pr-1">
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
                              ? 'bg-slate-900 text-white border-slate-900 shadow-sm'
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

            {/* Confirmation form */}
            <form onSubmit={handleConfirm} className="mt-5 pt-4 border-t border-slate-100 space-y-3">
              {selectedSlot && (
                <div className="rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 text-slate-900 font-medium">
                    <Check className="w-4 h-4 text-emerald-600" />
                    <span>
                      {selectedSlot.viewerTime} – {selectedSlot.viewerEndTime}, ngày {selectedSlot.viewerDate} ({selectedSlot.viewerShortZone})
                    </span>
                  </div>
                  {expert.timezone !== zone && (
                    <span className="text-slate-500">
                      Tương ứng {selectedSlot.expertTime} ({selectedSlot.expertDate}) giờ {shortCity(expert.timezone)}
                    </span>
                  )}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder={
                    meetingType === 'interview'
                      ? 'VD: Phỏng vấn Senior React Dev'
                      : 'VD: Tư vấn kiến trúc hệ thống'
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-slate-900 focus:outline-none"
                />
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Ghi chú ngắn (tuỳ chọn)"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-slate-900 focus:outline-none"
                />
              </div>

              {error && (
                <div className="text-xs text-rose-600 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
                  {error}
                </div>
              )}

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg transition"
                >
                  Đóng
                </button>
                <button
                  type="submit"
                  disabled={submitting || !selectedSlot}
                  className="inline-flex items-center gap-2 px-5 py-2 text-xs font-medium rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white transition"
                >
                  {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  {user ? 'Xác nhận đặt lịch' : 'Đăng nhập để đặt lịch'}
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
