// Backend/controllers/scanController.js
const Order = require('../models/Order');
const { verifyUserOrderQR } = require('../utils/qrHelper');

// POST /api/orders/check-in
exports.scanCourtQR = async (req, res) => {
  try {
    const { qrData } = req.body;

    // 1. Giải mã & kiểm tra chữ ký HMAC 1 chiều (Lấy ra cả orderId và userId)
    const verified = verifyUserOrderQR(qrData);
    if (!verified) {
      return res.status(400).json({
        success: false,
        code: 'INVALID_QR',
        message: 'Mã QR giả mạo hoặc đã bị chỉnh sửa chữ ký!'
      });
    }

    const { orderId, userId: scannerUserId } = verified;

    // 2. Tìm đơn đặt sân trong Database
    const order = await Order.findById(orderId);
    if (!order) {
      return res.status(404).json({
        success: false,
        code: 'ORDER_NOT_FOUND',
        message: 'Không tìm thấy đơn đặt sân!'
      });
    }

    if (order.status !== 'PAID') {
      return res.status(400).json({
        success: false,
        code: 'UNPAID_ORDER',
        message: 'Đơn đặt sân chưa thanh toán hoặc đã bị hủy!'
      });
    }

    // 3. Kiểm tra userId bóc từ mã QR có thuộc nhóm đặt sân không
    const isAuthorized = order.booker === scannerUserId || order.members.includes(scannerUserId);
    if (!isAuthorized) {
      return res.status(403).json({
        success: false,
        code: 'ACCESS_DENIED',
        message: `Tài khoản "${scannerUserId}" không nằm trong nhóm đặt sân này!`
      });
    }

    // 4. Kiểm tra điều kiện thời gian
    const now = new Date();
    const startTime = new Date(order.startTime);
    const endTime = new Date(order.endTime);
    const earlyAllowedTime = new Date(startTime.getTime() - 15 * 60000);

    if (now > endTime) {
      return res.status(400).json({
        success: false,
        code: 'EXPIRED',
        message: 'Mã QR đã hết hạn! Ca đặt sân đã kết thúc.'
      });
    }

    if (now < earlyAllowedTime) {
      const minsLeft = Math.ceil((startTime - now) / 60000);
      return res.status(400).json({
        success: false,
        code: 'TOO_EARLY',
        message: `Chưa tới giờ nhận sân. Quay lại sau ${minsLeft} phút nữa.`
      });
    }

    // 5. Cảnh báo còn 1-2 phút cuối
    const remainingMinutes = Math.ceil((endTime - now) / 60000);
    const warning = remainingMinutes <= 2
      ? `Lưu ý: Ca đặt sân chỉ còn ${remainingMinutes} phút nữa là hết giờ!`
      : null;

    order.checkInLogs.push({ userId: scannerUserId, scannedAt: now });
    await order.save();

    // 6. Bắn Socket real-time về màn hình của khách hàng
    const io = req.app.get('io');
    if (io) {
      io.to(order._id.toString()).emit('qr-scanned-success', {
        scannedBy: scannerUserId,
        scannedAt: now,
        courtName: order.courtName,
        remainingMinutes,
        warning
      });
    }

    // 7. Trả kết quả đầy đủ về cho Kiosk máy quét
    return res.status(200).json({
      success: true,
      code: 'CHECKIN_SUCCESS',
      message: warning || `Check-in thành công! Mời ${scannerUserId} vào sân.`,
      warning,
      data: {
        orderId: order._id,
        courtName: order.courtName,
        booker: order.booker,
        scannedBy: scannerUserId,
        startTime: order.startTime,
        endTime: order.endTime,
        remainingMinutes
      }
    });
  } catch (error) {
    console.error('Check-in Error:', error);
    return res.status(500).json({
      success: false,
      message: `Lỗi server khi quét mã: ${error.message}`
    });
  }
};