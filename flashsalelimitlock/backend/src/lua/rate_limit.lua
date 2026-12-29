-- Sliding Window Rate Limiter (Chống tool / bot spam request)
-- Sử dụng Redis Sorted Set (ZSET) để đếm chính xác số request trong cửa sổ trượt windowMs.
--
-- KEYS[1]: rate limit key (vd: ratelimit:buy:{userId})
-- ARGV[1]: nowMs          (timestamp hiện tại tính bằng ms)
-- ARGV[2]: windowMs       (cửa sổ thời gian, vd: 1000ms)
-- ARGV[3]: maxRequests    (số request tối đa trong cửa sổ, vd: 3)
-- ARGV[4]: requestId      (id duy nhất cho mỗi request)
--
-- Return: { allowed (1|0), currentCount, remaining }

local key = KEYS[1]
local nowMs = tonumber(ARGV[1])
local windowMs = tonumber(ARGV[2])
local maxRequests = tonumber(ARGV[3])
local requestId = ARGV[4]

local windowStart = nowMs - windowMs

-- Xóa các request cũ hơn cửa sổ trượt
redis.call('ZREMRANGEBYSCORE', key, '-inf', windowStart)

local current = redis.call('ZCARD', key)

if current >= maxRequests then
  return { 0, current, 0 }
end

redis.call('ZADD', key, nowMs, requestId)
redis.call('PEXPIRE', key, windowMs)

return { 1, current + 1, maxRequests - current - 1 }
