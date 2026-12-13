const User = require('../models/User');
const jwt = require('jsonwebtoken');

const JWT_SECRET = process.env.JWT_SECRET || 'your-secret-key-change-in-production';
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '24h';

/**
 * Tạo JWT token
 * @param {string} userId
 * @returns {string}
 */
const generateToken = (userId) => {
  return jwt.sign({ userId }, JWT_SECRET, { expiresIn: JWT_EXPIRES_IN });
};

/**
 * Đăng ký tài khoản mới
 * POST /api/auth/register
 * Body: { username, email, password }
 */
const register = async (req, res) => {
  try {
    const username = req.body.username?.trim();
    const email = req.body.email?.trim().toLowerCase();
    const { password } = req.body;

    // Kiểm tra đầy đủ thông tin
    if (!username || !email || !password) {
      return res.status(400).json({
        success: false,
        error: 'Vui lòng nhập đầy đủ thông tin',
      });
    }

    // Kiểm tra username đã tồn tại
    const existingUser = await User.findOne({ $or: [{ email }, { username }] });
    if (existingUser) {
      return res.status(409).json({
        success: false,
        error: 'Email hoặc username đã được sử dụng',
      });
    }

    // Tạo user mới
    const user = await User.create({
      username,
      email,
      password,
    });

    const token = generateToken(user._id);

    res.status(201).json({
      success: true,
      token,
      user: {
        id: user._id,
        username: user.username,
        email: user.email,
        role: user.role,
      },
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message || 'Lỗi server khi đăng ký',
    });
  }
};

/**
 * Đăng nhập
 * POST /api/auth/login
 * Body: { email, password }
 */
const login = async (req, res) => {
  try {
    const email = req.body.email?.trim().toLowerCase();
    const { password } = req.body;

    if (!email || !password) {
      return res.status(400).json({
        success: false,
        error: 'Vui lòng nhập email và mật khẩu',
      });
    }

    // Tìm user (bao gồm password để so sánh)
    const user = await User.findOne({ email }).select('+password');
    if (!user) {
      return res.status(401).json({
        success: false,
        error: 'Email hoặc mật khẩu không đúng',
      });
    }

    if (!user.isActive) {
      return res.status(403).json({
        success: false,
        error: 'Tài khoản đã bị khóa',
      });
    }

    // So sánh password
    const isMatch = await user.matchPassword(password);
    if (!isMatch) {
      return res.status(401).json({
        success: false,
        error: 'Email hoặc mật khẩu không đúng',
      });
    }

    const token = generateToken(user._id);

    res.json({
      success: true,
      token,
      user: {
        id: user._id,
        username: user.username,
        email: user.email,
        role: user.role,
      },
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message || 'Lỗi server khi đăng nhập',
    });
  }
};

/**
 * Lấy thông tin user hiện tại (dựa trên JWT token)
 * GET /api/auth/me
 */
const getMe = async (req, res) => {
  try {
    const user = await User.findById(req.user.userId);
    if (!user) {
      return res.status(404).json({
        success: false,
        error: 'Không tìm thấy người dùng',
      });
    }

    res.json({
      success: true,
      user: {
        id: user._id,
        username: user.username,
        email: user.email,
        role: user.role,
        isActive: user.isActive,
        createdAt: user.createdAt,
      },
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message || 'Lỗi server khi lấy thông tin user',
    });
  }
};

/**
 * Cập nhật thông tin user
 * PUT /api/auth/update
 * Body: { username?, email?, currentPassword?, newPassword? }
 */
const updateUser = async (req, res) => {
  try {
    const user = await User.findById(req.user.userId).select('+password');
    if (!user) {
      return res.status(404).json({
        success: false,
        error: 'Không tìm thấy người dùng',
      });
    }

    const { username, currentPassword, newPassword } = req.body;
    const email = req.body.email?.trim().toLowerCase();

    // Cập nhật username
    if (username) {
      const existing = await User.findOne({ username, _id: { $ne: user._id } });
      if (existing) {
        return res.status(409).json({
          success: false,
          error: 'Username đã được sử dụng',
        });
      }
      user.username = username;
    }

    // Cập nhật email
    if (email) {
      const existing = await User.findOne({ email, _id: { $ne: user._id } });
      if (existing) {
        return res.status(409).json({
          success: false,
          error: 'Email đã được sử dụng',
        });
      }
      user.email = email;
    }

    // Đổi mật khẩu
    if (newPassword) {
      if (!currentPassword) {
        return res.status(400).json({
          success: false,
          error: 'Vui lòng nhập mật khẩu hiện tại',
        });
      }
      const isMatch = await user.matchPassword(currentPassword);
      if (!isMatch) {
        return res.status(401).json({
          success: false,
          error: 'Mật khẩu hiện tại không đúng',
        });
      }
      user.password = newPassword;
    }

    await user.save();

    res.json({
      success: true,
      message: 'Cập nhật thông tin thành công',
      user: {
        id: user._id,
        username: user.username,
        email: user.email,
        role: user.role,
      },
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message || 'Lỗi server khi cập nhật',
    });
  }
};

module.exports = {
  register,
  login,
  getMe,
  updateUser,
  generateToken,
};
