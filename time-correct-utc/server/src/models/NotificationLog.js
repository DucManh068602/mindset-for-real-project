import mongoose from 'mongoose';

const notificationLogSchema = new mongoose.Schema(
  {
    bookingId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Booking',
      required: true,
      index: true,
    },
    bookingTitle: {
      type: String,
      required: true,
    },
    recipientUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
    channel: {
      type: String,
      enum: ['in_app', 'email_simulated'],
      default: 'in_app',
    },
    recipientRole: {
      type: String,
      enum: ['client', 'expert'],
      required: true,
    },
    recipientName: {
      type: String,
      required: true,
    },
    recipientEmail: {
      type: String,
      required: true,
    },
    recipientTimezone: {
      type: String,
      required: true,
    },
    reminderMinutesBefore: {
      type: Number,
      required: true,
    },
    meetingStartUtc: {
      type: Date,
      required: true,
    },
    scheduledForUtc: {
      type: Date,
      required: true,
    },
    sentAtUtc: {
      type: Date,
      required: true,
    },
    localizedMeetingTime: {
      type: String,
      required: true,
    },
    message: {
      type: String,
      required: true,
    },
    read: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
  }
);

export const NotificationLog = mongoose.model('NotificationLog', notificationLogSchema);
