import { useState, useEffect } from 'react';
import { Ambulance, ClipboardList, Loader2, AlertTriangle } from 'lucide-react';

const STATUS_LABELS = {
  open: { text: 'Đang mở', class: 'bg-green-500/20 text-green-400' },
  closing: { text: 'Sắp đóng', class: 'bg-yellow-500/20 text-yellow-400' },
  closed: { text: 'Đã đóng', class: 'bg-red-500/20 text-red-400' },
};

function HospitalCard({ hospital, isEmergency }) {
  const status = STATUS_LABELS[hospital.status] || STATUS_LABELS.closed;
  const score = typeof hospital.score === 'number' ? hospital.score.toFixed(1) : '—';
  return (
    <div
      className={`p-4 rounded-xl transition shadow-md backdrop-blur ${
        isEmergency
          ? 'bg-red-950/40 border border-red-800/60 hover:border-red-500'
          : 'bg-slate-800/60 border border-slate-700 hover:border-blue-500'
      }`}
    >
      <div className="flex justify-between items-start gap-2">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-lg font-semibold text-white">{hospital.name}</h3>
            <span className="px-2 py-0.5 rounded text-xs font-bold bg-slate-700 text-slate-300">#{hospital.rank}</span>
          </div>
          <p className="text-slate-300 text-sm mt-1">
            <span className={isEmergency ? 'font-bold text-red-300' : 'font-medium text-blue-300'}>
              {hospital.distanceKm} km
            </span>{' '}
            · {hospital.rating}★ · {hospital.reviews} đánh giá
            · Score: {score}
          </p>
        </div>
        <span className={`px-2.5 py-1 rounded-full text-xs font-bold shrink-0 ${status.class}`}>
          {status.text}
        </span>
      </div>
    </div>
  );
}

function HospitalColumn({ title, subtitle, hospitals, isEmergency, icon: Icon }) {
  return (
    <div className="flex-1 min-w-0">
      <div
        className={`rounded-2xl border backdrop-blur h-full flex flex-col overflow-hidden ${
          isEmergency
            ? 'bg-red-950/20 border-red-600/60 shadow-lg shadow-red-900/30'
            : 'bg-slate-800/80 border-blue-800/50 shadow-lg shadow-blue-900/20'
        }`}
      >
        <div
          className={`p-4 border-b flex items-center gap-3 ${
            isEmergency
              ? 'bg-gradient-to-r from-red-600 to-red-700 border-red-500/40 text-white'
              : 'bg-gradient-to-r from-blue-600 to-indigo-600 border-blue-500/40 text-white'
          }`}
        >
          <div className="w-10 h-10 rounded-lg bg-white/20 flex items-center justify-center shrink-0">
            <Icon className="size-6 text-white" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-white uppercase tracking-wide">{title}</h2>
            <p className="text-white/90 text-xs">{subtitle}</p>
          </div>
        </div>
        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {hospitals.map((h) => (
            <HospitalCard key={h._id || h.name} hospital={h} isEmergency={isEmergency} />
          ))}
        </div>
      </div>
    </div>
  );
}

export default function App() {
  const [data, setData] = useState({ regular: [], emergency: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    setLoading(true);
    setError(null);
    fetch('/api/hospitals/compare')
      .then(r => {
        if (!r.ok) throw new Error('Failed to fetch');
        return r.json();
      })
      .then(d => {
        setData(d);
        setLoading(false);
      })
      .catch(err => {
        setError(err.message);
        setLoading(false);
      });
  }, []);

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-900 to-slate-800 flex items-center justify-center">
        <div className="text-center">
          <Loader2 className="animate-spin h-12 w-12 text-cyan-500 mx-auto mb-4" />
          <p className="text-slate-400 text-lg">Đang tải dữ liệu so sánh...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-900 to-slate-800 flex items-center justify-center p-8">
        <div className="bg-red-500/20 border border-red-500/50 rounded-2xl p-8 text-center max-w-md">
          <AlertTriangle className="text-red-400 mx-auto mb-3 size-8" />
          <h3 className="text-red-400 text-xl font-bold mb-2">Không thể tải dữ liệu</h3>
          <p className="text-slate-400 mb-4">{error}</p>
          <p className="text-slate-500 text-sm">Đảm bảo backend đang chạy tại cổng 4000</p>
        </div>
      </div>
    );
  }

  const { regular, emergency } = data;

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 p-4 md:p-6">
      <div className="max-w-7xl mx-auto">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <HospitalColumn
            title="Cấp Cứu"
            subtitle="Bayesian 30% · Trạng thái 15% · Khoảng cách 55% (ưu tiên gần)"
            hospitals={emergency}
            isEmergency={true}
            icon={Ambulance}
          />
          <HospitalColumn
            title="Khám Thường"
            subtitle="Bayesian 40% · Trạng thái 20% · Khoảng cách 40%"
            hospitals={regular}
            isEmergency={false}
            icon={ClipboardList}
          />
        </div>
      </div>
    </div>
  );
}