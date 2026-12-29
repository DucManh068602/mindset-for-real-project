import dotenv from 'dotenv';
dotenv.config();

export const config = {
  port: Number(process.env.PORT || 4000),
  mongoUri: process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/flashsalelimitlock',
  redisUrl: process.env.REDIS_URL || 'redis://127.0.0.1:6379',

  productId: process.env.PRODUCT_ID || 'iphone-flash-1k',
  productName: process.env.PRODUCT_NAME || 'Sản phẩm Flash Sale 1k',
  productPrice: Number(process.env.PRODUCT_PRICE || 1000),
  initialStock: Number(process.env.INITIAL_STOCK || 10),

  paymentTimeoutMs: Number(process.env.PAYMENT_TIMEOUT_MS || 15000),

  rateLimitWindowMs: Number(process.env.RATE_LIMIT_WINDOW_MS || 1000),
  rateLimitMaxRequests: Number(process.env.RATE_LIMIT_MAX_REQUESTS || 3),
  rateLimitIpMaxRequests: Number(process.env.RATE_LIMIT_IP_MAX_REQUESTS || 15),

  workerPollIntervalMs: Number(process.env.WORKER_POLL_INTERVAL_MS || 150),
  workerBatchSize: Number(process.env.WORKER_BATCH_SIZE || 10),
  workerClaimIdleMs: Number(process.env.WORKER_CLAIM_IDLE_MS || 5000),
  workerMaxDeliveries: Number(process.env.WORKER_MAX_DELIVERIES || 3),
  restockCheckIntervalMs: Number(process.env.RESTOCK_CHECK_INTERVAL_MS || 1000),

  keys: {
    stock: (productId) => `flashsale:${productId}:stock`,
    users: (productId) => `flashsale:${productId}:users`,
    restocked: (productId) => `flashsale:${productId}:restocked`,
    metrics: (productId) => `flashsale:${productId}:metrics`,
    epoch: (productId) => `flashsale:${productId}:epoch`,
    stream: (productId) => `flashsale:${productId}:orders_stream`,
    dlq: (productId) => `flashsale:${productId}:orders_dlq`,
    group: 'order-workers-group',
    rateLimit: (scope, id) => `ratelimit:${scope}:${id}`,
  },
};
