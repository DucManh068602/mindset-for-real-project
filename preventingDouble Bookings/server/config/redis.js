const { createClient } = require('redis');

let redisClient = null;

const connectRedis = async () => {
  if (redisClient?.isOpen) return redisClient;

  redisClient = createClient({
    url: process.env.REDIS_URL || 'redis://localhost:6379',
    socket: {
      reconnectStrategy: (retries) => Math.min(retries * 500, 5000),
    },
  });

  redisClient.on('error', (err) => {
    console.error('Redis Client Error:', err.message);
  });

  redisClient.on('connect', () => {
    console.log('Redis Client Connected');
  });

  await redisClient.connect();

  // Bật keyspace notifications cho cleanup listener (expired lock -> reset ghế).
  // Docker compose cũng đã set cờ này; CONFIG SET giúp Redis cài local chạy luôn.
  try {
    await redisClient.configSet('notify-keyspace-events', 'Ex');
  } catch (err) {
    console.warn('Could not CONFIG SET notify-keyspace-events (cần quyền/config thủ công):', err.message);
  }

  return redisClient;
};

const getRedisClient = () => {
  if (!redisClient) {
    throw new Error('Redis client not initialized. Call connectRedis() first.');
  }
  return redisClient;
};

module.exports = { connectRedis, getRedisClient };
