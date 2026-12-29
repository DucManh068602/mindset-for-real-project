const crypto = require('crypto');

const HIBP_RANGE_URL = 'https://api.pwnedpasswords.com/range/';

/**
 * Kiểm tra mật khẩu bị lộ qua Have I Been Pwned (HIBP) theo quy tắc SHA-1 + k-Anonymity:
 * 1. Băm mật khẩu bằng SHA-1 (40 ký tự hex viết hoa).
 * 2. Cắt 5 ký tự đầu (prefix) và giữ lại 35 ký tự sau (suffix).
 * 3. Chỉ gửi 5 ký tự đầu lên API HIBP (mật khẩu gốc & hash đầy đủ KHÔNG bao giờ rời server).
 * 4. So khớp 35 ký tự sau cục bộ với danh sách suffix trả về.
 */
async function checkPasswordPwned(password) {
  const sha1Hash = crypto
    .createHash('sha1')
    .update(password, 'utf8')
    .digest('hex')
    .toUpperCase();

  const prefix = sha1Hash.slice(0, 5);
  const suffix = sha1Hash.slice(5);

  const response = await fetch(`${HIBP_RANGE_URL}${prefix}`, {
    method: 'GET',
    headers: {
      'Add-Padding': 'true',
      'User-Agent': 'passwordforceleak-demo',
    },
    signal: AbortSignal.timeout(8000),
  });

  if (!response.ok) {
    throw new Error(`HIBP API trả về mã lỗi HTTP ${response.status}`);
  }

  const body = await response.text();
  const lines = body.split(/\r?\n/).filter(Boolean);

  let count = 0;
  for (const line of lines) {
    const [returnedSuffix, rawCount] = line.split(':');
    if (returnedSuffix && returnedSuffix.trim().toUpperCase() === suffix) {
      count = parseInt(rawCount, 10) || 0;
      break;
    }
  }

  return {
    breached: count > 0,
    count,
    prefix,
    suffix,
    totalReturned: lines.length,
  };
}

module.exports = { checkPasswordPwned };
