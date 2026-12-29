import { Booking } from '../models/Booking.js';
import { NotificationLog } from '../models/NotificationLog.js';
import { formatZoneView } from '../utils/timezone.js';

let timer = null;
let isProcessing = false;

export async function dispatchReminderForBooking(booking, sentAtUtc = new Date()) {
  const clientTime = formatZoneView(booking.startTimeUtc, booking.clientTimezone);
  const expertTime = formatZoneView(booking.startTimeUtc, booking.expertTimezone);

  const logs = await NotificationLog.insertMany([
    {
      bookingId: booking._id,
      bookingTitle: booking.title,
      recipientUserId: booking.clientId || null,
      channel: 'in_app',
      recipientRole: 'client',
      recipientName: booking.clientName,
      recipientEmail: booking.clientEmail,
      recipientTimezone: booking.clientTimezone,
      reminderMinutesBefore: booking.reminderMinutesBefore,
      meetingStartUtc: booking.startTimeUtc,
      scheduledForUtc: booking.notifyAtUtc,
      sentAtUtc,
      localizedMeetingTime: `${clientTime.full} (${clientTime.shortZone})`,
      message: `Lịch "${booking.title}" với ${booking.expertName} sắp bắt đầu sau ${booking.reminderMinutesBefore} phút — lúc ${clientTime.time} ngày ${clientTime.date} (${clientTime.shortZone}).`,
      read: false,
    },
    {
      bookingId: booking._id,
      bookingTitle: booking.title,
      recipientUserId: booking.expertId || null,
      channel: 'in_app',
      recipientRole: 'expert',
      recipientName: booking.expertName,
      recipientEmail: booking.expertEmail,
      recipientTimezone: booking.expertTimezone,
      reminderMinutesBefore: booking.reminderMinutesBefore,
      meetingStartUtc: booking.startTimeUtc,
      scheduledForUtc: booking.notifyAtUtc,
      sentAtUtc,
      localizedMeetingTime: `${expertTime.full} (${expertTime.offsetLabel})`,
      message: `Lịch "${booking.title}" với ${booking.clientName} sắp bắt đầu sau ${booking.reminderMinutesBefore} phút — lúc ${expertTime.time} ngày ${expertTime.date} (${expertTime.offsetLabel}).`,
      read: false,
    },
  ]);

  console.log(
    `[Reminder] Sent for "${booking.title}" | startUTC: ${booking.startTimeUtc.toISOString()}`
  );
  return logs;
}

export async function processDueReminders() {
  if (isProcessing) return 0;
  isProcessing = true;
  let sentCount = 0;

  try {
    const now = new Date();
    while (true) {
      const booking = await Booking.findOneAndUpdate(
        {
          status: 'scheduled',
          reminderSent: false,
          notifyAtUtc: { $lte: now },
        },
        {
          $set: {
            reminderSent: true,
            reminderSentAtUtc: now,
          },
        },
        { new: true }
      );

      if (!booking) break;
      await dispatchReminderForBooking(booking, now);
      sentCount += 1;
    }
  } catch (err) {
    console.error('[Reminder] Error:', err.message);
  } finally {
    isProcessing = false;
  }

  return sentCount;
}

export function startReminderScheduler(intervalSeconds = 15) {
  stopReminderScheduler();
  console.log(`[Reminder] Scheduler active (every ${intervalSeconds}s via notifyAtUtc)`);
  setTimeout(() => processDueReminders(), 1500);
  timer = setInterval(processDueReminders, intervalSeconds * 1000);
}

export function stopReminderScheduler() {
  if (timer) {
    clearInterval(timer);
    timer = null;
  }
}
