import mongoose from 'mongoose';
import { config } from '../config.js';

const productSchema = new mongoose.Schema(
  {
    productId: { type: String, required: true, unique: true, index: true },
    name: { type: String, required: true },
    price: { type: Number, required: true },
    initialStock: { type: Number, required: true },
    stock: { type: Number, required: true, min: 0 },
  },
  { timestamps: true }
);

const orderSchema = new mongoose.Schema(
  {
    orderId: { type: String, required: true, unique: true, index: true },
    productId: { type: String, required: true, index: true },
    userId: { type: String, required: true, index: true },
    quantity: { type: Number, required: true, default: 1 },
    amount: { type: Number, required: true },
    status: {
      type: String,
      enum: ['PENDING_PAYMENT', 'PAID', 'CANCELLED_TIMEOUT', 'FAILED_DB_GUARD'],
      default: 'PENDING_PAYMENT',
      index: true,
    },
    expiresAt: { type: Date, required: true, index: true },
    paidAt: { type: Date, default: null },
    cancelledAt: { type: Date, default: null },
    redisRestocked: { type: Boolean, default: false, index: true },
  },
  { timestamps: true }
);

const auditLogSchema = new mongoose.Schema(
  {
    productId: { type: String, required: true, index: true },
    tier: {
      type: String,
      enum: ['GATEWAY', 'REDIS_LUA', 'QUEUE', 'DB_WORKER', 'RESTOCK', 'PAYMENT', 'SYSTEM'],
      required: true,
    },
    action: { type: String, required: true },
    message: { type: String, required: true },
    userId: { type: String, default: null },
    orderId: { type: String, default: null },
    meta: { type: mongoose.Schema.Types.Mixed, default: {} },
  },
  { timestamps: true }
);

export const Product = mongoose.model('Product', productSchema);
export const Order = mongoose.model('Order', orderSchema);
export const AuditLog = mongoose.model('AuditLog', auditLogSchema);

export async function connectMongo() {
  mongoose.set('strictQuery', true);
  await mongoose.connect(config.mongoUri);
  console.log(`[MongoDB] Connected: ${config.mongoUri}`);
}
