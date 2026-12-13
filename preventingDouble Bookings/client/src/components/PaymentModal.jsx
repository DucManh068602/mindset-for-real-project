import React, { useState, useEffect } from 'react';

const PaymentModal = ({ seat, show, onClose, onPay }) => {
  const [timer, setTimer] = useState(300);

  useEffect(() => {
    if (!show) return;
    setTimer(300);
    const interval = setInterval(() => {
      setTimer((prev) => {
        if (prev <= 1) {
          clearInterval(interval);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [show]);

  if (!show || !seat) return null;

  const minutes = Math.floor(timer / 60);
  const seconds = timer % 60;

  return (
    <div className="fixed inset-0 z-[1000] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm" onClick={onClose}>
      <div className="w-full max-w-sm rounded-2xl bg-white p-8 shadow-xl" onClick={(e) => e.stopPropagation()}>
        <h2 className="text-xl font-bold text-gray-900">Thanh Toán Ghế {seat.seatId}</h2>
        <p className="my-2 text-lg font-bold text-gray-900">Tổng: {Number(seat.price || 0).toLocaleString('vi-VN')} đ</p>

        <div className="my-4 rounded-lg border border-red-200 bg-red-50 py-3 text-center text-lg font-bold text-red-600">
          ⏰ Còn lại: {minutes}:{seconds.toString().padStart(2, '0')}
        </div>

        <div className="my-5 flex flex-col gap-2.5">
          <label className="flex cursor-pointer items-center gap-2.5 text-sm text-gray-700">
            <input type="radio" name="payment" defaultChecked className="accent-sky-600" />
            Tài khoản ngân hàng
          </label>
          <label className="flex cursor-pointer items-center gap-2.5 text-sm text-gray-700">
            <input type="radio" name="payment" className="accent-sky-600" />
            Ví điện tử
          </label>
        </div>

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
            onClick={onPay}
            disabled={timer === 0}
            className="flex-1 rounded-lg bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-600 disabled:cursor-not-allowed disabled:bg-gray-400"
          >
            Thanh toán ngay
          </button>
        </div>

        {timer === 0 && (
          <p className="mt-3 text-center text-sm text-red-600">Hết thời gian thanh toán. Ghế sẽ được giải phóng.</p>
        )}
      </div>
    </div>
  );
};

export default PaymentModal;
