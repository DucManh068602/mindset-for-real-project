import axios from 'axios';

// Dev: Vite proxy /api -> http://localhost:5000 (xem vite.config.js).
// Prod: đặt VITE_API_BASE_URL=https://api.example.com/api khi build.
const API_BASE = import.meta.env.VITE_API_BASE_URL || '/api';

/**
 * Lấy message lỗi dễ hiểu: lỗi từ server (err.response) hay lỗi mạng
 * (server chưa chạy / proxy chết) — trước đây chỉ hiện "Đăng nhập thất bại".
 */
export const getApiErrorMessage = (err, fallback = 'Có lỗi xảy ra') => {
  if (err?.response?.data?.error) return err.response.data.error;
  if (err?.response?.status) return `Lỗi server (${err.response.status})`;
  if (err?.request) return 'Không kết nối được server. Hãy chắc chắn server đang chạy ở port 5000.';
  return err?.message || fallback;
};

export const getAuthHeaders = (token) => {
  const t = token || localStorage.getItem('token');
  return t ? { Authorization: `Bearer ${t}` } : {};
};

/* ========== Seat APIs ========== */

export const lockSeat = async (seatId, price, token) => {
  const response = await axios.post(
    `${API_BASE}/bookings/lock`,
    { seatId, price },
    { headers: getAuthHeaders(token) }
  );
  return response.data;
};

export const payForSeat = async (seatId, paymentMethod = 'credit_card', token) => {
  const response = await axios.post(
    `${API_BASE}/bookings/pay`,
    { seatId, paymentMethod },
    { headers: getAuthHeaders(token) }
  );
  return response.data;
};

export const getBookingStatus = async (seatId, token) => {
  const response = await axios.get(`${API_BASE}/bookings/status/${seatId}`, {
    headers: getAuthHeaders(token),
  });
  return response.data;
};

export const getAllSeats = async (token) => {
  const response = await axios.get(`${API_BASE}/bookings/seats`, {
    headers: getAuthHeaders(token),
  });
  return response.data;
};

/* ========== Auth APIs ========== */

export const register = async (username, email, password) => {
  const response = await axios.post(`${API_BASE}/auth/register`, {
    username: username.trim(),
    email: email.trim().toLowerCase(),
    password,
  });
  return response.data;
};

export const login = async (email, password) => {
  const response = await axios.post(`${API_BASE}/auth/login`, {
    email: email.trim().toLowerCase(),
    password,
  });
  return response.data;
};

export const getMe = async (token) => {
  const response = await axios.get(`${API_BASE}/auth/me`, {
    headers: getAuthHeaders(token),
  });
  return response.data;
};

export const updateUser = async (token, updates) => {
  const response = await axios.put(`${API_BASE}/auth/update`, updates, {
    headers: getAuthHeaders(token),
  });
  return response.data;
};
