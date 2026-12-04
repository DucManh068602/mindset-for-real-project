const express = require('express');
const router = express.Router();
const multer = require('multer');
const Conversation = require('../models/Conversation');
const { callGeminiAPI, getCachedResponse, cacheResponse, generateCacheKey, getKeyStatus } = require('../services/geminiKeyRotation');

// Cấu hình upload ảnh (tối đa 5 ảnh, mỗi ảnh ≤ 10MB)
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (file.mimetype.startsWith('image/')) {
      cb(null, true);
    } else {
      cb(new Error('Only image files are allowed'));
    }
  }
});

// Chuyển buffer ảnh sang base64 để gửi lên Gemini API
function bufferToBase64(buffer) {
  return buffer.toString('base64');
}

// API gửi tin nhắn chat (có thể kèm ảnh)
router.post('/send', upload.array('images', 5), async (req, res) => {
  try {
    const { sessionId, message, settings } = req.body;
    // settings có thể là object (JSON request) hoặc string (FormData request)
    let parsedSettings = {};
    if (settings) {
      if (typeof settings === 'string') {
        try { parsedSettings = JSON.parse(settings); } catch (e) { parsedSettings = {}; }
      } else if (typeof settings === 'object') {
        parsedSettings = settings;
      }
    }
    const images = req.files || [];
    
    // Kiểm tra bắt buộc: phải có sessionId và message
    if (!sessionId || !message) {
      return res.status(400).json({ error: 'sessionId và message là bắt buộc' });
    }

    // Tìm hoặc tạo cuộc trò chuyện mới trong DB
    let conversation = await Conversation.findOne({ sessionId });
    
    if (!conversation) {
      conversation = new Conversation({
        sessionId,
        userId: req.body.userId,
        title: message.substring(0, 50),
        messages: [],
        settings: parsedSettings
      });
    }

    // Tạo khóa cache dựa trên sessionId + nội dung tin nhắn
    const cacheKey = generateCacheKey('chat', sessionId, message);
    const cached = getCachedResponse(cacheKey);
    
    let aiResponse;
    let keyIndexUsed = -1;
    
    // Nếu có cache thì trả về ngay, KHÔNG gọi API Gemini (tiết kiệm key)
    if (cached) {
      aiResponse = cached;
      keyIndexUsed = -2; // Đánh dấu là lấy từ cache
    } else {
      const history = conversation.messages.slice(-10).map(m => ({
        role: m.role,
        parts: m.metadata?.images
          ? [...m.metadata.images.map(img => ({ inline_data: { mime_type: img.mimeType, data: img.data } })), { text: m.content }]
          : [{ text: m.content }]
      }));

      const userParts = [{ text: message }];
      images.forEach(img => {
        userParts.push({
          inline_data: {
            mime_type: img.mimetype,
            data: bufferToBase64(img.buffer)
          }
        });
      });

      const payload = {
        contents: [
          ...history,
          { role: 'user', parts: userParts }
        ],
        generationConfig: {
          temperature: parsedSettings?.temperature || 0.7,
          maxOutputTokens: parsedSettings?.maxTokens || 2048,
        }
      };

      if (parsedSettings?.systemPrompt) {
        payload.systemInstruction = {
          parts: [{ text: parsedSettings.systemPrompt }]
        };
      }

      // Gọi Gemini API qua dịch vụ key rotation (tự động xoay key nếu bị 429)
      const result = await callGeminiAPI('generateContent', payload, {
        model: parsedSettings?.model || process.env.GEMINI_MODEL || 'gemini-2.5-flash'
      });

      const candidates = result.data?.candidates;
      if (!candidates || candidates.length === 0) {
        throw new Error('Gemini API returned no response. Please try again.');
      }
      aiResponse = candidates[0].content?.parts?.[0]?.text || '';
      if (!aiResponse) {
        throw new Error('Gemini API returned an empty response. Please try again.');
      }
      keyIndexUsed = result.keyIndex;

      // Lưu kết quả vào cache (TTL 30 phút) để lần sau không gọi lại API
      cacheResponse(cacheKey, aiResponse, 1800);
    }

    // Lưu tin nhắn của người dùng vào cuộc trò chuyện
    const userMessage = {
      role: 'user',
      content: message,
      type: images.length > 0 ? 'image' : 'text',
    };
    if (images.length > 0) {
      userMessage.metadata = {
        images: images.map(img => ({
          mimeType: img.mimetype,
          data: bufferToBase64(img.buffer),
          url: `data:${img.mimetype};base64,${bufferToBase64(img.buffer)}`
        }))
      };
    }

    conversation.messages.push(userMessage);

    // Lưu tin nhắn trả lời của AI (kèm index của key đã dùng)
    conversation.messages.push({
      role: 'assistant',
      content: aiResponse,
      type: images.length > 0 ? 'image' : 'text',
      tokensUsed: estimateTokens(aiResponse),
      keyIndexUsed
    });

    // Cập nhật thống kê cuộc trò chuyện
    conversation.stats.totalMessages += 2;
    conversation.stats.totalTokens += estimateTokens(message) + estimateTokens(aiResponse);
    
    if (conversation.messages.length === 2) {
      conversation.title = message.substring(0, 50);
    }

    // Lưu cuộc trò chuyện vào DB
    await conversation.save();

    // Trả về phản hồi cho client
    res.json({
      response: aiResponse,
      conversation: {
        id: conversation._id,
        sessionId: conversation.sessionId,
        title: conversation.title,
        messageCount: conversation.messages.length
      },
      keyIndexUsed,
      cached: !!cached
    });
  } catch (error) {
    console.error('Chat error:', error);
    res.status(500).json({ 
      error: 'Không thể tạo phản hồi',
      details: error.message 
    });
  }
});

// Lấy lịch sử chat theo sessionId
router.get('/history/:sessionId', async (req, res) => {
  try {
    const { sessionId } = req.params;
    const { limit = 50, offset = 0 } = req.query;
    
    const conversation = await Conversation.findOne({ sessionId });
    
    if (!conversation) {
      return res.json({ messages: [], conversation: null });
    }
    
    res.json({
      conversation: {
        id: conversation._id,
        sessionId: conversation.sessionId,
        title: conversation.title,
        stats: conversation.stats
      },
      messages: conversation.messages
    });
  } catch (error) {
    console.error('History error:', error);
    res.status(500).json({ error: 'Failed to fetch history' });
  }
});

// Lấy danh sách phiên chat
router.get('/sessions', async (req, res) => {
  try {
    const { userId, limit = 20 } = req.query;
    const query = userId ? { userId } : {};
    
    const sessions = await Conversation.find(query)
      .select('sessionId title updatedAt stats')
      .sort({ updatedAt: -1 })
      .limit(parseInt(limit));
    
    res.json({ sessions });
  } catch (error) {
    console.error('Sessions error:', error);
    res.status(500).json({ error: 'Failed to fetch sessions' });
  }
});

// Xóa một phiên chat
router.delete('/session/:sessionId', async (req, res) => {
  try {
    await Conversation.deleteOne({ sessionId: req.params.sessionId });
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: 'Failed to delete session' });
  }
});

// Cập nhật tiêu đề phiên chat
router.put('/session/:sessionId', async (req, res) => {
  try {
    const { title, settings } = req.body;
    const conversation = await Conversation.findOneAndUpdate(
      { sessionId: req.params.sessionId },
      { $set: { title, settings } },
      { new: true }
    );
    res.json({ conversation });
  } catch (error) {
    res.status(500).json({ error: 'Failed to update session' });
  }
});

// Ước lượng số token từ văn bản
function estimateTokens(text) {
  return Math.ceil(text.length / 4);
}

// API xem trạng thái các key Gemini (để giám sát rate limit)
router.get('/key-status', (req, res) => {
  res.json({ keyStatus: getKeyStatus() });
});

module.exports = router;