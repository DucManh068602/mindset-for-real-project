const express = require('express');
const cors = require('cors');
const path = require('path');
const mongoose = require('mongoose');
const Hospital = require('./models/Hospital');
const { MongoMemoryServer } = require('mongodb-memory-server');

const app = express();
app.use(cors());
app.use(express.json());

const STATUS = { open: 100, closing: 50, closed: 10 };

// Dữ liệu mẫu dùng để seed khi database còn trống (demo)
const SEED_DATA = [
  { name: 'BV A', distanceKm: 0.8, status: 'open', rating: 4.6, reviews: 1200 },
  { name: 'BV B', distanceKm: 2.5, status: 'closing', rating: 4.8, reviews: 300 },
  { name: 'BV C', distanceKm: 7.0, status: 'open', rating: 4.2, reviews: 80 },
  { name: 'BV D', distanceKm: 1.2, status: 'closed', rating: 4.9, reviews: 2000 },
];

let mongodInstance;

// Kết nối MongoDB: ưu tiên MONGODB_URI (local/Atlas), ngược lại dùng MongoMemoryServer cho demo
async function connectDB() {
  const uri = process.env.MONGODB_URI;
  if (uri) {
    await mongoose.connect(uri);
    console.log('Connected to MongoDB via MONGODB_URI');
  } else {
    mongodInstance = await MongoMemoryServer.create();
    await mongoose.connect(mongodInstance.getUri());
    console.log('Connected to in-memory MongoMemoryServer (demo)');
  }
}

// Seed dữ liệu mẫu nếu collection đang trống
async function seedIfEmpty() {
  const count = await Hospital.countDocuments();
  if (count === 0) {
    await Hospital.insertMany(SEED_DATA);
    console.log(`Seeded ${SEED_DATA.length} demo hospitals`);
  }
}

// Bayesian smoothing: pulls rating toward prior C when review count is low
function bayes(h, m = 500, C = 3.5) {
  const v = h.reviews || 0;
  const R = h.rating || 0;
  return (v / (v + m)) * R + (m / (v + m)) * C;
}

// Proximity score: inverse distance - closer = higher score
function proximityScore(d) {
  const distance = d || 0;
  if (distance <= 0.5) return 100;
  if (distance <= 1) return 90;
  if (distance <= 2) return 75;
  if (distance <= 3) return 60;
  if (distance <= 5) return 45;
  if (distance <= 10) return 30;
  return 15;
}

// Luồng 1: Khám thường - Bayesian + Trạng thái + Khoảng cách
// Bayesian 40%, Trạng thái 20%, Khoảng cách 40% (không tính trùng rating gốc)
function scoreRegular(h) {
  const br = bayes(h) * 20;                      // Bayesian rating 0-100
  const status = STATUS[h.status] ?? 0;          // fallback tránh NaN khi dữ liệu lạ
  const proximity = proximityScore(h.distanceKm); // Gần = cao, Xa = thấp
  return 0.40 * br + 0.20 * status + 0.40 * proximity;
}

// Luồng 2: Cấp cứu - Bayesian + Trạng thái + Ưu tiên tuyệt đối khoảng cách
// Bayesian 30%, Trạng thái 15%, Khoảng cách 55%
function scoreEmergency(h) {
  const br = bayes(h) * 20;                      // Bayesian rating 0-100
  const status = STATUS[h.status] ?? 0;          // fallback tránh NaN khi dữ liệu lạ
  const proximity = proximityScore(h.distanceKm); // Gần = cao, Xa = thấp
  return 0.30 * br + 0.15 * status + 0.55 * proximity;
}

function rankHospitals(hospitals, scoreFn, { emergency = false } = {}) {
  const scored = hospitals.map(h => ({ score: scoreFn(h), ...h }));
  let ordered;
  if (emergency) {
    // Cấp cứu: bệnh viện đang đóng (closed) luôn được đẩy xuống cuối danh sách
    const open = scored.filter(h => h.status !== 'closed').sort((a, b) => b.score - a.score);
    const closed = scored.filter(h => h.status === 'closed').sort((a, b) => b.score - a.score);
    ordered = [...open, ...closed];
  } else {
    ordered = scored.sort((a, b) => b.score - a.score);
  }
  return ordered.map((x, i) => ({ ...x, rank: i + 1 }));
}

// Endpoint trả về cả 2 luồng để so sánh song song
app.get('/api/hospitals/compare', async (req, res) => {
  try {
    const hospitals = await Hospital.find().lean();
    const regular = rankHospitals(hospitals, scoreRegular);
    const emergency = rankHospitals(hospitals, scoreEmergency, { emergency: true });
    res.json({ regular, emergency });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Giữ endpoint cũ để tương thích
app.get('/api/hospitals', async (req, res) => {
  try {
    const emergency = req.query.emergency === 'true';
    const hospitals = await Hospital.find().lean();
    const scoreFn = emergency ? scoreEmergency : scoreRegular;
    const ranked = rankHospitals(hospitals, scoreFn, { emergency });
    res.json(ranked);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Serve static client build and fallback to index.html for SPA routing, except for /api routes
app.use(express.static(path.join(__dirname, 'client/dist'), { index: 'index.html' }));
app.get(/^(?!\/api).*/, (req, res) => {
  res.sendFile(path.join(__dirname, 'client/dist/index.html'));
});

// Graceful shutdown: stop MongoMemoryServer if used
async function shutdown() {
  console.log('Shutting down...');
  await mongoose.connection.close();
  if (mongodInstance) {
    await mongodInstance.stop();
    console.log('MongoMemoryServer stopped');
  }
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

connectDB()
  .then(seedIfEmpty)
  .then(() => {
    app.listen(4000, () => console.log('API on 4000'));
  })
  .catch(err => {
    console.error('Failed to start server:', err);
    process.exit(1);
  });
