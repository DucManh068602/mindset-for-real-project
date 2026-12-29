import { config } from '../config.js';
import { Product, Order } from '../db/mongo.js';
import { redis } from '../db/redis.js';
import { addLog } from './flashSaleService.js';
import { broadcastEvent } from './eventBus.js';

let running = false;
let timer = null;

async function syncRestockToRedis(cancelled) {
  const newRedisStock = await redis.restockAtomic(
    config.keys.stock(cancelled.productId),
    config.keys.users(cancelled.productId),
    config.keys.restocked(cancelled.productId),
    cancelled.userId,
    cancelled.quantity,
    cancelled.orderId
  );

  await Order.updateOne({ orderId: cancelled.orderId }, { $set: { redisRestocked: true } });
  if (Number(newRedisStock) > 0) {
    await redis.hincrby(config.keys.metrics(cancelled.productId), 'restocked', 1);
  }

  return Number(newRedisStock);
}

/**
 * Xử lý hoàn kho tự động + cơ chế retry đồng bộ sang Redis (Outbox-style):
 * 1. Atomic chuyển trạng thái PENDING_PAYMENT -> CANCELLED_TIMEOUT trên MongoDB.
 * 2. Cộng lại stock trong MongoDB (có rollback trạng thái nếu lỗi DB).
 * 3. Gọi Lua script restock.lua idempotent trên Redis và đánh dấu redisRestocked = true.
 * 4. Quét lại mọi đơn CANCELLED_TIMEOUT còn redisRestocked = false để retry nếu Redis từng lỗi.
 */
async function processExpiredOrders() {
  const now = new Date();

  // A. Retry các đơn đã hủy trên DB nhưng chưa kịp hoàn kho sang Redis
  const pendingRedisSync = await Order.find({
    productId: config.productId,
    status: 'CANCELLED_TIMEOUT',
    redisRestocked: false,
  })
    .limit(20)
    .lean();

  for (const order of pendingRedisSync) {
    try {
      const newRedisStock = await syncRestockToRedis(order);
      await addLog(
        'RESTOCK',
        'REDIS_RESTOCK_RETRIED',
        `Đồng bộ bù hoàn kho Redis cho đơn ${order.orderId} thành công (Redis stock: ${newRedisStock})`,
        { userId: order.userId, orderId: order.orderId }
      );
      broadcastEvent('state_dirty', { reason: 'restocked_retry', orderId: order.orderId });
    } catch (err) {
      console.error(`[RestockScheduler] Retry sync failed for ${order.orderId}:`, err.message);
    }
  }

  // B. Hủy các đơn PENDING_PAYMENT đã quá hạn
  const expiredOrders = await Order.find({
    productId: config.productId,
    status: 'PENDING_PAYMENT',
    expiresAt: { $lte: now },
  })
    .limit(20)
    .lean();

  for (const candidate of expiredOrders) {
    const cancelled = await Order.findOneAndUpdate(
      {
        orderId: candidate.orderId,
        status: 'PENDING_PAYMENT',
      },
      {
        $set: {
          status: 'CANCELLED_TIMEOUT',
          cancelledAt: new Date(),
          redisRestocked: false,
        },
      },
      { new: true }
    );

    if (!cancelled) continue; // Khách vừa kịp thanh toán ngay lúc hết hạn

    let updatedProduct;
    try {
      updatedProduct = await Product.findOneAndUpdate(
        { productId: cancelled.productId },
        { $inc: { stock: cancelled.quantity } },
        { new: true }
      );
    } catch (err) {
      // Rollback trạng thái để vòng lặp sau xử lý lại
      await Order.updateOne(
        { orderId: cancelled.orderId, status: 'CANCELLED_TIMEOUT' },
        { $set: { status: 'PENDING_PAYMENT', cancelledAt: null } }
      ).catch(() => {});
      throw err;
    }

    try {
      const newRedisStock = await syncRestockToRedis(cancelled);
      await addLog(
        'RESTOCK',
        'ORDER_EXPIRED_RESTOCKED',
        `Đơn ${cancelled.orderId} (${cancelled.userId}) quá hạn thanh toán → Đã hoàn kho (Redis: ${newRedisStock}, DB: ${updatedProduct?.stock ?? '?'})`,
        {
          userId: cancelled.userId,
          orderId: cancelled.orderId,
          meta: { redisStock: newRedisStock, dbStock: updatedProduct?.stock },
        }
      );
    } catch (err) {
      // Giữ redisRestocked = false để lần poll sau tự retry
      console.error(`[RestockScheduler] Redis sync failed for ${cancelled.orderId}:`, err.message);
    }

    broadcastEvent('state_dirty', { reason: 'restocked', orderId: cancelled.orderId });
  }
}

export function startRestockScheduler() {
  if (running) return;
  running = true;

  const loop = async () => {
    if (!running) return;
    try {
      await processExpiredOrders();
    } catch (err) {
      console.error('[RestockScheduler] Error:', err.message);
    } finally {
      timer = setTimeout(loop, config.restockCheckIntervalMs);
    }
  };

  console.log(`[RestockScheduler] Checking expired orders every ${config.restockCheckIntervalMs}ms`);
  loop();
}

export function stopRestockScheduler() {
  running = false;
  if (timer) clearTimeout(timer);
}
