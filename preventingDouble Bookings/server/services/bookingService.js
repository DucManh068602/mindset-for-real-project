/**
 * Booking Service - Core Business Logic
 * 
 * Flow:
 * 1. User requests to lock a seat → Redis SET NX EX (atomic, 5 min TTL)
 * 2. If lock acquired → Create MongoDB booking (status: pending) + mark seat as locked
 * 3. User pays within 5 min → Verify lock owner → Mark booking paid + mark seat paid + release Redis lock
 * 4. If 5 min expires without payment → Redis key expires → lock auto-released
 *    → Cleanup worker resets MongoDB seat status back to available
 */

const Seat = require('../models/Seat');
const Booking = require('../models/Booking');
const { acquireLock, releaseLock, getLockOwner, isLocked, getLockTTL } = require('../utils/lock');

class BookingError extends Error {
  constructor(message, statusCode = 400) {
    super(message);
    this.statusCode = statusCode;
    this.isOperational = true;
  }
}

/**
 * Lock a seat for a user.
 * Uses Redis atomic SET NX EX to prevent double booking.
 * @param {string} seatId - The seat to lock
 * @param {string} userId - The user locking the seat
 * @param {number} price - Seat price
 * @returns {Promise<{booking, seat, ttl}>}
 */
const lockSeat = async (seatId, userId, price) => {
  // Step 1: Check MongoDB - is seat already paid?
  const seat = await Seat.findOne({ seatId });
  if (!seat) {
    throw new BookingError('Ghế không tồn tại', 404);
  }

  if (seat.status === 'paid') {
    throw new BookingError('Ghế đã được thanh toán, không thể đặt', 409);
  }

  // Step 2: Try to acquire Redis distributed lock (atomic)
  const lockAcquired = await acquireLock(seatId, userId);

  if (!lockAcquired) {
    // Seat is locked by someone else
    const owner = await getLockOwner(seatId);
    const ttl = await getLockTTL(seatId);
    throw new BookingError(
      `Ghế đang được giữ bởi người khác. Vui lòng thử lại sau. (còn lại ${ttl > 0 ? ttl : 0} giây)`,
      409
    );
  }

  // Step 3: Lock acquired - Create booking in MongoDB
  const now = new Date();
  const expiresAt = new Date(now.getTime() + 5 * 60 * 1000); // 5 minutes from now

  const booking = await Booking.create({
    userId,
    seatId,
    status: 'pending',
    lockedAt: now,
    expiresAt,
    amount: price,
  });

  // Step 4: Update seat status in MongoDB
  seat.status = 'locked';
  seat.lockedBy = userId;
  seat.lockedAt = now;
  await seat.save();

  return {
    booking,
    seat,
    ttl: 300, // seconds
    message: 'Đã khóa ghế thành công. Vui lòng thanh toán trong 5 phút.',
  };
};

/**
 * Process payment for a locked seat.
 * Verifies the user owns the Redis lock before marking as paid.
 * @param {string} seatId - The seat to pay for
 * @param {string} userId - The user paying
 * @param {string} paymentMethod - Payment method (optional)
 * @returns {Promise<{booking, seat}>}
 */
const payForSeat = async (seatId, userId, paymentMethod = 'credit_card') => {
  // Step 1: Verify the user owns the Redis lock
  const lockOwner = await getLockOwner(seatId);
  if (!lockOwner) {
    throw new BookingError('Ghế không được khóa hoặc đã hết thời gian khóa', 409);
  }

  if (lockOwner !== userId) {
    throw new BookingError('Bạn không phải người khóa ghế này', 403);
  }

  // Step 2: Find the pending booking
  const booking = await Booking.findOne({
    seatId,
    userId,
    status: 'pending',
  }).sort({ createdAt: -1 });

  if (!booking) {
    throw new BookingError('Không tìm thấy đơn đặt chỗ đang chờ thanh toán', 404);
  }

  // Step 3: Check if booking has expired (extra safety check)
  const now = new Date();
  if (now > booking.expiresAt) {
    // Mark as expired
    booking.status = 'expired';
    await booking.save();

    // Release Redis lock if still held
    await releaseLock(seatId, userId);

    // Reset seat status
    const seat = await Seat.findOne({ seatId });
    if (seat && seat.status === 'locked' && seat.lockedBy && seat.lockedBy.toString() === userId.toString()) {
      seat.status = 'available';
      seat.lockedBy = null;
      seat.lockedAt = null;
      await seat.save();
    }

    throw new BookingError('Đơn đặt chỗ đã hết hạn, ghế đã được giải phóng', 409);
  }

  // Step 4: Mark booking as paid
  booking.status = 'paid';
  booking.paidAt = now;
  await booking.save();

  // Step 5: Mark seat as paid
  const seat = await Seat.findOne({ seatId });
  if (seat) {
    seat.status = 'paid';
    seat.paidBy = userId;
    seat.paidAt = now;
    await seat.save();
  }

  // Step 6: Release Redis lock (payment completed, no need to hold lock)
  await releaseLock(seatId, userId);

  return {
    booking,
    seat,
    message: 'Thanh toán thành công. Ghế đã được xác nhận.',
  };
};



/**
 * Get booking status for a seat (for frontend polling).
 * @param {string} seatId - The seat to check
 * @param {string} userId - The user checking
 * @returns {Promise<{status, ttl, message}>}
 */
const getBookingStatus = async (seatId, userId) => {
  const seat = await Seat.findOne({ seatId });
  if (!seat) {
    throw new BookingError('Ghế không tồn tại', 404);
  }

  const lockOwner = await getLockOwner(seatId);
  const ttl = lockOwner ? await getLockTTL(seatId) : null;

  const booking = await Booking.findOne({ seatId, userId }).sort({ createdAt: -1 });

  let status = seat.status;
  let message = '';

  if (seat.status === 'paid') {
    message = 'Ghế đã được thanh toán.';
  } else if (seat.status === 'locked') {
    if (lockOwner === userId) {
      status = 'locked_by_me';
      message = `Bạn đang giữ ghế này. Còn lại ${ttl > 0 ? ttl : 0} giây để thanh toán.`;
    } else {
      status = 'locked_by_others';
      message = `Ghế đang được giữ bởi người khác. Còn lại ${ttl > 0 ? ttl : 0} giây.`;
    }
  } else {
    message = 'Ghế trống.';
  }

  return {
    seatId,
    seatStatus: seat.status,
    lockOwner,
    ttl,
    booking,
    status,
    message,
  };
};

/**
 * Get all seats with their current status.
 * @returns {Promise<Array>}
 */
const getAllSeats = async () => {
  const seats = await Seat.find().sort({ row: 1, number: 1 });
  return seats;
};

/**
 * Initialize seats in the database (run once or on setup).
 * @param {Array} seatsData - Array of {seatId, row, number, price}
 */
const initializeSeats = async (seatsData) => {
  for (const data of seatsData) {
    await Seat.findOneAndUpdate(
      { seatId: data.seatId },
      { $setOnInsert: { ...data, status: 'available' } },
      { upsert: true, new: true }
    );
  }
  return Seat.find().sort({ row: 1, number: 1 });
};

module.exports = {
  BookingError,
  lockSeat,
  payForSeat,
  getBookingStatus,
  getAllSeats,
  initializeSeats,
};
