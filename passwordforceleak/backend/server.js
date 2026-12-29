require('dotenv').config();
const express = require('express');
const cors = require('cors');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const User = require('./models/User');
const { checkPasswordPwned } = require('./services/hibp');

const app = express();
const PORT = process.env.PORT || 5001;
const MONGODB_URI =
  process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/passwordforceleak';
const PASSWORD_HISTORY_DAYS = Math.max(
  1,
  parseInt(process.env.PASSWORD_HISTORY_DAYS || '30', 10) || 30
);
const MS_PER_DAY = 24 * 60 * 60 * 1000;
const PASSWORD_HISTORY_MS = PASSWORD_HISTORY_DAYS * MS_PER_DAY;

// Lọc ra các mật khẩu cũ còn trong thời hạn chặn (chưa hết hạn)
function getActiveHistory(history, now = Date.now()) {
  return (history || []).filter((entry) => {
    if (!entry || typeof entry !== 'object' || !entry.hash || !entry.changedAt) {
      return false;
    }
    const changedMs = new Date(entry.changedAt).getTime();
    return now - changedMs < PASSWORD_HISTORY_MS;
  });
}

// Kiểm tra mật khẩu có trùng mật khẩu cũ còn hạn không; trả về thông tin ngày hết hạn chặn
async function findRecentReusedEntry(history, candidatePassword, now = Date.now()) {
  const active = getActiveHistory(history, now);
  for (const entry of active) {
    if (await bcrypt.compare(candidatePassword, entry.hash)) {
      const changedMs = new Date(entry.changedAt).getTime();
      const reusableAt = new Date(changedMs + PASSWORD_HISTORY_MS);
      const daysLeft = Math.max(1, Math.ceil((reusableAt.getTime() - now) / MS_PER_DAY));
      return {
        reusableAt: reusableAt.toISOString(),
        daysLeft,
      };
    }
  }
  return null;
}

app.use(cors());
app.use(express.json());

// Kiểm tra nhanh sức khỏe server & MongoDB
app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    mongoState: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected',
    passwordHistoryDays: PASSWORD_HISTORY_DAYS,
  });
});

// Kiểm tra mật khẩu theo quy tắc SHA-1 cắt 5 ký tự qua HIBP (+ lịch sử mật khẩu còn hạn trong CSDL nếu có username)
app.post('/api/check-password', async (req, res) => {
  try {
    const { password } = req.body;
    const username =
      typeof req.body.username === 'string' ? req.body.username.trim().toLowerCase() : '';

    if (typeof password !== 'string' || password.length === 0) {
      return res.status(400).json({ error: 'Vui lòng nhập mật khẩu cần kiểm tra.' });
    }

    let reused = false;
    let reusedType = null;
    let reusableAt = null;
    let daysLeft = null;

    if (username) {
      const user = await User.findOne({ username });
      if (user) {
        if (await bcrypt.compare(password, user.passwordHash)) {
          reused = true;
          reusedType = 'current';
        } else {
          const hit = await findRecentReusedEntry(user.passwordHistory, password);
          if (hit) {
            reused = true;
            reusedType = 'history';
            reusableAt = hit.reusableAt;
            daysLeft = hit.daysLeft;
          }
        }
      }
    }

    const hibp = await checkPasswordPwned(password);
    return res.json({
      ...hibp,
      reused,
      reusedType,
      reusableAt,
      daysLeft,
      historyDays: PASSWORD_HISTORY_DAYS,
    });
  } catch (err) {
    return res.status(502).json({
      error: 'Không thể kết nối tới Have I Been Pwned. Vui lòng thử lại.',
      detail: err.message,
    });
  }
});

// Đăng ký tài khoản (chỉ cho phép nếu mật khẩu chưa bị lộ trên HIBP)
app.post('/api/register', async (req, res) => {
  try {
    const username = typeof req.body.username === 'string' ? req.body.username.trim().toLowerCase() : '';
    const password = typeof req.body.password === 'string' ? req.body.password : '';

    if (username.length < 3) {
      return res.status(400).json({ error: 'Tên tài khoản phải có ít nhất 3 ký tự.' });
    }
    if (password.length === 0) {
      return res.status(400).json({ error: 'Vui lòng nhập mật khẩu.' });
    }

    const existing = await User.findOne({ username });
    if (existing) {
      return res.status(409).json({ error: 'Tài khoản này đã tồn tại.' });
    }

    // Bước bắt buộc: băm SHA-1 -> cắt 5 ký tự đầu -> gọi HIBP range API
    const hibp = await checkPasswordPwned(password);
    if (hibp.breached) {
      return res.status(400).json({
        error: `Mật khẩu này đã bị lộ ${hibp.count.toLocaleString('vi-VN')} lần trên Have I Been Pwned! Vui lòng chọn mật khẩu khác.`,
        hibp,
      });
    }

    // Lưu mật khẩu vào MongoDB bằng bcrypt (SHA-1 chỉ dùng để tra cứu HIBP)
    const passwordHash = await bcrypt.hash(password, 10);
    const user = await User.create({ username, passwordHash });

    return res.status(201).json({
      message: 'Đăng ký tài khoản thành công! Mật khẩu an toàn (chưa xuất hiện trong dữ liệu rò rỉ).',
      user: {
        id: user._id,
        username: user.username,
        createdAt: user.createdAt,
      },
      hibp,
    });
  } catch (err) {
    if (err.code === 11000) {
      return res.status(409).json({ error: 'Tài khoản này đã tồn tại.' });
    }
    return res.status(500).json({
      error: 'Đã xảy ra lỗi khi đăng ký tài khoản.',
      detail: err.message,
    });
  }
});

// Đổi mật khẩu (xác thực mật khẩu cũ + kiểm tra mật khẩu mới qua HIBP SHA-1 cắt 5 ký tự)
app.post('/api/change-password', async (req, res) => {
  try {
    const username = typeof req.body.username === 'string' ? req.body.username.trim().toLowerCase() : '';
    const currentPassword = typeof req.body.currentPassword === 'string' ? req.body.currentPassword : '';
    const newPassword = typeof req.body.newPassword === 'string' ? req.body.newPassword : '';

    if (!username || !currentPassword || !newPassword) {
      return res.status(400).json({ error: 'Vui lòng nhập đầy đủ tài khoản, mật khẩu cũ và mật khẩu mới.' });
    }

    if (currentPassword === newPassword) {
      return res.status(400).json({ error: 'Mật khẩu mới không được trùng với mật khẩu hiện tại.' });
    }

    const user = await User.findOne({ username });
    if (!user) {
      return res.status(404).json({ error: 'Không tìm thấy tài khoản này.' });
    }

    const isMatch = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!isMatch) {
      return res.status(401).json({ error: 'Mật khẩu hiện tại không chính xác.' });
    }

    // Kiểm tra mật khẩu mới có trùng với lịch sử mật khẩu cũ CÒN HẠN trong CSDL không
    const now = Date.now();
    const recentHit = await findRecentReusedEntry(user.passwordHistory, newPassword, now);
    if (recentHit) {
      const reusableDateStr = new Date(recentHit.reusableAt).toLocaleDateString('vi-VN');
      return res.status(400).json({
        error: `Mật khẩu này đã từng được dùng trong ${PASSWORD_HISTORY_DAYS} ngày qua! Bạn có thể dùng lại sau ${recentHit.daysLeft} ngày (từ ${reusableDateStr}).`,
        reused: true,
        reusedType: 'history',
        reusableAt: recentHit.reusableAt,
        daysLeft: recentHit.daysLeft,
        historyDays: PASSWORD_HISTORY_DAYS,
      });
    }

    // Bước bắt buộc: băm SHA-1 -> cắt 5 ký tự đầu -> gọi HIBP range API
    const hibp = await checkPasswordPwned(newPassword);
    if (hibp.breached) {
      return res.status(400).json({
        error: `Mật khẩu mới đã bị lộ ${hibp.count.toLocaleString('vi-VN')} lần trên Have I Been Pwned! Không thể cập nhật.`,
        hibp,
      });
    }

    // Dọn các mật khẩu cũ đã hết hạn, rồi lưu mật khẩu hiện tại vào lịch sử kèm thời điểm đổi
    const activeHistory = getActiveHistory(user.passwordHistory, now);
    user.passwordHistory = [
      ...activeHistory,
      { hash: user.passwordHash, changedAt: new Date(now) },
    ];
    user.passwordHash = await bcrypt.hash(newPassword, 10);
    await user.save();

    return res.json({
      message: `Đổi mật khẩu thành công! Mật khẩu cũ được chặn dùng lại trong ${PASSWORD_HISTORY_DAYS} ngày.`,
      historyCount: user.passwordHistory.length,
      historyDays: PASSWORD_HISTORY_DAYS,
      hibp,
    });
  } catch (err) {
    return res.status(500).json({
      error: 'Đã xảy ra lỗi khi đổi mật khẩu.',
      detail: err.message,
    });
  }
});

mongoose
  .connect(MONGODB_URI)
  .then(() => {
    console.log(`Đã kết nối MongoDB: ${MONGODB_URI}`);
    app.listen(PORT, () => {
      console.log(`Backend đang chạy tại http://localhost:${PORT}`);
    });
  })
  .catch((err) => {
    console.error('Lỗi kết nối MongoDB:', err.message);
    process.exit(1);
  });
