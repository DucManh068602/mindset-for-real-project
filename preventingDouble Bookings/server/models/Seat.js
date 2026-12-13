const mongoose = require('mongoose');

const seatSchema = new mongoose.Schema(
  {
    seatId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    status: {
      type: String,
      enum: ['available', 'locked', 'paid'],
      default: 'available',
    },
    lockedBy: {
      type: String,
      default: null,
    },
    lockedAt: {
      type: Date,
      default: null,
    },
    paidBy: {
      type: String,
      default: null,
    },
    paidAt: {
      type: Date,
      default: null,
    },
    price: {
      type: Number,
      default: 0,
    },
    row: {
      type: String,
      trim: true,
    },
    number: {
      type: Number,
    },
  },
  {
    timestamps: true,
  }
);

// Index for quick lookup of available seats
seatSchema.index({ status: 1 });
seatSchema.index({ seatId: 1 }, { unique: true });

module.exports = mongoose.model('Seat', seatSchema);
