const mongoose = require('mongoose');

const messageSchema = new mongoose.Schema({
  role: {
    type: String,
    enum: ['user', 'assistant', 'system'],
    required: true
  },
  content: {
    type: String,
    required: true
  },
  type: {
    type: String,
    enum: ['text', 'image', 'translation'],
    default: 'text'
  },
  metadata: {
    imageUrl: String,
    imageAnalysis: String,
    sourceLanguage: String,
    targetLanguage: String,
    originalText: String,
    translatedText: String
  },
  tokensUsed: {
    type: Number,
    default: 0
  },
  keyIndexUsed: {
    type: Number,
    default: -1
  }
}, { timestamps: true });

const conversationSchema = new mongoose.Schema({
  sessionId: {
    type: String,
    required: true,
    index: true
  },
  userId: {
    type: String,
    index: true
  },
  title: {
    type: String,
    default: 'New Conversation'
  },
  messages: [messageSchema],
  settings: {
    model: {
      type: String,
      default: process.env.GEMINI_MODEL || 'gemini-2.5-flash'
    },
    temperature: {
      type: Number,
      default: 0.7
    },
    maxTokens: {
      type: Number,
      default: 2048
    },
    systemPrompt: String
  },
  stats: {
    totalMessages: {
      type: Number,
      default: 0
    },
    totalTokens: {
      type: Number,
      default: 0
    },
    imageSearches: {
      type: Number,
      default: 0
    },
    translations: {
      type: Number,
      default: 0
    }
  }
}, { timestamps: true });

conversationSchema.index({ sessionId: 1, updatedAt: -1 });
conversationSchema.index({ userId: 1, updatedAt: -1 });

module.exports = mongoose.model('Conversation', conversationSchema);