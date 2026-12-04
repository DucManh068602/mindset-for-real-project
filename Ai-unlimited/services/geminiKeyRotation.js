const NodeCache = require('node-cache');
const axios = require('axios');
const { v4: uuidv4 } = require('uuid');
const apiKeyService = require('./apiKeyService');

const keyCache = new NodeCache({ stdTTL: 3600, checkperiod: 600 });
const usageStats = new NodeCache({ stdTTL: 86400, checkperiod: 3600 });

let currentKeyIndex = 0;
let keyHealthStatus = {};
let dbKeys = [];

async function loadKeysFromDB() {
  try {
    dbKeys = await apiKeyService.getActiveKeys();

    // Fallback: náº¿u DB chÆ°a cÃ³ key, Ä‘á»c tá»« .env GEMINI_API_KEYS vÃ  seed vÃ o MongoDB
    if (dbKeys.length === 0 && process.env.GEMINI_API_KEYS) {
      const envKeys = process.env.GEMINI_API_KEYS.split(',').map(k => k.trim()).filter(Boolean);
      for (const key of envKeys) {
        try {
          await apiKeyService.addKey(key, 'Env key', 0);
        } catch (e) {
          // Key Ä‘Ã£ tá»“n táº¡i, bá» qua
        }
      }
      dbKeys = await apiKeyService.getActiveKeys();
    }

    currentKeyIndex = 0;
    keyHealthStatus = {};
    
    dbKeys.forEach((keyDoc, index) => {
      keyHealthStatus[index] = {
        healthy: true,
        lastUsed: 0,
        errorCount: 0,
        successCount: 0,
        rateLimited: keyDoc.rateLimit?.isLimited || false,
        rateLimitReset: keyDoc.rateLimit?.resetTime?.getTime() || 0,
        dbId: keyDoc._id.toString()
      };
    });
    
    console.log(`Loaded ${dbKeys.length} Gemini API keys from database`);
  } catch (error) {
    console.error('Failed to load keys from DB:', error);
    dbKeys = [];
  }
}

function initializeKeyRotation() {
  loadKeysFromDB();
  
  setInterval(async () => {
    await loadKeysFromDB();
  }, 60000);
  
  setInterval(cleanupRateLimits, 60000);
  setInterval(logKeyStats, 300000);
}

function getNextHealthyKey() {
  if (dbKeys.length === 0) {
    throw new Error('No API keys available. Please add keys in database.');
  }
  
  const startIndex = currentKeyIndex;
  let attempts = 0;
  
  while (attempts < dbKeys.length) {
    const status = keyHealthStatus[currentKeyIndex] || {
      healthy: true,
      lastUsed: 0,
      errorCount: 0,
      successCount: 0,
      rateLimited: false,
      rateLimitReset: 0
    };
    keyHealthStatus[currentKeyIndex] = status;
    const now = Date.now();
    
    if (status.rateLimited && status.rateLimitReset > now) {
      currentKeyIndex = (currentKeyIndex + 1) % dbKeys.length;
      attempts++;
      continue;
    }
    
    if (status.rateLimited && status.rateLimitReset <= now) {
      status.rateLimited = false;
      status.errorCount = 0;
    }
    
    if (status.healthy || status.errorCount < 3) {
      const keyDoc = dbKeys[currentKeyIndex];
      status.lastUsed = now;
      currentKeyIndex = (currentKeyIndex + 1) % dbKeys.length;
      return { 
        key: keyDoc.key, 
        index: currentKeyIndex === 0 ? dbKeys.length - 1 : currentKeyIndex - 1,
        dbId: keyDoc._id.toString()
      };
    }
    
    currentKeyIndex = (currentKeyIndex + 1) % dbKeys.length;
    attempts++;
  }
  
  const fallbackDoc = dbKeys[currentKeyIndex] || dbKeys[0];
  const fallbackIndex = dbKeys.indexOf(fallbackDoc);
  currentKeyIndex = (fallbackIndex + 1) % dbKeys.length;
  return { 
    key: fallbackDoc.key, 
    index: fallbackIndex,
    dbId: fallbackDoc._id.toString(),
    warning: 'All keys may be rate limited or unhealthy' 
  };
}

async function markKeySuccess(index) {
  if (keyHealthStatus[index]) {
    keyHealthStatus[index].successCount++;
    keyHealthStatus[index].errorCount = Math.max(0, keyHealthStatus[index].errorCount - 1);
    keyHealthStatus[index].healthy = true;
    
    const keyDoc = dbKeys[index];
    if (keyDoc) {
      await apiKeyService.incrementUsage(keyDoc.key, true);
    }
  }
}

async function markKeyError(index, error) {
  if (keyHealthStatus[index]) {
    keyHealthStatus[index].errorCount++;
    keyHealthStatus[index].lastError = error.message;
    keyHealthStatus[index].lastErrorTime = Date.now();
    
    const status = error.response?.status;
    
    if (status === 429) {
      keyHealthStatus[index].rateLimited = true;
      const retryAfter = error.response.headers?.['retry-after'] 
        ? parseInt(error.response.headers['retry-after']) * 1000 
        : 60000;
      keyHealthStatus[index].rateLimitReset = Date.now() + retryAfter;
      
      const keyDoc = dbKeys[index];
      if (keyDoc) {
        await apiKeyService.setRateLimit(keyDoc.key, true, new Date(keyHealthStatus[index].rateLimitReset));
      }
    }
    
    if (keyHealthStatus[index].errorCount >= 3) {
      keyHealthStatus[index].healthy = false;
    }
    
    const keyDoc = dbKeys[index];
    if (keyDoc) {
      await apiKeyService.incrementUsage(keyDoc.key, false);
    }
  }
}

async function callGeminiAPI(endpoint, payload, options = {}) {
  const attempt = options.attempt || 0;
  const maxAttempts = Math.max(dbKeys.length, 1);

  if (attempt >= maxAttempts) {
    throw new Error('All available API keys have been exhausted (rate limited or invalid)');
  }

  const { key, index, dbId, warning } = getNextHealthyKey();
  
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${options.model || process.env.GEMINI_MODEL || 'gemini-2.5-flash'}:${endpoint}?key=${key}`;
  
  return axios.post(url, payload, {
    timeout: options.timeout || 60000,
    headers: { 'Content-Type': 'application/json' }
  })
  .then(async response => {
    await markKeySuccess(index);
    return { data: response.data, keyIndex: index, warning, dbId };
  })
  .catch(async error => {
    await markKeyError(index, error);
    
    const status = error.response?.status;
    const errorData = error.response?.data?.error;
    
    // Key há»ng / khÃ´ng há»£p lá»‡ / model khÃ´ng kháº£ dá»¥ng vá»›i key nÃ y -> tá»± Ä‘á»™ng thá»­ key khÃ¡c
    const keyBroken =
      (status === 400 && (errorData?.message?.includes('API key not valid') || errorData?.message?.includes('API_KEY_INVALID'))) ||
      status === 401 || status === 403 || status === 404;
    
    if (keyBroken) {
      // VÃ´ hiá»‡u hÃ³a key lá»—i trong DB Ä‘á»ƒ khÃ´ng dÃ¹ng láº¡i
      const keyDoc = dbKeys[index];
      if (keyDoc) {
        await apiKeyService.updateKey(keyDoc._id, { isActive: false });
        dbKeys.splice(index, 1);
        delete keyHealthStatus[index];
        console.warn(`Key #${index} deactivated (status ${status}). Trying another key...`);
      }
      return callGeminiAPI(endpoint, payload, { ...options, attempt: attempt + 1 });
    }
    
    if (status === 429) {
      console.warn(`Key #${index} rate limited (429). Rotating to next key (attempt ${attempt + 1}/${maxAttempts})...`);
      return callGeminiAPI(endpoint, payload, { ...options, attempt: attempt + 1 });
    }
    
    throw error;
  });
}

async function callGeminiVisionAPI(payload, options = {}) {
  const attempt = options.attempt || 0;
  const maxAttempts = Math.max(dbKeys.length, 1);

  if (attempt >= maxAttempts) {
    throw new Error('All available API keys have been exhausted (rate limited or invalid)');
  }

  const { key, index, dbId, warning } = getNextHealthyKey();
  
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${options.model || process.env.GEMINI_VISION_MODEL || process.env.GEMINI_MODEL || 'gemini-2.5-flash'}:generateContent?key=${key}`;
  
  return axios.post(url, payload, {
    timeout: options.timeout || 60000,
    headers: { 'Content-Type': 'application/json' }
  })
  .then(async response => {
    await markKeySuccess(index);
    return { data: response.data, keyIndex: index, warning, dbId };
  })
  .catch(async error => {
    await markKeyError(index, error);
    
    const attempt = options.attempt || 0;
    const status = error.response?.status;
    const errorData = error.response?.data?.error;
    
    const keyBroken =
      (status === 400 && (errorData?.message?.includes('API key not valid') || errorData?.message?.includes('API_KEY_INVALID'))) ||
      status === 401 || status === 403 || status === 404;
    
    if (keyBroken) {
      const keyDoc = dbKeys[index];
      if (keyDoc) {
        await apiKeyService.updateKey(keyDoc._id, { isActive: false });
        dbKeys.splice(index, 1);
        delete keyHealthStatus[index];
        console.warn(`Key #${index} deactivated (status ${status}). Trying another key...`);
      }
      return callGeminiVisionAPI(payload, { ...options, attempt: attempt + 1 });
    }
    
    if (status === 429) {
      console.warn(`Key #${index} rate limited (429). Rotating to next key (attempt ${attempt + 1}/${maxAttempts})...`);
      return callGeminiVisionAPI(payload, { ...options, attempt: attempt + 1 });
    }
    
    throw error;
  });
}

function cleanupRateLimits() {
  const now = Date.now();
  Object.keys(keyHealthStatus).forEach(index => {
    if (keyHealthStatus[index].rateLimited && keyHealthStatus[index].rateLimitReset <= now) {
      keyHealthStatus[index].rateLimited = false;
      keyHealthStatus[index].errorCount = 0;
    }
  });
}

async function logKeyStats() {
  console.log('=== Gemini Key Usage Stats (from DB) ===');
  const stats = await apiKeyService.getKeyStats();
  stats.forEach((keyDoc, i) => {
    const status = keyHealthStatus[i] || {};
    console.log(`Key ${i} (${keyDoc.name}):`, {
      healthy: status.healthy,
      rateLimited: status.rateLimited,
      errorCount: status.errorCount,
      successCount: status.successCount,
      totalCalls: keyDoc.usage?.totalCalls || 0,
      successRate: keyDoc.usage?.totalCalls ? ((keyDoc.usage.successCalls / keyDoc.usage.totalCalls) * 100).toFixed(2) + '%' : 'N/A'
    });
  });
}

function getKeyStatus() {
  return dbKeys.map((keyDoc, index) => ({
    index,
    dbId: keyDoc._id.toString(),
    name: keyDoc.name,
    isActive: keyDoc.isActive,
    priority: keyDoc.priority,
    ...keyHealthStatus[index],
    usage: keyDoc.usage,
    rateLimit: keyDoc.rateLimit
  }));
}

async function addKey(key, name = '', priority = 0) {
  return apiKeyService.addKey(key, name, priority);
}

async function updateKey(keyId, updates) {
  return apiKeyService.updateKey(keyId, updates);
}

async function deleteKey(keyId) {
  return apiKeyService.deleteKey(keyId);
}

function cacheResponse(cacheKey, data, ttl = 3600) {
  keyCache.set(cacheKey, data, ttl);
}

function getCachedResponse(cacheKey) {
  return keyCache.get(cacheKey);
}

function generateCacheKey(type, ...params) {
  return `${type}:${params.join(':')}`;
}

module.exports = {
  initializeKeyRotation,
  callGeminiAPI,
  callGeminiVisionAPI,
  getKeyStatus,
  addKey,
  updateKey,
  deleteKey,
  cacheResponse,
  getCachedResponse,
  generateCacheKey,
  loadKeysFromDB
};
