import React from 'react';
import { ChatProvider } from './context/ChatContext';
import Sidebar from './components/Sidebar';
import ChatArea from './components/ChatArea';
import { Sparkles, Zap } from 'lucide-react';

function App() {
  return (
    <ChatProvider>
      <div className="app">
        <header className="header">
          <div className="header-left">
            <div className="logo" role="button" tabIndex={0}>
              <span className="logo-icon">
                <Sparkles size={20} />
              </span>
              <span>AI Chatbot Unlimited</span>
            </div>
          </div>
          <div className="header-right">
            <div className="key-status">
              <span className="key-status-dot" />
              <span>Key Rotation Active</span>
              <Zap size={12} style={{ color: 'var(--primary)' }} />
            </div>
          </div>
        </header>
        
        <main className="main-content">
          <Sidebar />
          <ChatArea />
        </main>
      </div>
    </ChatProvider>
  );
}

export default App;