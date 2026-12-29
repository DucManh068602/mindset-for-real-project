# UTC Sync Scheduler — Đặt lịch Tư vấn & Phỏng vấn Đa Múi Giờ

Website mẫu giải quyết trọn vẹn bài toán đặt lịch giữa **Khách hàng ở Mỹ (`America/Los_Angeles` — PST/PDT)** và **Chuyên gia tại Việt Nam (`Asia/Ho_Chi_Minh` — GMT+7)** với:

- **Frontend:** React + Vite + Tailwind CSS + Luxon
- **Backend:** Node.js + Express + Mongoose + Luxon
- **Database:** MongoDB (hỗ trợ cả MongoDB local / Atlas qua `MONGODB_URI`, và tự fallback sang `mongodb-memory-server` khi dev/demo chưa cài MongoDB)

---

## Nguyên lý cốt lõi

1. **Single Source of Truth (UTC):**
   Mọi lịch hẹn khi gửi lên server được chuyển từ giờ địa phương + IANA timezone về **UTC (`BSON Date`)** trong MongoDB:
   - `startTimeUtc`
   - `endTimeUtc`
   - `notifyAtUtc = startTimeUtc - reminderMinutesBefore` (`15` hoặc `20` phút)
2. **Xử lý tự động DST (PST ↔ PDT) & lệch ngày:**
   Thay vì cộng/trừ cứng `-8` / `+7`, hệ thống lưu **IANA timezone** (`America/Los_Angeles`, `Asia/Ho_Chi_Minh`) và dùng `luxon` để tự xác định đúng offset theo từng ngày:
   - Mùa đông Mỹ (`PST`, `UTC-8`): chênh **15 tiếng** với Việt Nam.
   - Mùa hè Mỹ (`PDT`, `UTC-7`): chênh **14 tiếng** với Việt Nam.
3. **Nhắc nhở đúng thời điểm tuyệt đối:**
   Background scheduler quét MongoDB mỗi 15 giây theo điều kiện:
   ```js
   { status: 'scheduled', reminderSent: false, notifyAtUtc: { $lte: new Date() } }
   ```
   Khi tới giờ, hệ thống dùng `findOneAndUpdate` (atomic) để tránh gửi trùng và tạo log thông báo riêng cho từng bên với **cùng một mốc thời điểm thực tế**, nhưng hiển thị đúng khung giờ địa phương của từng người.
4. **Kiểm tra trùng lịch theo UTC:**
   Hai khoảng thời gian giao nhau khi `existing.startTimeUtc < newEndUtc && existing.endTimeUtc > newStartUtc`.

---

## Cấu trúc thư mục

```text
time-correct-utc/
├── package.json              # Script chạy đồng thời server + client
├── scripts/dev.js            # Runner gọn nhẹ cho cả Windows/macOS/Linux
├── server/
│   ├── .env.example          # Cấu hình PORT, MONGODB_URI, fallback
│   └── src/
│       ├── config/db.js      # Kết nối Mongoose (+ fallback In-Memory)
│       ├── models/
│       │   ├── Booking.js
│       │   └── NotificationLog.js
│       ├── services/
│       │   └── reminderScheduler.js
│       ├── utils/timezone.js # Convert & format IANA timezone
│       ├── seed.js           # Dữ liệu mẫu PST, PDT, interview, live demo
│       └── index.js          # REST API
└── client/
    └── src/
        ├── App.jsx
        ├── api.js
        ├── utils/time.js
        └── components/
            ├── LiveClockBar.jsx
            ├── BookingForm.jsx
            ├── BookingCard.jsx
            └── NotificationPanel.jsx
```

---

## Cách chạy

### 1. Cài dependencies
```bash
npm run install:all
```

### 2. Chạy cả backend & frontend
```bash
npm run dev
```
- Frontend: `http://localhost:5173`
- Backend API: `http://localhost:5000`

### 3. Kết nối MongoDB thật (Local hoặc Atlas)
Sửa file `server/.env`:
```env
MONGODB_URI=mongodb+srv://<user>:<password>@<cluster>/time_correct_utc
USE_MEMORY_MONGO_FALLBACK=false
```

---

## Các API chính

- `GET /api/health` — Kiểm tra trạng thái server & chế độ MongoDB
- `GET /api/timezones` — Danh sách múi giờ IANA hỗ trợ
- `GET /api/bookings` — Danh sách lịch hẹn (kèm dữ liệu hiển thị cho cả 3 góc nhìn `client`, `utc`, `expert`)
- `POST /api/bookings` — Tạo lịch hẹn mới (tự quy đổi UTC & kiểm tra trùng lịch)
- `PATCH /api/bookings/:id/status` — Cập nhật trạng thái (`scheduled` / `completed` / `cancelled`)
- `POST /api/bookings/:id/trigger-reminder` — Test bắn nhắc nhở ngay lập tức cho cả 2 bên
- `DELETE /api/bookings/:id` — Xóa lịch hẹn
- `GET /api/notifications` — Lịch sử thông báo nhắc nhở đã gửi
- `POST /api/seed` — Reset dữ liệu mẫu
