import React, { createContext, useContext, useReducer, useEffect, useCallback } from 'react';
import { v4 as uuidv4 } from 'uuid';
import { chatAPI, imageAPI, translateAPI, keyStatusAPI } from '../services/api';

const ChatContext = createContext(null);

const initialState = {
  sessions: [],
  currentSessionId: null,
  currentSession: null,
  messages: [],
  isLoading: false,
  isTyping: false,
  error: null,
  sidebarOpen: false,
  selectedImages: [],
  translation: {
    sourceText: '',
    targetText: '',
    sourceLang: 'auto',
    targetLang: 'vi',
    isTranslating: false,
  },
  keyStatus: [],
};

function chatReducer(state, action) {
  switch (action.type) {
    case 'SET_SESSIONS':
      return { ...state, sessions: action.payload };
    case 'SET_CURRENT_SESSION':
      return { 
        ...state, 
        currentSessionId: action.payload?.sessionId || null,
        currentSession: action.payload || null,
        messages: action.payload?.messages || [],
      };
    case 'ADD_MESSAGE':
      return { 
        ...state, 
        messages: [...state.messages, action.payload],
        currentSession: state.currentSession ? {
          ...state.currentSession,
          messages: [...state.currentSession.messages, action.payload]
        } : null
      };
    case 'SET_MESSAGES':
      return { ...state, messages: action.payload };
    case 'SET_LOADING':
      return { ...state, isLoading: action.payload };
    case 'SET_TYPING':
      return { ...state, isTyping: action.payload };
    case 'SET_ERROR':
      return { ...state, error: action.payload };
    case 'TOGGLE_SIDEBAR':
      return { ...state, sidebarOpen: !state.sidebarOpen };
    case 'SET_SIDEBAR_OPEN':
      return { ...state, sidebarOpen: action.payload };
    case 'SET_SELECTED_IMAGES':
      return { ...state, selectedImages: action.payload };
    case 'SET_TRANSLATION_FIELD':
      return { 
        ...state, 
        translation: { ...state.translation, ...action.payload } 
      };
    case 'SET_KEY_STATUS':
      return { ...state, keyStatus: action.payload };
    case 'CLEAR_CURRENT_SESSION':
      return { 
        ...state, 
        currentSessionId: null, 
        currentSession: null, 
        messages: [],
        selectedImages: []
      };
    default:
      return state;
  }
}

export function ChatProvider({ children }) {
  const [state, dispatch] = useReducer(chatReducer, initialState);

  const loadSessions = useCallback(async () => {
    try {
      const response = await chatAPI.getSessions();
      dispatch({ type: 'SET_SESSIONS', payload: response.data.sessions });
    } catch (error) {
      console.error('Failed to load sessions:', error);
    }
  }, []);

  const createNewSession = useCallback(() => {
    const newSessionId = uuidv4();
    localStorage.setItem('sessionId', newSessionId);
    dispatch({ 
      type: 'SET_CURRENT_SESSION', 
      payload: { 
        sessionId: newSessionId, 
        title: 'New Conversation', 
        messages: [],
        stats: { totalMessages: 0, totalTokens: 0, imageSearches: 0, translations: 0 }
      } 
    });
    dispatch({ type: 'SET_SIDEBAR_OPEN', payload: false });
    return newSessionId;
  }, []);

  const selectSession = useCallback(async (sessionId) => {
    dispatch({ type: 'SET_LOADING', payload: true });
    try {
      const response = await chatAPI.getHistory(sessionId);
      const session = response.data.conversation;
      const messages = response.data.messages || [];
      
      localStorage.setItem('sessionId', sessionId);
      dispatch({ 
        type: 'SET_CURRENT_SESSION', 
        payload: { ...session, messages } 
      });
      dispatch({ type: 'SET_SIDEBAR_OPEN', payload: false });
    } catch (error) {
      console.error('Failed to load session:', error);
      dispatch({ type: 'SET_ERROR', payload: 'Failed to load conversation' });
    } finally {
      dispatch({ type: 'SET_LOADING', payload: false });
    }
  }, []);

  const sendMessage = useCallback(async (message, settings = {}, images = []) => {
    const sessionId = state.currentSessionId || localStorage.getItem('sessionId') || createNewSession();
    
    dispatch({ type: 'SET_TYPING', payload: true });
    dispatch({ type: 'SET_ERROR', payload: null });
    
    const userMessage = {
      role: 'user',
      content: message,
      type: 'text',
      _temp: true,
      timestamp: new Date().toISOString()
    };
    dispatch({ type: 'ADD_MESSAGE', payload: userMessage });

    try {
      const response = await chatAPI.send(sessionId, message, settings, images);
      
      dispatch({ type: 'SET_TYPING', payload: false });
      
      const assistantMessage = {
        role: 'assistant',
        content: response.data.response,
        type: 'text',
        keyIndexUsed: response.data.keyIndexUsed,
        cached: response.data.cached,
        timestamp: new Date().toISOString()
      };
      dispatch({ type: 'ADD_MESSAGE', payload: assistantMessage });
      
      if (!state.currentSessionId) {
        const sessionsResponse = await chatAPI.getSessions();
        dispatch({ type: 'SET_SESSIONS', payload: sessionsResponse.data.sessions });
      }
      
      return response.data.response;
    } catch (error) {
      dispatch({ type: 'SET_TYPING', payload: false });
      dispatch({ type: 'SET_ERROR', payload: error.message || 'Failed to send message' });
      
      const errorMessage = {
        role: 'assistant',
        content: 'Sorry, I encountered an error. Please try again.',
        type: 'text',
        isError: true,
        timestamp: new Date().toISOString()
      };
      dispatch({ type: 'ADD_MESSAGE', payload: errorMessage });
      throw error;
    }
  }, [state.currentSessionId, createNewSession]);

  const analyzeImage = useCallback(async (file, prompt) => {
    const sessionId = state.currentSessionId || localStorage.getItem('sessionId') || createNewSession();
    
    dispatch({ type: 'SET_TYPING', payload: true });
    dispatch({ type: 'SET_ERROR', payload: null });
    
    const userMessage = {
      role: 'user',
      content: prompt || 'Analyze this image',
      type: 'image',
      _temp: true,
      timestamp: new Date().toISOString()
    };
    dispatch({ type: 'ADD_MESSAGE', payload: userMessage });

    try {
      const response = await imageAPI.analyze(sessionId, file, prompt);
      
      dispatch({ type: 'SET_TYPING', payload: false });
      dispatch({ type: 'SET_SELECTED_IMAGE', payload: null });
      
      const assistantMessage = {
        role: 'assistant',
        content: response.data.analysis,
        type: 'image',
        metadata: { imageAnalysis: response.data.analysis },
        keyIndexUsed: response.data.keyIndexUsed,
        cached: response.data.cached,
        timestamp: new Date().toISOString()
      };
      dispatch({ type: 'ADD_MESSAGE', payload: assistantMessage });
      
      return response.data.analysis;
    } catch (error) {
      dispatch({ type: 'SET_TYPING', payload: false });
      dispatch({ type: 'SET_ERROR', payload: error.message || 'Failed to analyze image' });
      throw error;
    }
  }, [state.currentSessionId, createNewSession]);

  const searchImages = useCallback(async (query) => {
    const sessionId = state.currentSessionId || localStorage.getItem('sessionId') || createNewSession();
    
    dispatch({ type: 'SET_TYPING', payload: true });
    dispatch({ type: 'SET_ERROR', payload: null });
    
    const userMessage = {
      role: 'user',
      content: `Search images for: ${query}`,
      type: 'image',
      _temp: true,
      timestamp: new Date().toISOString()
    };
    dispatch({ type: 'ADD_MESSAGE', payload: userMessage });

    try {
      const response = await imageAPI.search(sessionId, query);
      
      dispatch({ type: 'SET_TYPING', payload: false });
      
      const assistantMessage = {
        role: 'assistant',
        content: response.data.results,
        type: 'image',
        metadata: { imageAnalysis: response.data.results },
        keyIndexUsed: response.data.keyIndexUsed,
        cached: response.data.cached,
        timestamp: new Date().toISOString()
      };
      dispatch({ type: 'ADD_MESSAGE', payload: assistantMessage });
      
      return response.data.results;
    } catch (error) {
      dispatch({ type: 'SET_TYPING', payload: false });
      dispatch({ type: 'SET_ERROR', payload: error.message || 'Failed to search images' });
      throw error;
    }
  }, [state.currentSessionId, createNewSession]);

  const translateText = useCallback(async (text, sourceLang, targetLang, context) => {
    const sessionId = state.currentSessionId || localStorage.getItem('sessionId') || createNewSession();
    
    dispatch({ type: 'SET_TRANSLATION_FIELD', payload: { isTranslating: true } });
    dispatch({ type: 'SET_ERROR', payload: null });
    
    try {
      const response = await translateAPI.translate(sessionId, text, sourceLang, targetLang, context);
      
      dispatch({ type: 'SET_TRANSLATION_FIELD', payload: { 
        targetText: response.data.translation,
        isTranslating: false 
      }});
      
      return response.data.translation;
    } catch (error) {
      dispatch({ type: 'SET_TRANSLATION_FIELD', payload: { isTranslating: false } });
      dispatch({ type: 'SET_ERROR', payload: error.message || 'Failed to translate' });
      throw error;
    }
  }, [state.currentSessionId, createNewSession]);

  const detectLanguage = useCallback(async (text) => {
    try {
      const response = await translateAPI.detectLanguage(text);
      return response.data.detected;
    } catch (error) {
      console.error('Language detection failed:', error);
      return null;
    }
  }, []);

  const loadKeyStatus = useCallback(async () => {
    try {
      const response = await keyStatusAPI.getStatus();
      dispatch({ type: 'SET_KEY_STATUS', payload: response.data.keyStatus || response.data.keys || [] });
    } catch (error) {
      console.error('Failed to load key status:', error);
    }
  }, []);

  const setSelectedImages = useCallback((images) => {
    dispatch({ type: 'SET_SELECTED_IMAGES', payload: images });
  }, []);

  useEffect(() => {
    const savedSessionId = localStorage.getItem('sessionId');
    if (savedSessionId) {
      selectSession(savedSessionId);
    } else {
      createNewSession();
    }
    loadSessions();
    loadKeyStatus();
  }, [createNewSession, loadKeyStatus, loadSessions, selectSession]);

  const value = {
    ...state,
    sendMessage,
    analyzeImage,
    searchImages,
    translateText,
    detectLanguage,
    createNewSession,
    selectSession,
    loadSessions,
    loadKeyStatus,
    setSidebarOpen: (open) => dispatch({ type: 'SET_SIDEBAR_OPEN', payload: open }),
    setSelectedImages,
  };

  return (
    <ChatContext.Provider value={value}>
      {children}
    </ChatContext.Provider>
  );
}

export function useChat() {
  const context = useContext(ChatContext);
  if (!context) {
    throw new Error('useChat must be used within a ChatProvider');
  }
  return context;
}