const jwt = require('jsonwebtoken');

const JWT_SECRET = process.env.JWT_SECRET || 'your-secret-key-change-in-production';

/**
 * Simple JWT auth middleware.
 * In production, replace with proper authentication (OAuth, session, etc.)
 * Expects Authorization: Bearer <token> header
 * Token payload: { userId: string }
 */
const auth = (req, res, next) => {
  // Chỉ chấp nhận JWT thật. Mock x-user-id trước đây bypass qua JWT
  // và làm lockedBy thành userId giả nên đặt/phải toán sai chủ sở hữu.
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ success: false, error: 'Không có token xác thực' });
  }

  const token = authHeader.split(' ')[1];
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    req.user = { userId: decoded.userId };
    next();
  } catch (error) {
    return res.status(401).json({ success: false, error: 'Token không hợp lệ' });
  }
};

/**
 * Generate a JWT token for a user
 * @param {string} userId
 * @returns {string}
 */
const generateToken = (userId) => {
  return jwt.sign({ userId }, JWT_SECRET, { expiresIn: '24h' });
};

module.exports = { auth, generateToken };
