import React, { useState } from 'react';
import { useChat } from '../context/ChatContext';
import { 
  MessageSquare, 
  Image, 
  Languages, 
  Plus, 
  MessageCircle,
  X,
} from 'lucide-react';

function Sidebar() {
  const { 
    sessions, 
    currentSessionId, 
    selectSession, 
    createNewSession, 
    sidebarOpen, 
    setSidebarOpen,
  } = useChat();

  const [activeMode, setActiveMode] = useState('chat');

  const formatTime = (dateString) => {
    const date = new Date(dateString);
    const now = new Date();
    const diff = now - date;
    
    if (diff < 60000) return 'Just now';
    if (diff < 3600000) return `${Math.floor(diff / 60000)}m ago`;
    if (diff < 86400000) return `${Math.floor(diff / 3600000)}h ago`;
    if (diff < 604800000) return `${Math.floor(diff / 86400000)}d ago`;
    return date.toLocaleDateString();
  };

  return (
    <>
      <div 
        className={`sidebar-overlay ${sidebarOpen ? 'open' : ''}`}
        onClick={() => setSidebarOpen(false)}
      />
      <aside className={`sidebar ${sidebarOpen ? 'open' : ''}`}>
        <div className="sidebar-header">
          <span className="sidebar-title">Conversations</span>
          <div className="sidebar-header-actions">
            <button className="new-chat-btn" onClick={createNewSession}>
              <Plus size={16} />
              New Chat
            </button>
            <button
              className="icon-close"
              onClick={() => setSidebarOpen(false)}
              aria-label="Close sidebar"
            >
              <X size={18} />
            </button>
          </div>
        </div>
        
        <div className="mode-tabs">
          {[
            { id: 'chat', label: 'Chat', icon: MessageSquare },
            { id: 'image', label: 'Image', icon: Image },
            { id: 'translate', label: 'Translate', icon: Languages }
          ].map(mode => {
            const Icon = mode.icon;
            return (
            <button
              key={mode.id}
              className={`mode-tab ${activeMode === mode.id ? 'active' : ''}`}
              onClick={() => {
                setActiveMode(mode.id);
                createNewSession();
              }}
            >
              <Icon size={14} />
              <span>{mode.label}</span>
            </button>
          );
          })}
        </div>

        <div className="sessions-list scrollbar-thin">
          {sessions.length === 0 ? (
            <div style={{ padding: '20px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.875rem' }}>
              No conversations yet
            </div>
          ) : (
            sessions.map(session => (
              <button
                key={session.sessionId}
                className={`session-item ${currentSessionId === session.sessionId ? 'active' : ''}`}
                onClick={() => selectSession(session.sessionId)}
              >
                <div className="session-icon">
                  <MessageCircle size={18} />
                </div>
                <div className="session-info">
                  <div className="session-title">{session.title || 'Untitled'}</div>
                  <div className="session-meta">
                    <span className="session-time">{session.updatedAt ? formatTime(session.updatedAt) : 'New'}</span>
                    <span className="session-message-count">
                      {session.stats?.totalMessages || 0} messages
                    </span>
                  </div>
                </div>
              </button>
            ))
          )}
        </div>
      </aside>
    </>
  );
}

export default Sidebar;