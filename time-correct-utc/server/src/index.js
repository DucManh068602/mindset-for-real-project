import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cors from 'cors';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { DateTime } from 'luxon';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../.env') });

import { connectDatabase, disconnectDatabase } from './config/db.js';
import { User } from './models/User.js';
import { Booking } from './models/Booking.js';
import { NotificationLog } from './models/NotificationLog.js';
import { requireAuth, signToken } from './middleware/auth.js';
import {
  COMMON_TIMEZONES,
  enrichBooking,
  isValidTimezone,
  localToUtcDate,
} from './utils/timezone.js';
import {
  dispatchReminderForBooking,
  startReminderScheduler,
  stopReminderScheduler,
} from './services/reminderScheduler.js';
import { seedDatabase } from './seed.js';

const app = express();
const PORT = Number(process.env.PORT) || 5000;
const POLL_SECONDS = Number(process.env.REMINDER_POLL_INTERVAL_SECONDS) || 15;

let dbMode = 'unknown';

app.use(cors());
app.use(express.json());

// ==================== HEALTH & META ====================
app.get('/api/health', (req, res) => {
  res.json({
    ok: true,
    serverTimeUtc: new Date().toISOString(),
    dbMode,
    mongoState: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected',
  });
});

app.get('/api/timezones', (req, res) => {
  res.json({ timezones: COMMON_TIMEZONES });
});

// ==================== AUTH ====================
app.post('/api/auth/register', async (req, res) => {
  try {
    const {
      name,
      email,
      password,
      role = 'client',
      timezone = 'Asia/Ho_Chi_Minh',
      headline = '',
      specialty = 'Tư vấn chung',
    } = req.body;

    if (!name?.trim() || !email?.trim() || !password) {
      return res.status(400).json({ error: 'Vui lòng nhập đầy đủ họ tên, email và mật khẩu.' });
    }
    if (password.length < 6) {
      return res.status(400).json({ error: 'Mật khẩu phải có ít nhất 6 ký tự.' });
    }
    if (!isValidTimezone(timezone)) {
      return res.status(400).json({ error: 'Múi giờ không hợp lệ.' });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const existing = await User.findOne({ email: normalizedEmail });
    if (existing) {
      return res.status(409).json({ error: 'Email này đã được đăng ký.' });
    }

    const palette = ['bg-indigo-600', 'bg-sky-600', 'bg-emerald-600', 'bg-violet-600', 'bg-amber-600', 'bg-rose-600'];
    const avatarColor = palette[Math.floor(Math.random() * palette.length)];
    const passwordHash = await bcrypt.hash(password, 10);

    const user = await User.create({
      name: name.trim(),
      email: normalizedEmail,
      passwordHash,
      role: role === 'expert' ? 'expert' : 'client',
      timezone,
      headline: headline.trim() || (role === 'expert' ? 'Chuyên gia tư vấn' : 'Khách hàng'),
      specialty,
      avatarColor,
    });

    const token = signToken(user);
    res.status(201).json({ token, user: user.toSafeJSON() });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email?.trim() || !password) {
      return res.status(400).json({ error: 'Vui lòng nhập email và mật khẩu.' });
    }

    const user = await User.findOne({ email: email.trim().toLowerCase() }).select('+passwordHash');
    if (!user) {
      return res.status(401).json({ error: 'Email hoặc mật khẩu không đúng.' });
    }

    const ok = await bcrypt.compare(password, user.passwordHash);
    if (!ok) {
      return res.status(401).json({ error: 'Email hoặc mật khẩu không đúng.' });
    }

    const token = signToken(user);
    res.json({ token, user: user.toSafeJSON() });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/auth/me', requireAuth, (req, res) => {
  res.json({ user: req.user.toSafeJSON() });
});

app.patch('/api/auth/me', requireAuth, async (req, res) => {
  try {
    const { name, timezone, headline, specialty, bio, locationLabel, hourlyRateLabel, workingHours, defaultReminderMinutes } = req.body;

    if (timezone !== undefined) {
      if (!isValidTimezone(timezone)) {
        return res.status(400).json({ error: 'Múi giờ không hợp lệ.' });
      }
      req.user.timezone = timezone;
    }
    if (name?.trim()) req.user.name = name.trim();
    if (headline !== undefined) req.user.headline = headline.trim();
    if (specialty !== undefined) req.user.specialty = specialty.trim();
    if (bio !== undefined) req.user.bio = bio.trim();
    if (locationLabel !== undefined) req.user.locationLabel = locationLabel.trim();
    if (hourlyRateLabel !== undefined) req.user.hourlyRateLabel = hourlyRateLabel.trim();
    if ([15, 20].includes(Number(defaultReminderMinutes))) {
      req.user.defaultReminderMinutes = Number(defaultReminderMinutes);
    }
    if (workingHours && typeof workingHours === 'object') {
      const timeRe = /^([01]\d|2[0-3]):([0-5]\d)$/;
      const start = workingHours.start || req.user.workingHours.start;
      const end = workingHours.end || req.user.workingHours.end;
      if (!timeRe.test(start) || !timeRe.test(end)) {
        return res.status(400).json({ error: 'Định dạng giờ làm việc phải là HH:mm.' });
      }
      if (start >= end) {
        return res.status(400).json({ error: 'Giờ bắt đầu làm việc phải trước giờ kết thúc.' });
      }
      const days = Array.isArray(workingHours.days)
        ? workingHours.days.map(Number).filter((d) => d >= 1 && d <= 7)
        : req.user.workingHours.days;
      req.user.workingHours = { start, end, days };
    }

    await req.user.save();
    res.json({ user: req.user.toSafeJSON() });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// ==================== EXPERTS & AVAILABILITY ====================
app.get('/api/experts', async (req, res) => {
  try {
    const { specialty } = req.query;
    const filter = { role: 'expert' };
    if (specialty && specialty !== 'all') {
      filter.specialty = specialty;
    }
    const experts = await User.find(filter).sort({ createdAt: 1 });
    res.json({ experts: experts.map((u) => u.toSafeJSON()) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Danh sach khach hang de chuyen gia co the tao lich truc tiep
app.get('/api/clients', requireAuth, async (req, res) => {
  try {
    const clients = await User.find({ role: 'client' }).sort({ createdAt: 1 });
    res.json({ clients: clients.map((u) => u.toSafeJSON()) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * Tinh cac khung gio ranh cua chuyen gia cho 1 ngay theo mui gio nguoi xem (viewerTimezone).
 * - Duyet khung gio lam viec theo mui gio chuyen gia (VD: 09:00-22:00 GMT+7)
 * - Chuyen ve UTC, loai bo gio qua khu va slot bi trung lich trong MongoDB
 * - Tra ve danh sach slot hien thi san theo mui gio nguoi xem
 */
app.get('/api/experts/:id/availability', async (req, res) => {
  try {
    const expert = await User.findOne({ _id: req.params.id, role: 'expert' });
    if (!expert) return res.status(404).json({ error: 'Không tìm thấy chuyên gia.' });

    const { date, viewerTimezone = 'America/Los_Angeles', durationMinutes = 60 } = req.query;
    if (!date || !isValidTimezone(viewerTimezone)) {
      return res.status(400).json({ error: 'Thiếu ngày hoặc múi giờ người xem không hợp lệ.' });
    }

    const duration = Math.min(120, Math.max(15, Number(durationMinutes) || 60));
    const viewerDayStart = DateTime.fromISO(date, { zone: viewerTimezone }).startOf('day');
    if (!viewerDayStart.isValid) {
      return res.status(400).json({ error: 'Định dạng ngày không hợp lệ (YYYY-MM-DD).' });
    }
    const viewerDayEnd = viewerDayStart.endOf('day');

    const rangeStartUtc = viewerDayStart.toUTC().toJSDate();
    const rangeEndUtc = viewerDayEnd.toUTC().toJSDate();

    // Lay tat ca booking trung trong khoang thoi gian nay (them bien 1 ngay)
    const busyBookings = await Booking.find({
      expertId: expert._id,
      status: 'scheduled',
      startTimeUtc: { $lt: new Date(rangeEndUtc.getTime() + 86_400_000) },
      endTimeUtc: { $gt: new Date(rangeStartUtc.getTime() - 86_400_000) },
    }).select('startTimeUtc endTimeUtc');

    const [startHour, startMinute] = (expert.workingHours?.start || '09:00').split(':').map(Number);
    const [endHour, endMinute] = (expert.workingHours?.end || '18:00').split(':').map(Number);
    const workDays = expert.workingHours?.days?.length ? expert.workingHours.days : [1, 2, 3, 4, 5];

    const nowUtc = DateTime.utc();
    const slots = [];

    // Quet cac ngay tuong ung o mui gio chuyen gia giao voi ngay cua nguoi xem
    const expDateStart = viewerDayStart.setZone(expert.timezone).startOf('day');
    const expDateEnd = viewerDayEnd.setZone(expert.timezone).startOf('day');

    let cursorDay = expDateStart;
    while (cursorDay <= expDateEnd) {
      if (workDays.includes(cursorDay.weekday)) {
        const dayWorkStart = cursorDay.set({ hour: startHour, minute: startMinute, second: 0, millisecond: 0 });
        const dayWorkEnd = cursorDay.set({ hour: endHour, minute: endMinute, second: 0, millisecond: 0 });

        let slotStart = dayWorkStart;
        while (slotStart.plus({ minutes: duration }) <= dayWorkEnd) {
          const slotStartUtc = slotStart.toUTC();
          const slotEndUtc = slotStartUtc.plus({ minutes: duration });
          const inViewer = slotStartUtc.setZone(viewerTimezone);

          if (inViewer.toISODate() === date && slotStartUtc > nowUtc.plus({ minutes: 10 })) {
            const startMs = slotStartUtc.toMillis();
            const endMs = slotEndUtc.toMillis();
            const isBusy = busyBookings.some(
              (b) => b.startTimeUtc.getTime() < endMs && b.endTimeUtc.getTime() > startMs
            );

            slots.push({
              startTimeUtcIso: slotStartUtc.toISO(),
              endTimeUtcIso: slotEndUtc.toISO(),
              viewerTime: inViewer.toFormat('HH:mm'),
              viewerEndTime: slotEndUtc.setZone(viewerTimezone).toFormat('HH:mm'),
              viewerDate: inViewer.toFormat('dd/MM/yyyy'),
              viewerShortZone: inViewer.offsetNameShort,
              expertTime: slotStart.toFormat('HH:mm'),
              expertDate: slotStart.toFormat('dd/MM/yyyy'),
              expertShortZone: slotStart.offsetNameShort,
              available: !isBusy,
            });
          }

          slotStart = slotStart.plus({ minutes: 30 });
        }
      }
      cursorDay = cursorDay.plus({ days: 1 });
    }

    res.json({
      date,
      viewerTimezone,
      expertTimezone: expert.timezone,
      durationMinutes: duration,
      slots,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ==================== BOOKINGS (SCOPED TO LOGGED-IN USER) ====================
app.get('/api/bookings', requireAuth, async (req, res) => {
  try {
    const { status, type } = req.query;
    const filter = {
      $or: [
        { clientId: req.user._id },
        { expertId: req.user._id },
        { clientEmail: req.user.email },
        { expertEmail: req.user.email },
      ],
    };
    if (status && ['scheduled', 'completed', 'cancelled'].includes(status)) {
      filter.status = status;
    }
    if (type && ['consultation', 'interview'].includes(type)) {
      filter.meetingType = type;
    }

    const bookings = await Booking.find(filter).sort({ startTimeUtc: 1 });
    res.json({
      bookings: bookings.map(enrichBooking),
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/bookings', requireAuth, async (req, res) => {
  try {
    const {
      expertId,
      clientId,
      clientName: customClientName,
      clientEmail: customClientEmail,
      clientTimezone: customClientTimezone,
      title,
      meetingType = 'consultation',
      startTimeUtcIso,
      localDateTime,
      bookingTimezone,
      durationMinutes = 60,
      reminderMinutesBefore = 15,
      notes = '',
    } = req.body;

    if (!title?.trim()) {
      return res.status(400).json({ error: 'Vui lòng nhập tiêu đề buổi hẹn.' });
    }

    const duration = Number(durationMinutes);
    const reminderMins = Number(reminderMinutesBefore);
    if (![15, 20].includes(reminderMins)) {
      return res.status(400).json({ error: 'Nhắc nhở chỉ hỗ trợ trước 15 hoặc 20 phút.' });
    }
    if (Number.isNaN(duration) || duration < 15 || duration > 240) {
      return res.status(400).json({ error: 'Thời lượng không hợp lệ.' });
    }

    let expertUser = null;
    let clientInfo = null;

    if (req.user.role === 'expert' && !expertId) {
      // Chuyen gia chu dong dat lich cho khach hang
      expertUser = req.user;
      if (clientId) {
        const foundClient = await User.findById(clientId);
        if (!foundClient) {
          return res.status(404).json({ error: 'Không tìm thấy khách hàng.' });
        }
        clientInfo = {
          id: foundClient._id,
          name: foundClient.name,
          email: foundClient.email,
          timezone: foundClient.timezone,
        };
      } else if (customClientName?.trim() && customClientEmail?.trim()) {
        const cTz = customClientTimezone || 'America/Los_Angeles';
        if (!isValidTimezone(cTz)) {
          return res.status(400).json({ error: 'Múi giờ khách hàng không hợp lệ.' });
        }
        clientInfo = {
          id: null,
          name: customClientName.trim(),
          email: customClientEmail.trim().toLowerCase(),
          timezone: cTz,
        };
      } else {
        return res.status(400).json({ error: 'Vui lòng chọn khách hàng hoặc nhập tên & email.' });
      }
    } else {
      // Khach hang (hoac chuyen gia dat voi 1 chuyen gia khac)
      if (!expertId) {
        return res.status(400).json({ error: 'Vui lòng chọn chuyên gia.' });
      }
      expertUser = await User.findOne({ _id: expertId, role: 'expert' });
      if (!expertUser) {
        return res.status(404).json({ error: 'Không tìm thấy chuyên gia.' });
      }
      clientInfo = {
        id: req.user._id,
        name: req.user.name,
        email: req.user.email,
        timezone: req.user.timezone,
      };
    }

    let startTimeUtc;
    if (startTimeUtcIso) {
      const dt = DateTime.fromISO(startTimeUtcIso, { zone: 'utc' });
      if (!dt.isValid) return res.status(400).json({ error: 'Mốc thời gian không hợp lệ.' });
      startTimeUtc = dt.toJSDate();
    } else if (localDateTime) {
      const zone = bookingTimezone || req.user.timezone;
      startTimeUtc = localToUtcDate(localDateTime, zone);
    } else {
      return res.status(400).json({ error: 'Vui lòng chọn khung giờ.' });
    }

    const endTimeUtc = new Date(startTimeUtc.getTime() + duration * 60_000);
    const notifyAtUtc = new Date(startTimeUtc.getTime() - reminderMins * 60_000);

    // Khong cho dat lich trong qua khu
    if (startTimeUtc <= new Date()) {
      return res.status(400).json({ error: 'Vui lòng chọn thời gian ở tương lai.' });
    }

    // Kiem tra trung lich cho ca chuyen gia va khach hang theo khoang UTC
    const expertConflict = await Booking.findOne({
      expertId: expertUser._id,
      status: 'scheduled',
      startTimeUtc: { $lt: endTimeUtc },
      endTimeUtc: { $gt: startTimeUtc },
    });
    if (expertConflict) {
      return res.status(409).json({
        error: 'Chuyên gia đã có lịch trùng khung giờ này. Vui lòng chọn giờ khác.',
      });
    }

    const clientConflict = await Booking.findOne({
      clientEmail: clientInfo.email,
      status: 'scheduled',
      startTimeUtc: { $lt: endTimeUtc },
      endTimeUtc: { $gt: startTimeUtc },
    });
    if (clientConflict) {
      return res.status(409).json({
        error: 'Khách hàng đã có lịch hẹn khác trùng khung giờ này.',
      });
    }

    const slug = Math.random().toString(36).slice(2, 6);
    const booking = await Booking.create({
      title: title.trim(),
      meetingType: meetingType === 'interview' ? 'interview' : 'consultation',
      clientId: clientInfo.id,
      clientName: clientInfo.name,
      clientEmail: clientInfo.email,
      clientTimezone: clientInfo.timezone,
      expertId: expertUser._id,
      expertName: expertUser.name,
      expertEmail: expertUser.email,
      expertTimezone: expertUser.timezone,
      startTimeUtc,
      endTimeUtc,
      durationMinutes: duration,
      reminderMinutesBefore: reminderMins,
      notifyAtUtc,
      notes: notes.trim(),
      meetingLink: `https://meet.google.com/cb-${slug}-${duration}`,
    });

    res.status(201).json({ booking: enrichBooking(booking) });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.patch('/api/bookings/:id/status', requireAuth, async (req, res) => {
  try {
    const { status } = req.body;
    if (!['scheduled', 'completed', 'cancelled'].includes(status)) {
      return res.status(400).json({ error: 'Trạng thái không hợp lệ.' });
    }

    const booking = await Booking.findOne({
      _id: req.params.id,
      $or: [
        { clientId: req.user._id },
        { expertId: req.user._id },
        { clientEmail: req.user.email },
        { expertEmail: req.user.email },
      ],
    });
    if (!booking) return res.status(404).json({ error: 'Không tìm thấy lịch hẹn.' });

    booking.status = status;
    await booking.save();
    res.json({ booking: enrichBooking(booking) });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// Doi lich (Reschedule) — cap nhat lai startTimeUtc, endTimeUtc, notifyAtUtc va gui thong bao 2 ben
app.patch('/api/bookings/:id/reschedule', requireAuth, async (req, res) => {
  try {
    const { startTimeUtcIso, localDateTime, bookingTimezone, durationMinutes } = req.body;

    const booking = await Booking.findOne({
      _id: req.params.id,
      $or: [
        { clientId: req.user._id },
        { expertId: req.user._id },
        { clientEmail: req.user.email },
        { expertEmail: req.user.email },
      ],
    });
    if (!booking) return res.status(404).json({ error: 'Không tìm thấy lịch hẹn.' });
    if (booking.status !== 'scheduled') {
      return res.status(400).json({ error: 'Chỉ có thể đổi lịch đối với buổi hẹn sắp tới.' });
    }

    let newStartUtc;
    if (startTimeUtcIso) {
      const dt = DateTime.fromISO(startTimeUtcIso, { zone: 'utc' });
      if (!dt.isValid) return res.status(400).json({ error: 'Mốc thời gian mới không hợp lệ.' });
      newStartUtc = dt.toJSDate();
    } else if (localDateTime) {
      newStartUtc = localToUtcDate(localDateTime, bookingTimezone || req.user.timezone);
    } else {
      return res.status(400).json({ error: 'Vui lòng chọn thời gian mới.' });
    }

    if (newStartUtc <= new Date()) {
      return res.status(400).json({ error: 'Thời gian mới phải nằm ở tương lai.' });
    }

    const duration = durationMinutes ? Number(durationMinutes) : booking.durationMinutes;
    const newEndUtc = new Date(newStartUtc.getTime() + duration * 60_000);
    const newNotifyUtc = new Date(newStartUtc.getTime() - booking.reminderMinutesBefore * 60_000);

    // Kiem tra trung lich (loai tru chinh booking nay)
    const conflict = await Booking.findOne({
      _id: { $ne: booking._id },
      status: 'scheduled',
      startTimeUtc: { $lt: newEndUtc },
      endTimeUtc: { $gt: newStartUtc },
      $or: [
        { expertId: booking.expertId },
        { clientEmail: booking.clientEmail },
      ],
    });
    if (conflict) {
      return res.status(409).json({
        error: 'Khung giờ mới bị trùng với một lịch hẹn khác. Vui lòng chọn giờ khác.',
      });
    }

    booking.startTimeUtc = newStartUtc;
    booking.endTimeUtc = newEndUtc;
    booking.durationMinutes = duration;
    booking.notifyAtUtc = newNotifyUtc;
    booking.reminderSent = false;
    booking.reminderSentAtUtc = null;
    await booking.save();

    const now = new Date();
    const clientTime = DateTime.fromJSDate(newStartUtc).setZone(booking.clientTimezone);
    const expertTime = DateTime.fromJSDate(newStartUtc).setZone(booking.expertTimezone);

    await NotificationLog.insertMany([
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
        meetingStartUtc: newStartUtc,
        scheduledForUtc: newNotifyUtc,
        sentAtUtc: now,
        localizedMeetingTime: `${clientTime.toFormat('HH:mm dd/MM/yyyy')} (${clientTime.offsetNameShort})`,
        message: `${req.user.name} đã đổi lịch "${booking.title}" sang ${clientTime.toFormat('HH:mm')} ngày ${clientTime.toFormat('dd/MM/yyyy')} (${clientTime.offsetNameShort}).`,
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
        meetingStartUtc: newStartUtc,
        scheduledForUtc: newNotifyUtc,
        sentAtUtc: now,
        localizedMeetingTime: `${expertTime.toFormat('HH:mm dd/MM/yyyy')} (${expertTime.offsetNameShort})`,
        message: `${req.user.name} đã đổi lịch "${booking.title}" sang ${expertTime.toFormat('HH:mm')} ngày ${expertTime.toFormat('dd/MM/yyyy')} (${expertTime.offsetNameShort}).`,
        read: false,
      },
    ]);

    res.json({ booking: enrichBooking(booking) });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/bookings/:id/trigger-reminder', requireAuth, async (req, res) => {
  try {
    const booking = await Booking.findOne({
      _id: req.params.id,
      $or: [
        { clientId: req.user._id },
        { expertId: req.user._id },
      ],
    });
    if (!booking) return res.status(404).json({ error: 'Không tìm thấy lịch hẹn.' });

    const now = new Date();
    booking.reminderSent = true;
    booking.reminderSentAtUtc = now;
    await booking.save();

    await dispatchReminderForBooking(booking, now);
    res.json({ booking: enrichBooking(booking) });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.delete('/api/bookings/:id', requireAuth, async (req, res) => {
  try {
    const booking = await Booking.findOneAndDelete({
      _id: req.params.id,
      $or: [
        { clientId: req.user._id },
        { expertId: req.user._id },
      ],
    });
    if (!booking) return res.status(404).json({ error: 'Không tìm thấy lịch hẹn.' });
    await NotificationLog.deleteMany({ bookingId: booking._id });
    res.json({ deleted: true });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// ==================== NOTIFICATIONS (SCOPED) ====================
app.get('/api/notifications', requireAuth, async (req, res) => {
  try {
    const notifications = await NotificationLog.find({
      $or: [
        { recipientUserId: req.user._id },
        { recipientEmail: req.user.email },
      ],
    })
      .sort({ sentAtUtc: -1 })
      .limit(30);

    const unreadCount = notifications.filter((n) => !n.read).length;
    res.json({ notifications, unreadCount });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.patch('/api/notifications/read-all', requireAuth, async (req, res) => {
  try {
    await NotificationLog.updateMany(
      {
        $or: [
          { recipientUserId: req.user._id },
          { recipientEmail: req.user.email },
        ],
        read: false,
      },
      { $set: { read: true } }
    );
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

async function bootstrap() {
  const db = await connectDatabase();
  dbMode = db.mode;

  const seedRes = await seedDatabase({ force: false });
  if (seedRes.seeded) {
    console.log(`[Seed] Created ${seedRes.users} demo accounts and ${seedRes.bookings} bookings.`);
  }

  startReminderScheduler(POLL_SECONDS);

  const server = app.listen(PORT, () => {
    console.log(`[API] CalBridge server running at http://localhost:${PORT}`);
  });

  const shutdown = async () => {
    stopReminderScheduler();
    server.close();
    await disconnectDatabase();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

bootstrap().catch((err) => {
  console.error('[Fatal]', err);
  process.exit(1);
});
