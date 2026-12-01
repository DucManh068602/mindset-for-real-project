import React, { useRef, useEffect } from 'react';
import { useChat } from '../context/ChatContext';
import Message from './Message';
import TypingIndicator from './TypingIndicator';
import InputArea from './InputArea';
import { Menu, Sparkles, Info, X } from 'lucide-react';

function ChatArea() {
  const { 
    messages, 
    currentSession, 
    isTyping, 
    error,
    sidebarOpen,
    setSidebarOpen,
    createNewSession
  } = useChat();
  
  const messagesEndRef = useRef(null);
  const messagesContainerRef = useRef(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isTyping]);

  if (!currentSession) {
    return (
      <div className="chat-area">
        <div className="empty-state">
          <div className="empty-state-icon">
            <Sparkles size={40} />
          </div>
          <h2 className="empty-state-title">Welcome to AI Chatbot</h2>
          <p className="empty-state-text">
            Start a new conversation to chat, analyze images, or translate text.
            Powered by Gemini with unlimited key rotation.
          </p>
        </div>
        <InputArea />
      </div>
    );
  }

  return (
    <div className="chat-area">
      <header className="chat-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <button 
            className="icon-btn" 
            onClick={() => setSidebarOpen(true)}
            aria-label="Open sidebar"
          >
            <Menu size={20} />
          </button>
          <div>
            <h1 className="chat-title">{currentSession.title || 'New Conversation'}</h1>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
              {currentSession.stats?.totalMessages || 0} messages • 
              {currentSession.stats?.totalTokens || 0} tokens
            </div>
          </div>
        </div>
        <div className="chat-actions">
          <button className="icon-btn" title="Session info">
            <Info size={20} />
          </button>
          <button className="icon-btn" onClick={createNewSession} title="New chat">
            <Sparkles size={20} />
          </button>
        </div>
      </header>

      {error && (
        <div style={{ 
          padding: '12px 24px', 
          background: 'var(--error)', 
          color: 'white', 
          display: 'flex', 
          alignItems: 'center', 
          justifyContent: 'space-between',
          fontSize: '0.875rem'
        }}>
          <span>{error}</span>
          <button onClick={() => window.dispatchEvent(new Event('clear-error'))} style={{ background: 'none', border: 'none', color: 'white', cursor: 'pointer' }}>
            <X size={20} />
          </button>
        </div>
      )}

      <div 
        className="messages-container scrollbar-thin" 
        ref={messagesContainerRef}
        role="log"
        aria-live="polite"
      >
        {messages.map((message, index) => (
          <Message key={`${message._id || index}-${message.timestamp}`} message={message} index={index} />
        ))}
        
        {isTyping && <TypingIndicator />}
        
        <div ref={messagesEndRef} />
      </div>

      <InputArea />
    </div>
  );
}

export default ChatArea;