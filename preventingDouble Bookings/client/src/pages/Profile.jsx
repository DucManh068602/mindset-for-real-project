import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { getApiErrorMessage } from '../services/api';

const inputClass =
  'mt-1 block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 placeholder-gray-400 shadow-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100';

const Profile = () => {
  const { user, logout, updateProfile } = useAuth();
  const [username, setUsername] = useState(user?.username || '');
  const [email, setEmail] = useState(user?.email || '');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);
  const [loading, setLoading] = useState(false);

  const handleUpdate = async (e) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setLoading(true);
    try {
      const updates = {};
      if (username) updates.username = username;
      if (email) updates.email = email;
      if (newPassword) {
        updates.newPassword = newPassword;
        updates.currentPassword = currentPassword;
      }
      await updateProfile(updates);
      setSuccess('Cập nhật thông tin thành công');
      setCurrentPassword('');
      setNewPassword('');
    } catch (err) {
      setError(getApiErrorMessage(err, 'Cập nhật thất bại'));
    } finally {
      setLoading(false);
    }
  };

  if (!user) return null;

  const rows = [
    ['Tên đăng nhập', user.username],
    ['Email', user.email],
    ['ID', user.id],
  ];

  return (
    <div className="min-h-screen bg-gray-50 px-4 py-10">
      <div className="mx-auto w-full max-w-lg rounded-2xl bg-white p-8 shadow-md ring-1 ring-gray-100">
        <div className="flex items-center justify-between">
          <h2 className="text-2xl font-bold text-gray-900">Quản Lý Tài Khoản</h2>
          <Link to="/" className="text-sm font-medium text-brand-600 hover:text-brand-700 hover:underline">
            ← Về trang chủ
          </Link>
        </div>

        <div className="my-6 space-y-0 rounded-xl border border-gray-200 bg-gray-50 px-4">
          {rows.map(([label, value]) => (
            <div key={label} className="flex items-center justify-between border-b border-gray-200 py-2.5 text-sm last:border-b-0">
              <span className="text-gray-500">{label}:</span>
              <span className="font-semibold text-gray-900">{value}</span>
            </div>
          ))}
          <div className="flex items-center justify-between border-b border-gray-200 py-2.5 text-sm last:border-b-0">
            <span className="text-gray-500">Vai trò:</span>
            <span
              className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                user.role === 'admin' ? 'bg-emerald-100 text-emerald-800' : 'bg-sky-100 text-sky-800'
              }`}
            >
              {user.role}
            </span>
          </div>
        </div>

        {error && (
          <div role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
            {error}
          </div>
        )}
        {success && (
          <div role="alert" className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
            {success}
          </div>
        )}

        <h3 className="mb-4 text-lg font-semibold text-gray-900">Cập Nhật Thông Tin</h3>
        <form onSubmit={handleUpdate} className="space-y-4">
          <div>
            <label htmlFor="username" className="text-sm font-medium text-gray-700">Tên đăng nhập mới</label>
            <input id="username" name="username" type="text" autoComplete="username" placeholder="nhập tên mới" value={username} onChange={(e) => setUsername(e.target.value)} className={inputClass} />
          </div>
          <div>
            <label htmlFor="email" className="text-sm font-medium text-gray-700">Email mới</label>
            <input id="email" name="email" type="email" autoComplete="email" placeholder="nhập email mới" value={email} onChange={(e) => setEmail(e.target.value)} className={inputClass} />
          </div>
          <div>
            <label htmlFor="currentPassword" className="text-sm font-medium text-gray-700">Mật khẩu hiện tại (để đổi mật khẩu)</label>
            <input id="currentPassword" name="currentPassword" type="password" autoComplete="current-password" placeholder="nhập mật khẩu hiện tại" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} className={inputClass} />
          </div>
          <div>
            <label htmlFor="newPassword" className="text-sm font-medium text-gray-700">Mật khẩu mới</label>
            <input id="newPassword" name="newPassword" type="password" autoComplete="new-password" placeholder="nhập mật khẩu mới" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} minLength={6} className={inputClass} />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-lg bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {loading ? 'Đang cập nhật...' : 'Cập nhật'}
          </button>
        </form>

        <div className="mt-6 border-t border-gray-200 pt-5">
          <button
            type="button"
            onClick={logout}
            className="rounded-lg bg-red-500 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-red-600"
          >
            Đăng Xuất
          </button>
        </div>
      </div>
    </div>
  );
};

export default Profile;
