const { useState } = React;

window.App = function App() {
  const [ordersDB, setOrdersDB] = useState([]);
  const [latestQR, setLatestQR] = useState('');

  const handleOrderCreated = (newOrder, qrString) => {
    setOrdersDB(prev => [...prev, newOrder]);
    setLatestQR(qrString);
  };

  return (
    <div className="max-w-5xl mx-auto grid grid-cols-1 md:grid-cols-2 gap-8">
      <window.BookingForm onOrderCreated={handleOrderCreated} />
      <window.QRScanner ordersDB={ordersDB} latestQR={latestQR} />
    </div>
  );
};