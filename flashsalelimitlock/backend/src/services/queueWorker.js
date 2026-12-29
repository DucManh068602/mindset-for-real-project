import { config } from '../config.js';
import { Product, Order } from '../db/mongo.js';
import { redis, ensureStreamGroup } from '../db/redis.js';
import { addLog } from './flashSaleService.js';
import { broadcastEvent } from './eventBus.js';

let running = false;
let timer = null;
const CONSUMER_NAME = 'worker-1';

function fieldsToObject(fields) {
  const obj = {};
  for (let i = 0; i < fields.length; i += 2) {
    obj[fields[i]] = fields[i + 1];
  }
  return obj;
}

async function moveToDeadLetter(streamKey, groupName, messageId, data, reason) {
  const dlqKey = config.keys.dlq(data.productId || config.productId);
  await redis.xadd(
    dlqKey,
    '*',
    'originalMessageId',
    messageId,
    'orderId',
    data.orderId || '',
    'userId',
    data.userId || '',
    'reason',
    reason,
    'failedAt',
    String(Date.now())
  );
  await redis.hincrby(config.keys.metrics(data.productId || config.productId), 'dlqCount', 1);
  await redis.xack(streamKey, groupName, messageId);
  await addLog('QUEUE', 'MOVED_TO_DLQ', `Message ${data.orderId} vượt quá số lần retry → Đẩy sang DLQ (${reason})`, {
    userId: data.userId,
    orderId: data.orderId,
  });
}

async function processMessage(streamKey, groupName, messageId, rawFields) {
  const data = fieldsToObject(rawFields);
  const { orderId, productId, userId, epoch } = data;
  const quantity = Number(data.quantity || 1);
  const amount = Number(data.amount || config.productPrice);
  const metricsKey = config.keys.metrics(productId);
  let dbStockDecremented = false;

  try {
    // 0. Chặn message cũ từ trước khi bấm Reset (epoch mismatch)
    const currentEpoch = (await redis.get(config.keys.epoch(productId))) || '0';
    if (epoch !== undefined && String(epoch) !== String(currentEpoch)) {
      await redis.xack(streamKey, groupName, messageId);
      return;
    }

    // 1. Idempotency: nếu message được retry, bỏ qua nếu orderId đã tồn tại
    const existingOrder = await Order.findOne({ orderId }).lean();
    if (existingOrder) {
      await redis.xack(streamKey, groupName, messageId);
      return;
    }

    // 2. CHỐT CHẶN CUỐI Ở DATABASE (tương đương SQL: WHERE stock >= quantity)
    const updatedProduct = await Product.findOneAndUpdate(
      { productId, stock: { $gte: quantity } },
      { $inc: { stock: -quantity } },
      { new: true }
    );

    if (!updatedProduct) {
      await redis.hincrby(metricsKey, 'dbGuardRejected', 1);
      await redis.restockAtomic(
        config.keys.stock(productId),
        config.keys.users(productId),
        config.keys.restocked(productId),
        userId,
        quantity,
        `GUARD-${orderId}`
      );
      await addLog(
        'DB_WORKER',
        'DB_GUARD_REJECTED',
        `Chốt chặn DB từ chối đơn ${orderId} vì stock = 0`,
        { userId, orderId }
      );
      await redis.xack(streamKey, groupName, messageId);
      return;
    }

    dbStockDecremented = true;

    // 3. Tính expiresAt tại thời điểm Worker tạo đơn (khách không bị mất thời gian chờ Queue)
    const expiresAt = new Date(Date.now() + config.paymentTimeoutMs);

    await Order.create({
      orderId,
      productId,
      userId,
      quantity,
      amount,
      status: 'PENDING_PAYMENT',
      expiresAt,
      redisRestocked: false,
    });

    await redis.hincrby(metricsKey, 'dbCreated', 1);
    await redis.xack(streamKey, groupName, messageId);

    await addLog(
      'DB_WORKER',
      'ORDER_CREATED',
      `Worker ghi DB thành công: tạo đơn ${orderId} cho ${userId} (DB stock còn: ${updatedProduct.stock})`,
      { userId, orderId, meta: { dbStock: updatedProduct.stock } }
    );

    broadcastEvent('state_dirty', { reason: 'order_created', orderId });
  } catch (err) {
    // Bù trừ nếu đã trừ kho DB nhưng tạo Order thất bại (tránh mất hàng vĩnh viễn)
    if (dbStockDecremented && err?.code !== 11000) {
      await Product.updateOne({ productId }, { $inc: { stock: quantity } }).catch(() => {});
    }

    // Duplicate key (orderId đã được tạo ở lượt trước) -> ACK an toàn
    if (err?.code === 11000) {
      await redis.xack(streamKey, groupName, messageId);
      return;
    }

    console.error(`[QueueWorker] Error processing ${orderId}:`, err.message);
    // Kiểm tra số lần giao lại để đẩy sang DLQ nếu quá ngưỡng retry
    const pendingInfo = await redis
      .xpending(streamKey, groupName, messageId, messageId, 1)
      .catch(() => []);
    const deliveries = Number(pendingInfo?.[0]?.[3] || 1);
    if (deliveries >= config.workerMaxDeliveries) {
      await moveToDeadLetter(streamKey, groupName, messageId, data, err.message);
    }
  }
}

/**
 * Thu hồi và xử lý lại các message bị treo trong Pending Entries List (PEL) bằng XAUTOCLAIM.
 */
async function reclaimPendingMessages(streamKey, groupName) {
  const res = await redis
    .xautoclaim(streamKey, groupName, CONSUMER_NAME, config.workerClaimIdleMs, '0-0', 'COUNT', config.workerBatchSize)
    .catch(() => null);

  const claimedMessages = Array.isArray(res) ? res[1] : null;
  if (!claimedMessages || claimedMessages.length === 0) return;

  for (const [messageId, rawFields] of claimedMessages) {
    if (!rawFields) {
      await redis.xack(streamKey, groupName, messageId);
      continue;
    }
    await processMessage(streamKey, groupName, messageId, rawFields);
  }
}

async function pollOnce() {
  const streamKey = config.keys.stream(config.productId);
  const groupName = config.keys.group;

  // 1. Ưu tiên thu hồi message lỗi/treo quá workerClaimIdleMs
  await reclaimPendingMessages(streamKey, groupName);

  // 2. Đọc message mới
  const result = await redis.xreadgroup(
    'GROUP',
    groupName,
    CONSUMER_NAME,
    'COUNT',
    config.workerBatchSize,
    'STREAMS',
    streamKey,
    '>'
  );

  if (!result || result.length === 0) return;

  for (const [, messages] of result) {
    for (const [messageId, rawFields] of messages) {
      await processMessage(streamKey, groupName, messageId, rawFields);
    }
  }
}

export async function startQueueWorker() {
  if (running) return;
  running = true;
  const streamKey = config.keys.stream(config.productId);
  await ensureStreamGroup(streamKey, config.keys.group);

  const loop = async () => {
    if (!running) return;
    try {
      await pollOnce();
    } catch (err) {
      if (!err.message?.includes('NOGROUP')) {
        console.error('[QueueWorker] Poll error:', err.message);
      } else {
        await ensureStreamGroup(streamKey, config.keys.group).catch(() => {});
      }
    } finally {
      timer = setTimeout(loop, config.workerPollIntervalMs);
    }
  };

  console.log(`[QueueWorker] Started listening on stream: ${streamKey}`);
  loop();
}

export function stopQueueWorker() {
  running = false;
  if (timer) clearTimeout(timer);
}
