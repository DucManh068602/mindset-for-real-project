import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Redis from 'ioredis';
import { config } from '../config.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const luaDir = path.join(__dirname, '..', 'lua');

function loadLua(fileName) {
  return fs.readFileSync(path.join(luaDir, fileName), 'utf8');
}

export const redis = new Redis(config.redisUrl, {
  maxRetriesPerRequest: 3,
  enableReadyCheck: true,
  retryStrategy: (times) => Math.min(times * 500, 3000),
});

redis.on('connect', () => {
  console.log(`[Redis] Connected: ${config.redisUrl}`);
});

redis.on('error', (err) => {
  console.error(`[Redis] Error: ${err.message}`);
});

// Nạp 3 Lua Script thật vào Redis (tự động cache bằng SHA / EVALSHA)
redis.defineCommand('deductStock', {
  numberOfKeys: 5,
  lua: loadLua('deduct_stock.lua'),
});

/**
 * Xóa key theo pattern bằng SCAN (không block Redis như lệnh KEYS)
 */
export async function deleteByPattern(pattern, count = 200) {
  let cursor = '0';
  let deleted = 0;
  do {
    const [nextCursor, keys] = await redis.scan(cursor, 'MATCH', pattern, 'COUNT', count);
    cursor = nextCursor;
    if (keys.length > 0) {
      deleted += await redis.del(...keys);
    }
  } while (cursor !== '0');
  return deleted;
}

redis.defineCommand('restockAtomic', {
  numberOfKeys: 3,
  lua: loadLua('restock.lua'),
});

redis.defineCommand('rateLimitSliding', {
  numberOfKeys: 1,
  lua: loadLua('rate_limit.lua'),
});

/**
 * Đảm bảo Consumer Group của Redis Streams đã được tạo
 */
export async function ensureStreamGroup(streamKey, groupName) {
  try {
    await redis.xgroup('CREATE', streamKey, groupName, '0', 'MKSTREAM');
  } catch (err) {
    if (!err.message?.includes('BUSYGROUP')) {
      throw err;
    }
  }
}

export async function waitForRedis() {
  if (redis.status === 'ready') return;
  await new Promise((resolve, reject) => {
    const onReady = () => {
      cleanup();
      resolve();
    };
    const onErr = (err) => {
      // Allow brief retry window before failing startup
      console.warn(`[Redis] Waiting for connection... (${err.message})`);
    };
    const timer = setTimeout(() => {
      cleanup();
      reject(new Error(`Không thể kết nối Redis tại ${config.redisUrl}. Hãy chạy Redis trước (vd: docker compose up -d redis).`));
    }, 5000);
    const cleanup = () => {
      clearTimeout(timer);
      redis.off('ready', onReady);
      redis.off('error', onErr);
    };
    redis.on('ready', onReady);
    redis.on('error', onErr);
  });
}
