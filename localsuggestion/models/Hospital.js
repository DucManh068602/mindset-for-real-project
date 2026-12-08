const mongoose = require('mongoose');
const hospitalSchema = new mongoose.Schema({
  name: String,
  distanceKm: Number,
  status: String,
  rating: Number,
  reviews: Number,
});
module.exports = mongoose.model('Hospital', hospitalSchema);
