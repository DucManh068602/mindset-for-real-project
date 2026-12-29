import bcrypt from 'bcryptjs';
import { DateTime } from 'luxon';
import { User } from './models/User.js';
import { Booking } from './models/Booking.js';
import { NotificationLog } from './models/NotificationLog.js';

export async function seedDatabase({ force = false } = {}) {
  const userCount = await User.countDocuments();
  if (userCount > 0 && !force) {
    return { seeded: false, users: userCount, bookings: await Booking.countDocuments() };
  }

  if (force) {
    await NotificationLog.deleteMany({});
    await Booking.deleteMany({});
    await User.deleteMany({});
  }

  const passwordHash = await bcrypt.hash('123456', 10);

  const [sarah, quan, ha, nam] = await User.insertMany([
    {
      name: 'Sarah Jenkins',
      email: 'sarah@acme.us',
      passwordHash,
      role: 'client',
      timezone: 'America/Los_Angeles',
      headline: 'Engineering Manager @ Acme Corp',
      specialty: 'Khách hàng / Tuyển dụng',
      locationLabel: 'San Francisco, CA',
      avatarColor: 'bg-sky-600',
      defaultReminderMinutes: 15,
    },
    {
      name: 'Nguyễn Minh Quân',
      email: 'quan@calbridge.vn',
      passwordHash,
      role: 'expert',
      timezone: 'Asia/Ho_Chi_Minh',
      headline: 'Principal Backend Architect · 10 năm kinh nghiệm',
      specialty: 'Hệ thống & Cloud',
      bio: 'Chuyên tư vấn kiến trúc phân tán, tối ưu MongoDB/Postgres, hệ thống đặt lịch đa múi giờ và scale microservice.',
      locationLabel: 'TP. Hồ Chí Minh, Việt Nam',
      hourlyRateLabel: 'Miễn phí 30p đầu',
      avatarColor: 'bg-indigo-600',
      workingHours: { start: '09:00', end: '22:00', days: [1, 2, 3, 4, 5, 6] },
      defaultReminderMinutes: 15,
    },
    {
      name: 'Trần Thu Hà',
      email: 'ha@calbridge.vn',
      passwordHash,
      role: 'expert',
      timezone: 'Asia/Ho_Chi_Minh',
      headline: 'Staff Frontend Engineer · React & Design Systems',
      specialty: 'Frontend & Phỏng vấn',
      bio: 'Hỗ trợ mock interview Senior Frontend, review kiến trúc React/Next.js và định hướng sự nghiệp kỹ sư phần mềm.',
      locationLabel: 'Hà Nội, Việt Nam',
      hourlyRateLabel: '450.000đ / giờ',
      avatarColor: 'bg-emerald-600',
      workingHours: { start: '08:30', end: '21:30', days: [1, 2, 3, 4, 5] },
      defaultReminderMinutes: 20,
    },
    {
      name: 'Lê Hoàng Nam',
      email: 'nam@calbridge.vn',
      passwordHash,
      role: 'expert',
      timezone: 'Asia/Ho_Chi_Minh',
      headline: 'Product Lead · B2B SaaS & Strategy',
      specialty: 'Product & Chiến lược',
      bio: 'Tư vấn xây dựng roadmap sản phẩm SaaS, tối ưu onboarding và mở rộng thị trường Mỹ - Đông Nam Á.',
      locationLabel: 'Đà Nẵng, Việt Nam',
      hourlyRateLabel: '600.000đ / giờ',
      avatarColor: 'bg-amber-600',
      workingHours: { start: '09:00', end: '21:00', days: [1, 2, 3, 4, 5, 6] },
      defaultReminderMinutes: 15,
    },
  ]);

  // Booking 1: Buoi tu van ngay mai 20:00 PST -> 11:00 GMT+7 hom sau
  const b1Start = DateTime.now()
    .setZone('America/Los_Angeles')
    .plus({ days: 1 })
    .set({ hour: 20, minute: 0, second: 0, millisecond: 0 })
    .toUTC()
    .toJSDate();

  // Booking 2: Buoi phong van sau 3 ngay 19:00 PST -> 10:00 GMT+7 hom sau
  const b2Start = DateTime.now()
    .setZone('America/Los_Angeles')
    .plus({ days: 3 })
    .set({ hour: 19, minute: 0, second: 0, millisecond: 0 })
    .toUTC()
    .toJSDate();

  // Booking 3: Da hoan thanh + co notification mau
  const b3Start = DateTime.now()
    .setZone('UTC')
    .minus({ days: 2 })
    .set({ hour: 4, minute: 0, second: 0, millisecond: 0 })
    .toJSDate();

  const bookings = await Booking.insertMany([
    {
      title: 'Tư vấn kiến trúc microservices & MongoDB',
      meetingType: 'consultation',
      clientId: sarah._id,
      clientName: sarah.name,
      clientEmail: sarah.email,
      clientTimezone: sarah.timezone,
      expertId: quan._id,
      expertName: quan.name,
      expertEmail: quan.email,
      expertTimezone: quan.timezone,
      startTimeUtc: b1Start,
      endTimeUtc: new Date(b1Start.getTime() + 60 * 60_000),
      durationMinutes: 60,
      reminderMinutesBefore: 15,
      notifyAtUtc: new Date(b1Start.getTime() - 15 * 60_000),
      status: 'scheduled',
      notes: 'Trao đổi phương án đồng bộ dữ liệu giữa team US và team Việt Nam.',
      meetingLink: 'https://meet.google.com/cb-arch-2026',
    },
    {
      title: 'Phỏng vấn vòng kỹ thuật — Senior React Engineer',
      meetingType: 'interview',
      clientId: sarah._id,
      clientName: sarah.name,
      clientEmail: sarah.email,
      clientTimezone: sarah.timezone,
      expertId: ha._id,
      expertName: ha.name,
      expertEmail: ha.email,
      expertTimezone: ha.timezone,
      startTimeUtc: b2Start,
      endTimeUtc: new Date(b2Start.getTime() + 45 * 60_000),
      durationMinutes: 45,
      reminderMinutesBefore: 20,
      notifyAtUtc: new Date(b2Start.getTime() - 20 * 60_000),
      status: 'scheduled',
      notes: 'Live coding React hooks + system design UI.',
      meetingLink: 'https://meet.google.com/cb-fe-interview',
    },
    {
      title: 'Trao đổi định hướng roadmap Q1 2027',
      meetingType: 'consultation',
      clientId: sarah._id,
      clientName: sarah.name,
      clientEmail: sarah.email,
      clientTimezone: sarah.timezone,
      expertId: nam._id,
      expertName: nam.name,
      expertEmail: nam.email,
      expertTimezone: nam.timezone,
      startTimeUtc: b3Start,
      endTimeUtc: new Date(b3Start.getTime() + 30 * 60_000),
      durationMinutes: 30,
      reminderMinutesBefore: 15,
      notifyAtUtc: new Date(b3Start.getTime() - 15 * 60_000),
      reminderSent: true,
      reminderSentAtUtc: new Date(b3Start.getTime() - 15 * 60_000),
      status: 'completed',
      notes: 'Đã thống nhất KPIs và lịch sprint đầu năm.',
      meetingLink: 'https://meet.google.com/cb-product-q1',
    },
  ]);

  // Seed notification da gui cho booking 3
  const b3 = bookings[2];
  await NotificationLog.insertMany([
    {
      bookingId: b3._id,
      bookingTitle: b3.title,
      recipientUserId: sarah._id,
      channel: 'in_app',
      recipientRole: 'client',
      recipientName: sarah.name,
      recipientEmail: sarah.email,
      recipientTimezone: sarah.timezone,
      reminderMinutesBefore: 15,
      meetingStartUtc: b3.startTimeUtc,
      scheduledForUtc: b3.notifyAtUtc,
      sentAtUtc: b3.notifyAtUtc,
      localizedMeetingTime: DateTime.fromJSDate(b3.startTimeUtc).setZone(sarah.timezone).toFormat('HH:mm dd/MM/yyyy'),
      message: `Lịch "${b3.title}" với ${nam.name} sắp bắt đầu sau 15 phút.`,
      read: true,
    },
    {
      bookingId: b3._id,
      bookingTitle: b3.title,
      recipientUserId: nam._id,
      channel: 'in_app',
      recipientRole: 'expert',
      recipientName: nam.name,
      recipientEmail: nam.email,
      recipientTimezone: nam.timezone,
      reminderMinutesBefore: 15,
      meetingStartUtc: b3.startTimeUtc,
      scheduledForUtc: b3.notifyAtUtc,
      sentAtUtc: b3.notifyAtUtc,
      localizedMeetingTime: DateTime.fromJSDate(b3.startTimeUtc).setZone(nam.timezone).toFormat('HH:mm dd/MM/yyyy'),
      message: `Lịch "${b3.title}" với ${sarah.name} sắp bắt đầu sau 15 phút.`,
      read: false,
    },
  ]);

  return { seeded: true, users: 4, bookings: bookings.length };
}
