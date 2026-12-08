const express = require('express');
const cors = require('cors');

const path = require('path');
const app = express();
app.use(cors());
app.use(express.json());

// Serve static client build and fallback to index.html for SPA routing, except for /api routes
app.use(express.static(path.join(__dirname, 'client/dist'), { index: 'index.html' }));
app.get(/^(?!\/api).*/, (req, res) => {
  res.sendFile(path.join(__dirname, 'client/dist/index.html'));
});

const STATUS = { open: 100, closing: 50, closed: 10 };

// Bayesian smoothing: pulls rating toward prior C when review count is low
function bayes(h, m = 500, C = 3.5) {
  const v = h.reviews, R = h.rating;
  return (v / (v + m)) * R + (m / (v + m)) * C;
}

// Proximity score: inverse distance - closer = higher score
function proximityScore(d) {
  if (d <= 0.5) return 100;
  if (d <= 1) return 90;
  if (d <= 2) return 75;
  if (d <= 3) return 60;
  if (d <= 5) return 45;
  if (d <= 10) return 30;
  return 15;
}

// Luồng 1: Khám thường - Bayesian + Trạng thái + Chất lượng (cân bằng)
function scoreRegular(h) {
  const br = bayes(h) * 20;           // Bayesian rating 0-100
  const status = STATUS[h.status];    // 100/50/10
  const quality = (h.rating / 5) * 100; // Raw rating 0-100
  
  // Bayesian 50%, Trạng thái 25%, Chất lượng 25%
  return 0.50 * br + 0.25 * status + 0.25 * quality;
}

// Luồng 2: Cấp cứu - Bayesian + Ưu tiên tuyệt đối khoảng cách (proximity)
function scoreEmergency(h) {
  const br = bayes(h) * 20;              // Bayesian rating 0-100
  const status = STATUS[h.status];       // 100/50/10
  const proximity = proximityScore(h.distanceKm); // Gần = cao, Xa = thấp
  
  // Bayesian 30%, Trạng thái 15%, Khoảng cách 55% (ưu tiên tuyệt đối)
  return 0.30 * br + 0.15 * status + 0.55 * proximity;
}

const data = [
  { name: 'BV A', distanceKm: 0.8, status: 'open', rating: 4.6, reviews: 1200 },
  { name: 'BV B', distanceKm: 2.5, status: 'closing', rating: 4.8, reviews: 300 },
  { name: 'BV C', distanceKm: 7.0, status: 'open', rating: 4.2, reviews: 80 },
  { name: 'BV D', distanceKm: 1.2, status: 'closed', rating: 4.9, reviews: 2000 },
];

function rankHospitals(hospitals, scoreFn) {
  const scored = hospitals.map(h => ({ score: scoreFn(h), ...h }));
  scored.sort((a, b) => b.score - a.score);
  return scored.map((x, i) => ({ ...x, rank: i + 1 }));
}

// Endpoint trả về cả 2 luồng để so sánh song song
app.get('/api/hospitals/compare', (req, res) => {
  const regular = rankHospitals(data, scoreRegular);
  const emergency = rankHospitals(data, scoreEmergency);
  res.json({ regular, emergency });
});

// Giữ endpoint cũ để tương thích
app.get('/api/hospitals', (req, res) => {
  const emergency = req.query.emergency === 'true';
  const scoreFn = emergency ? scoreEmergency : scoreRegular;
  const ranked = rankHospitals(data, scoreFn);
  res.json(ranked);
});

app.listen(4000, () => console.log('API on 4000'));
