const express = require('express');
const router = express.Router();
const Conversation = require('../models/Conversation');
// Import các hàm xử lý key rotation và cache từ service
const { callGeminiAPI, getCachedResponse, cacheResponse, generateCacheKey } = require('../services/geminiKeyRotation');

const SUPPORTED_LANGUAGES = {
  'vi': 'Vietnamese',
  'en': 'English',
  'ja': 'Japanese',
  'ko': 'Korean',
  'zh': 'Chinese',
  'fr': 'French',
  'de': 'German',
  'es': 'Spanish',
  'it': 'Italian',
  'pt': 'Portuguese',
  'ru': 'Russian',
  'ar': 'Arabic',
  'th': 'Thai',
  'id': 'Indonesian',
  'ms': 'Malay',
  'tl': 'Filipino',
  'hi': 'Hindi',
  'bn': 'Bengali',
  'ur': 'Urdu',
  'fa': 'Persian',
  'tr': 'Turkish'
};

// API dịch văn bản (hỗ trợ tự động phát hiện ngôn ngữ nguồn)
router.post('/translate', async (req, res) => {
  try {
    const { sessionId, text, sourceLang, targetLang, context } = req.body;
    
    // Kiểm tra bắt buộc: sessionId, text và targetLang
    if (!sessionId || !text || !targetLang) {
      return res.status(400).json({ error: 'sessionId, text và targetLang là bắt buộc' });
    }

    let conversation = await Conversation.findOne({ sessionId });
    
    if (!conversation) {
      conversation = new Conversation({
        sessionId,
        userId: req.body.userId,
        title: `Translation: ${text.substring(0, 30)}...`,
        messages: [],
        settings: {}
      });
    }

    const sourceLanguage = sourceLang || 'auto';
    const targetLanguage = targetLang;
    
    const sourceLangName = SUPPORTED_LANGUAGES[sourceLanguage] || sourceLanguage;
    const targetLangName = SUPPORTED_LANGUAGES[targetLanguage] || targetLanguage;
    
    // Tạo khóa cache và kiểm tra xem đã có bản dịch chưa
    const cacheKey = generateCacheKey('translate', sourceLanguage, targetLanguage, text);
    const cached = getCachedResponse(cacheKey);
    
    let translation;
    let keyIndexUsed = -1;
    
    // Nếu có cache thì trả về ngay, KHÔNG gọi API
    if (cached) {
      translation = cached;
      keyIndexUsed = -2; // Đánh dấu là lấy từ cache
    } else {
      let prompt;
      
      if (sourceLanguage === 'auto') {
        prompt = `Translate the following text to ${targetLangName}. Detect the source language automatically. Provide only the translation, no explanations:\n\n${text}`;
      } else {
        prompt = `Translate from ${sourceLangName} to ${targetLangName}. ${context ? `Context: ${context}. ` : ''}Provide only the translation, no explanations:\n\n${text}`;
      }
      
      const payload = {
        contents: [{
          parts: [{ text: prompt }]
        }],
        generationConfig: {
          temperature: 0.3,
          maxOutputTokens: 2048,
        }
      };

      // Gọi Gemini API qua dịch vụ key rotation (tự động xoay key nếu bị 429)
      const result = await callGeminiAPI('generateContent', payload, {
        model: process.env.GEMINI_MODEL || 'gemini-2.5-flash'
      });
      
      translation = result.data.candidates[0].content.parts[0].text.trim();
      keyIndexUsed = result.keyIndex;
      
      // Lưu kết quả vào cache (TTL 24 giờ) vì bản dịch ít thay đổi
      cacheResponse(cacheKey, translation, 86400);
    }

    conversation.messages.push({
      role: 'user',
      content: text,
      type: 'translation',
      metadata: {
        sourceLanguage: sourceLanguage,
        targetLanguage: targetLanguage,
        originalText: text,
        translatedText: translation
      }
    });

    conversation.messages.push({
      role: 'assistant',
      content: translation,
      type: 'translation',
      metadata: {
        sourceLanguage: sourceLanguage,
        targetLanguage: targetLanguage,
        originalText: text,
        translatedText: translation
      },
      tokensUsed: estimateTokens(translation),
      keyIndexUsed
    });

    conversation.stats.totalMessages += 2;
    conversation.stats.translations += 1;
    conversation.stats.totalTokens += estimateTokens(text) + estimateTokens(translation);
    
    if (conversation.messages.length === 2) {
      conversation.title = `Translation: ${text.substring(0, 30)}...`;
    }

    await conversation.save();

    res.json({
      translation,
      sourceLanguage: sourceLanguage,
      targetLanguage: targetLanguage,
      sourceLangName,
      targetLangName,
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
    console.error('Translation error:', error);
    res.status(500).json({ 
      error: 'Không thể dịch',
      details: error.message 
    });
  }
});

// API phát hiện ngôn ngữ của văn bản
router.post('/detect-language', async (req, res) => {
  try {
    const { text } = req.body;
    
    if (!text) {
      return res.status(400).json({ error: 'Text is required' });
    }

    const cacheKey = generateCacheKey('detect_lang', text.substring(0, 200));
    const cached = getCachedResponse(cacheKey);
    
    let result;
    
    if (cached) {
      result = cached;
    } else {
      const prompt = `Detect the language of the following text. Respond with only the language code (e.g., "en", "vi", "ja") and the language name:\n\n${text}`;
      
      const payload = {
        contents: [{
          parts: [{ text: prompt }]
        }],
        generationConfig: {
          temperature: 0.1,
          maxOutputTokens: 100,
        }
      };

      // Gọi Gemini API qua dịch vụ key rotation (tự động xoay key nếu bị 429)
      const apiResult = await callGeminiAPI('generateContent', payload, {
        model: process.env.GEMINI_MODEL || 'gemini-2.5-flash'
      });
      
      result = apiResult.data.candidates[0].content.parts[0].text.trim();
      cacheResponse(cacheKey, result, 86400);
    }

    res.json({ detected: result });
  } catch (error) {
    console.error('Language detection error:', error);
    res.status(500).json({ error: 'Failed to detect language' });
  }
});

// API lấy danh sách ngôn ngữ được hỗ trợ
router.get('/languages', (req, res) => {
  res.json({ languages: SUPPORTED_LANGUAGES });
});

// API dịch nhiều văn bản cùng lúc (batch)
router.post('/batch-translate', async (req, res) => {
  try {
    const { sessionId, texts, sourceLang, targetLang } = req.body;
    
    if (!sessionId || !texts || !Array.isArray(texts) || !targetLang) {
      return res.status(400).json({ error: 'sessionId, texts array, and targetLang are required' });
    }

    let conversation = await Conversation.findOne({ sessionId });
    
    if (!conversation) {
      conversation = new Conversation({
        sessionId,
        userId: req.body.userId,
        title: `Batch Translation (${texts.length} items)`,
        messages: [],
        settings: {}
      });
    }

    const translations = [];
    
    for (const text of texts) {
      const cacheKey = generateCacheKey('translate', sourceLang || 'auto', targetLang, text);
      const cached = getCachedResponse(cacheKey);
      
      let translation;
      
      if (cached) {
        translation = cached;
      } else {
        const prompt = `Translate from ${SUPPORTED_LANGUAGES[sourceLang] || sourceLang || 'auto-detect'} to ${SUPPORTED_LANGUAGES[targetLang]}. Provide only the translation:\n\n${text}`;
        
        const payload = {
          contents: [{
            parts: [{ text: prompt }]
          }],
          generationConfig: {
            temperature: 0.3,
            maxOutputTokens: 2048,
          }
        };

        // Gọi Gemini API qua dịch vụ key rotation (tự động xoay key nếu bị 429)
        const result = await callGeminiAPI('generateContent', payload, {
          model: process.env.GEMINI_MODEL || 'gemini-2.5-flash'
        });
        
        translation = result.data.candidates[0].content.parts[0].text.trim();
        cacheResponse(cacheKey, translation, 86400);
      }
      
      translations.push({ original: text, translated: translation });
    }

    conversation.messages.push({
      role: 'user',
      content: `Batch translate ${texts.length} items`,
      type: 'translation',
      metadata: { translations }
    });

    conversation.stats.translations += texts.length;
    await conversation.save();

    res.json({ translations });
  } catch (error) {
    console.error('Batch translation error:', error);
    res.status(500).json({ error: 'Failed to batch translate' });
  }
});

// Ước lượng số token từ văn bản
function estimateTokens(text) {
  return Math.ceil(text.length / 4);
}

module.exports = router;