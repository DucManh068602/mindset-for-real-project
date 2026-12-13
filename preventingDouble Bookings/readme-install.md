# Hướng dẫn cài đặt và chạy dự án

## Yêu cầu hệ thống

- Node.js (v16 trở lên)
- MongoDB (v5 trở lên)
- Redis (v6 trở lên)
- npm hoặc yarn

## Bước 1: Cài đặt Redis (không dùng Docker)

### Windows
1. Tải Redis cho Windows: https://github.com/microsoftarchive/redis/releases
2. Hoặc cài qua Chocolatey:
   ```powershell
   choco install redis-64
   ```
3. Khởi động Redis:
   ```powershell
   redis-server
   ```
4. Kiểm tra: mở terminal mới, chạy `redis-cli ping` → phải trả về `PONG`

### macOS
```bash
# Cài qua Homebrew
brew install redis

# Khởi động Redis
brew services start redis

# Hoặc chạy thủ công
redis-server

# Kiểm tra
redis-cli ping
```

### Linux (Ubuntu/Debian)
```bash
sudo apt-get update
sudo apt-get install -y redis-server

# Khởi động Redis
sudo systemctl start redis-server
sudo systemctl enable redis-server

# Kiểm tra
redis-cli ping
```

# Cài đặt MongoDB (không dùng Docker)

### Windows
1. Tải MongoDB Community Server: https://www.mongodb.com/try/download/community
2. Cài đặt và chọn "Complete" installation
3. Khởi động MongoDB:
   ```powershell
   # Nếu cài làm service
   net start MongoDB

   # Hoặc chạy thủ công
   mongod --dbpath C:\data\db
   ```
4. Kiểm tra: `mongosh --eval "db.runCommand({ping:1})"`

### macOS
```bash
# Cài qua Homebrew
brew tap mongodb/brew
brew install mongodb-community@7.0

# Khởi động MongoDB
brew services start mongodb-community@7.0

# Hoặc chạy thủ công
mongod --dbpath /usr/local/var/mongodb

# Kiểm tra
mongosh --eval "db.runCommand({ping:1})"
```

### Linux (Ubuntu/Debian)
```bash
# Import GPG key
curl -fsSL https://www.mongodb.org/static/pgp/server-7.0.asc | \
  gpg --dearmor -o /usr/share/keyrings/mongodb-server-7.0.gpg

# Thêm repository
echo "deb [ arch=$(dpkg --print-architecture) signed-by=/usr/share/keyrings/mongodb-server-7.0.gpg ] https://repo.mongodb.org/apt/ubuntu $(lsb_release -cs)/mongodb-org/7.0 multiverse" | \
  sudo tee /etc/apt/sources.list.d/mongodb-org-7.0.list

# Cài đặt
sudo apt-get update
sudo apt-get install -y mongodb-org

# Khởi động MongoDB
sudo systemctl start mongod
sudo systemctl enable mongod

# Kiểm tra
mongosh --eval "db.runCommand({ping:1})"
```

## Bước 3: Cài đặt Backend (Node.js + Express)

```bash
cd server
npm install
```

Tệp `.env` đã có sẵn với cấu hình mặc định. Nếu cần, chỉnh sửa:

```env
PORT=5000
MONGO_URI=mongodb://localhost:27017/booking_db
REDIS_URL=redis://localhost:6379
JWT_SECRET=your-secret-key-change-in-production
NODE_ENV=development
```

Chạy server:

```bash
# Chế độ phát triển (nodemon)
npm run dev

# Hoặc chạy thường
npm start
```

Server sẽ lắng nghe tại: `http://localhost:5000`

## Bước 4: Cài đặt Frontend (React + Vite)

Mở terminal mới:

```bash
cd client
npm install
npm run dev
```

Frontend sẽ chạy tại: `http://localhost:5173`  
Vite đã được cấu hình proxy `/api` về `http://localhost:5000`.

## Bước 5: Kiểm tra hệ thống

1. Truy cập `http://localhost:5173` trên trình duyệt.
2. Bạn sẽ thấy bản đồ ghế (A1-A3, B1-B3, C1-C3).
3. Chọn một ghế trống → nhấn "Đặt ngay" → ghế bị khóa trong 5 phút.
4. Mở tab trình duyệt khác (để mô phỏng người dùng khác) → chọn cùng một ghế → sẽ nhận lỗi "Ghế đang được giữ bởi người khác".
5. Quay lại tab đầu tiên → nhấn "Thanh toán ngay" → ghế chuyển sang trạng thái "Đã thanh toán".
6. Nếu không thanh toán trong 5 phút → ghế tự mở lại.

## Cấu trúc thư mục quan trọng

```
server/
├── utils/lock.js          # Redis atom lock (SET NX EX + Lua release)
├── services/bookingService.js  # Business logic đặt/thanh toán
├── services/cleanup.js    # Dọn dẹp lock hết hạn
├── routes/booking.js      # API routes
├── models/Seat.js         # Schema ghế MongoDB
├── models/Booking.js      # Schema đơn đặt MongoDB
└── index.js               # Entry point Express

client/src/
├── App.js                 # Logic chính React
├── services/api.js        # Gọi API
└── components/            # SeatMap, BookingModal, PaymentModal
```

## Lỗi phổ biến và cách khắc phục

| Lỗi | Nguyên nhân | Cách khắc phục |
|-----|-------------|----------------|
| `MongoServerSelectionError` | MongoDB chưa chạy | Khởi động MongoDB hoặc Docker |
| `Redis connection refused` | Redis chưa chạy | Khởi động Redis hoặc Docker |
| `EADDRINUSE` | Cổng 5000 hoặc 5173 bị trùng | Thay đổi PORT trong `.env` hoặc `vite.config.js` |
| `409 Ghế đang được giữ` | Ghế đã bị người khác lock | Chọn ghế khác hoặc đợi hết 5 phút |

## 🔧 Troubleshooting (Xử lý lỗi phổ biến)

### Lỗi: "The JSX syntax extension is not currently enabled"
**Nguyên nhân:** Vite không nhận diện JSX trong file `.js`.

**Cách sửa:** Các file chứa JSX đã được đặt tên `.jsx`:
- `client/src/index.jsx`
- `client/src/App.jsx`
- `client/src/components/SeatMap.jsx`
- `client/src/components/BookingModal.jsx`
- `client/src/components/PaymentModal.jsx`

Nếu vẫn bị lỗi, hãy đổi tên file `.js` thành `.jsx` và cập nhật import.

### Lỗi: "MongoServerSelectionError: connection refused"
**Nguyên nhân:** MongoDB chưa chạy.

**Cách sửa:** Khởi động MongoDB:
```bash
# Windows
net start MongoDB

# macOS
brew services start mongodb-community@7.0

# Linux
sudo systemctl start mongod
```

### Lỗi: "Redis connection refused"
**Nguyên nhân:** Redis chưa chạy.

**Cách sửa:** Khởi động Redis:
```bash
# Windows
redis-server

# macOS
brew services start redis

# Linux
sudo systemctl start redis-server
```

### Lỗi: "EADDRINUSE: address already in use :::5000" hoặc :::5173
**Nguyên nhân:** Cổng đã bị chiếm dụng.

**Cách sửa:**
- Thay `PORT` trong `server/.env`
- Thay `port` trong `client/vite.config.js`
- Hoặc kill process cũ:
  ```bash
  # Windows (PowerShell)
  Get-Process -Id (Get-NetTCPConnection -LocalPort 5000).OwningProcess | Stop-Process -Force

  # macOS/Linux
  lsof -ti:5000 | xargs kill -9
  lsof -ti:5173 | xargs kill -9
  ```

### Lỗi: "npm install" thất bại
**Nguyên nhân:** Thiếu build tools hoặc mạng kém.

**Cách sửa:** Cài đặt build tools:
```bash
# Ubuntu/Debian
sudo apt-get install -y build-essential python3

# macOS
xcode-select --install

# Windows
# Cài đặt Visual Studio Build Tools hoặc windows-build-tools
```

## 🔐 Hệ thống Xác Thực (Auth)

Dự án hỗ trợ đăng ký, đăng nhập và quản lý tài khoản với JWT token.

### Các trang mới

| Đường dẫn | Mô tả | Quyền truy cập |
|-----------|-------|----------------|
| `/login` | Đăng nhập | Công khai |
| `/register` | Đăng ký tài khoản | Công khai |
| `/profile` | Quản lý tài khoản | Cần đăng nhập |
| `/` | Đặt ghế | Cần đăng nhập |

### API Auth

| Method | Endpoint | Body | Mô tả |
|--------|----------|------|-------|
| `POST` | `/api/auth/register` | `{ username, email, password }` | Đăng ký mới |
| `POST` | `/api/auth/login` | `{ email, password }` | Đăng nhập |
| `GET` | `/api/auth/me` | Header: `Authorization: Bearer <token>` | Lấy thông tin user |
| `PUT` | `/api/auth/update` | `{ username?, email?, currentPassword?, newPassword? }` | Cập nhật tài khoản |

### Cách sử dụng

1. Truy cập `http://localhost:5173/register` để tạo tài khoản
2. Truy cập `http://localhost:5173/login` để đăng nhập
3. Sau khi login, token được lưu trong `localStorage`
4. Truy cập `http://localhost:5173/profile` để quản lý tài khoản
5. Các thao tác đặt ghế yêu cầu phải đăng nhập

### Luồng bảo vệ Route

- `/login`, `/register`: Công khai, nếu đã login sẽ redirected về `/`
- `/`, `/profile`: Cần đăng nhập, nếu chưa login sẽ redirected về `/login`

## 🔒 Lưu ý bảo mật (Production)

- Thay `JWT_SECRET` bằng chuỗi ngẫu nhiên mạnh.
- Thay auth mock bằng hệ thống xác thực thực (OAuth, session, v.v.).
- Bật Redis keyspace notifications: `notify-keyspace-events "Ex"`.
- Thêm rate limiting cho API `/lock`.
- Sử dụng HTTPS và biến môi trường nhạy cảm không được commit lên Git.

---

## 🔧 Troubleshooting (Xử lý lỗi phổ biến)

### Lỗi: "The JSX syntax extension is not currently enabled"

**Nguyên nhân:** Vite không nhận diện JSX trong file `.js`.

**Cách sửa:** Đã được sửa trong `client/vite.config.js` bằng cách thêm:

```js
esbuild: {
  loader: 'jsx',
  include: /src\/.*\.jsx?$/,
},
```

Nếu vẫn bị lỗi, hãy đổi tên file `client/src/App.js` thành `client/src/App.jsx` và cập nhật import trong `client/src/index.js`:

```js
import App from './App.jsx';
```

### Lỗi: "MongoServerSelectionError: connection refused"

**Nguyên nhân:** MongoDB chưa chạy.

**Cách sửa:** Khởi động MongoDB:
```bash
sudo systemctl start mongod
# hoặc
mongod --fork --logpath /var/log/mongodb/mongod.log --dbpath /var/lib/mongodb
```

### Lỗi: "Redis connection refused"

**Nguyên nhân:** Redis chưa chạy.

**Cách sửa:** Khởi động Redis:
```bash
sudo systemctl start redis-server
# hoặc
redis-server --daemonize yes
```

### Lỗi: "EADDRINUSE: address already in use :::5000" hoặc :::5173

**Nguyên nhân:** Cổng đã bị chiếm dụng.

**Cách sửa:** 
- Thay `PORT` trong `server/.env`
- Thay `port` trong `client/vite.config.js`
- Hoặc kill process cũ: `lsof -ti:5000 | xargs kill -9`

### Lỗi: "npm install" thất bại

**Nguyên nhân:** Thiếu build tools hoặc mạng kém.

**Cách sửa:** Cài đặt build-essential:
```bash
sudo apt-get install -y build-essential python3
```