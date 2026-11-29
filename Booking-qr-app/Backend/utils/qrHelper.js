// Backend/utils/qrHelper.js
const crypto = require('crypto');

const SECRET_KEY = process.env.QR_SECRET_KEY || 'BI_MAT_SAN_BONG_2026';

// Tạo chuỗi QR cá nhân hóa cho từng thành viên: orderId.userId.signature
function generateUserOrderQR(orderId, userId) {
  const payload = `${orderId.toString()}.${userId.toString()}`;
  const signature = crypto
    .createHmac('sha256', SECRET_KEY)
    .update(payload)
    .digest('hex');

  return `${payload}.${signature}`;
}

// Xác thực chữ ký 1 chiều và bóc tách ra { orderId, userId }
function verifyUserOrderQR(qrString) {
  if (!qrString || typeof qrString !== 'string') return null;

  const parts = qrString.split('.');
  if (parts.length !== 3) return null;

  const [orderId, userId, providedSignature] = parts;
  const payload = `${orderId}.${userId}`;

  const expectedSignature = crypto
    .createHmac('sha256', SECRET_KEY)
    .update(payload)
    .digest('hex');

  const bufProvided = Buffer.from(providedSignature, 'utf8');
  const bufExpected = Buffer.from(expectedSignature, 'utf8');

  if (bufProvided.length !== bufExpected.length) return null;
  if (!crypto.timingSafeEqual(bufProvided, bufExpected)) return null;

  return { orderId, userId };
}

module.exports = { generateUserOrderQR, verifyUserOrderQR };