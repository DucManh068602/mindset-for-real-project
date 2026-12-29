# Flash Sale Limit Lock (React + Node.js + Redis + MongoDB)

Dự án mẫu triển khai trọn vẹn bài toán **10 sản phẩm giá 1k, 10.000 người cùng bấm "Mua ngay" trong 1 giây** theo kiến trúc 3 tầng khép kín, đảm bảo **chính xác 0 bán lố (Overselling)**, chống tool/bot quét hàng và tự động hoàn kho khi khách bỏ thanh toán.

## 1. Luồng xử lý 3 tầng khép kín

```mermaid
flowchart LR
    U["10.000 Users / Bot"] --> G["API Gateway\nRate Limit (Lua ZSET)"]
    G -->|"Hợp lệ"| R["Tầng 01 • RAM\nRedis Lua Script\n(User Set + DECRBY)"]
    G -->|"Spam > 3 req/s"| X1["429 Too Many Requests"]
    R -->|"Hết hàng / Đã mua"| X2["409 Reject ngay trên RAM"]
    R -->|"Trúng suất (10 req)"| Q["Tầng 02 • QUEUE\nRedis Streams\n(XADD / XREADGROUP)"]
    Q --> W["Tầng 03 • DISK\nNode.js Worker\n(MongoDB stock >= 1)"]
    W --> DB[("MongoDB\nOrders & Products")]
    RS["Restock Scheduler\n(Quá hạn thanh toán)"] --> DB
    RS -->|"Idempotent restock.lua"| R
```

## 2. 4 cơ chế cốt lõi đã triển khai

1. **Trừ kho nguyên tử bằng Redis Lua Script** — [deduct_stock.lua](backend/src/lua/deduct_stock.lua)
   - Kiểm tra `SISMEMBER` trên `Redis Set` (mỗi user chỉ được mua 1 suất — chống gom hàng).
   - Kiểm tra `stock >= quantity`, sau đó `DECRBY` và `SADD` trong **một thao tác nguyên tử duy nhất** trên RAM.
2. **Điều tiết tạo đơn qua Message Queue (Redis Streams)** — [queueWorker.js](backend/src/services/queueWorker.js)
   - Chỉ đúng 10 request trúng suất mới được `XADD` vào `orders_stream`.
   - Worker đọc theo `Consumer Group` (`XREADGROUP`), ghi MongoDB với điều kiện nguyên tử `{ productId, stock: { $gte: quantity } }` (tương đương SQL `WHERE stock > 0`), rồi `XACK`.
3. **Hoàn kho tự động khi khách bỏ thanh toán** — [restockScheduler.js](backend/src/services/restockScheduler.js) & [restock.lua](backend/src/lua/restock.lua)
   - Đơn `PENDING_PAYMENT` quá hạn (`PAYMENT_TIMEOUT_MS`, mặc định `15s` để dễ test) được chuyển nguyên tử sang `CANCELLED_TIMEOUT` trên MongoDB (tránh đua lệnh với thao tác thanh toán).
   - Cộng lại kho MongoDB và gọi `restock.lua` trên Redis (có `restocked` Set để đảm bảo **idempotent** — không bao giờ hoàn kho 2 lần) đồng thời xóa `userId` khỏi Set đã mua.
4. **Rate Limit chống tool/bot quét sạch hàng** — [rate_limit.lua](backend/src/lua/rate_limit.lua) & [rateLimiter.js](backend/src/middleware/rateLimiter.js)
   - Triển khai **Sliding Window** bằng Redis Sorted Set (`ZSET`) ngay tại middleware `/api/buy`, mặc định tối đa `3 req / 1000ms` mỗi tài khoản.

## 3. Cấu trúc thư mục

- `docker-compose.yml` — Khởi chạy nhanh Redis 7 & MongoDB 7
- `backend/` — Express API, `ioredis` (nạp Lua script thật), `mongoose`, Worker & Restock Scheduler
- `frontend/` — React + Vite Dashboard theo dõi thời gian thực (SSE), bắn giả lập 1.000 / 10.000 user & Bot spam

## 4. Hướng dẫn chạy local

### Bước 1: Đảm bảo Redis & MongoDB đang chạy
> Trên máy Windows hiện tại của bạn, **MongoDB (`27017`) đang chạy sẵn**. Bạn chỉ cần bật **Redis (`6379`)** bằng một trong các cách sau:
- **Docker**: `docker compose up -d redis`
- **Memurai (Redis native cho Windows)**: cài đặt và chạy dịch vụ Memurai trên cổng `6379`.
- **WSL2 (Ubuntu)**: `sudo service redis-server start`

### Bước 2: Chạy Backend (Node.js)
```bash
cd backend
npm install
npm run dev
```
Backend lắng nghe tại `http://localhost:4000`.

### Bước 3: Chạy Frontend (React + Vite)
```bash
cd frontend
npm install
npm run dev
```
Mở trình duyệt tại `http://localhost:5173`.
