const SECRET_KEY = "BI_MAT_SAN_BONG_2026";

window.HmacHelper = {
  // Tạo chuỗi QR: orderId.signature
  generateOrderQR(orderId) {
    const signature = CryptoJS.HmacSHA256(orderId, SECRET_KEY).toString(CryptoJS.enc.Hex);
    return `${orderId}.${signature}`;
  },

  // Kiểm tra chữ ký 1 chiều O(1) trước khi tìm trong DB
  verifyOrderQR(qrString) {
    if (!qrString || typeof qrString !== 'string' || !qrString.includes('.')) {
      return null;
    }
    const [orderId, providedSig] = qrString.split('.');
    const expectedSig = CryptoJS.HmacSHA256(orderId, SECRET_KEY).toString(CryptoJS.enc.Hex);
    
    return providedSig === expectedSig ? orderId : null;
  }
};