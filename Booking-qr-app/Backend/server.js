require('dotenv').config();
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const mongoose = require('mongoose');
const cors = require('cors');
const orderRoutes = require('./routes/orderRoutes');
const { register, login } = require('./controllers/authController');
const app = express();
const server = http.createServer(app);

// Khởi tạo Socket.io cho phép Frontend kết nối
const io = new Server(server, {
  cors: { origin: '*' }
});

// Lưu biến io vào app để controller sử dụng được
app.set('io', io);

io.on('connection', (socket) => {
  // Khách hàng sau khi đặt đơn sẽ join vào "phòng" mang tên orderId của chính đơn đó
  socket.on('join-order-room', (orderId) => {
    socket.join(orderId);
    console.log(`Khách hàng đang theo dõi đơn: ${orderId}`);
  });
});

app.use(cors());
app.use(express.json());

app.post('/api/auth/register', register);
app.post('/api/auth/login', login);

mongoose.connect(process.env.MONGO_URI)
  .then(() => console.log('Đã kết nối MongoDB'))
  .catch(err => console.error('Lỗi MongoDB:', err));

app.use('/api/orders', orderRoutes);

const PORT = process.env.PORT || 5000;
server.listen(PORT, () => {
  console.log(`Server + Socket đang chạy tại http://localhost:${PORT}`);
});