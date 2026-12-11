const mongoose = require('mongoose');
const Hospital = require('./models/Hospital');
const { MongoMemoryServer } = require('mongodb-memory-server');

const data = [
  { name: 'BV A', distanceKm: 0.8, status: 'open', rating: 4.6, reviews: 1200 },
  { name: 'BV B', distanceKm: 2.5, status: 'closing', rating: 4.8, reviews: 300 },
  { name: 'BV C', distanceKm: 7.0, status: 'open', rating: 4.2, reviews: 80 },
  { name: 'BV D', distanceKm: 1.2, status: 'closed', rating: 4.9, reviews: 2000 },
];

// Seed dữ liệu mẫu vào MongoDB.
// - Nếu truyền uri → kết nối đến URI đó (local/Atlas).
// - Nếu không → tạo MongoMemoryServer trong RAM (demo, dữ liệu tồn tại trong suốt vòng đời process).
async function seed(uri) {
  let mongod;
  try {
    if (uri) {
      await mongoose.connect(uri);
    } else {
      mongod = await MongoMemoryServer.create();
      await mongoose.connect(mongod.getUri());
    }
    await Hospital.deleteMany({});
    await Hospital.insertMany(data);
    console.log(`Seeded ${data.length} hospitals`);
  } finally {
    await mongoose.disconnect();
    if (mongod) await mongod.stop();
  }
}

// Chạy standalone: node seed.js [MONGODB_URI]
if (require.main === module) {
  seed(process.env.MONGODB_URI)
    .then(() => process.exit(0))
    .catch(err => {
      console.error('Seed failed:', err);
      process.exit(1);
    });
}

module.exports = { seed };
