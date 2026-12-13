const express = require('express');
const { BookingError } = require('../services/bookingService');
const bookingService = require('../services/bookingService');
const { auth } = require('../middleware/auth');

const router = express.Router();

/**
 * POST /api/bookings/lock
 * Lock a seat for the current user (Redis atom lock + MongoDB pending booking)
 * Body: { seatId, price }
 */
router.post('/bookings/lock', auth, async (req, res, next) => {
  try {
    const { seatId, price } = req.body;
    const userId = req.user.userId;

    if (!seatId) {
      throw new BookingError('Thiếu seatId', 400);
    }

    const result = await bookingService.lockSeat(seatId, userId, price || 0);
    res.status(200).json({
      success: true,
      ...result,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/bookings/pay
 * Pay for a locked seat (verify Redis lock owner → mark paid → release lock)
 * Body: { seatId, paymentMethod }
 */
router.post('/bookings/pay', auth, async (req, res, next) => {
  try {
    const { seatId, paymentMethod } = req.body;
    const userId = req.user.userId;

    if (!seatId) {
      throw new BookingError('Thiếu seatId', 400);
    }

    const result = await bookingService.payForSeat(seatId, userId, paymentMethod);
    res.status(200).json({
      success: true,
      ...result,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/bookings/status/:seatId
 * Get booking status for a seat (frontend polling)
 * Query: ?userId=...
 */
router.get('/bookings/status/:seatId', auth, async (req, res, next) => {
  try {
    const { seatId } = req.params;
    const userId = req.query.userId || req.user.userId;

    const result = await bookingService.getBookingStatus(seatId, userId);
    res.status(200).json({
      success: true,
      ...result,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/bookings/seats
 * Get all seats with status
 */
router.get('/bookings/seats', auth, async (req, res, next) => {
  try {
    const seats = await bookingService.getAllSeats();
    res.status(200).json({
      success: true,
      seats,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * Error handler for BookingError
 */
router.use((err, req, res, next) => {
  if (err instanceof BookingError) {
    return res.status(err.statusCode).json({
      success: false,
      error: err.message,
    });
  }
  next(err);
});

module.exports = router;
