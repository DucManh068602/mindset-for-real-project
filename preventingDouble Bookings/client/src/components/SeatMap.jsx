import React from 'react';

const SeatMap = ({ seats, userId, onSelectSeat }) => {
  const rows = {};
  seats.forEach((seat) => {
    if (!rows[seat.row]) rows[seat.row] = [];
    rows[seat.row].push(seat);
  });

  const sortedRows = Object.keys(rows).sort();

  const getSeatClass = (seat) => {
    const base =
      'flex h-11 w-11 items-center justify-center rounded-lg border-2 text-sm font-semibold transition-all enabled:hover:-translate-y-0.5 enabled:hover:shadow-md disabled:cursor-not-allowed disabled:opacity-60';
    if (seat.status === 'paid') return `${base} border-red-500 bg-red-100 text-red-800`;
    if (seat.status === 'locked') {
      return seat.lockedBy === userId
        ? `${base} animate-pulse border-sky-500 bg-sky-200 text-sky-900`
        : `${base} border-orange-500 bg-orange-200 text-orange-900`;
    }
    return `${base} border-emerald-500 bg-emerald-100 text-emerald-800 enabled:hover:bg-emerald-200`;
  };

  return (
    <div className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-gray-100 sm:p-8">
      <div className="mb-6 rounded-lg bg-gray-700 px-10 py-3 text-center text-lg font-semibold text-white">
        MÀN HÌNH
      </div>
      <div className="flex flex-col items-center gap-4">
        {sortedRows.map((row) => (
          <div key={row} className="flex items-center gap-2">
            <span className="min-w-6 text-center font-semibold text-gray-700">{row}</span>
            {rows[row].map((seat) => (
              <button
                key={seat.seatId}
                type="button"
                className={getSeatClass(seat)}
                onClick={() => onSelectSeat(seat)}
                disabled={seat.status === 'paid'}
                title={`Ghế: ${seat.seatId}\nTrạng thái: ${seat.status === 'paid' ? 'Đã thanh toán' : seat.status === 'locked' ? 'Đang giữ' : 'Trống'}${seat.lockedBy === userId ? ' - Của bạn' : ''}`}
              >
                {seat.number}
              </button>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
};

export default SeatMap;
