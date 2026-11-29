const { useState } = React;

window.BookingForm = function BookingForm({ onOrderCreated }) {
  const now = new Date();
  const [form, setForm] = useState({
    courtName: 'Sân 5A - Cỏ nhân tạo',
    bookerId: 'user_manh',
    membersText: 'user_nam, user_hung',
    date: now.toISOString().split('T')[0],
    startHour: now.toTimeString().slice(0, 5),
    durationMinutes: 60
  });

  const [createdOrder, setCreatedOrder] = useState(null);
  const [qrString, setQrString] = useState('');

  const handleSubmit = (e) => {
    e.preventDefault();
    const orderId = "ORD_" + Math.floor(100000 + Math.random() * 900000);
    const startTime = new Date(`${form.date}T${form.startHour}:00`);
    const endTime = new Date(startTime.getTime() + Number(form.durationMinutes) * 60000);

    const members = form.membersText
      .split(',')
      .map(s => s.trim())
      .filter(Boolean);

    const newOrder = {
      id: orderId,
      courtName: form.courtName,
      bookerId: form.bookerId.trim(),
      members,
      startTime,
      endTime
    };

    const generatedQR = window.HmacHelper.generateOrderQR(orderId);
    
    setCreatedOrder(newOrder);
    setQrString(generatedQR);
    onOrderCreated(newOrder, generatedQR); // Đẩy dữ liệu lên App.js
  };

  return (
    <div className="bg-white p-6 rounded-2xl shadow-md border border-slate-200">
      <h2 className="text-xl font-bold text-slate-800 mb-4 border-b pb-3">
        1. Trang Đặt Sân (Tạo đơn & Mã QR)
      </h2>

      <form onSubmit={handleSubmit} className="space-y-3 text-sm">
        <div>
          <label className="font-semibold text-slate-700 block mb-1">Chọn sân</label>
          <select 
            className="w-full p-2 border rounded-lg"
            value={form.courtName}
            onChange={e => setForm({...form, courtName: e.target.value})}
          >
            <option>Sân 5A - Cỏ nhân tạo</option>
            <option>Sân 5B - Cỏ nhân tạo</option>
            <option>Sân 7A - Sân lớn</option>
          </select>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="font-semibold text-slate-700 block mb-1">ID Người đặt chính</label>
            <input 
              type="text" required className="w-full p-2 border rounded-lg bg-slate-50"
              value={form.bookerId}
              onChange={e => setForm({...form, bookerId: e.target.value})}
            />
          </div>
          <div>
            <label className="font-semibold text-slate-700 block mb-1">Thành viên nhóm</label>
            <input 
              type="text" placeholder="VD: user_nam, user_hung" className="w-full p-2 border rounded-lg"
              value={form.membersText}
              onChange={e => setForm({...form, membersText: e.target.value})}
            />
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2">
          <div>
            <label className="font-semibold text-slate-700 block mb-1">Ngày</label>
            <input 
              type="date" required className="w-full p-2 border rounded-lg"
              value={form.date}
              onChange={e => setForm({...form, date: e.target.value})}
            />
          </div>
          <div>
            <label className="font-semibold text-slate-700 block mb-1">Giờ bắt đầu</label>
            <input 
              type="time" required className="w-full p-2 border rounded-lg"
              value={form.startHour}
              onChange={e => setForm({...form, startHour: e.target.value})}
            />
          </div>
          <div>
            <label className="font-semibold text-slate-700 block mb-1">Thời lượng</label>
            <select 
              className="w-full p-2 border rounded-lg"
              value={form.durationMinutes}
              onChange={e => setForm({...form, durationMinutes: e.target.value})}
            >
              <option value={2}>2 phút (Test cảnh báo)</option>
              <option value={60}>60 phút</option>
              <option value={90}>90 phút</option>
            </select>
          </div>
        </div>

        <button type="submit" className="w-full py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-lg transition">
          Xác nhận đặt sân & Tạo QR HMAC
        </button>
      </form>

      {createdOrder && (
        <div className="mt-6 p-4 bg-slate-50 rounded-xl border border-slate-200 text-center">
          <span className="px-2.5 py-1 bg-green-100 text-green-700 text-xs font-bold rounded-full">
            ĐẶT SÂN THÀNH CÔNG
          </span>
          <h3 className="font-bold text-slate-800 mt-2">{createdOrder.courtName}</h3>
          <p className="text-xs text-slate-500 mb-3">
            {createdOrder.startTime.toLocaleTimeString()} - {createdOrder.endTime.toLocaleTimeString()}
          </p>
          
          <window.QRDisplay value={qrString} />

          <div className="mt-3 text-left">
            <p className="text-xs font-semibold text-slate-600">Payload QR (orderId.HMAC):</p>
            <code className="block p-2 mt-1 bg-slate-800 text-green-400 text-[11px] rounded break-all">
              {qrString}
            </code>
          </div>
        </div>
      )}
    </div>
  );
};