import crypto from 'node:crypto';
import { config } from '../config.js';
import { Product, Order, AuditLog } from '../db/mongo.js';
import { redis, ensureStreamGroup, deleteByPattern } from '../db/redis.js';
import { broadcastEvent } from './eventBus.js';

export async function addLog(tier, action, message, { userId = null, orderId = null, meta = {} } = {}) {
  const entry = {
    productId: config.productId,
    tier,
    action,
    message,
    userId,
    orderId,
    meta,
    createdAt: new Date(),
  };
  broadcastEvent('log', entry);
  AuditLog.create(entry).catch(() => {});
  return entry;
}

/**
 * Khởi tạo hoặc Reset lại sự kiện Flash Sale trên cả MongoDB và Redis.
 */
export async function resetFlashSale({ initialStock = config.initialStock, paymentTimeoutMs } = {}) {
  const stockNum = Math.max(1, Number(initialStock) || config.initialStock);
  if (paymentTimeoutMs !== undefined) {
    config.paymentTimeoutMs = Math.max(5000, Number(paymentTimeoutMs) || 15000);
  }

  const stockKey = config.keys.stock(config.productId);
  const usersKey = config.keys.users(config.productId);
  const restockedKey = config.keys.restocked(config.productId);
  const metricsKey = config.keys.metrics(config.productId);
  const epochKey = config.keys.epoch(config.productId);
  const streamKey = config.keys.stream(config.productId);
  const dlqKey = config.keys.dlq(config.productId);

  // 1. Tăng epoch và xóa stream TRƯỚC để worker lập tức bỏ qua mọi message cũ
  await redis.multi().incr(epochKey).del(streamKey, dlqKey).exec();

  // 2. Xóa dữ liệu MongoDB của phiên cũ
  await Order.deleteMany({ productId: config.productId });
  await AuditLog.deleteMany({ productId: config.productId });

  await Product.findOneAndUpdate(
    { productId: config.productId },
    {
      $set: {
        name: config.productName,
        price: config.productPrice,
        initialStock: stockNum,
        stock: stockNum,
      },
    },
    { upsert: true, new: true }
  );

  // 3. Khởi tạo lại stock & metrics trên Redis
  const pipeline = redis.pipeline();
  pipeline.del(stockKey, usersKey, restockedKey, metricsKey);
  pipeline.set(stockKey, stockNum);
  pipeline.hset(metricsKey, {
    totalRequests: 0,
    rateLimited: 0,
    alreadyBought: 0,
    outOfStock: 0,
    redisAccepted: 0,
    queued: 0,
    dbCreated: 0,
    dbGuardRejected: 0,
    dlqCount: 0,
    paid: 0,
    restocked: 0,
  });
  await pipeline.exec();

  // Xóa các key rate limit cũ bằng SCAN (không block Redis như lệnh KEYS)
  await deleteByPattern('ratelimit:buy:*');

  await ensureStreamGroup(streamKey, config.keys.group);

  await addLog(
    'SYSTEM',
    'RESET',
    `Đã khởi tạo Flash Sale: ${stockNum} sản phẩm giá ${config.productPrice.toLocaleString('vi-VN')}đ (timeout thanh toán: ${config.paymentTimeoutMs / 1000}s)`
  );

  return getSystemState();
}

/**
 * Đảm bảo sản phẩm tồn tại trên cả MongoDB và Redis khi server mới khởi động.
 */
export async function ensureInitialized() {
  const existing = await Product.findOne({ productId: config.productId });
  const redisStock = await redis.get(config.keys.stock(config.productId));
  if (!existing || redisStock === null) {
    await resetFlashSale({ initialStock: config.initialStock });
  } else {
    await ensureStreamGroup(config.keys.stream(config.productId), config.keys.group);
  }
}

/**
 * Luồng "Mua ngay" Tầng 1 (Redis Lua) -> Tầng 2 (Redis Streams Message Queue).
 * Không chạm trực tiếp vào MongoDB để bảo vệ database khi 10.000 request ập vào cùng lúc.
 */
export async function attemptBuy(userId, { silentLog = false } = {}) {
  const productId = config.productId;
  const stockKey = config.keys.stock(productId);
  const usersKey = config.keys.users(productId);
  const metricsKey = config.keys.metrics(productId);
  const streamKey = config.keys.stream(productId);
  const epochKey = config.keys.epoch(productId);

  const orderId = `FS-${Date.now()}-${crypto.randomUUID().slice(0, 6).toUpperCase()}`;
  const enqueuedAt = Date.now();

  const startedAt = process.hrtime.bigint();
  const luaResult = Number(
    await redis.deductStock(
      stockKey,
      usersKey,
      metricsKey,
      streamKey,
      epochKey,
      userId,
      1,
      orderId,
      productId,
      String(config.productPrice),
      String(enqueuedAt)
    )
  );
  const latencyMs = Number(process.hrtime.bigint() - startedAt) / 1e6;

  if (luaResult === -2) {
    return { ok: false, status: 500, code: 'NOT_INITIALIZED', message: 'Kho Redis chưa được khởi tạo.' };
  }

  if (luaResult === -1) {
    if (!silentLog) {
      await addLog('REDIS_LUA', 'ALREADY_BOUGHT', `${userId} bị chặn bởi User Limit (đã có 1 suất)`, { userId });
    }
    return {
      ok: false,
      status: 409,
      code: 'ALREADY_BOUGHT',
      message: 'Mỗi tài khoản chỉ được mua tối đa 1 suất Flash Sale!',
      latencyMs,
    };
  }

  if (luaResult === 0) {
    if (!silentLog) {
      await addLog('REDIS_LUA', 'OUT_OF_STOCK', `${userId} bấm chậm chân - Đã hết hàng trên Redis RAM`, { userId });
    }
    return {
      ok: false,
      status: 409,
      code: 'OUT_OF_STOCK',
      message: 'Rất tiếc, sản phẩm đã hết hàng!',
      latencyMs,
    };
  }

  if (!silentLog) {
    await addLog(
      'REDIS_LUA',
      'RESERVED',
      `${userId} trúng suất trong ${latencyMs.toFixed(2)}ms! Lua đã trừ kho & đẩy ${orderId} vào Message Queue nguyên tử`,
      { userId, orderId, meta: { latencyMs } }
    );
  }

  return {
    ok: true,
    status: 202,
    code: 'QUEUED',
    orderId,
    userId,
    latencyMs,
    message: 'Chúc mừng bạn đã giữ suất thành công! Đơn hàng đang được đưa vào hàng đợi tạo đơn.',
  };
}

/**
 * Khách hàng xác nhận thanh toán đơn hàng.
 * Cập nhật có điều kiện status === 'PENDING_PAYMENT' và chưa hết hạn để tránh đua lệnh với job hoàn kho.
 */
export async function payOrder(orderId) {
  const now = new Date();
  const order = await Order.findOneAndUpdate(
    {
      orderId,
      status: 'PENDING_PAYMENT',
      expiresAt: { $gt: now },
    },
    {
      $set: {
        status: 'PAID',
        paidAt: now,
      },
    },
    { new: true }
  );

  if (!order) {
    const existing = await Order.findOne({ orderId });
    if (!existing) {
      return { ok: false, status: 404, message: 'Không tìm thấy đơn hàng (có thể đang trong hàng đợi).' };
    }
    if (existing.status === 'PAID') {
      return { ok: false, status: 409, message: 'Đơn hàng này đã được thanh toán trước đó.' };
    }
    return { ok: false, status: 409, message: 'Đơn hàng đã quá hạn thanh toán và đã bị hoàn kho!' };
  }

  await redis.hincrby(config.keys.metrics(config.productId), 'paid', 1);
  await addLog(
    'PAYMENT',
    'PAID',
    `${order.userId} đã thanh toán thành công đơn ${order.orderId}`,
    { userId: order.userId, orderId: order.orderId }
  );

  return { ok: true, order };
}

/**
 * Lấy toàn bộ trạng thái real-time của hệ thống để hiển thị trên Dashboard.
 */
export async function getSystemState() {
  const productId = config.productId;
  const stockKey = config.keys.stock(productId);
  const usersKey = config.keys.users(productId);
  const metricsKey = config.keys.metrics(productId);
  const streamKey = config.keys.stream(productId);

  const [product, orders, logs, redisStockRaw, boughtUsersCount, rawMetrics, streamLength, pendingInfo] =
    await Promise.all([
      Product.findOne({ productId }).lean(),
      Order.find({ productId }).sort({ createdAt: -1 }).limit(100).lean(),
      AuditLog.find({ productId }).sort({ createdAt: -1 }).limit(40).lean(),
      redis.get(stockKey),
      redis.scard(usersKey),
      redis.hgetall(metricsKey),
      redis.xlen(streamKey).catch(() => 0),
      redis.xpending(streamKey, config.keys.group).catch(() => [0]),
    ]);

  const metrics = {
    totalRequests: Number(rawMetrics.totalRequests || 0),
    rateLimited: Number(rawMetrics.rateLimited || 0),
    alreadyBought: Number(rawMetrics.alreadyBought || 0),
    outOfStock: Number(rawMetrics.outOfStock || 0),
    redisAccepted: Number(rawMetrics.redisAccepted || 0),
    queued: Number(rawMetrics.queued || 0),
    dbCreated: Number(rawMetrics.dbCreated || 0),
    dbGuardRejected: Number(rawMetrics.dbGuardRejected || 0),
    dlqCount: Number(rawMetrics.dlqCount || 0),
    paid: Number(rawMetrics.paid || 0),
    restocked: Number(rawMetrics.restocked || 0),
  };

  let pendingCount = 0;
  let paidCount = 0;
  let cancelledCount = 0;
  for (const o of orders) {
    if (o.status === 'PENDING_PAYMENT') pendingCount++;
    else if (o.status === 'PAID') paidCount++;
    else if (o.status === 'CANCELLED_TIMEOUT') cancelledCount++;
  }

  return {
    serverTime: Date.now(),
    config: {
      productId: config.productId,
      productName: config.productName,
      productPrice: config.productPrice,
      initialStock: product?.initialStock ?? config.initialStock,
      paymentTimeoutMs: config.paymentTimeoutMs,
      rateLimitWindowMs: config.rateLimitWindowMs,
      rateLimitMaxRequests: config.rateLimitMaxRequests,
    },
    stock: {
      redis: redisStockRaw === null ? 0 : Number(redisStockRaw),
      mongo: product?.stock ?? 0,
      boughtUsersSetSize: Number(boughtUsersCount || 0),
    },
    queue: {
      streamLength: Number(streamLength || 0),
      pendingInGroup: Number(Array.isArray(pendingInfo) ? pendingInfo[0] || 0 : 0),
    },
    orderSummary: {
      total: orders.length,
      pending: pendingCount,
      paid: paidCount,
      cancelled: cancelledCount,
    },
    metrics,
    orders,
    logs: logs.reverse(),
  };
}
