import mongoose from 'mongoose';

const bookingSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 140,
    },
    meetingType: {
      type: String,
      enum: ['consultation', 'interview'],
      default: 'consultation',
    },
    clientId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
    clientName: {
      type: String,
      required: true,
      trim: true,
    },
    clientEmail: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
    },
    clientTimezone: {
      type: String,
      required: true,
      default: 'America/Los_Angeles',
    },
    expertId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
    expertName: {
      type: String,
      required: true,
      trim: true,
    },
    expertEmail: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
    },
    expertTimezone: {
      type: String,
      required: true,
      default: 'Asia/Ho_Chi_Minh',
    },
    // Single Source of Truth: luon luu UTC (BSON Date trong MongoDB)
    startTimeUtc: {
      type: Date,
      required: true,
      index: true,
    },
    endTimeUtc: {
      type: Date,
      required: true,
    },
    durationMinutes: {
      type: Number,
      required: true,
      min: 15,
      max: 240,
      default: 60,
    },
    reminderMinutesBefore: {
      type: Number,
      enum: [15, 20],
      default: 15,
    },
    notifyAtUtc: {
      type: Date,
      required: true,
    },
    reminderSent: {
      type: Boolean,
      default: false,
    },
    reminderSentAtUtc: {
      type: Date,
      default: null,
    },
    status: {
      type: String,
      enum: ['scheduled', 'completed', 'cancelled'],
      default: 'scheduled',
    },
    notes: {
      type: String,
      default: '',
      maxlength: 1000,
    },
    meetingLink: {
      type: String,
      default: 'https://meet.google.com/cal-bridge-room',
    },
  },
  {
    timestamps: true,
  }
);

bookingSchema.index({ status: 1, reminderSent: 1, notifyAtUtc: 1 });
bookingSchema.index({ expertId: 1, status: 1, startTimeUtc: 1, endTimeUtc: 1 });

export const Booking = mongoose.model('Booking', bookingSchema);
