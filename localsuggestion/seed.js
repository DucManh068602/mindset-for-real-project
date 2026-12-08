const mongoose = require('mongoose');
const Hospital = require('./models/Hospital');
const data = [
  {name:'BV A',distanceKm:0.8,status:'open',rating:4.6,reviews:1200},
  {name:'BV B',distanceKm:2.5,status:'closing',rating:4.8,reviews:300},
  {name:'BV C',distanceKm:7.0,status:'open',rating:4.2,reviews:80},
  {name:'BV D',distanceKm:1.2,status:'closed',rating:4.9,reviews:2000},
];
const { MongoMemoryServer } = require('mongodb-memory-server');
(async () => {
  const mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
  await Hospital.deleteMany({});
  await Hospital.insertMany(data);
  console.log('seeded');
  process.exit(0);
})();
