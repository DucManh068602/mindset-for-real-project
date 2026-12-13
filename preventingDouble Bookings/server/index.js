require('dotenv').config();
const express = require('express');
const cors = require('cors');
const connectDB = require('./config/db');
const { connectRedis, getRedisClient } = require('./config/redis');
const bookingRoutes = require('./routes/booking');
const authRoutes = require('./routes/auth');
const { cleanupExpiredLocks, setupRedisExpiryListener } = require('./services/cleanup');
const { seedSeats } = require('./seeds/seatSeeder');

const app = express();
const PORT = process.env.PORT || 5000;

// Middleware
app.use(cors());
app.use(express.json());

// Routes
app.use('/api', bookingRoutes);
app.use('/api/auth', authRoutes);

// Health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'OK', timestamp: new Date().toISOString() });
});

// Global error handler
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({
    success: false,
    error: err.message || 'Internal Server Error',
  });
});

// 404 handler
app.use((req, res) => {
  res.status(404).json({ success: false, error: 'Route not found' });
});

// Start server
const startServer = async () => {
  try {
    // Connect to MongoDB
    await connectDB();

    // Connect to Redis
    await connectRedis();

    // Seed 40 ghế vào MongoDB (không lưu trong RAM)
    await seedSeats();

    // Setup Redis expiry listener (optional, real-time cleanup)
    // Comment out if Redis keyspace notifications are not configured
    try {
      await setupRedisExpiryListener();
    } catch (err) {
      console.warn('Redis expiry listener not available:', err.message);
    }

    // Run cleanup on startup
    await cleanupExpiredLocks();

    // Periodic cleanup every 30 seconds as fallback
    setInterval(cleanupExpiredLocks, 30 * 1000);

    app.listen(PORT, () => {
      console.log(`Server running on port ${PORT}`);
    });
  } catch (error) {
    console.error('Failed to start server:', error.message);
    process.exit(1);
  }
};

// Handle unhandled promise rejections
process.on('unhandledRejection', (err) => {
  console.error('Unhandled Rejection:', err.message);
  process.exit(1);
});

startServer();

module.exports = app;
