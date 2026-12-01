import axios from 'axios';

const api = axios.create({
  baseURL: '/api',
  timeout: 120000,
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.request.use(
  (config) => {
    const sessionId = localStorage.getItem('sessionId');
    if (sessionId && !config.headers['X-Session-ID']) {
      config.headers['X-Session-ID'] = sessionId;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      localStorage.removeItem('sessionId');
      window.location.reload();
    }
    return Promise.reject(error);
  }
);

export const chatAPI = {
  send: (sessionId, message, settings, images = []) => {
    if (images && images.length > 0) {
      const formData = new FormData();
      formData.append('sessionId', sessionId);
      formData.append('message', message);
      if (settings) formData.append('settings', JSON.stringify(settings));
      images.forEach((image) => formData.append('images', image));
      return api.post('/chat/send', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
    }
    return api.post('/chat/send', { sessionId, message, settings });
  },
  
  getHistory: (sessionId, limit, offset) =>
    api.get(`/chat/history/${sessionId}`, { params: { limit, offset } }),
  
  getSessions: (userId, limit) =>
    api.get('/chat/sessions', { params: { userId, limit } }),
  
  deleteSession: (sessionId) =>
    api.delete(`/chat/session/${sessionId}`),
  
  updateSession: (sessionId, data) =>
    api.put(`/chat/session/${sessionId}`, data),
};

export const imageAPI = {
  analyze: (sessionId, file, prompt) => {
    const formData = new FormData();
    formData.append('sessionId', sessionId);
    formData.append('image', file);
    if (prompt) formData.append('prompt', prompt);
    return api.post('/image/analyze', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
  },
  
  search: (sessionId, query) =>
    api.post('/image/search', { sessionId, query }),
  
  compare: (sessionId, files, prompt) => {
    const formData = new FormData();
    formData.append('sessionId', sessionId);
    files.forEach(file => formData.append('images', file));
    if (prompt) formData.append('prompt', prompt);
    return api.post('/image/compare', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
  },
};

export const translateAPI = {
  translate: (sessionId, text, sourceLang, targetLang, context) =>
    api.post('/translate/translate', { sessionId, text, sourceLang, targetLang, context }),
  
  detectLanguage: (text) =>
    api.post('/translate/detect-language', { text }),
  
  getLanguages: () =>
    api.get('/translate/languages'),
  
  batchTranslate: (sessionId, texts, sourceLang, targetLang) =>
    api.post('/translate/batch-translate', { sessionId, texts, sourceLang, targetLang }),
};

export const healthAPI = {
  check: () => api.get('/health'),
};

export const keyStatusAPI = {
  getStatus: () => api.get('/chat/key-status'),
  resetKey: (index) => api.post('/chat/reset-key', { index }),
};

export default api;