/**
 * Redis Distributed Lock Utilities
 * 
 * Uses Redis SET NX EX for atomic lock acquisition.
 * Uses Lua script for safe lock release (only release if value matches owner).
 * TTL = 5 minutes (300 seconds) to auto-release lock if payment not completed.
 */

const { getRedisClient } = require('../config/redis');

// Lua script for atomic lock release (compare-and-delete)
// Prevents User A from releasing User B's lock
const RELEASE_LOCK_SCRIPT = `
  if redis.call("get", KEYS[1]) == ARGV[1] then
    return redis.call("del", KEYS[1])
  else
    return 0
  end
`;

const LOCK_PREFIX = 'lock:seat:';
const LOCK_TTL_SECONDS = 300; // 5 minutes

/**
 * Attempt to acquire a distributed lock on a seat.
 * @param {string} seatId - The seat identifier
 * @param {string} userId - The user ID attempting to lock
 * @returns {Promise<boolean>} true if lock acquired, false if already locked
 */
const acquireLock = async (seatId, userId) => {
  const client = getRedisClient();
  const key = `${LOCK_PREFIX}${seatId}`;
  const value = userId;

  // SET NX EX = Set if Not eXists, with eXpire
  // Atomic operation: only sets the key if it doesn't already exist
  const result = await client.set(key, value, {
    NX: true,
    EX: LOCK_TTL_SECONDS,
  });

  // result is 'OK' if set, null if key already existed
  return result === 'OK';
};

/**
 * Release a lock only if it belongs to the given user.
 * Uses Lua script for atomic compare-and-delete.
 * @param {string} seatId - The seat identifier
 * @param {string} userId - The user ID that owns the lock
 * @returns {Promise<boolean>} true if lock released, false if not owned by user
 */
const releaseLock = async (seatId, userId) => {
  const client = getRedisClient();
  const key = `${LOCK_PREFIX}${seatId}`;
  const value = userId;

  const result = await client.eval(RELEASE_LOCK_SCRIPT, {
    keys: [key],
    arguments: [value],
  });

  return result === 1;
};

/**
 * Check who currently holds the lock on a seat (without releasing it).
 * @param {string} seatId - The seat identifier
 * @returns {Promise<string|null>} userId of lock owner, or null if no lock
 */
const getLockOwner = async (seatId) => {
  const client = getRedisClient();
  const key = `${LOCK_PREFIX}${seatId}`;
  const value = await client.get(key);
  return value || null;
};

/**
 * Check if a seat is currently locked.
 * @param {string} seatId - The seat identifier
 * @returns {Promise<boolean>}
 */
const isLocked = async (seatId) => {
  const owner = await getLockOwner(seatId);
  return owner !== null;
};

/**
 * Get remaining TTL for a seat lock in seconds.
 * @param {string} seatId - The seat identifier
 * @returns {Promise<number>} TTL in seconds, -1 if no lock, -2 if key doesn't exist
 */
const getLockTTL = async (seatId) => {
  const client = getRedisClient();
  const key = `${LOCK_PREFIX}${seatId}`;
  const ttl = await client.ttl(key);
  return ttl;
};

module.exports = {
  acquireLock,
  releaseLock,
  getLockOwner,
  isLocked,
  getLockTTL,
  LOCK_PREFIX,
  LOCK_TTL_SECONDS,
};
