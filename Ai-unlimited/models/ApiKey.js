const mongoose = require('mongoose');

const apiKeySchema = new mongoose.Schema({
  key: {
    type: String,
    required: true,
    unique: true
  },
  name: {
    type: String,
    default: ''
  },
  isActive: {
    type: Boolean,
    default: true
  },
  priority: {
    type: Number,
    default: 0
  },
  usage: {
    totalCalls: { type: Number, default: 0 },
    successCalls: { type: Number, default: 0 },
    errorCalls: { type: Number, default: 0 },
    lastUsed: Date
  },
  rateLimit: {
    isLimited: { type: Boolean, default: false },
    resetTime: Date
  },
  createdBy: String,
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now }
});

apiKeySchema.index({ isActive: 1, priority: -1 });
apiKeySchema.index({ 'rateLimit.isLimited': 1, 'rateLimit.resetTime': 1 });

module.exports = mongoose.model('ApiKey', apiKeySchema);