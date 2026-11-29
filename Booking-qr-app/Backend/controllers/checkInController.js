const Order = require('../models/Order');
const { verifyOrderQR } = require('../utils/qrHelper');

// POST /api/orders/check-in
exports.scanCourtQR = async (req, res) => {
  try {
    const { qrData } = req.body;
    const currentUserId = req.user.id;

    // Bước 1: Kiểm tra chữ ký HMAC trên RAM trước khi gọi DB
    const orderId = verifyOrderQR(qrData);
    if (!orderId) {
      return res.status(400).json({
        success: false,
        code: 'INVALID_QR',
        message: 'Mã QR giả mạo hoặc không hợp lệ!'
      });
    }

    // Bước 2: Tìm đơn trong DB
    const order = await Order.findById(orderId);
    if (!order) {
      return res.status(404).json({
        success: false,
        code: 'ORDER_NOT_FOUND',
        message: 'Không tìm thấy đơn đặt sân!'
      });
    }

    // Bước 3: Kiểm tra phân quyền nhóm
    const isAuthorized = order.booker === currentUserId || order.members.includes(currentUserId);
    if (!isAuthorized) {
      return res.status(403).json({
        success: false,
        code: 'ACCESS_DENIED',
        message: `Tài khoản "${currentUserId}" không thuộc nhóm đặt sân này!`
      });
    }

    // Bước 4: Kiểm tra thời gian
    const now = new Date();
    const earlyAllowedTime = new Date(order.startTime.getTime() - 15 * 60000);

    if (now > order.endTime) {
      return res.status(400).json({
        success: false,
        code: 'EXPIRED',
        message: 'Mã QR đã hết hạn! Ca đặt sân đã kết thúc.'
      });
    }

    if (now < earlyAllowedTime) {
      const minsLeft = Math.ceil((order.startTime - now) / 60000);
      return res.status(400).json({
        success: false,
        code: 'TOO_EARLY',
        message: `Chưa tới giờ nhận sân. Vui lòng quay lại sau ${minsLeft} phút nữa.`
      });
    }

    // Bước 5: Tính số phút còn lại & cảnh báo nếu còn 1-2 phút
    const remainingMinutes = Math.ceil((order.endTime - now) / 60000);
    const warning = remainingMinutes <= 2
      ? `Lưu ý: Ca đặt sân chỉ còn ${remainingMinutes} phút nữa là hết giờ!`
      : null;

    // Lưu log quét
    order.checkInLogs.push({ userId: currentUserId, scannedAt: now });
    await order.save();

    return res.status(200).json({
      success: true,
      code: 'CHECKIN_SUCCESS',
      message: warning || 'Check-in thành công!',
      warning,
      data: {
        orderId: order._id,
        courtName: order.courtName,
        booker: order.booker,
        members: order.members,
        startTime: order.startTime,
        endTime: order.endTime,
        remainingMinutes
      }
    });
  } catch (error) {
    console.error('Check-in Error:', error);
    return res.status(500).json({ success: false, message: 'Lỗi server khi check-in.' });
  }
};