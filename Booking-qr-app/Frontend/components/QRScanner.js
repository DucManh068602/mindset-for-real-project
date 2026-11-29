const { useState, useEffect } = React;

window.QRScanner = function QRScanner({ ordersDB, latestQR }) {
  const [scanInput, setScanInput] = useState('');
  const [scannerUserId, setScannerUserId] = useState('user_nam');
  const [scanResult, setScanResult] = useState(null);

  // Tự động điền mã QR vừa tạo sang ô quét để tiện test
  useEffect(() => {
    if (latestQR) {
      setScanInput(latestQR);
      setScanResult(null);
    }
  }, [latestQR]);

  const handleScan = (e) => {
    e.preventDefault();

    // 1. Xác thực chữ ký HMAC 1 chiều
    const validOrderId = window.HmacHelper.verifyOrderQR(scanInput.trim());
    if (!validOrderId) {
      setScanResult({
        type: 'error',
        title: 'MÃ QR GIẢ MẠO HOẶC SAI ĐỊNH DẠNG!',
        desc: 'Chữ ký HMAC không khớp. Chặn truy vấn Database.'
      });
      return;
    }

    // 2. Lấy thông tin đơn đặt sân
    const order = ordersDB.find(o => o.id === validOrderId);
    if (!order) {
      setScanResult({
        type: 'error',
        title: 'KHÔNG TÌM THẤY ĐƠN ĐẶT SÂN!',
        desc: `Mã đơn ${validOrderId} không tồn tại trong hệ thống.`
      });
      return;
    }

    // 3. Kiểm tra phân quyền nhóm
    const currentUser = scannerUserId.trim();
    const isAuthorized = order.bookerId === currentUser || order.members.includes(currentUser);
    if (!isAuthorized) {
      setScanResult({
        type: 'error',
        title: 'TỪ CHỐI TRUY CẬP (403 FORBIDDEN)',
        desc: `Tài khoản "${currentUser}" không nằm trong nhóm đặt sân này!`
      });
      return;
    }

    // 4. Kiểm tra điều kiện thời gian
    const now = new Date();
    const earlyAllowedTime = new Date(order.startTime.getTime() - 15 * 60000);

    if (now > order.endTime) {
      setScanResult({
        type: 'error',
        title: 'MÃ QR ĐÃ HẾT HẠN!',
        desc: `Ca đá kết thúc lúc ${order.endTime.toLocaleTimeString()}.`
      });
      return;
    }

    if (now < earlyAllowedTime) {
      const minsToWait = Math.ceil((order.startTime - now) / 60000);
      setScanResult({
        type: 'warning',
        title: 'CHƯA TỚI GIỜ NHẬN SÂN!',
        desc: `Còn ${minsToWait} phút nữa mới tới giờ đá (Mở quét trước 15 phút).`
      });
      return;
    }

    // 5. Kiểm tra cảnh báo còn 1-2 phút cuối
    const remainingMins = Math.ceil((order.endTime - now) / 60000);
    if (remainingMins <= 2) {
      setScanResult({
        type: 'warning',
        title: `CHECK-IN THÀNH CÔNG (SẮP HẾT GIỜ: CÒN ${remainingMins} PHÚT!)`,
        desc: `Chào mừng ${currentUser} vào ${order.courtName}. Lưu ý ca của bạn chỉ còn ${remainingMins} phút!`,
        order
      });
    } else {
      setScanResult({
        type: 'success',
        title: 'CHECK-IN THÀNH CÔNG!',
        desc: `Chào mừng "${currentUser}" vào ${order.courtName}. Thời gian còn lại: ${remainingMins} phút.`,
        order
      });
    }
  };

  return (
    <div className="bg-white p-6 rounded-2xl shadow-md border border-slate-200">
      <h2 className="text-xl font-bold text-slate-800 mb-4 border-b pb-3">
        2. Quét QR Check-in Tại Sân
      </h2>

      <form onSubmit={handleScan} className="space-y-4 text-sm">
        <div>
          <label className="font-semibold text-slate-700 block mb-1">Người đang quét (User ID):</label>
          <div className="flex gap-2 mb-2">
            <button type="button" onClick={() => setScannerUserId('user_manh')} className="px-2 py-1 text-xs bg-slate-200 rounded hover:bg-slate-300">Chủ đơn (user_manh)</button>
            <button type="button" onClick={() => setScannerUserId('user_nam')} className="px-2 py-1 text-xs bg-blue-100 text-blue-700 rounded hover:bg-blue-200">Nhóm (user_nam)</button>
            <button type="button" onClick={() => setScannerUserId('nguoi_la_999')} className="px-2 py-1 text-xs bg-red-100 text-red-700 rounded hover:bg-red-200">Người lạ</button>
          </div>
          <input 
            type="text" required className="w-full p-2 border rounded-lg font-mono"
            value={scannerUserId}
            onChange={e => setScannerUserId(e.target.value)}
          />
        </div>

        <div>
          <label className="font-semibold text-slate-700 block mb-1">Chuỗi QR đọc được:</label>
          <textarea 
            rows="3" required
            placeholder="Dán chuỗi orderId.signature vào đây..."
            className="w-full p-2 border rounded-lg font-mono text-xs"
            value={scanInput}
            onChange={e => setScanInput(e.target.value)}
          />
        </div>

        <button type="submit" className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-lg transition">
          Quét Mã Check-in
        </button>
      </form>

      {scanResult && (
        <div className={`mt-6 p-4 rounded-xl border ${
          scanResult.type === 'success' ? 'bg-emerald-50 border-emerald-300 text-emerald-900' :
          scanResult.type === 'warning' ? 'bg-amber-50 border-amber-300 text-amber-900' :
          'bg-red-50 border-red-300 text-red-900'
        }`}>
          <h4 className="font-bold text-sm">{scanResult.title}</h4>
          <p className="text-xs mt-1 leading-relaxed">{scanResult.desc}</p>
          
          {scanResult.order && (
            <div className="mt-3 pt-3 border-t border-black/10 text-xs space-y-1">
              <p><strong>Mã đơn:</strong> {scanResult.order.id}</p>
              <p><strong>Sân:</strong> {scanResult.order.courtName}</p>
              <p><strong>Nhóm được phép:</strong> {scanResult.order.bookerId}, {scanResult.order.members.join(', ')}</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
};