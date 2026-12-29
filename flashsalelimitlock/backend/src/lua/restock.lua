-- Atomic Idempotent Restock (Hoàn kho khi đơn quá hạn thanh toán)
--
-- KEYS[1]: stock key          (vd: flashsale:{productId}:stock)
-- KEYS[2]: users set key      (vd: flashsale:{productId}:users)
-- KEYS[3]: restocked set key  (vd: flashsale:{productId}:restocked)
-- ARGV[1]: userId
-- ARGV[2]: quantity           (mặc định: 1)
-- ARGV[3]: orderId            (dùng để đảm bảo idempotent - không hoàn kho 2 lần)
--
-- Return values:
--   newStock (>= 1) : Hoàn kho thành công
--   0               : Đơn này đã được hoàn kho trước đó (bỏ qua)

local orderId = ARGV[3]
local userId = ARGV[1]
local qty = tonumber(ARGV[2]) or 1

if redis.call('SISMEMBER', KEYS[3], orderId) == 1 then
  return 0
end

redis.call('SADD', KEYS[3], orderId)
local newStock = redis.call('INCRBY', KEYS[1], qty)
redis.call('SREM', KEYS[2], userId)

return newStock
