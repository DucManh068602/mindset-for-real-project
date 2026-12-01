process.noDeprecation = true;
require('dotenv').config();
const express = require('express');
const cors = require('cors');
const mongoose = require('mongoose');
const chatRoutes = require('./routes/chat');
const imageRoutes = require('./routes/image');
const translateRoutes = require('./routes/translate');
const keyRoutes = require('./routes/keys');
const { initializeKeyRotation } = require('./services/geminiKeyRotation');

const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/ai-chatbot')
.then(async () => {
  console.log('MongoDB connected');
  await initializeKeyRotation();
})
.catch(err => console.error('MongoDB connection error:', err));

app.use('/api/chat', chatRoutes);
app.use('/api/image', imageRoutes);
app.use('/api/translate', translateRoutes);
app.use('/api/keys', keyRoutes);

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});