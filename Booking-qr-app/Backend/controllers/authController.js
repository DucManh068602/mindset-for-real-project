const User = require('../models/User');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const JWT_SECRET = process.env.JWT_SECRET || 'JWT_SECRET_2026';

// POST /api/auth/register
exports.register = async (req, res) => {
  try {
    const { username, fullName, password } = req.body;
    if (!username || !fullName || !password) {
      return res.status(400).json({ success: false, message: 'Vui lòng điền đủ thông tin!' });
    }

    const exists = await User.findOne({ username: username.trim() });
    if (exists) {
      return res.status(400).json({ success: false, message: 'Tên đăng nhập đã tồn tại!' });
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const user = await User.create({
      username: username.trim(),
      fullName: fullName.trim(),
      password: hashedPassword
    });

    const token = jwt.sign({ id: user.username, fullName: user.fullName }, JWT_SECRET, { expiresIn: '7d' });

    return res.status(201).json({
      success: true,
      message: 'Đăng ký thành công!',
      data: { token, user: { username: user.username, fullName: user.fullName } }
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Lỗi server khi đăng ký.' });
  }
};

// POST /api/auth/login
exports.login = async (req, res) => {
  try {
    const { username, password } = req.body;
    const user = await User.findOne({ username: username?.trim() });
    if (!user) {
      return res.status(400).json({ success: false, message: 'Tài khoản không tồn tại!' });
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(400).json({ success: false, message: 'Sai mật khẩu!' });
    }

    const token = jwt.sign({ id: user.username, fullName: user.fullName }, JWT_SECRET, { expiresIn: '7d' });

    return res.status(200).json({
      success: true,
      data: { token, user: { username: user.username, fullName: user.fullName } }
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Lỗi đăng nhập.' });
  }
};