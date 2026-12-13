/**
 * Cleanup Service - Handle expired locks
 * 
 * Redis TTL auto-releases the lock after 5 minutes, but MongoDB seat/booking
 * status may still be "locked"/"pending". This service reconciles the two.
 * 
 * Can be run as:
 * 1. Cron job (e.g., every minute)
 * 2. Redis keyspace notification (subscribe to __keyevent@0__:expired)
 * 3. Lazy check when user tries to book (already handled in bookingService)
 */

const Seat = require('../models/Seat');
const Booking = require('../models/Booking');
const { getRedisClient, connectRedis } = require('../config/redis');

/**
 * Scan for expired bookings and reset seat status.
 * A booking is expired if:
 * - status is 'pending' AND expiresAt < now
 * - OR seat status is 'locked' but no Redis lock exists (lock expired)
 *
 * @returns {Promise<{cleanedSeats: number, cleanedBookings: number}>}
 */
const cleanupExpiredLocks = async () => {
  const now = new Date();
  let cleanedSeats = 0;
  let cleanedBookings = 0;

  // Step 1: Find pending bookings that have expired
  const expiredBookings = await Booking.find({
    status: 'pending',
    expiresAt: { $lt: now },
  });

  for (const booking of expiredBookings) {
    booking.status = 'expired';
    await booking.save();
    cleanedBookings++;

    // Step 2: Check if Redis lock still exists
    const client = getRedisClient();
    const lockKey = `lock:seat:${booking.seatId}`;
    const lockExists = await client.exists(lockKey);

    // Step 3: If Redis lock is gone, reset seat to available
    if (!lockExists) {
      const seat = await Seat.findOne({ seatId: booking.seatId });
      if (
        seat &&
        seat.status === 'locked' &&
        seat.lockedBy &&
        seat.lockedBy.toString() === booking.userId.toString()
      ) {
        seat.status = 'available';
        seat.lockedBy = null;
        seat.lockedAt = null;
        await seat.save();
        cleanedSeats++;
      }
    }
  }

  // Step 4: Find seats that are locked in MongoDB but have no Redis lock
  // (handles case where Redis restarted and lost keys)
  const lockedSeats = await Seat.find({ status: 'locked' });
  for (const seat of lockedSeats) {
    const client = getRedisClient();
    const lockKey = `lock:seat:${seat.seatId}`;
    const lockExists = await client.exists(lockKey);

    if (!lockExists) {
      seat.status = 'available';
      seat.lockedBy = null;
      seat.lockedAt = null;
      await seat.save();
      cleanedSeats++;
    }
  }

  return { cleanedSeats, cleanedBookings };
};

/**
 * Setup Redis keyspace notifications for expired lock keys.
 * When a lock key expires, Redis publishes a message and we can react immediately.
 * Requires Redis config: notify-keyspace-events "Ex"
 */
const setupRedisExpiryListener = async () => {
  const client = getRedisClient();
  const subscriber = client.duplicate();

  subscriber.on('error', (err) => {
    console.error('Redis subscriber error:', err.message);
  });

  // redis v4: duplicate() chưa connect, phải await connect() trước khi subscribe.
  // Bản cũ gọi subscribe(callback) không đúng API và không hề connect.
  await subscriber.connect();

  await subscriber.subscribe('__keyevent@0__:expired', async (channel, key) => {
    if (key.startsWith('lock:seat:')) {
      const seatId = key.replace('lock:seat:', '');
      console.log(`Redis lock expired for seat: ${seatId}`);

      // Find the most recent pending booking for this seat
      const booking = await Booking.findOne({ seatId, status: 'pending' }).sort({
        createdAt: -1,
      });

      if (booking) {
        booking.status = 'expired';
        await booking.save();
      }

      // Reset seat to available
      const Seat = require('../models/Seat');
      const seat = await Seat.findOne({ seatId });
      if (seat && seat.status === 'locked') {
        seat.status = 'available';
        seat.lockedBy = null;
        seat.lockedAt = null;
        await seat.save();
      }

      console.log(`Seat ${seatId} reset to available after lock expiry`);
    }
  });

  console.log('Subscribed to Redis key expiry events');
  return subscriber;
};

module.exports = {
  cleanupExpiredLocks,
  setupRedisExpiryListener,
};
