import React, { useEffect, useState, useCallback, useRef } from 'react';

function formatTime(ts) {
  if (!ts) return '';
  return new Date(ts).toLocaleTimeString('vi-VN', { hour12: false });
}

function Countdown({ expiresAt, now }) {
  const remainingSec = Math.max(0, Math.ceil((new Date(expiresAt).getTime() - now) / 1000));
  return <span className="mono">{remainingSec}s</span>;
}

export default function App() {
  const [state, setState] = useState(null);
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState('');
  const [banner, setBanner] = useState('');
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(Date.now());

  const [manualUser, setManualUser] = useState('khach-01');
  const [botUser, setBotUser] = useState('bot-scanner-01');
  const [resetStock, setResetStock] = useState(10);
  const [resetTimeoutSec, setResetTimeoutSec] = useState(15);

  const fetchTimerRef = useRef(null);

  const loadState = useCallback(async () => {
    try {
      const res = await fetch('/api/state');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      setState(data);
      setConnected(true);
      setError('');
    } catch (err) {
      setConnected(false);
      setError(
        `Không thể kết nối Backend API (localhost:4000). Hãy chắc chắn đã chạy Redis + MongoDB + backend. (${err.message})`
      );
    }
  }, []);

  const scheduleLoadState = useCallback(() => {
    if (fetchTimerRef.current) clearTimeout(fetchTimerRef.current);
    fetchTimerRef.current = setTimeout(loadState, 120);
  }, [loadState]);

  useEffect(() => {
    loadState();
    const interval = setInterval(loadState, 2000);
    const tick = setInterval(() => setNow(Date.now()), 500);

    const es = new EventSource('/api/events');
    es.addEventListener('connected', () => setConnected(true));
    es.addEventListener('state_dirty', scheduleLoadState);
    es.addEventListener('log', scheduleLoadState);
    es.onerror = () => setConnected(false);

    return () => {
      clearInterval(interval);
      clearInterval(tick);
      if (fetchTimerRef.current) clearTimeout(fetchTimerRef.current);
      es.close();
    };
  }, [loadState, scheduleLoadState]);

  async function callApi(url, body, onSuccess) {
    setBusy(true);
    setError('');
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: body ? JSON.stringify(body) : undefined,
      });
      const data = await res.json();
      if (!res.ok && !data.code) {
        throw new Error(data.message || `HTTP ${res.status}`);
      }
      onSuccess(data, res.status);
      await loadState();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  const handleManualBuy = () =>
    callApi('/api/buy', { userId: manualUser }, (data) => {
      setBanner(data.ok ? `✅ ${data.message} (${data.orderId})` : `⛔ [${data.code}] ${data.message}`);
    });

  const handleBurst = (count) =>
    callApi('/api/simulate/burst', { count }, (data) => {
      const s = data.summary;
      setBanner(
        `⚡ Burst ${s.count.toLocaleString('vi-VN')} user hoàn tất trong ${s.durationMs}ms (~${s.rps.toLocaleString('vi-VN')} req/s): Trúng suất = ${s.accepted} | Hết hàng = ${s.outOfStock} | Đã mua = ${s.alreadyBought}`
      );
    });

  const handleBot = (count) =>
    callApi('/api/simulate/bot', { userId: botUser, count }, (data) => {
      const s = data.summary;
      setBanner(
        `🤖 Bot "${s.userId}" bắn ${s.count} req/s: Bị chặn Rate Limit = ${s.blocked} | Lọt qua = ${s.allowed} (Trúng = ${s.accepted}, Trùng user = ${s.alreadyBought}, Hết hàng = ${s.outOfStock})`
      );
    });

  const handlePay = (orderId) =>
    callApi(`/api/orders/${orderId}/pay`, null, (data) => {
      setBanner(data.ok ? `💳 Thanh toán thành công đơn ${orderId}!` : `⚠️ ${data.message}`);
    });

  const handleReset = () =>
    callApi(
      '/api/reset',
      { initialStock: Number(resetStock), paymentTimeoutMs: Number(resetTimeoutSec) * 1000 },
      () => {
        setBanner(
          `🔄 Đã reset Flash Sale: ${resetStock} sản phẩm, tự động hoàn kho sau ${resetTimeoutSec}s nếu chưa thanh toán.`
        );
      }
    );

  const stock = state?.stock ?? { redis: 0, mongo: 0, boughtUsersSetSize: 0 };
  const queue = state?.queue ?? { streamLength: 0, pendingInGroup: 0 };
  const metrics = state?.metrics ?? {};
  const orders = state?.orders ?? [];
  const logs = state?.logs ?? [];
  const cfg = state?.config ?? {
    productName: 'Sản phẩm Flash Sale 1k',
    productPrice: 1000,
    initialStock: 10,
    paymentTimeoutMs: 15000,
    rateLimitMaxRequests: 3,
    rateLimitWindowMs: 1000,
  };

  return (
    <div className="container">
      <header className="header">
        <div>
          <div className="eyebrow">Flash Sale Limit Lock • Live Architecture Lab</div>
          <h1 className="title">10 sản phẩm giá 1k — Chịu tải 10.000 người/giây</h1>
          <p className="subtitle">
            React + Node.js + <strong>Redis (Lua Script &amp; Streams)</strong> + <strong>MongoDB</strong> — đảm bảo
            chính xác 0 overselling, chống bot spam và tự động hoàn kho.
          </p>
        </div>

        <div className="status-bar">
          <span className={`pill ${connected ? 'online' : 'offline'}`}>
            <span className="dot" />
            {connected ? 'Realtime SSE đang kết nối' : 'Mất kết nối backend'}
          </span>
          <span className="pill">
            Giá: <strong>{cfg.productPrice.toLocaleString('vi-VN')}đ</strong>
          </span>
          <span className="pill">
            Timeout: <strong>{cfg.paymentTimeoutMs / 1000}s</strong>
          </span>
        </div>
      </header>

      {error && <div className="error-banner">{error}</div>}
      {banner && (
        <div className="result-banner">
          <span>{banner}</span>
          <button className="btn btn-outline" onClick={() => setBanner('')}>
            Đóng
          </button>
        </div>
      )}

      {/* 3-Tier Pipeline */}
      <section className="pipeline-section">
        <h2 className="section-title">Luồng xử lý 3 tầng khép kín</h2>
        <div className="pipeline">
          <div className="tier-card">
            <div className="tier-label">Tầng 01 • RAM</div>
            <h3 className="tier-title">Trạm gác Redis Lua Script</h3>
            <p className="tier-desc">Kiểm tra User Limit + trừ kho nguyên tử trong vài micro-giây.</p>
            <div className="tier-stats">
              <div className="mini-stat">
                <div className="mini-stat-label">Kho Redis RAM</div>
                <div className="mini-stat-value">{stock.redis}</div>
              </div>
              <div className="mini-stat">
                <div className="mini-stat-label">User Set đã giữ</div>
                <div className="mini-stat-value">{stock.boughtUsersSetSize}</div>
              </div>
            </div>
          </div>

          <div className="arrow">→</div>

          <div className="tier-card">
            <div className="tier-label">Tầng 02 • QUEUE</div>
            <h3 className="tier-title">Hàng đợi Redis Streams</h3>
            <p className="tier-desc">Đệm các yêu cầu trúng suất để điều tiết tốc độ ghi xuống DB.</p>
            <div className="tier-stats">
              <div className="mini-stat">
                <div className="mini-stat-label">Stream Length</div>
                <div className="mini-stat-value">{queue.streamLength}</div>
              </div>
              <div className="mini-stat">
                <div className="mini-stat-label">Chưa ACK</div>
                <div className="mini-stat-value">{queue.pendingInGroup}</div>
              </div>
            </div>
          </div>

          <div className="arrow">→</div>

          <div className="tier-card">
            <div className="tier-label">Tầng 03 • DISK</div>
            <h3 className="tier-title">Worker ghi MongoDB</h3>
            <p className="tier-desc">Tạo đơn hàng và trừ kho chính thức có điều kiện êm ái.</p>
            <div className="tier-stats">
              <div className="mini-stat">
                <div className="mini-stat-label">Kho MongoDB</div>
                <div className="mini-stat-value">{stock.mongo}</div>
              </div>
              <div className="mini-stat">
                <div className="mini-stat-label">Đơn đã tạo</div>
                <div className="mini-stat-value">{metrics.dbCreated ?? 0}</div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 4 Safeguards */}
      <section className="safeguards">
        <div className="safeguard-item">
          <strong>1. Chống gom hàng (User Limit)</strong>
          Lưu danh sách User ID đã mua bằng <code>Redis Set</code> để mỗi người chỉ chốt 1 suất.
        </div>
        <div className="safeguard-item">
          <strong>2. Chặn Spam Request (Rate Limit)</strong>
          Sliding Window Lua giới hạn <code>{cfg.rateLimitMaxRequests} req/{cfg.rateLimitWindowMs / 1000}s</code> mỗi
          tài khoản.
        </div>
        <div className="safeguard-item">
          <strong>3. Chốt chặn cuối ở Database</strong>
          Cập nhật nguyên tử <code>{'stock: { $gte: 1 }'}</code> (tương đương <code>WHERE stock &gt; 0</code>).
        </div>
        <div className="safeguard-item">
          <strong>4. Hoàn kho tự động (Restock)</strong>
          Quá <code>{cfg.paymentTimeoutMs / 1000}s</code> chưa thanh toán sẽ hủy đơn &amp; hoàn kho idempotent qua Lua.
        </div>
      </section>

      {/* Simulator Controls */}
      <section className="controls-grid">
        <div className="card">
          <h3>🛒 Mua ngay thủ công</h3>
          <p className="hint">Thử bấm 1 lần để giữ suất, bấm lần 2 để test User Limit, bấm liên tục để test Rate Limit.</p>
          <div className="input-row">
            <input
              className="input"
              value={manualUser}
              onChange={(e) => setManualUser(e.target.value)}
              placeholder="Nhập userId (vd: khach-01)"
            />
            <button className="btn btn-primary" disabled={busy || !manualUser.trim()} onClick={handleManualBuy}>
              Mua ngay
            </button>
          </div>
          <div className="btn-group">
            <button className="btn btn-outline" disabled={busy} onClick={() => setManualUser(`khach-${Math.floor(Math.random() * 900 + 100)}`)}>
              Đổi user ngẫu nhiên
            </button>
          </div>
        </div>

        <div className="card">
          <h3>⚡ Giả lập tải &amp; Chống Bot</h3>
          <p className="hint">Bắn trực tiếp qua Redis Lua Script thật để kiểm chứng độ chính xác.</p>
          <div className="btn-group" style={{ marginBottom: 10 }}>
            <button className="btn btn-dark" disabled={busy} onClick={() => handleBurst(1000)}>
              1.000 user cùng bấm
            </button>
            <button className="btn btn-primary" disabled={busy} onClick={() => handleBurst(10000)}>
              10.000 user cùng bấm
            </button>
          </div>
          <div className="input-row" style={{ marginBottom: 0 }}>
            <input
              className="input"
              value={botUser}
              onChange={(e) => setBotUser(e.target.value)}
              placeholder="bot-scanner-01"
            />
            <button className="btn btn-outline" disabled={busy} onClick={() => handleBot(30)}>
              Bot spam 30 req/s
            </button>
          </div>
        </div>

        <div className="card">
          <h3>🔄 Reset Flash Sale</h3>
          <p className="hint">Đặt lại tồn kho trên cả Redis &amp; MongoDB để chạy lại kịch bản.</p>
          <div className="input-row">
            <input
              className="input"
              type="number"
              min="1"
              max="100"
              value={resetStock}
              onChange={(e) => setResetStock(e.target.value)}
              title="Số lượng tồn kho"
            />
            <input
              className="input"
              type="number"
              min="5"
              max="300"
              value={resetTimeoutSec}
              onChange={(e) => setResetTimeoutSec(e.target.value)}
              title="Timeout thanh toán (giây)"
            />
          </div>
          <button className="btn btn-outline" style={{ width: '100%' }} disabled={busy} onClick={handleReset}>
            Reset ({resetStock} SP • Timeout {resetTimeoutSec}s)
          </button>
        </div>
      </section>

      {/* Metrics Strip */}
      <section className="metrics-strip">
        <div className="metric-box">
          <div className="label">Tổng lượt bấm</div>
          <div className="value">{(metrics.totalRequests ?? 0).toLocaleString('vi-VN')}</div>
        </div>
        <div className="metric-box">
          <div className="label">Trúng suất (Lua)</div>
          <div className="value accent">{metrics.redisAccepted ?? 0}</div>
        </div>
        <div className="metric-box">
          <div className="label">Hết hàng</div>
          <div className="value">{(metrics.outOfStock ?? 0).toLocaleString('vi-VN')}</div>
        </div>
        <div className="metric-box">
          <div className="label">Chặn trùng user</div>
          <div className="value warning">{metrics.alreadyBought ?? 0}</div>
        </div>
        <div className="metric-box">
          <div className="label">Chặn Rate Limit</div>
          <div className="value danger">{metrics.rateLimited ?? 0}</div>
        </div>
        <div className="metric-box">
          <div className="label">Đã hoàn kho</div>
          <div className="value warning">{metrics.restocked ?? 0}</div>
        </div>
      </section>

      {/* Orders & Live Logs */}
      <section className="split">
        <div className="card">
          <h3>Danh sách đơn hàng trong MongoDB ({orders.length})</h3>
          <p className="hint">
            Bấm <strong>Thanh toán</strong> trước khi hết giờ, hoặc để đơn tự quá hạn để xem{' '}
            <strong>Hoàn kho (Restock)</strong> tự động.
          </p>
          <div className="table-wrap">
            {orders.length === 0 ? (
              <div className="empty">Chưa có đơn hàng nào. Hãy bấm &ldquo;Mua ngay&rdquo; hoặc bắn 10.000 user!</div>
            ) : (
              <table>
                <thead>
                  <tr>
                    <th>Mã đơn</th>
                    <th>User</th>
                    <th>Trạng thái</th>
                    <th>Hạn / Hành động</th>
                  </tr>
                </thead>
                <tbody>
                  {orders.map((o) => (
                    <tr key={o.orderId}>
                      <td className="mono">{o.orderId}</td>
                      <td className="mono">{o.userId}</td>
                      <td>
                        <span className={`badge ${o.status}`}>
                          {o.status === 'PENDING_PAYMENT'
                            ? 'Chờ thanh toán'
                            : o.status === 'PAID'
                            ? 'Đã thanh toán'
                            : 'Hết hạn (Đã hoàn kho)'}
                        </span>
                      </td>
                      <td>
                        {o.status === 'PENDING_PAYMENT' ? (
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <Countdown expiresAt={o.expiresAt} now={now} />
                            <button
                              className="btn btn-success"
                              disabled={busy}
                              onClick={() => handlePay(o.orderId)}
                            >
                              Thanh toán
                            </button>
                          </div>
                        ) : (
                          <span className="mono" style={{ color: 'var(--muted)' }}>
                            {formatTime(o.paidAt || o.cancelledAt)}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>

        <div className="card">
          <h3>Nhật ký luồng xử lý (Live SSE)</h3>
          <p className="hint">Theo dõi thời gian thực các sự kiện từ Gateway, Redis Lua, Worker &amp; Restock.</p>
          <div className="logs">
            {logs.length === 0 ? (
              <div className="empty">Chưa có log nào.</div>
            ) : (
              [...logs].reverse().map((l, idx) => (
                <div className="log-item" key={l._id || `${l.createdAt}-${idx}`}>
                  <div className="log-head">
                    <span className={`tier-tag ${l.tier}`}>{l.tier}</span>
                    <span className="mono" style={{ color: 'var(--muted)' }}>
                      {formatTime(l.createdAt || l.ts)}
                    </span>
                  </div>
                  <div>{l.message}</div>
                </div>
              ))
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
