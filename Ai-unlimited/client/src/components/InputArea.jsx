import React, { useRef, useEffect, useState } from 'react';
import { useChat } from '../context/ChatContext';
import { 
  Send, 
  Image as ImageIcon, 
  X, 
  Languages
} from 'lucide-react';

function InputArea() {
  const { 
    sendMessage, 
    translateText,
    selectedImages, 
    setSelectedImages,
    isTyping,
    translation,
    setTranslationField
  } = useChat();
  
  const [inputValue, setInputValue] = useState('');
  const [showTranslation, setShowTranslation] = useState(false);
  const textareaRef = useRef(null);
  const fileInputRef = useRef(null);

  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      textareaRef.current.style.height = Math.min(textareaRef.current.scrollHeight, 200) + 'px';
    }
  }, [inputValue]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!inputValue.trim() && selectedImages.length === 0) return;
    
    const message = inputValue.trim();
    const images = selectedImages;
    
    setInputValue('');
    setSelectedImages([]);
    
    try {
      await sendMessage(message, {}, images);
    } catch (error) {
      console.error('Send failed:', error);
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit(e);
    }
  };

  const handleFileSelect = (e) => {
    const files = Array.from(e.target.files).filter(f => f.type.startsWith('image/'));
    const remaining = 5 - selectedImages.length;
    if (remaining <= 0) return;
    setSelectedImages([...selectedImages, ...files.slice(0, remaining)]);
    e.target.value = '';
  };

  const handleImageClick = () => {
    fileInputRef.current?.click();
  };

  const handleTranslate = async () => {
    if (!translation.sourceText.trim()) return;
    try {
      const result = await translateText(
        translation.sourceText,
        translation.sourceLang,
        translation.targetLang
      );
      setTranslationField({ targetText: result });
    } catch (error) {
      console.error('Translation failed:', error);
    }
  };

  const handleSwapLanguages = () => {
    setTranslationField({
      sourceLang: translation.targetLang,
      targetLang: translation.sourceLang === 'auto' ? 'vi' : translation.sourceLang,
      sourceText: translation.targetText,
      targetText: translation.sourceText
    });
  };

  return (
    <div className="input-area">
      {showTranslation && (
        <div className="translation-panel">
          <div className="translation-header">
            <span className="translation-title">Translation</span>
            <div className="translation-controls">
              <select 
                className="lang-select"
                value={translation.sourceLang}
                onChange={(e) => setTranslationField({ sourceLang: e.target.value })}
              >
                <option value="auto">Auto Detect</option>
                <option value="vi">Vietnamese</option>
                <option value="en">English</option>
                <option value="ja">Japanese</option>
                <option value="ko">Korean</option>
                <option value="zh">Chinese</option>
                <option value="fr">French</option>
                <option value="de">German</option>
                <option value="es">Spanish</option>
              </select>
              <button className="swap-btn" onClick={handleSwapLanguages} title="Swap languages">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M7 16h10"></path>
                  <path d="M17 12v4a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-4"></path>
                  <path d="M17 8h-10"></path>
                  <path d="M7 12V8a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v4"></path>
                </svg>
              </button>
              <select 
                className="lang-select"
                value={translation.targetLang}
                onChange={(e) => setTranslationField({ targetLang: e.target.value })}
              >
                <option value="vi">Vietnamese</option>
                <option value="en">English</option>
                <option value="ja">Japanese</option>
                <option value="ko">Korean</option>
                <option value="zh">Chinese</option>
                <option value="fr">French</option>
                <option value="de">German</option>
                <option value="es">Spanish</option>
              </select>
            </div>
          </div>
          <div className="translation-textareas">
            <div className="translation-box">
              <label className="translation-label">Source Text</label>
              <textarea
                className="translation-textarea"
                value={translation.sourceText}
                onChange={(e) => setTranslationField({ sourceText: e.target.value })}
                placeholder="Enter text to translate..."
              />
            </div>
            <div className="translation-box">
              <label className="translation-label">Translation</label>
              <textarea
                className="translation-textarea"
                value={translation.targetText}
                readOnly
                placeholder="Translation will appear here..."
              />
            </div>
          </div>
          <button 
            className="translate-btn"
            onClick={handleTranslate}
            disabled={translation.isTranslating || !translation.sourceText.trim()}
          >
            {translation.isTranslating ? 'Translating...' : 'Translate'}
          </button>
        </div>
      )}

      <form onSubmit={handleSubmit} className="input-wrapper">
        <input
          type="file"
          ref={fileInputRef}
          accept="image/*"
          multiple
          onChange={handleFileSelect}
          style={{ display: 'none' }}
        />
        
        <div className="input-container">
          <div className="input-row">
            <button
              type="button"
              className="action-btn"
              onClick={handleImageClick}
              title="Upload Image"
              disabled={isTyping}
            >
              <ImageIcon size={20} />
            </button>
            
            <textarea
              ref={textareaRef}
              className="message-input"
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Ask me anything..."
              disabled={isTyping}
              rows={1}
            />
            
            <button
              type="button"
              className={`action-btn ${showTranslation ? 'active' : ''}`}
              onClick={() => setShowTranslation(!showTranslation)}
              title="Translation Panel"
            >
              <Languages size={20} />
            </button>
          </div>
          
          {selectedImages.length > 0 && (
            <div className="image-preview" style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              {selectedImages.map((img, i) => (
                <div key={i} style={{ position: 'relative', display: 'inline-block' }}>
                  <img src={URL.createObjectURL(img)} alt={`Preview ${i + 1}`} style={{ maxWidth: '80px', maxHeight: '80px', borderRadius: '8px' }} />
                  <button
                    type="button"
                    className="remove-image-btn"
                    onClick={() => setSelectedImages(selectedImages.filter((_, j) => j !== i))}
                    title="Remove image"
                    style={{ position: 'absolute', top: '-4px', right: '-4px' }}
                  >
                    <X size={14} />
                  </button>
                </div>
              ))}
              <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', alignSelf: 'center' }}>
                {selectedImages.length}/5 ảnh
              </div>
            </div>
          )}
        </div>
        
        <button
          type="submit"
          className="send-btn"
          disabled={isTyping || (!inputValue.trim() && selectedImages.length === 0)}
          aria-label="Send message"
        >
          <Send size={20} />
        </button>
      </form>
    </div>
  );
}

export default InputArea;