import mongoose from 'mongoose';

let memoryServer = null;

export async function connectDatabase() {
  const mongoUri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/time_correct_utc';
  const allowMemoryFallback = process.env.USE_MEMORY_MONGO_FALLBACK === 'true';

  try {
    await mongoose.connect(mongoUri, {
      serverSelectionTimeoutMS: 2500,
    });
    console.log(`[DB] Connected to MongoDB: ${mongoUri}`);
    return { mode: 'external', uri: mongoUri };
  } catch (err) {
    if (!allowMemoryFallback) {
      throw new Error(
        `Khong the ket noi MongoDB tai ${mongoUri}. Hay bat MongoDB hoac dat MONGODB_URI / USE_MEMORY_MONGO_FALLBACK=true. Chi tiet: ${err.message}`
      );
    }

    console.warn(`[DB] Khong ket noi duoc MongoDB tai ${mongoUri}. Dang khoi dong mongodb-memory-server cho dev/demo...`);
    const { MongoMemoryServer } = await import('mongodb-memory-server');
    memoryServer = await MongoMemoryServer.create({
      instance: { dbName: 'time_correct_utc' },
    });
    const memUri = memoryServer.getUri();
    await mongoose.connect(memUri);
    console.log(`[DB] Connected to In-Memory MongoDB (dev/demo): ${memUri}`);
    return { mode: 'memory', uri: memUri };
  }
}

export async function disconnectDatabase() {
  await mongoose.disconnect();
  if (memoryServer) {
    await memoryServer.stop();
    memoryServer = null;
  }
}
