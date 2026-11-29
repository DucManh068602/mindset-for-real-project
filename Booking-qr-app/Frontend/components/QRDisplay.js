const { useEffect, useRef } = React;

window.QRDisplay = function QRDisplay({ value, orderId }) {
  const qrRef = useRef(null);

  useEffect(() => {
    if (qrRef.current && value) {
      qrRef.current.innerHTML = "";
      new QRCode(qrRef.current, {
        text: value,
        width: 220,
        height: 220,
        colorDark: "#0f172a",
        colorLight: "#ffffff",
        correctLevel: QRCode.CorrectLevel.H
      });
    }
  }, [value]);

  // Hàm tải ảnh QR về điện thoại/máy tính
  const handleDownloadQR = () => {
    const canvas = qrRef.current?.querySelector('canvas');
    if (!canvas) return;
    
    const imageUrl = canvas.toDataURL("image/png");
    const link = document.createElement('a');
    link.href = imageUrl;
    link.download = `Ve-Dat-San-${orderId || 'QR'}.png`;
    link.click();
  };

  return (
    <div className="flex flex-col items-center gap-3">
      <div ref={qrRef} className="p-4 bg-white rounded-2xl shadow-sm border border-slate-200" />
      <button
        type="button"
        onClick={handleDownloadQR}
        className="px-4 py-2 bg-slate-800 hover:bg-slate-900 text-white text-xs font-semibold rounded-lg flex items-center gap-2 transition"
      >
        ⬇ Tải ảnh mã QR về máy
      </button>
    </div>
  );
};