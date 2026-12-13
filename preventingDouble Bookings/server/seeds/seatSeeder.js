const Seat = require('../models/Seat');

/**
 * Seed 40 ghế vào MongoDB (không lưu trong RAM)
 * 4 hàng (A, B, C, D), mỗi hàng 10 ghế = 40 ghế tổng cộng
 */
const seedSeats = async () => {
  const rows = ['A', 'B', 'C', 'D'];
  const seatsPerRow = 10;
  const rowPrices = { A: 100000, B: 120000, C: 150000, D: 180000 };

  const seats = [];
  for (const row of rows) {
    for (let i = 1; i <= seatsPerRow; i++) {
      seats.push({
        seatId: `${row}${i}`,
        row,
        number: i,
        price: rowPrices[row],
        status: 'available',
      });
    }
  }

  // Xóa dữ liệu cũ trước khi seed (đảm bảo luôn 40 ghế mới nhất)
  await Seat.deleteMany({});

  // Insert 40 ghế vào MongoDB
  await Seat.insertMany(seats);

  console.log(`✅ Seeded ${seats.length} seats (${rows.length} rows × ${seatsPerRow} seats)`);
  return seats;
};

module.exports = { seedSeats };
