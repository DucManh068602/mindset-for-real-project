import mongoose from 'mongoose';

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
    },
    passwordHash: {
      type: String,
      required: true,
      select: false,
    },
    role: {
      type: String,
      enum: ['client', 'expert'],
      default: 'client',
    },
    timezone: {
      type: String,
      required: true,
      default: 'Asia/Ho_Chi_Minh',
    },
    headline: {
      type: String,
      default: '',
      maxlength: 120,
    },
    specialty: {
      type: String,
      default: 'Tư vấn chung',
      maxlength: 60,
    },
    bio: {
      type: String,
      default: '',
      maxlength: 600,
    },
    locationLabel: {
      type: String,
      default: '',
      maxlength: 80,
    },
    hourlyRateLabel: {
      type: String,
      default: 'Miễn phí',
      maxlength: 40,
    },
    avatarColor: {
      type: String,
      default: 'bg-slate-800',
    },
    // Khung gio lam viec luu theo mui gio dia phuong cua chuyen gia
    workingHours: {
      start: { type: String, default: '09:00' },
      end: { type: String, default: '18:00' },
      // 1 = Thu 2 ... 7 = Chu Nhat (chuan Luxon weekday)
      days: { type: [Number], default: [1, 2, 3, 4, 5] },
    },
    defaultReminderMinutes: {
      type: Number,
      enum: [15, 20],
      default: 15,
    },
  },
  { timestamps: true }
);

userSchema.methods.toSafeJSON = function toSafeJSON() {
  return {
    id: this._id.toString(),
    name: this.name,
    email: this.email,
    role: this.role,
    timezone: this.timezone,
    headline: this.headline,
    specialty: this.specialty,
    bio: this.bio,
    locationLabel: this.locationLabel,
    hourlyRateLabel: this.hourlyRateLabel,
    avatarColor: this.avatarColor,
    workingHours: this.workingHours,
    defaultReminderMinutes: this.defaultReminderMinutes,
  };
};

export const User = mongoose.model('User', userSchema);
