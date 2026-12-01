const express = require('express');
const router = express.Router();
const multer = require('multer');
const Conversation = require('../models/Conversation');
const { callGeminiAPI, getCachedResponse, cacheResponse, generateCacheKey, getKeyStatus } = require('../services/geminiKeyRotation');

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

function bufferToBase64(buffer) {
  return buffer.toString('base64');
}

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
    
    if (!sessionId || !message) {
      return res.status(400).json({ error: 'sessionId and message are required' });
    }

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

    const cacheKey = generateCacheKey('chat', sessionId, message);
    const cached = getCachedResponse(cacheKey);
    
    let aiResponse;
    let keyIndexUsed = -1;
    
    if (cached) {
      aiResponse = cached;
      keyIndexUsed = -2;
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

      cacheResponse(cacheKey, aiResponse, 1800);
    }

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

    conversation.messages.push({
      role: 'assistant',
      content: aiResponse,
      type: images.length > 0 ? 'image' : 'text',
      tokensUsed: estimateTokens(aiResponse),
      keyIndexUsed
    });

    conversation.stats.totalMessages += 2;
    conversation.stats.totalTokens += estimateTokens(message) + estimateTokens(aiResponse);
    
    if (conversation.messages.length === 2) {
      conversation.title = message.substring(0, 50);
    }

    await conversation.save();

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
      error: 'Failed to generate response',
      details: error.message 
    });
  }
});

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

router.delete('/session/:sessionId', async (req, res) => {
  try {
    await Conversation.deleteOne({ sessionId: req.params.sessionId });
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: 'Failed to delete session' });
  }
});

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

function estimateTokens(text) {
  return Math.ceil(text.length / 4);
}

router.get('/key-status', (req, res) => {
  res.json({ keyStatus: getKeyStatus() });
});

module.exports = router;