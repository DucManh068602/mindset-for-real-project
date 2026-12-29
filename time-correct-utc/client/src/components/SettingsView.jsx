import { useState } from 'react';
import { CheckCircle2, Loader2 } from 'lucide-react';
import { api } from '../api.js';
import { DEFAULT_TIMEZONES } from '../utils/time.js';

export default function SettingsView({ user, onUpdated }) {
  const [form, setForm] = useState({
    name: user.name || '',
    headline: user.headline || '',
    specialty: user.specialty || '',
    locationLabel: user.locationLabel || '',
    timezone: user.timezone || 'Asia/Ho_Chi_Minh',
    defaultReminderMinutes: user.defaultReminderMinutes || 15,
    workStart: user.workingHours?.start || '09:00',
    workEnd: user.workingHours?.end || '18:00',
  });
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setSaved(false);
    setError('');
    try {
      const payload = {
        name: form.name,
        headline: form.headline,
        specialty: form.specialty,
        locationLabel: form.locationLabel,
        timezone: form.timezone,
        defaultReminderMinutes: Number(form.defaultReminderMinutes),
      };
      if (user.role === 'expert') {
        payload.workingHours = {
          start: form.workStart,
          end: form.workEnd,
          days: user.workingHours?.days || [1, 2, 3, 4, 5],
        };
      }
      const res = await api.updateProfile(payload);
      onUpdated(res.user);
      setSaved(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Cài đặt tài khoản</h1>
        <p className="text-sm text-slate-500 mt-1">
          Mọi lịch hẹn và thông báo sẽ tự động cập nhật ngay khi bạn đổi múi giờ.
        </p>
      </div>

      <form onSubmit={submit} className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Họ và tên</label>
            <input
              type="text"
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Email</label>
            <input
              type="email"
              disabled
              value={user.email}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-500"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">Chức danh / Giới thiệu ngắn</label>
          <input
            type="text"
            value={form.headline}
            onChange={(e) => setForm({ ...form, headline: e.target.value })}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Múi giờ hiển thị (IANA)</label>
            <select
              value={form.timezone}
              onChange={(e) => setForm({ ...form, timezone: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
            >
              {DEFAULT_TIMEZONES.map((tz) => (
                <option key={tz.id} value={tz.id}>
                  {tz.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Nhắc nhở mặc định</label>
            <select
              value={form.defaultReminderMinutes}
              onChange={(e) => setForm({ ...form, defaultReminderMinutes: Number(e.target.value) })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
            >
              <option value={15}>Trước 15 phút</option>
              <option value={20}>Trước 20 phút</option>
            </select>
          </div>
        </div>

        {user.role === 'expert' && (
          <div className="pt-4 border-t border-slate-100 space-y-3">
            <div className="text-xs font-semibold text-slate-900">Khung giờ nhận lịch (theo múi giờ của bạn)</div>
            <div className="grid grid-cols-2 gap-4 max-w-xs">
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">Từ giờ</label>
                <input
                  type="time"
                  value={form.workStart}
                  onChange={(e) => setForm({ ...form, workStart: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm focus:border-slate-900 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">Đến giờ</label>
                <input
                  type="time"
                  value={form.workEnd}
                  onChange={(e) => setForm({ ...form, workEnd: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm focus:border-slate-900 focus:outline-none"
                />
              </div>
            </div>
          </div>
        )}

        {error && (
          <div className="text-xs text-rose-600 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
            {error}
          </div>
        )}
        {saved && (
          <div className="inline-flex items-center gap-1.5 text-xs text-emerald-700 font-medium">
            <CheckCircle2 className="w-4 h-4" />
            Đã lưu cài đặt thành công.
          </div>
        )}

        <div className="pt-2">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-sm font-medium transition"
          >
            {saving && <Loader2 className="w-4 h-4 animate-spin" />}
            Lưu thay đổi
          </button>
        </div>
      </form>
    </div>
  );
}
