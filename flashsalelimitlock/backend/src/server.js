import express from 'express';
import cors from 'cors';
import mongoose from 'mongoose';
import { config } from './config.js';
import { connectMongo } from './db/mongo.js';
import { redis, waitForRedis } from './db/redis.js';
import { ensureInitialized } from './services/flashSaleService.js';
import { startQueueWorker, stopQueueWorker } from './services/queueWorker.js';
import { startRestockScheduler, stopRestockScheduler } from './services/restockScheduler.js';
import { apiRouter } from './routes/api.js';

const app = express();
app.use(cors());
app.use(express.json());

app.use('/api', apiRouter);

async function bootstrap() {
  try {
    await connectMongo();
    await waitForRedis();
    await ensureInitialized();

    await startQueueWorker();
    startRestockScheduler();

    const server = app.listen(config.port, () => {
      console.log(`🚀 Flash Sale Backend running at http://localhost:${config.port}`);
      console.log(`   - Redis Lua + Streams: ${config.redisUrl}`);
      console.log(`   - MongoDB: ${config.mongoUri}`);
      console.log(`   - Initial Stock: ${config.initialStock} | Price: ${config.productPrice}đ`);
      console.log(`   - Rate Limit: ${config.rateLimitMaxRequests} req / ${config.rateLimitWindowMs}ms`);
      console.log(`   - Payment Timeout: ${config.paymentTimeoutMs / 1000}s`);
    });

    const shutdown = async (signal) => {
      console.log(`\n[Server] Nhận tín hiệu ${signal}, đang dừng an toàn...`);
      stopQueueWorker();
      stopRestockScheduler();
      server.close(async () => {
        await Promise.allSettled([redis.quit(), mongoose.disconnect()]);
        console.log('[Server] Đã đóng kết nối Redis & MongoDB.');
        process.exit(0);
      });
    };

    process.on('SIGINT', () => shutdown('SIGINT'));
    process.on('SIGTERM', () => shutdown('SIGTERM'));
  } catch (err) {
    console.error('❌ Failed to start backend:', err.message);
    process.exit(1);
  }
}

bootstrap();
