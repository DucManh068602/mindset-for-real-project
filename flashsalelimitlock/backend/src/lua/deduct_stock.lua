-- Atomic Flash Sale Stock Deduction + Per-User Limit + Stream Enqueue (XADD)
-- Toàn bộ bước kiểm tra -> trừ kho -> khóa user -> đẩy vào Message Queue
-- chạy trong MỘT giao dịch nguyên tử duy nhất trên Redis RAM.
-- Loại bỏ cả race condition lẫn rò rỉ kho nếu server crash giữa chừng.
--
-- KEYS[1]: stock key      (vd: flashsale:{productId}:stock)
-- KEYS[2]: users set key  (vd: flashsale:{productId}:users)
-- KEYS[3]: metrics hash   (vd: flashsale:{productId}:metrics)
-- KEYS[4]: stream key     (vd: flashsale:{productId}:orders_stream)
-- KEYS[5]: epoch key      (vd: flashsale:{productId}:epoch)
--
-- ARGV[1]: userId
-- ARGV[2]: quantity       (mặc định: 1)
-- ARGV[3]: orderId
-- ARGV[4]: productId
-- ARGV[5]: amount
-- ARGV[6]: enqueuedAtMs
--
-- Return values:
--   1  : Thành công (đã trừ kho, khóa userId, cộng metrics và XADD vào Stream)
--   0  : Hết hàng
--  -1  : User đã mua rồi (chống gom hàng / User Limit = 1)
--  -2  : Kho chưa được khởi tạo trên Redis

redis.call('HINCRBY', KEYS[3], 'totalRequests', 1)

local stockRaw = redis.call('GET', KEYS[1])
if not stockRaw then
  return -2
end

local userId = ARGV[1]
local qty = tonumber(ARGV[2]) or 1

-- 1. Chống gom hàng: mỗi user chỉ được chốt đúng 1 suất
if redis.call('SISMEMBER', KEYS[2], userId) == 1 then
  redis.call('HINCRBY', KEYS[3], 'alreadyBought', 1)
  return -1
end

-- 2. Kiểm tra tồn kho khả dụng
local stock = tonumber(stockRaw)
if stock < qty then
  redis.call('HINCRBY', KEYS[3], 'outOfStock', 1)
  return 0
end

-- 3. Trừ kho, khóa userId, cập nhật metrics và đẩy vào Redis Streams nguyên tử
redis.call('DECRBY', KEYS[1], qty)
redis.call('SADD', KEYS[2], userId)
redis.call('HINCRBY', KEYS[3], 'redisAccepted', 1)
redis.call('HINCRBY', KEYS[3], 'queued', 1)

local epoch = redis.call('GET', KEYS[5]) or '0'

redis.call(
  'XADD',
  KEYS[4],
  '*',
  'orderId', ARGV[3],
  'productId', ARGV[4],
  'userId', userId,
  'quantity', tostring(qty),
  'amount', ARGV[5],
  'enqueuedAt', ARGV[6],
  'epoch', epoch
)

return 1
