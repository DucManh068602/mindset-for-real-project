const mongoose = require('mongoose');

const orderSchema = new mongoose.Schema({
  courtName: { type: String, required: true },
  booker: { type: String, required: true },   // username của người đặt
  members: [{ type: String }],                // danh sách username bạn bè đã nhập mã mời
  inviteCode: { type: String, unique: true }, // Mã mời 6 ký tự để chia sẻ cho nhóm
  startTime: { type: Date, required: true },
  endTime: { type: Date, required: true },
  status: { type: String, enum: ['PENDING', 'PAID', 'CANCELLED'], default: 'PAID' },
  checkInLogs: [{
    userId: String,
    scannedAt: { type: Date, default: Date.now }
  }]
}, { timestamps: true });

module.exports = mongoose.model('Order', orderSchema);