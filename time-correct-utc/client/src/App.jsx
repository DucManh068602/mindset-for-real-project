import { useCallback, useEffect, useRef, useState } from 'react';
import { Bell, Calendar, Check, Globe, LogOut, Plus, Settings, Users } from 'lucide-react';
import { api, getToken, setToken } from './api.js';
import { detectBrowserTimezone, getInitials, relativeTime } from './utils/time.js';
import ExpertsView from './components/ExpertsView.jsx';
import MyBookingsView from './components/MyBookingsView.jsx';
import SettingsView from './components/SettingsView.jsx';
import BookingModal from './components/BookingModal.jsx';
import CreateBookingModal from './components/CreateBookingModal.jsx';
import RescheduleModal from './components/RescheduleModal.jsx';
import AuthModal from './components/AuthModal.jsx';

export default function App() {
  const [page, setPage] = useState('experts'); // 'experts' | 'bookings' | 'settings'
  const [user, setUser] = useState(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [experts, setExperts] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [selectedExpert, setSelectedExpert] = useState(null);
  const [rescheduleBooking, setRescheduleBooking] = useState(null);
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState('login');
  const [bellOpen, setBellOpen] = useState(false);
  const [toast, setToast] = useState(null);
  const bellRef = useRef(null);

  const viewerTimezone = user?.timezone || detectBrowserTimezone();

  const notifyToast = (msg, tone = 'dark') => {
    setToast({ msg, tone });
    setTimeout(() => setToast(null), 3200);
  };

  // Close notification dropdown on outside click
  useEffect(() => {
    const handler = (e) => {
      if (bellRef.current && !bellRef.current.contains(e.target)) {
        setBellOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  // Load current user if token exists
  useEffect(() => {
    const token = getToken();
    if (!token) {
      setAuthChecked(true);
      return;
    }
    api
      .me()
      .then((res) => setUser(res.user))
      .catch(() => {
        setToken(null);
        setUser(null);
      })
      .finally(() => setAuthChecked(true));
  }, []);

  // Load public experts list
  useEffect(() => {
    api
      .getExperts()
      .then((res) => setExperts(res.experts || []))
      .catch(() => {});
  }, []);

  // Load scoped bookings & notifications when logged in
  const loadPrivateData = useCallback(async () => {
    if (!user) {
      setBookings([]);
      setNotifications([]);
      setUnreadCount(0);
      return;
    }
    try {
      const [bRes, nRes] = await Promise.all([api.getBookings(), api.getNotifications()]);
      setBookings(bRes.bookings || []);
      setNotifications(nRes.notifications || []);
      setUnreadCount(nRes.unreadCount || 0);
    } catch {
      // ignore polling error
    }
  }, [user]);

  useEffect(() => {
    loadPrivateData();
    if (!user) return;
    const id = setInterval(loadPrivateData, 15000);
    return () => clearInterval(id);
  }, [loadPrivateData, user]);

  const handleAuthSuccess = ({ token, user: u }) => {
    setToken(token);
    setUser(u);
    notifyToast(`Xin chào, ${u.name}!`);
    if (!selectedExpert) setPage('bookings');
  };

  const handleLogout = () => {
    setToken(null);
    setUser(null);
    setPage('experts');
    setBellOpen(false);
    notifyToast('Đã đăng xuất.');
  };

  const handleMarkAllRead = async () => {
    try {
      await api.markAllRead();
      setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
      setUnreadCount(0);
    } catch {
      // ignore
    }
  };

  const handleCancelBooking = async (id) => {
    try {
      await api.updateBookingStatus(id, 'cancelled');
      await loadPrivateData();
      notifyToast('Đã hủy lịch hẹn.');
    } catch (err) {
      notifyToast(err.message, 'error');
    }
  };

  const handleCompleteBooking = async (id) => {
    try {
      await api.updateBookingStatus(id, 'completed');
      await loadPrivateData();
      notifyToast('Đã đánh dấu hoàn thành.');
    } catch (err) {
      notifyToast(err.message, 'error');
    }
  };

  const openAuth = (mode = 'login') => {
    setAuthModalMode(mode);
    setAuthModalOpen(true);
  };

  return (
    <div className="min-h-screen bg-[#FAFAFA] flex flex-col">
      {/* Top Navbar */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          {/* Brand + Nav */}
          <div className="flex items-center gap-8">
            <button
              type="button"
              onClick={() => setPage('experts')}
              className="flex items-center gap-2.5 text-slate-900"
            >
              <div className="w-8 h-8 rounded-lg bg-slate-900 text-white flex items-center justify-center font-bold text-sm">
                C
              </div>
              <span className="font-bold text-base tracking-tight">CalBridge</span>
            </button>

            <nav className="hidden sm:flex items-center gap-1">
              {[
                { id: 'experts', label: 'Chuyên gia', icon: Users, needsAuth: false },
                { id: 'bookings', label: 'Lịch hẹn của tôi', icon: Calendar, needsAuth: true },
                { id: 'settings', label: 'Cài đặt', icon: Settings, needsAuth: true },
              ].map((item) => {
                if (item.needsAuth && !user) return null;
                const Icon = item.icon;
                const active = page === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setPage(item.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium transition ${
                      active
                        ? 'bg-slate-100 text-slate-900'
                        : 'text-slate-500 hover:text-slate-900 hover:bg-slate-50'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    {item.label}
                  </button>
                );
              })}
            </nav>
          </div>

          {/* Right actions */}
          <div className="flex items-center gap-3">
            {authChecked && !user && (
              <>
                <button
                  type="button"
                  onClick={() => openAuth('login')}
                  className="text-sm font-medium text-slate-600 hover:text-slate-900 px-3 py-1.5 transition"
                >
                  Đăng nhập
                </button>
                <button
                  type="button"
                  onClick={() => openAuth('register')}
                  className="text-sm font-medium bg-slate-900 hover:bg-slate-800 text-white px-4 py-2 rounded-lg transition"
                >
                  Đăng ký
                </button>
              </>
            )}

            {user && (
              <>
                <button
                  type="button"
                  onClick={() => setCreateModalOpen(true)}
                  className="inline-flex items-center gap-1.5 text-xs font-medium bg-slate-900 hover:bg-slate-800 text-white px-3 py-1.5 rounded-lg transition"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Đặt lịch
                </button>

                {/* Timezone pill */}
                <button
                  type="button"
                  onClick={() => setPage('settings')}
                  className="hidden md:inline-flex items-center gap-1.5 text-xs text-slate-500 hover:text-slate-800 px-2.5 py-1 rounded-full bg-slate-100 transition"
                  title="Đổi múi giờ hiển thị"
                >
                  <Globe className="w-3.5 h-3.5" />
                  <span>{user.timezone}</span>
                </button>

                {/* Notification Bell */}
                <div className="relative" ref={bellRef}>
                  <button
                    type="button"
                    onClick={() => setBellOpen((o) => !o)}
                    className="relative p-2 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition"
                    aria-label="Thông báo"
                  >
                    <Bell className="w-4 h-4" />
                    {unreadCount > 0 && (
                      <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-rose-500 ring-2 ring-white" />
                    )}
                  </button>

                  {bellOpen && (
                    <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-white border border-slate-200 rounded-2xl shadow-xl overflow-hidden z-40">
                      <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
                        <span className="text-xs font-semibold text-slate-900">
                          Thông báo {unreadCount > 0 ? `(${unreadCount})` : ''}
                        </span>
                        {unreadCount > 0 && (
                          <button
                            type="button"
                            onClick={handleMarkAllRead}
                            className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600 hover:text-slate-900"
                          >
                            <Check className="w-3 h-3" />
                            Đánh dấu đã đọc
                          </button>
                        )}
                      </div>
                      <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
                        {notifications.length === 0 ? (
                          <div className="p-6 text-center text-xs text-slate-500">
                            Chưa có thông báo nào.
                          </div>
                        ) : (
                          notifications.map((n) => (
                            <div
                              key={n._id}
                              className={`px-4 py-3 text-xs space-y-1 ${n.read ? 'bg-white' : 'bg-slate-50'}`}
                            >
                              <p className="text-slate-800 leading-relaxed">{n.message}</p>
                              <div className="text-[11px] text-slate-400">
                                {relativeTime(n.sentAtUtc)}
                              </div>
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  )}
                </div>

                {/* User profile & logout */}
                <div className="flex items-center gap-2.5 pl-2 border-l border-slate-200">
                  <button
                    type="button"
                    onClick={() => setPage('settings')}
                    className="flex items-center gap-2 text-left"
                  >
                    <div
                      className={`w-8 h-8 rounded-full ${user.avatarColor || 'bg-slate-800'} text-white text-xs font-semibold flex items-center justify-center`}
                    >
                      {getInitials(user.name)}
                    </div>
                    <div className="hidden lg:block leading-tight">
                      <div className="text-xs font-semibold text-slate-900">{user.name}</div>
                      <div className="text-[11px] text-slate-500">
                        {user.role === 'expert' ? 'Chuyên gia' : 'Khách hàng'}
                      </div>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={handleLogout}
                    title="Đăng xuất"
                    className="p-2 rounded-lg text-slate-400 hover:text-slate-900 hover:bg-slate-100 transition"
                  >
                    <LogOut className="w-4 h-4" />
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
        {/* Mobile navigation */}
        <div className="sm:hidden border-t border-slate-100 px-4 py-2 flex items-center gap-1 overflow-x-auto bg-white">
          {[
            { id: 'experts', label: 'Chuyên gia', needsAuth: false },
            { id: 'bookings', label: 'Lịch hẹn', needsAuth: true },
            { id: 'settings', label: 'Cài đặt', needsAuth: true },
          ].map((item) => {
            if (item.needsAuth && !user) return null;
            const active = page === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setPage(item.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium shrink-0 transition ${
                  active ? 'bg-slate-900 text-white' : 'text-slate-600 bg-slate-100'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-8">
        {page === 'experts' && (
          <ExpertsView
            experts={experts}
            viewerTimezone={viewerTimezone}
            onSelectExpert={(expert) => setSelectedExpert(expert)}
          />
        )}

        {page === 'bookings' && user && (
          <MyBookingsView
            bookings={bookings}
            user={user}
            onCancel={handleCancelBooking}
            onComplete={handleCompleteBooking}
            onReschedule={(b) => setRescheduleBooking(b)}
            onExplore={() => setPage('experts')}
            onNewBooking={() => setCreateModalOpen(true)}
          />
        )}

        {page === 'settings' && user && (
          <SettingsView
            user={user}
            onUpdated={(updated) => {
              setUser(updated);
              notifyToast('Đã cập nhật hồ sơ & múi giờ.');
            }}
          />
        )}
      </main>

      {/* Subtle footer */}
      <footer className="border-t border-slate-200 bg-white">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
          <span>© 2026 CalBridge — Nền tảng đặt lịch tư vấn & phỏng vấn xuyên múi giờ</span>
          <span>Mọi lịch hẹn được đồng bộ theo múi giờ địa phương</span>
        </div>
      </footer>

      {/* Booking Modal */}
      {selectedExpert && (
        <BookingModal
          expert={selectedExpert}
          user={user}
          viewerTimezone={viewerTimezone}
          onClose={() => setSelectedExpert(null)}
          onRequireAuth={() => openAuth('login')}
          onBooked={async () => {
            await loadPrivateData();
            setPage('bookings');
            notifyToast('Đặt lịch thành công! Hệ thống sẽ nhắc bạn trước giờ hẹn.');
          }}
        />
      )}

      {/* Create Booking Modal (for both client & expert) */}
      <CreateBookingModal
        open={createModalOpen}
        user={user}
        experts={experts}
        onClose={() => setCreateModalOpen(false)}
        onPickExpertSlot={(expert) => setSelectedExpert(expert)}
        onCreated={async () => {
          await loadPrivateData();
          setPage('bookings');
          notifyToast('Tạo lịch hẹn thành công!');
        }}
      />

      {/* Reschedule Modal */}
      {rescheduleBooking && (
        <RescheduleModal
          booking={rescheduleBooking}
          user={user}
          onClose={() => setRescheduleBooking(null)}
          onRescheduled={async () => {
            await loadPrivateData();
            notifyToast('Đã đổi lịch hẹn và gửi thông báo cho cả 2 bên!');
          }}
        />
      )}

      {/* Auth Modal */}
      <AuthModal
        open={authModalOpen}
        initialMode={authModalMode}
        onClose={() => setAuthModalOpen(false)}
        onSuccess={handleAuthSuccess}
      />

      {/* Toast */}
      {toast && (
        <div
          className={`fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-xl shadow-lg text-xs font-medium text-white ${
            toast.tone === 'error' ? 'bg-rose-600' : 'bg-slate-900'
          }`}
        >
          {toast.msg}
        </div>
      )}
    </div>
  );
}
