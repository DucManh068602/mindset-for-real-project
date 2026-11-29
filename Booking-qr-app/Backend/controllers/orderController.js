// Backend/controllers/orderController.js
const Order = require('../models/Order');
const { generateUserOrderQR } = require('../utils/qrHelper');

function makeInviteCode() {
  return 'INV-' + Math.random().toString(36).substring(2, 6).toUpperCase();
}

// POST /api/orders
exports.createOrder = async (req, res) => {
  try {
    const { courtName, date, startHour, durationMinutes } = req.body;
    const bookerId = req.user.id;

    if (!courtName || !date || !startHour || !durationMinutes) {
      return res.status(400).json({ success: false, message: 'Thiếu thông tin đặt sân!' });
    }

    const startTime = new Date(`${date}T${startHour}:00+07:00`);
    const endTime = new Date(startTime.getTime() + Number(durationMinutes) * 60000);

    // Kiểm tra trùng lịch
    const overlapping = await Order.findOne({
      courtName,
      status: { $ne: 'CANCELLED' },
      startTime: { $lt: endTime },
      endTime: { $gt: startTime }
    });

    if (overlapping) {
      return res.status(400).json({
        success: false,
        message: 'Khung giờ này đã có người đặt rồi, hãy chọn sân hoặc giờ khác!'
      });
    }

    const newOrder = await Order.create({
      courtName,
      booker: bookerId,
      members: [],
      inviteCode: makeInviteCode(),
      startTime,
      endTime,
      status: 'PAID'
    });

    const qrCodeData = generateUserOrderQR(newOrder._id, bookerId);

    return res.status(201).json({
      success: true,
      message: 'Đặt sân thành công!',
      data: { order: newOrder, qrCodeData }
    });
  } catch (error) {
    console.error('Create Order Error:', error);
    // Trả luôn nội dung lỗi thật về giao diện để dễ debug
    return res.status(500).json({
      success: false,
      message: `Lỗi server: ${error.message}`
    });
  }
};

// POST /api/orders/join
exports.joinOrderByCode = async (req, res) => {
  try {
    const { inviteCode } = req.body;
    const userId = req.user.id;

    const order = await Order.findOne({ inviteCode: inviteCode?.trim().toUpperCase() });
    if (!order) {
      return res.status(404).json({ success: false, message: 'Mã mời không tồn tại!' });
    }

    if (new Date() > new Date(order.endTime)) {
      return res.status(400).json({ success: false, message: 'Ca đặt sân này đã hết giờ!' });
    }

    if (order.booker === userId || order.members.includes(userId)) {
      return res.status(400).json({ success: false, message: 'Bạn đã ở trong nhóm này rồi!' });
    }

    order.members.push(userId);
    await order.save();

    const personalQR = generateUserOrderQR(order._id, userId);

    return res.status(200).json({
      success: true,
      message: `Đã tham gia nhóm ${order.courtName}!`,
      data: { order, qrCodeData: personalQR }
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: `Lỗi server: ${error.message}` });
  }
};

// GET /api/orders/my-orders
exports.getMyOrders = async (req, res) => {
  try {
    const userId = req.user.id;
    const orders = await Order.find({
      $or: [{ booker: userId }, { members: userId }]
    }).sort({ createdAt: -1 });

    const data = orders.map(order => ({
      order,
      qrCodeData: generateUserOrderQR(order._id, userId)
    }));

    return res.status(200).json({ success: true, data });
  } catch (error) {
    return res.status(500).json({ success: false, message: `Lỗi server: ${error.message}` });
  }
};