const express = require('express');
const router = express.Router();
const multer = require('multer');
const Conversation = require('../models/Conversation');
const { callGeminiVisionAPI, getCachedResponse, cacheResponse, generateCacheKey } = require('../services/geminiKeyRotation');

// Cấu hình upload ảnh (tối đa 1 ảnh, mỗi ảnh ≤ 10MB)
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

// API phân tích ảnh (tải lên 1 ảnh, AI mô tả chi tiết)
router.post('/analyze', upload.single('image'), async (req, res) => {
  try {
    const { sessionId, prompt } = req.body;
    const file = req.file;
    
    if (!sessionId) {
      return res.status(400).json({ error: 'sessionId is required' });
    }
    
    if (!file) {
      return res.status(400).json({ error: 'Image file is required' });
    }

    let conversation = await Conversation.findOne({ sessionId });
    
    if (!conversation) {
      conversation = new Conversation({
        sessionId,
        userId: req.body.userId,
        title: 'Image Analysis',
        messages: [],
        settings: {}
      });
    }
    // Chuyển ảnh thành base64 và lấy loại mime

    const base64Image = bufferToBase64(file.buffer);
    const mimeType = file.mimetype;
    
    // Prompt mặc định nếu người dùng không cung cấp
    const analysisPrompt = prompt || 'Describe this image in detail. What objects, people, text, or scenes do you see?';
    
    const cacheKey = generateCacheKey('image', sessionId, base64Image.substring(0, 100));
    const cached = getCachedResponse(cacheKey);
    // Tạo khóa cache và kiểm tra xem đã có kết quả chưa
    
    let analysis;
    let keyIndexUsed = -1;
    
    if (cached) {
      analysis = cached;
      keyIndexUsed = -2;
    // Nếu có cache thì trả về ngay, KHÔNG gọi API
    } else {
      const payload = {
        contents: [{
          parts: [
            { text: analysisPrompt },
            {
              inline_data: {
                mime_type: mimeType,
                data: base64Image
              }
            }
          ]
        }],
        generationConfig: {
          temperature: 0.4,
          maxOutputTokens: 2048,
        }
      };

      const result = await callGeminiVisionAPI(payload, {
        model: process.env.GEMINI_VISION_MODEL || process.env.GEMINI_MODEL || 'gemini-2.5-flash'
      });
      
      analysis = result.data.candidates[0].content.parts[0].text;
      // Gọi Gemini Vision API qua dịch vụ key rotation (tự động xoay key nếu bị 429)
      keyIndexUsed = result.keyIndex;
      
      cacheResponse(cacheKey, analysis, 3600);
    }

    conversation.messages.push({
      role: 'user',
      content: analysisPrompt,
      type: 'image',
      // Lưu kết quả vào cache (TTL 1 giờ)
      metadata: {
        imageUrl: `data:${mimeType};base64,${base64Image}`,
        imageAnalysis: analysis
      },
      keyIndexUsed
    });

    conversation.messages.push({
      role: 'assistant',
      content: analysis,
      type: 'image',
      metadata: {
        imageAnalysis: analysis
      },
      tokensUsed: estimateTokens(analysis),
      keyIndexUsed
    });

    conversation.stats.totalMessages += 2;
    conversation.stats.imageSearches += 1;
    conversation.stats.totalTokens += estimateTokens(analysisPrompt) + estimateTokens(analysis);
    
    if (conversation.messages.length === 2) {
      conversation.title = `Image Analysis: ${analysis.substring(0, 30)}...`;
    }

    await conversation.save();

    res.json({
      analysis,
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
    console.error('Image analysis error:', error);
    res.status(500).json({ 
      error: 'Không thể phân tích ảnh',
      details: error.message 
    });
  }
});

router.post('/search', async (req, res) => {
// API tìm kiếm ảnh (dựa trên từ khóa, AI mô tả các khái niệm ảnh)
  try {
    const { sessionId, query } = req.body;
    
    if (!sessionId || !query) {
      return res.status(400).json({ error: 'sessionId and query are required' });
    }

    let conversation = await Conversation.findOne({ sessionId });
    
    if (!conversation) {
      conversation = new Conversation({
        sessionId,
        userId: req.body.userId,
        title: `Image Search: ${query.substring(0, 30)}`,
        messages: [],
        settings: {}
      });
    }

    const searchPrompt = `Search for images related to: "${query}". Provide detailed descriptions of what such images would contain, including visual elements, composition, style, and context. Give 5-10 distinct image concepts with descriptions.`;
    
    const cacheKey = generateCacheKey('image_search', sessionId, query);
    const cached = getCachedResponse(cacheKey);
    
    let results;
    let keyIndexUsed = -1;
    
    if (cached) {
      results = cached;
      keyIndexUsed = -2;
    } else {
      const payload = {
        contents: [{
          parts: [{ text: searchPrompt }]
        }],
        generationConfig: {
          temperature: 0.7,
          maxOutputTokens: 2048,
        }
      };

      const result = await callGeminiAPI('generateContent', payload, {
        model: process.env.GEMINI_MODEL || 'gemini-2.5-flash'
      });
      
      results = result.data.candidates[0].content.parts[0].text;
      keyIndexUsed = result.keyIndex;
      
      // Gọi Gemini API qua dịch vụ key rotation (tự động xoay key nếu bị 429)
      cacheResponse(cacheKey, results, 1800);
    }

    conversation.messages.push({
      role: 'user',
      content: `Search images for: ${query}`,
      type: 'image',
      metadata: { imageAnalysis: results }
      // Lưu kết quả vào cache (TTL 30 phút)
    });

    conversation.messages.push({
      role: 'assistant',
      content: results,
      type: 'image',
      metadata: { imageAnalysis: results },
      tokensUsed: estimateTokens(results),
      keyIndexUsed
    });

    conversation.stats.totalMessages += 2;
    conversation.stats.imageSearches += 1;
    conversation.stats.totalTokens += estimateTokens(searchPrompt) + estimateTokens(results);

    await conversation.save();

    res.json({
      results,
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
    console.error('Image search error:', error);
    res.status(500).json({ 
      error: 'Không thể tìm kiếm ảnh',
      details: error.message 
    });
  }
});

// API so sánh ảnh (tải lên ít nhất 2 ảnh, AI tìm điểm giống và khác nhau)
router.post('/compare', upload.array('images', 5), async (req, res) => {
  try {
    const { sessionId, prompt } = req.body;
    const files = req.files;
    
    if (!sessionId || !files || files.length < 2) {
      return res.status(400).json({ error: 'sessionId and at least 2 images are required' });
    }

    let conversation = await Conversation.findOne({ sessionId });
    
    if (!conversation) {
      conversation = new Conversation({
        sessionId,
        userId: req.body.userId,
        title: 'Image Comparison',
        messages: [],
        settings: {}
      });
    }

    const images = files.map(file => ({
      mimeType: file.mimetype,
      data: bufferToBase64(file.buffer)
    }));

    const comparePrompt = prompt || 'Compare these images. What are the similarities and differences? Describe each image and their relationship.';

    const parts = [{ text: comparePrompt }];
    images.forEach(img => {
      parts.push({
        inline_data: {
          mime_type: img.mimeType,
          data: img.data
        }
      });
    });

    const payload = {
      contents: [{ parts }],
      generationConfig: {
        temperature: 0.4,
        maxOutputTokens: 2048,
      }
    };

    const result = await callGeminiVisionAPI(payload, { model: process.env.GEMINI_VISION_MODEL || process.env.GEMINI_MODEL || 'gemini-2.5-flash' });
    const comparison = result.data.candidates[0].content.parts[0].text;
    const keyIndexUsed = result.keyIndex;

    conversation.messages.push({
      role: 'user',
      // Gọi Gemini Vision API qua dịch vụ key rotation (tự động xoay key nếu bị 429)
      content: comparePrompt,
      type: 'image',
      metadata: { imageAnalysis: comparison }
    });

    conversation.messages.push({
      role: 'assistant',
      content: comparison,
      type: 'image',
      metadata: { imageAnalysis: comparison },
      tokensUsed: estimateTokens(comparison),
      keyIndexUsed
    });

    conversation.stats.totalMessages += 2;
    conversation.stats.imageSearches += 1;
    conversation.stats.totalTokens += estimateTokens(comparePrompt) + estimateTokens(comparison);

    await conversation.save();

    res.json({
      comparison,
      conversation: {
        id: conversation._id,
        sessionId: conversation.sessionId,
        title: conversation.title,
        messageCount: conversation.messages.length
      },
      keyIndexUsed
    });
  } catch (error) {
    console.error('Image comparison error:', error);
    res.status(500).json({ 
      error: 'Không thể so sánh ảnh',
      details: error.message 
    });
  }
});

// Ước lượng số token từ văn bản
function estimateTokens(text) {
  return Math.ceil(text.length / 4);
}

module.exports = router;