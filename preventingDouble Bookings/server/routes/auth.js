const express = require('express');
const { register, login, getMe, updateUser } = require('../controllers/authController');
const { auth } = require('../middleware/auth');

const router = express.Router();

/**
 * POST /api/auth/register - Đăng ký tài khoản mới
 */
router.post('/register', register);

/**
 * POST /api/auth/login - Đăng nhập
 */
router.post('/login', login);

/**
 * GET /api/auth/me - Lấy thông tin user hiện tại (cần token)
 */
router.get('/me', auth, getMe);

/**
 * PUT /api/auth/update - Cập nhật thông tin user (cần token)
 */
router.put('/update', auth, updateUser);

module.exports = router;
