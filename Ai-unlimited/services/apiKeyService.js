const ApiKey = require('../models/ApiKey');

class ApiKeyService {
  constructor() {
    this.keyCache = null;
    this.cacheExpiry = 0;
    this.CACHE_TTL = 60000; // 1 minute
  }

  async getActiveKeys() {
    const now = Date.now();
    if (this.keyCache && now < this.cacheExpiry) {
      return this.keyCache;
    }

    const keys = await ApiKey.find({ isActive: true })
      .sort({ priority: -1, 'usage.totalCalls': 1 })
      .select('key name priority usage rateLimit')
      .lean();

    this.keyCache = keys;
    this.cacheExpiry = now + this.CACHE_TTL;
    return keys;
  }

  async addKey(key, name = '', priority = 0, createdBy = 'system') {
    const existing = await ApiKey.findOne({ key });
    if (existing) {
      throw new Error('Key already exists');
    }
    return ApiKey.create({ key, name, priority, createdBy });
  }

  async updateKey(keyId, updates) {
    const allowed = ['name', 'isActive', 'priority'];
    const filtered = Object.keys(updates)
      .filter(k => allowed.includes(k))
      .reduce((obj, k) => { obj[k] = updates[k]; return obj; }, {});
    
    filtered.updatedAt = new Date();
    const result = await ApiKey.findByIdAndUpdate(keyId, filtered, { new: true });
    this.invalidateCache();
    return result;
  }

  async deleteKey(keyId) {
    const result = await ApiKey.findByIdAndDelete(keyId);
    this.invalidateCache();
    return result;
  }

  async incrementUsage(key, success = true) {
    const update = {
      $inc: { 
        'usage.totalCalls': 1,
        [success ? 'usage.successCalls' : 'usage.errorCalls']: 1
      },
      $set: { 'usage.lastUsed': new Date() }
    };
    await ApiKey.updateOne({ key }, update);
    this.invalidateCache();
  }

  async setRateLimit(key, isLimited, resetTime = null) {
    const update = {
      $set: {
        'rateLimit.isLimited': isLimited,
        'rateLimit.resetTime': resetTime
      }
    };
    await ApiKey.updateOne({ key }, update);
    this.invalidateCache();
  }

  async getKeyStats() {
    return ApiKey.find({}).select('key name isActive priority usage rateLimit').lean();
  }

  invalidateCache() {
    this.keyCache = null;
    this.cacheExpiry = 0;
  }
}

module.exports = new ApiKeyService();