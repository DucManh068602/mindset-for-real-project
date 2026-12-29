import { useState } from 'react';
import { ArrowRight, Clock, Globe, MapPin, Search } from 'lucide-react';
import { getInitials, shortCity } from '../utils/time.js';

export default function ExpertsView({ experts, viewerTimezone, onSelectExpert }) {
  const [query, setQuery] = useState('');
  const [specialty, setSpecialty] = useState('all');

  const specialties = ['all', ...Array.from(new Set(experts.map((e) => e.specialty).filter(Boolean)))];

  const filtered = experts.filter((e) => {
    const matchSpec = specialty === 'all' || e.specialty === specialty;
    const q = query.trim().toLowerCase();
    const matchQuery =
      !q ||
      e.name.toLowerCase().includes(q) ||
      (e.headline || '').toLowerCase().includes(q) ||
      (e.specialty || '').toLowerCase().includes(q);
    return matchSpec && matchQuery;
  });

  return (
    <div className="space-y-6">
      {/* Subtle hero */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Đặt lịch với chuyên gia
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Mọi khung giờ đều tự động hiển thị theo múi giờ của bạn:{' '}
            <span className="font-medium text-slate-700">{viewerTimezone}</span>
          </p>
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Tìm chuyên gia, lĩnh vực..."
            className="w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
          />
        </div>
      </div>

      {/* Category pills */}
      <div className="flex flex-wrap gap-2">
        {specialties.map((spec) => (
          <button
            key={spec}
            type="button"
            onClick={() => setSpecialty(spec)}
            className={`px-3.5 py-1.5 rounded-full text-xs font-medium border transition ${
              specialty === spec
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300'
            }`}
          >
            {spec === 'all' ? 'Tất cả lĩnh vực' : spec}
          </button>
        ))}
      </div>

      {/* Expert cards */}
      {filtered.length === 0 ? (
        <div className="bg-white border border-dashed border-slate-200 rounded-2xl p-12 text-center text-sm text-slate-500">
          Không tìm thấy chuyên gia phù hợp.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((expert) => (
            <div
              key={expert.id}
              className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col justify-between hover:border-slate-300 hover:shadow-sm transition"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div
                      className={`w-12 h-12 rounded-full ${expert.avatarColor || 'bg-slate-800'} text-white font-semibold flex items-center justify-center shrink-0`}
                    >
                      {getInitials(expert.name)}
                    </div>
                    <div>
                      <h3 className="text-sm font-semibold text-slate-900">{expert.name}</h3>
                      <span className="inline-block text-[11px] font-medium text-slate-500">
                        {expert.specialty}
                      </span>
                    </div>
                  </div>
                </div>

                <p className="text-xs font-medium text-slate-800 mt-4 leading-relaxed">
                  {expert.headline}
                </p>
                <p className="text-xs text-slate-500 mt-1.5 line-clamp-2 leading-relaxed">
                  {expert.bio}
                </p>

                <div className="mt-4 space-y-1.5 text-[11px] text-slate-500">
                  {expert.locationLabel && (
                    <div className="flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-slate-400" />
                      <span>{expert.locationLabel}</span>
                    </div>
                  )}
                  <div className="flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-slate-400" />
                    <span>
                      Làm việc {expert.workingHours?.start || '09:00'}–{expert.workingHours?.end || '18:00'} ({shortCity(expert.timezone)})
                    </span>
                  </div>
                </div>
              </div>

              <div className="mt-5 pt-4 border-t border-slate-100 flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-900">
                  {expert.hourlyRateLabel || 'Miễn phí'}
                </span>
                <button
                  type="button"
                  onClick={() => onSelectExpert(expert)}
                  className="inline-flex items-center gap-1.5 text-xs font-medium px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white transition"
                >
                  Đặt lịch
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
