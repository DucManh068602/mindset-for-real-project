import { Bell, MailCheck, UserRound } from 'lucide-react';
import { formatUtcIsoReadable } from '../utils/time.js';

export default function NotificationPanel({ notifications }) {
  if (!notifications.length) {
    return (
      <div className="bg-white border border-dashed border-slate-300 rounded-2xl p-10 text-center space-y-2">
        <Bell className="w-8 h-8 text-slate-300 mx-auto" />
        <p className="text-sm font-medium text-slate-700">Chưa có thông báo nhắc nhở nào được gửi</p>
        <p className="text-xs text-slate-500 max-w-md mx-auto">
          Bấm nút <strong>&quot;Test nhắc nhở&quot;</strong> trên bất kỳ lịch hẹn nào (hoặc tạo lịch cách hiện tại 16 phút) để xem hệ thống bắn đồng thời 2 thông báo theo đúng múi giờ của Khách và Chuyên gia.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {notifications.map((n) => {
        const isClient = n.recipientRole === 'client';
        return (
          <div
            key={n._id}
            className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm flex items-start gap-3.5"
          >
            <div
              className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                isClient ? 'bg-sky-50 text-sky-600' : 'bg-emerald-50 text-emerald-600'
              }`}
            >
              <MailCheck className="w-4 h-4" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs">
                  <span
                    className={`inline-flex items-center gap-1 font-medium px-2 py-0.5 rounded-full ${
                      isClient ? 'bg-sky-100 text-sky-800' : 'bg-emerald-100 text-emerald-800'
                    }`}
                  >
                    <UserRound className="w-3 h-3" />
                    {isClient ? 'Khách hàng' : 'Chuyên gia'}
                  </span>
                  <span className="font-semibold text-slate-800">{n.recipientName}</span>
                  <span className="text-slate-400">({n.recipientEmail})</span>
                </div>
                <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                  Gửi lúc: {formatUtcIsoReadable(n.sentAtUtc)}
                </span>
              </div>
              <p className="mt-1.5 text-sm text-slate-800 leading-relaxed">{n.message}</p>
              <div className="mt-2 flex flex-wrap items-center gap-3 text-[11px] font-mono text-slate-500">
                <span>TZ: {n.recipientTimezone}</span>
                <span>•</span>
                <span>Giờ hiển thị: {n.localizedMeetingTime}</span>
                <span>•</span>
                <span>Trigger UTC: {formatUtcIsoReadable(n.scheduledForUtc)}</span>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
