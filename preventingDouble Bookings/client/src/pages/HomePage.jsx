import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { getAllSeats, lockSeat, payForSeat, getBookingStatus, getApiErrorMessage } from '../services/api';
import SeatMap from '../components/SeatMap';
import BookingModal from '../components/BookingModal';
import PaymentModal from '../components/PaymentModal';

const HomePage = () => {
  const { token, user, logout } = useAuth();
  // User thật từ JWT — trước đây dùng mock userId ngẫu nhiên nên
  // so sánh lockedBy / polling luôn sai sau khi đăng nhập.
  const userId = user?.id;
  const [seats, setSeats] = useState([]);
  const [selectedSeat, setSelectedSeat] = useState(null);
  const [showBookingModal, setShowBookingModal] = useState(false);
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);
  const [pollingIntervals, setPollingIntervals] = useState({});

  const fetchSeats = useCallback(async () => {
    try {
      const data = await getAllSeats(token);
      setSeats(data.seats || data);
      setError(null);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Không thể tải danh sách ghế'));
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    fetchSeats();
  }, [fetchSeats]);

  useEffect(() => {
    return () => {
      Object.values(pollingIntervals).forEach((id) => clearInterval(id));
    };
  }, [pollingIntervals]);

  const startPolling = (seatId) => {
    if (pollingIntervals[seatId]) return;
    const interval = setInterval(async () => {
      try {
        const status = await getBookingStatus(seatId, token);
        if (status.seatStatus === 'paid') {
          clearInterval(interval);
          setPollingIntervals((prev) => {
            const next = { ...prev };
            delete next[seatId];
            return next;
          });
          setSuccess('Thanh toán thành công! Ghế đã được xác nhận.');
          setShowPaymentModal(false);
          setSelectedSeat(null);
          fetchSeats();
        } else if (status.seatStatus === 'available' && selectedSeat?.seatId === seatId) {
          clearInterval(interval);
          setPollingIntervals((prev) => {
            const next = { ...prev };
            delete next[seatId];
            return next;
          });
          setError('Thời gian giữ ghế đã hết hạn. Ghế đã được giải phóng.');
          setSelectedSeat(null);
          fetchSeats();
        }
      } catch (err) {
        // Ignore polling errors
      }
    }, 3000);
    setPollingIntervals((prev) => ({ ...prev, [seatId]: interval }));
  };

  const stopPolling = (seatId) => {
    if (pollingIntervals[seatId]) {
      clearInterval(pollingIntervals[seatId]);
      setPollingIntervals((prev) => {
        const next = { ...prev };
        delete next[seatId];
        return next;
      });
    }
  };

  const handleSelectSeat = (seat) => {
    if (seat.status === 'paid') {
      setError('Ghế này đã được thanh toán.');
      return;
    }
    if (seat.status === 'locked' && seat.lockedBy !== userId) {
      setError('Ghế này đang được người khác giữ.');
      return;
    }
    setSelectedSeat(seat);
    setShowBookingModal(true);
  };

  const handleLockSeat = async (seat) => {
    try {
      setError(null);
      const result = await lockSeat(seat.seatId, seat.price, token);
      setSuccess(result.message);
      setShowBookingModal(false);
      startPolling(seat.seatId);
      setShowPaymentModal(true);
      fetchSeats();
    } catch (err) {
      setError(getApiErrorMessage(err, 'Không thể đặt ghế'));
    }
  };

  const handlePay = async () => {
    if (!selectedSeat) return;
    try {
      setError(null);
      await payForSeat(selectedSeat.seatId, 'credit_card', token);
      stopPolling(selectedSeat.seatId);
      setShowPaymentModal(false);
      setSelectedSeat(null);
      setSuccess('Thanh toán thành công! Ghế của bạn đã được xác nhận.');
      fetchSeats();
    } catch (err) {
      setError(getApiErrorMessage(err, 'Thanh toán thất bại'));
    }
  };

  const dismissMessage = () => {
    setError(null);
    setSuccess(null);
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gray-50">
        <div className="flex flex-col items-center gap-2">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-brand-100 border-t-brand-600" />
          <span className="text-sm font-medium text-gray-500">Đang tải...</span>
        </div>
      </div>
    );
  }

  const legend = [
    ['bg-emerald-500', 'Trống'],
    ['bg-amber-500', 'Đang giữ (5 phút)'],
    ['bg-red-500', 'Đã thanh toán'],
    ['bg-sky-500', 'Của bạn'],
  ];

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="sticky top-0 z-50 border-b border-gray-200 bg-white shadow-sm">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex h-16 items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-600 text-white">
                🎟️
              </div>
              <h1 className="text-xl font-bold tracking-tight text-gray-900">Đặt Ghế</h1>
            </div>
            <div className="flex items-center gap-4">
              <span className="hidden items-center gap-2 text-sm text-gray-600 md:flex">
                <span className="h-2 w-2 rounded-full bg-emerald-500" />
                {user?.username}
              </span>
              <Link to="/profile" className="text-sm font-medium text-brand-600 transition-colors hover:text-brand-700">
                Hồ sơ
              </Link>
              <button
                type="button"
                onClick={logout}
                className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm font-medium text-gray-700 transition hover:bg-gray-100"
              >
                Đăng xuất
              </button>
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        {error && (
          <div role="alert" className="mb-6 flex items-center justify-between rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
            <span>{error}</span>
            <button type="button" onClick={dismissMessage} aria-label="Đóng" className="ml-3 font-bold">×</button>
          </div>
        )}
        {success && (
          <div role="alert" className="mb-6 flex items-center justify-between rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
            <span>{success}</span>
            <button type="button" onClick={dismissMessage} aria-label="Đóng" className="ml-3 font-bold">×</button>
          </div>
        )}

        <div className="flex flex-col gap-8 lg:flex-row">
          <div className="shrink-0 lg:w-64">
            <div className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-gray-100">
              <h3 className="mb-4 text-sm font-semibold uppercase tracking-wider text-gray-900">Chú thích</h3>
              <div className="space-y-3">
                {legend.map(([color, label]) => (
                  <div key={label} className="flex items-center gap-2">
                    <span className={`h-3 w-3 rounded-full ${color}`} />
                    <span className="text-sm text-gray-600">{label}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
          <div className="flex-1">
            <SeatMap seats={seats} userId={userId} onSelectSeat={handleSelectSeat} />
          </div>
        </div>
      </main>

      <BookingModal
        seat={selectedSeat}
        show={showBookingModal}
        onClose={() => setShowBookingModal(false)}
        onLock={handleLockSeat}
      />

      <PaymentModal
        seat={selectedSeat}
        show={showPaymentModal}
        onClose={() => {
          setShowPaymentModal(false);
          stopPolling(selectedSeat?.seatId);
        }}
        onPay={handlePay}
      />
    </div>
  );
};

export default HomePage;
