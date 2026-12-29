import crypto from 'node:crypto';
import { config } from '../config.js';
import { redis } from '../db/redis.js';
import { addLog } from '../services/flashSaleService.js';

/**
 * Middleware Rate Limit 2 lớp chống tool / bot quét sạch hàng:
 * - Lớp 1: theo IP (ngăn 1 máy xoay hàng nghìn userId giả)
 * - Lớp 2: theo userId (ngăn 1 tài khoản dùng tool spam liên tục)
 * Thực thi Sliding Window bằng Redis Lua Script (Sorted Set).
 */
export async function buyRateLimiter(req, res, next) {
  const clientIp =
    String(req.headers['x-forwarded-for'] || '')
      .split(',')[0]
      .trim() ||
    req.ip ||
    req.socket?.remoteAddress ||
    'unknown';
  const rawUserId = req.body?.userId || req.headers['x-user-id'] || clientIp;
  const userId = String(rawUserId).trim() || 'anonymous';
  const nowMs = Date.now();

  try {
    // Lớp 1: Rate Limit theo IP
    const ipKey = config.keys.rateLimit('buy:ip', clientIp);
    const [ipAllowed, ipCount] = await redis.rateLimitSliding(
      ipKey,
      nowMs,
      config.rateLimitWindowMs,
      config.rateLimitIpMaxRequests,
      `${nowMs}-ip-${crypto.randomUUID().slice(0, 8)}`
    );

    if (Number(ipAllowed) !== 1) {
      await redis
        .multi()
        .hincrby(config.keys.metrics(config.productId), 'totalRequests', 1)
        .hincrby(config.keys.metrics(config.productId), 'rateLimited', 1)
        .exec();
      await addLog(
        'GATEWAY',
        'RATE_LIMITED_IP',
        `Chặn IP ${clientIp}: ${ipCount}/${config.rateLimitIpMaxRequests} req/${config.rateLimitWindowMs}ms`,
        { userId, meta: { ip: clientIp, scope: 'ip' } }
      );
      return res.status(429).json({
        ok: false,
        code: 'RATE_LIMITED_IP',
        message: `IP bị giới hạn tốc độ (${config.rateLimitIpMaxRequests} req / ${config.rateLimitWindowMs / 1000}s).`,
        currentCount: Number(ipCount),
      });
    }

    // Lớp 2: Rate Limit theo tài khoản (userId)
    const userKey = config.keys.rateLimit('buy:user', userId);
    const [userAllowed, userCount, remaining] = await redis.rateLimitSliding(
      userKey,
      nowMs,
      config.rateLimitWindowMs,
      config.rateLimitMaxRequests,
      `${nowMs}-u-${crypto.randomUUID().slice(0, 8)}`
    );

    res.setHeader('X-RateLimit-Limit', String(config.rateLimitMaxRequests));
    res.setHeader('X-RateLimit-Remaining', String(Math.max(0, Number(remaining))));
    res.setHeader('X-RateLimit-Window-Ms', String(config.rateLimitWindowMs));

    if (Number(userAllowed) !== 1) {
      await redis
        .multi()
        .hincrby(config.keys.metrics(config.productId), 'totalRequests', 1)
        .hincrby(config.keys.metrics(config.productId), 'rateLimited', 1)
        .exec();
      await addLog(
        'GATEWAY',
        'RATE_LIMITED_USER',
        `Chặn spam từ ${userId}: ${userCount}/${config.rateLimitMaxRequests} req/${config.rateLimitWindowMs}ms`,
        { userId, meta: { ip: clientIp, scope: 'user' } }
      );
      return res.status(429).json({
        ok: false,
        code: 'RATE_LIMITED',
        message: `Quá nhiều yêu cầu! Giới hạn ${config.rateLimitMaxRequests} lượt / ${config.rateLimitWindowMs / 1000}s mỗi tài khoản.`,
        currentCount: Number(userCount),
      });
    }

    next();
  } catch (err) {
    console.error('[RateLimiter] Redis error:', err.message);
    return res.status(503).json({
      ok: false,
      code: 'REDIS_UNAVAILABLE',
      message: 'Hệ thống kiểm soát lưu lượng tạm thời không khả dụng.',
    });
  }
}
