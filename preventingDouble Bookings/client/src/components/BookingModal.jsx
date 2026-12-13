import React from 'react';

const BookingModal = ({ seat, show, onClose, onLock }) => {
  if (!show || !seat) return null;

  return (
    <div className="fixed inset-0 z-[1000] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm" onClick={onClose}>
      <div className="w-full max-w-sm rounded-2xl bg-white p-8 shadow-xl" onClick={(e) => e.stopPropagation()}>
        <h2 className="text-xl font-bold text-gray-900">Đặt Ghế {seat.seatId}</h2>
        <p className="my-2 text-lg font-bold text-gray-900">Giá: {Number(seat.price || 0).toLocaleString('vi-VN')} đ</p>
        <p className="mb-5 text-sm text-gray-600">
          Bạn có <strong>5 phút</strong> để thanh toán. Sau đó ghế sẽ được mở lại.
        </p>
        <div className="flex gap-3">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 rounded-lg bg-gray-100 px-4 py-2.5 text-sm font-semibold text-gray-700 transition hover:bg-gray-200"
          >
            Hủy
          </button>
          <button
            type="button"
            onClick={() => onLock(seat)}
            className="flex-1 rounded-lg bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-700"
          >
            Đặt ngay
          </button>
        </div>
      </div>
    </div>
  );
};

export default BookingModal;
