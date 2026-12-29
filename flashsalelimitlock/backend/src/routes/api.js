import crypto from 'node:crypto';
import express from 'express';
import { config } from '../config.js';
import { redis } from '../db/redis.js';
import { buyRateLimiter } from '../middleware/rateLimiter.js';
import {
  attemptBuy,
  payOrder,
  resetFlashSale,
  getSystemState,
  addLog,
} from '../services/flashSaleService.js';
import { eventBus, broadcastEvent } from '../services/eventBus.js';

export const apiRouter = express.Router();

apiRouter.get('/health', async (_req, res) => {
  res.json({
    ok: true,
    redis: redis.status,
    productId: config.productId,
  });
});

// Endpoint tĩnh hóa thông tin sự kiện (phù hợp đặt sau CDN để giảm tải đọc cho backend)
apiRouter.get('/event', (_req, res) => {
  res.setHeader('Cache-Control', 'public, max-age=60, s-maxage=300, stale-while-revalidate=60');
  res.json({
    productId: config.productId,
    name: config.productName,
    price: config.productPrice,
    initialStock: config.initialStock,
    rules: {
      maxPerUser: 1,
      rateLimitMaxRequests: config.rateLimitMaxRequests,
      rateLimitIpMaxRequests: config.rateLimitIpMaxRequests,
      rateLimitWindowMs: config.rateLimitWindowMs,
      paymentTimeoutMs: config.paymentTimeoutMs,
    },
  });
});

apiRouter.get('/state', async (_req, res) => {
  try {
    const state = await getSystemState();
    res.json(state);
  } catch (err) {
    res.status(500).json({ ok: false, message: err.message });
  }
});

// SSE endpoint cho real-time log & state update trên giao diện React
apiRouter.get('/events', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  res.write(`event: connected\ndata: ${JSON.stringify({ ts: Date.now() })}\n\n`);

  const onEvent = ({ type, payload, ts }) => {
    res.write(`event: ${type}\ndata: ${JSON.stringify({ ...payload, ts })}\n\n`);
  };

  eventBus.on('sse', onEvent);

  const heartbeat = setInterval(() => {
    res.write(': ping\n\n');
  }, 15000);

  req.on('close', () => {
    clearInterval(heartbeat);
    eventBus.off('sse', onEvent);
  });
});

// Mua ngay (đi qua Rate Limit Lua -> Deduct Stock Lua -> Redis Streams MQ)
apiRouter.post('/buy', buyRateLimiter, async (req, res) => {
  const rawUserId = req.body?.userId;
  const userId = String(rawUserId || '').trim();
  if (!userId) {
    return res.status(400).json({ ok: false, code: 'INVALID_USER', message: 'Vui lòng nhập userId.' });
  }

  try {
    const result = await attemptBuy(userId);
    broadcastEvent('state_dirty', { reason: 'buy', code: result.code });
    return res.status(result.status).json(result);
  } catch (err) {
    return res.status(500).json({ ok: false, message: err.message });
  }
});

// Thanh toán đơn hàng trước khi quá hạn hoàn kho
apiRouter.post('/orders/:orderId/pay', async (req, res) => {
  try {
    const result = await payOrder(req.params.orderId);
    broadcastEvent('state_dirty', { reason: 'pay', orderId: req.params.orderId });
    if (!result.ok) {
      return res.status(result.status).json(result);
    }
    return res.json(result);
  } catch (err) {
    return res.status(500).json({ ok: false, message: err.message });
  }
});

// Reset sự kiện Flash Sale
apiRouter.post('/reset', async (req, res) => {
  try {
    const { initialStock, paymentTimeoutMs } = req.body || {};
    const state = await resetFlashSale({ initialStock, paymentTimeoutMs });
    broadcastEvent('state_dirty', { reason: 'reset' });
    res.json({ ok: true, state });
  } catch (err) {
    res.status(500).json({ ok: false, message: err.message });
  }
});

/**
 * Mô phỏng N người dùng thật khác nhau cùng bấm "Mua ngay" đồng thời (lên tới 10.000 người).
 * Chạy trực tiếp qua Redis Lua Script thật để kiểm chứng độ chính xác tuyệt đối:
 * đúng 10 người trúng suất, 0 overselling.
 */
apiRouter.post('/simulate/burst', async (req, res) => {
  const count = Math.min(10000, Math.max(1, Number(req.body?.count || 1000)));
  const chunkSize = 250;
  const startedAt = process.hrtime.bigint();

  let accepted = 0;
  let outOfStock = 0;
  let alreadyBought = 0;
  const winners = [];

  try {
    const runTag = crypto.randomUUID().slice(0, 4).toUpperCase();
    for (let offset = 0; offset < count; offset += chunkSize) {
      const batchLen = Math.min(chunkSize, count - offset);
      const tasks = [];
      for (let i = 0; i < batchLen; i++) {
        const userId = `user-${runTag}-${offset + i + 1}`;
        tasks.push(attemptBuy(userId, { silentLog: true }));
      }
      const results = await Promise.all(tasks);
      for (const r of results) {
        if (r.code === 'QUEUED') {
          accepted++;
          winners.push({ userId: r.userId, orderId: r.orderId });
        } else if (r.code === 'OUT_OF_STOCK') {
          outOfStock++;
        } else if (r.code === 'ALREADY_BOUGHT') {
          alreadyBought++;
        }
      }
    }

    const durationMs = Number(process.hrtime.bigint() - startedAt) / 1e6;
    const rps = Math.round((count / durationMs) * 1000);

    await addLog(
      'REDIS_LUA',
      'BURST_COMPLETE',
      `Mô phỏng ${count.toLocaleString('vi-VN')} user đồng thời hoàn tất trong ${durationMs.toFixed(0)}ms (~${rps.toLocaleString('vi-VN')} req/s): Trúng suất=${accepted}, Hết hàng=${outOfStock}, Đã mua=${alreadyBought}`,
      { meta: { count, accepted, outOfStock, alreadyBought, durationMs, rps } }
    );

    broadcastEvent('state_dirty', { reason: 'simulate_burst' });

    res.json({
      ok: true,
      summary: {
        count,
        accepted,
        outOfStock,
        alreadyBought,
        durationMs: Number(durationMs.toFixed(1)),
        rps,
        winners,
      },
    });
  } catch (err) {
    res.status(500).json({ ok: false, message: err.message });
  }
});

/**
 * Mô phỏng 1 tài khoản dùng tool/bot bắn liên tiếp N request trong cùng 1 giây
 * để kiểm chứng Rate Limit (Sliding Window Lua Script).
 */
apiRouter.post('/simulate/bot', async (req, res) => {
  const userId = String(req.body?.userId || 'bot-scanner-01').trim();
  const count = Math.min(200, Math.max(2, Number(req.body?.count || 30)));
  const key = config.keys.rateLimit('buy:user', userId);
  const metricsKey = config.keys.metrics(config.productId);

  let allowed = 0;
  let blocked = 0;
  let accepted = 0;
  let alreadyBought = 0;
  let outOfStock = 0;

  try {
    const tasks = Array.from({ length: count }, async () => {
      const nowMs = Date.now();
      const requestId = `${nowMs}-${crypto.randomUUID().slice(0, 8)}`;
      const [isAllowed] = await redis.rateLimitSliding(
        key,
        nowMs,
        config.rateLimitWindowMs,
        config.rateLimitMaxRequests,
        requestId
      );

      if (Number(isAllowed) !== 1) {
        blocked++;
        await redis.multi().hincrby(metricsKey, 'totalRequests', 1).hincrby(metricsKey, 'rateLimited', 1).exec();
        return;
      }

      allowed++;
      const r = await attemptBuy(userId, { silentLog: true });
      if (r.code === 'QUEUED') accepted++;
      else if (r.code === 'ALREADY_BOUGHT') alreadyBought++;
      else if (r.code === 'OUT_OF_STOCK') outOfStock++;
    });

    await Promise.all(tasks);

    await addLog(
      'GATEWAY',
      'BOT_ATTACK_BLOCKED',
      `Chặn tool spam từ ${userId}: ${count} req/s → Chặn Rate Limit=${blocked}, Lọt qua=${allowed} (Trúng=${accepted}, Trùng user=${alreadyBought}, Hết hàng=${outOfStock})`,
      { userId, meta: { count, blocked, allowed, accepted, alreadyBought, outOfStock } }
    );

    broadcastEvent('state_dirty', { reason: 'simulate_bot' });

    res.json({
      ok: true,
      summary: { userId, count, allowed, blocked, accepted, alreadyBought, outOfStock },
    });
  } catch (err) {
    res.status(500).json({ ok: false, message: err.message });
  }
});
