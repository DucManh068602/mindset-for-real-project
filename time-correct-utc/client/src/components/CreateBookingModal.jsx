import { useEffect, useMemo, useState } from 'react';
import { DateTime } from 'luxon';
import { Bell, Calendar, Clock, Globe, Loader2, X } from 'lucide-react';
import { api } from '../api.js';
import { DEFAULT_TIMEZONES, shortCity } from '../utils/time.js';

export default function CreateBookingModal({
  open,
  user,
  experts = [],
  onClose,
  onCreated,
  onPickExpertSlot,
}) {
  const isExpert = user?.role === 'expert';
  const [mode, setMode] = useState(isExpert ? 'invite_client' : 'pick_expert');
  const [clients, setClients] = useState([]);
  const [selectedClientId, setSelectedClientId] = useState('');
  const [customClient, setCustomClient] = useState({
    name: '',
    email: '',
    timezone: 'America/Los_Angeles',
  });
  const [title, setTitle] = useState('');
  const [meetingType, setMeetingType] = useState('consultation');
  const [localDateTime, setLocalDateTime] = useState(() =>
    DateTime.now()
      .setZone(user?.timezone || 'Asia/Ho_Chi_Minh')
      .plus({ days: 1 })
      .set({ hour: 10, minute: 0, second: 0, millisecond: 0 })
      .toFormat("yyyy-MM-dd'T'HH:mm")
  );
  const [duration, setDuration] = useState(60);
  const [reminder, setReminder] = useState(user?.defaultReminderMinutes || 15);
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setMode(user?.role === 'expert' ? 'invite_client' : 'pick_expert');
    setError('');
    setTitle('');
    setNotes('');
    setSelectedClientId('');
    setReminder(user?.defaultReminderMinutes || 15);
    setLocalDateTime(
      DateTime.now()
        .setZone(user?.timezone || 'Asia/Ho_Chi_Minh')
        .plus({ days: 1 })
        .set({ hour: 10, minute: 0, second: 0, millisecond: 0 })
        .toFormat("yyyy-MM-dd'T'HH:mm")
    );
  }, [user, open]);

  useEffect(() => {
    if (open && isExpert) {
      api
        .getClients()
        .then((res) => {
          const list = res.clients || [];
          setClients(list);
          if (list.length > 0 && !selectedClientId) {
            setSelectedClientId(list[0].id);
          }
        })
        .catch(() => {});
    }
  }, [open, isExpert, selectedClientId]);

  const targetClient = useMemo(() => {
    if (selectedClientId === 'custom') return customClient;
    return clients.find((c) => c.id === selectedClientId) || null;
  }, [clients, selectedClientId, customClient]);

  const preview = useMemo(() => {
    if (!localDateTime || !user?.timezone) return null;
    const myDt = DateTime.fromISO(localDateTime, { zone: user.timezone });
    if (!myDt.isValid) return null;
    const otherZone = targetClient?.timezone || 'America/Los_Angeles';
    const otherDt = myDt.setZone(otherZone);
    return {
      mine: `${myDt.toFormat('HH:mm dd/MM/yyyy')} (${myDt.offsetNameShort})`,
      other: `${otherDt.toFormat('HH:mm dd/MM/yyyy')} (${otherDt.offsetNameShort})`,
      otherCity: shortCity(otherZone),
      diff: otherZone !== user.timezone,
    };
  }, [localDateTime, user, targetClient]);

  if (!open || !user) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      const payload = {
        title:
          title.trim() ||
          (meetingType === 'interview'
            ? `Phỏng vấn với ${targetClient?.name || 'khách hàng'}`
            : `Tư vấn 1-1 với ${targetClient?.name || 'khách hàng'}`),
        meetingType,
        localDateTime,
        bookingTimezone: user.timezone,
        durationMinutes: Number(duration),
        reminderMinutesBefore: Number(reminder),
        notes,
      };
      if (selectedClientId === 'custom') {
        payload.clientName = customClient.name;
        payload.clientEmail = customClient.email;
        payload.clientTimezone = customClient.timezone;
      } else {
        payload.clientId = selectedClientId;
      }

      await api.createBooking(payload);
      onCreated();
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 backdrop-blur-[2px] p-4 overflow-y-auto">
      <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-lg shadow-2xl overflow-hidden my-auto">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Tạo lịch hẹn mới</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {isExpert
                ? 'Tạo lịch với khách hàng hoặc đặt lịch cùng chuyên gia khác.'
                : 'Chọn chuyên gia để xem khung giờ trống và đặt lịch.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Role toggle for expert */}
        {isExpert && (
          <div className="px-6 pt-4">
            <div className="grid grid-cols-2 gap-1.5 bg-slate-100 p-1 rounded-lg text-xs">
              <button
                type="button"
                onClick={() => setMode('invite_client')}
                className={`py-1.5 rounded-md font-medium transition ${
                  mode === 'invite_client' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'
                }`}
              >
                Mời khách hàng / Ứng viên
              </button>
              <button
                type="button"
                onClick={() => setMode('pick_expert')}
                className={`py-1.5 rounded-md font-medium transition ${
                  mode === 'pick_expert' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'
                }`}
              >
                Đặt với chuyên gia khác
              </button>
            </div>
          </div>
        )}

        {mode === 'pick_expert' ? (
          <div className="p-6 space-y-2.5 max-h-[60vh] overflow-y-auto">
            {experts
              .filter((e) => e.id !== user.id)
              .map((expert) => (
                <button
                  key={expert.id}
                  type="button"
                  onClick={() => {
                    onClose();
                    onPickExpertSlot(expert);
                  }}
                  className="w-full flex items-center justify-between p-3.5 rounded-xl border border-slate-200 hover:border-slate-900 hover:bg-slate-50 text-left transition"
                >
                  <div>
                    <div className="text-sm font-semibold text-slate-900">{expert.name}</div>
                    <div className="text-xs text-slate-500">
                      {expert.specialty} · {expert.workingHours?.start || '09:00'}–{expert.workingHours?.end || '18:00'} ({shortCity(expert.timezone)})
                    </div>
                  </div>
                  <span className="text-xs font-medium text-slate-900 bg-slate-100 px-2.5 py-1 rounded-lg">
                    Chọn giờ →
                  </span>
                </button>
              ))}
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="p-6 space-y-4">
            <div className="grid grid-cols-2 gap-2">
              {[
                { id: 'consultation', label: 'Tư vấn' },
                { id: 'interview', label: 'Phỏng vấn' },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setMeetingType(t.id)}
                  className={`py-2 text-xs font-medium rounded-lg border transition ${
                    meetingType === t.id
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Khách hàng / Ứng viên</label>
              <select
                value={selectedClientId}
                onChange={(e) => setSelectedClientId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
              >
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.email} · {shortCity(c.timezone)})
                  </option>
                ))}
                <option value="custom">+ Nhập khách hàng mới...</option>
              </select>
            </div>

            {selectedClientId === 'custom' && (
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    required
                    placeholder="Tên khách hàng"
                    value={customClient.name}
                    onChange={(e) => setCustomClient({ ...customClient, name: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs focus:border-slate-900 focus:outline-none"
                  />
                  <input
                    type="email"
                    required
                    placeholder="email@domain.com"
                    value={customClient.email}
                    onChange={(e) => setCustomClient({ ...customClient, email: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs focus:border-slate-900 focus:outline-none"
                  />
                </div>
                <select
                  value={customClient.timezone}
                  onChange={(e) => setCustomClient({ ...customClient, timezone: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:border-slate-900 focus:outline-none"
                >
                  {DEFAULT_TIMEZONES.map((tz) => (
                    <option key={tz.id} value={tz.id}>
                      {tz.label}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Tiêu đề buổi hẹn</label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="VD: Phỏng vấn kỹ thuật vòng 1 / Tư vấn kiến trúc"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
              />
            </div>

            <div>
              <label className="flex items-center gap-1.5 text-xs font-medium text-slate-700 mb-1">
                <Calendar className="w-3.5 h-3.5 text-slate-400" />
                Thời gian (tính theo múi giờ của bạn: {user.timezone})
              </label>
              <input
                type="datetime-local"
                required
                value={localDateTime}
                onChange={(e) => setLocalDateTime(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums focus:border-slate-900 focus:outline-none"
              />
            </div>

            {preview && preview.diff && (
              <div className="flex items-center gap-2 rounded-lg bg-slate-50 border border-slate-200 px-3 py-2 text-xs text-slate-600">
                <Globe className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span>
                  Phía {preview.otherCity} sẽ thấy: <strong className="text-slate-900">{preview.other}</strong>
                </span>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="flex items-center gap-1 text-xs font-medium text-slate-700 mb-1">
                  <Clock className="w-3.5 h-3.5 text-slate-400" />
                  Thời lượng
                </label>
                <select
                  value={duration}
                  onChange={(e) => setDuration(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-slate-900 focus:outline-none"
                >
                  <option value={30}>30 phút</option>
                  <option value={45}>45 phút</option>
                  <option value={60}>60 phút</option>
                  <option value={90}>90 phút</option>
                </select>
              </div>
              <div>
                <label className="flex items-center gap-1 text-xs font-medium text-slate-700 mb-1">
                  <Bell className="w-3.5 h-3.5 text-slate-400" />
                  Nhắc nhở
                </label>
                <select
                  value={reminder}
                  onChange={(e) => setReminder(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-slate-900 focus:outline-none"
                >
                  <option value={15}>Trước 15 phút</option>
                  <option value={20}>Trước 20 phút</option>
                </select>
              </div>
            </div>

            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ghi chú (tuỳ chọn)"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-slate-900 focus:outline-none"
            />

            {error && (
              <div className="text-xs text-rose-600 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
                {error}
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg transition"
              >
                Đóng
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-2 px-5 py-2 text-xs font-medium rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white transition"
              >
                {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Tạo lịch hẹn
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
