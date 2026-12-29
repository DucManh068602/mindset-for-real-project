import { useEffect, useState } from 'react';
import { DateTime } from 'luxon';
import { Globe2 } from 'lucide-react';
import { formatOffset } from '../utils/time.js';

export default function LiveClockBar() {
  const [now, setNow] = useState(() => DateTime.utc());

  useEffect(() => {
    const id = setInterval(() => setNow(DateTime.utc()), 1000);
    return () => clearInterval(id);
  }, []);

  const us = now.setZone('America/Los_Angeles');
  const utc = now;
  const vn = now.setZone('Asia/Ho_Chi_Minh');

  const items = [
    {
      label: 'Mỹ (Los Angeles)',
      badge: `${us.offsetNameShort} · ${formatOffset(us)}`,
      time: us.toFormat('HH:mm:ss'),
      date: us.toFormat('dd/MM/yyyy'),
      accent: 'text-sky-700 bg-sky-50 border-sky-200',
    },
    {
      label: 'Hệ thống (UTC)',
      badge: 'Single Source of Truth',
      time: utc.toFormat('HH:mm:ss'),
      date: utc.toFormat('dd/MM/yyyy'),
      accent: 'text-indigo-700 bg-indigo-50 border-indigo-200',
    },
    {
      label: 'Việt Nam (GMT+7)',
      badge: formatOffset(vn),
      time: vn.toFormat('HH:mm:ss'),
      date: vn.toFormat('dd/MM/yyyy'),
      accent: 'text-emerald-700 bg-emerald-50 border-emerald-200',
    },
  ];

  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
      {items.map((item) => (
        <div
          key={item.label}
          className="bg-white border border-slate-200 rounded-xl px-4 py-3 flex items-center justify-between shadow-sm"
        >
          <div>
            <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
              <Globe2 className="w-3.5 h-3.5" />
              <span>{item.label}</span>
            </div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="font-mono text-xl font-semibold text-slate-900 tabular-nums">
                {item.time}
              </span>
              <span className="text-xs text-slate-500 tabular-nums">{item.date}</span>
            </div>
          </div>
          <span className={`text-[11px] font-medium px-2 py-1 rounded-md border ${item.accent}`}>
            {item.badge}
          </span>
        </div>
      ))}
    </div>
  );
}
