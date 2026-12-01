import React from 'react';
import { Globe, Sparkles } from 'lucide-react';

function Message({ message, index }) {
  const isUser = message.role === 'user';
  const isError = message.isError;
  const showMeta = message.keyIndexUsed !== undefined && message.keyIndexUsed >= 0;
  
  const formatContent = (content) => {
    return content
      .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
      .replace(/\*(.*?)\*/g, '<em>$1</em>')
      .replace(/`(.*?)`/g, '<code>$1</code>')
      .replace(/\n/g, '<br>');
  };

  return (
    <div className={`message ${isUser ? 'user' : 'assistant'}`}>
      <div className="message-avatar">
        {isUser ? (
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path>
            <circle cx="12" cy="7" r="4"></circle>
          </svg>
        ) : (
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <polygon points="23 7 16 12 23 17 23 7"></polygon>
            <rect x="1" y="5" width="15" height="14" rx="2"></rect>
          </svg>
        )}
      </div>
      
      <div className={`message-content ${isError ? 'error' : ''}`}>
        <div 
          className="message-text"
          dangerouslySetInnerHTML={{ __html: formatContent(message.content) }}
        />
        
        {message.metadata?.images && message.metadata.images.length > 0 ? (
          <div className="message-images">
            {message.metadata.images.map((img, i) => (
              <div className="message-image" key={i}>
                <img src={img.url} alt="" />
              </div>
            ))}
          </div>
        ) : message.metadata?.imageUrl && (
          <div className="message-image">
            <img src={message.metadata.imageUrl} alt="" />
          </div>
        )}
        
        {(showMeta || message.cached) && (
          <div className="message-meta">
            {message.cached && (
              <span style={{ display: 'flex', alignItems: 'center', gap: '4px', color: 'var(--success)' }}>
                <Sparkles size={12} />
                Cached
              </span>
            )}
            {showMeta && (
              <span className="key-badge">
                <Sparkles size={10} />
                Key #{message.keyIndexUsed + 1}
              </span>
            )}
            {message.metadata?.sourceLanguage && message.metadata?.targetLanguage && (
              <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                <Globe size={12} />
                {message.metadata.sourceLanguage} → {message.metadata.targetLanguage}
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export default Message;