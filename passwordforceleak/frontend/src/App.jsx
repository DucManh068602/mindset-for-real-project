import { useEffect, useState } from 'react';

// Tính SHA-1 ngay trên trình duyệt chỉ để hiển thị trực quan prefix (5 ký tự) và suffix (35 ký tự).
// Việc kiểm tra HIBP và chặn mật khẩu lộ luôn thực hiện ở Node.js backend.
async function sha1HexUpper(input) {
  const data = new TextEncoder().encode(input);
  const hashBuffer = await crypto.subtle.digest('SHA-1', data);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase();
}

export default function App() {
  const [mode, setMode] = useState('register'); // 'register' | 'change'
  const [username, setUsername] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [password, setPassword] = useState('');
  const [sha1, setSha1] = useState('');
  const [loading, setLoading] = useState(false);
  const [checking, setChecking] = useState(false);
  const [result, setResult] = useState(null); // { type: 'success' | 'danger', message, hibp, historyCount }

  useEffect(() => {
    let cancelled = false;
    if (!password) {
      setSha1('');
      return undefined;
    }
    sha1HexUpper(password).then((hex) => {
      if (!cancelled) setSha1(hex);
    });
    return () => {
      cancelled = true;
    };
  }, [password]);

  function switchMode(nextMode) {
    setMode(nextMode);
    setResult(null);
    setCurrentPassword('');
    setPassword('');
  }

  async function handleQuickCheck() {
    if (!password) return;
    setChecking(true);
    setResult(null);
    try {
      const res = await fetch('/api/check-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          password,
          username: mode === 'change' ? username : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setResult({ type: 'danger', message: data.error || 'Không thể kiểm tra mật khẩu.' });
        return;
      }
      if (data.reused) {
        const reusableDateStr = data.reusableAt
          ? new Date(data.reusableAt).toLocaleDateString('vi-VN')
          : null;
        setResult({
          type: 'danger',
          message:
            data.reusedType === 'current'
              ? 'Mật khẩu này trùng với mật khẩu hiện tại trong CSDL!'
              : `Mật khẩu này đã từng được dùng trong ${data.historyDays} ngày qua! Bạn có thể dùng lại sau ${data.daysLeft} ngày (từ ${reusableDateStr}).`,
          hibp: data,
        });
      } else if (data.breached) {
        setResult({
          type: 'danger',
          message: `Mật khẩu đã bị lộ ${data.count.toLocaleString('vi-VN')} lần trên Have I Been Pwned!`,
          hibp: data,
        });
      } else {
        setResult({
          type: 'success',
          message: 'An toàn! Mật khẩu chưa xuất hiện trong HIBP và chưa từng sử dụng trước đây.',
          hibp: data,
        });
      }
    } catch {
      setResult({ type: 'danger', message: 'Không thể kết nối tới backend.' });
    } finally {
      setChecking(false);
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setLoading(true);
    setResult(null);

    try {
      const endpoint = mode === 'register' ? '/api/register' : '/api/change-password';
      const payload =
        mode === 'register'
          ? { username, password }
          : { username, currentPassword, newPassword: password };

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();

      if (!res.ok) {
        setResult({
          type: 'danger',
          message: data.error || 'Thao tác thất bại.',
          hibp: data.hibp,
        });
        return;
      }

      setResult({
        type: 'success',
        message: data.message,
        hibp: data.hibp,
        historyCount: data.historyCount,
        historyDays: data.historyDays,
      });

      if (mode === 'change') {
        setCurrentPassword('');
        setPassword('');
      }
    } catch {
      setResult({ type: 'danger', message: 'Không thể kết nối tới backend.' });
    } finally {
      setLoading(false);
    }
  }

  const prefix = sha1.slice(0, 5);
  const suffix = sha1.slice(5);

  return (
    <main className="page">
      <section className="card">
        <header className="header">
          <h1>Kiểm tra mật khẩu lộ (HIBP)</h1>
          <p>Quy tắc SHA-1 &rarr; cắt 5 ký tự đầu (k-Anonymity) qua Have I Been Pwned</p>
        </header>

        <nav className="tabs" aria-label="Chức năng">
          <button
            type="button"
            className={`tab ${mode === 'register' ? 'active' : ''}`}
            onClick={() => switchMode('register')}
          >
            Đăng ký tài khoản
          </button>
          <button
            type="button"
            className={`tab ${mode === 'change' ? 'active' : ''}`}
            onClick={() => switchMode('change')}
          >
            Đổi mật khẩu
          </button>
        </nav>

        <form onSubmit={handleSubmit}>
          <div className="field">
            <label htmlFor="username">Tên tài khoản</label>
            <input
              id="username"
              type="text"
              placeholder="vd: nguyenvana"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              minLength={3}
              required
              autoComplete="username"
            />
          </div>

          {mode === 'change' && (
            <div className="field">
              <label htmlFor="currentPassword">Mật khẩu hiện tại</label>
              <input
                id="currentPassword"
                type="password"
                placeholder="Nhập mật khẩu cũ"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                required
                autoComplete="current-password"
              />
            </div>
          )}

          <div className="field">
            <label htmlFor="password">
              {mode === 'register' ? 'Mật khẩu' : 'Mật khẩu mới'}
            </label>
            <div className="input-row">
              <input
                id="password"
                type="password"
                placeholder={mode === 'register' ? 'Nhập mật khẩu' : 'Nhập mật khẩu mới'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                autoComplete="new-password"
              />
              <button
                type="button"
                className="btn btn-secondary"
                onClick={handleQuickCheck}
                disabled={!password || checking || loading}
              >
                {checking ? 'Đang kiểm...' : 'Kiểm tra'}
              </button>
            </div>

            {sha1 && (
              <div className="sha-box">
                <div className="sha-box-title">
                  Mô phỏng quy tắc SHA-1 &rarr; cắt 5 ký tự đầu
                </div>
                <div className="hash-line">
                  <span className="hash-prefix" title="5 ký tự gửi tới HIBP">
                    {prefix}
                  </span>
                  <span className="hash-suffix" title="35 ký tự giữ lại so khớp cục bộ">
                    {suffix}
                  </span>
                </div>
                <div className="sha-legend">
                  <span>
                    <strong>5 ký tự đầu</strong>: gửi tới <code>/range/{prefix}</code>
                  </span>
                  <span>
                    <strong>35 ký tự sau</strong>: chỉ so khớp cục bộ
                  </span>
                </div>
              </div>
            )}
          </div>

          <button type="submit" className="btn btn-primary" disabled={loading}>
            {loading
              ? 'Đang xử lý...'
              : mode === 'register'
                ? 'Đăng ký tài khoản'
                : 'Cập nhật mật khẩu'}
          </button>
        </form>

        {result && (
          <div className={`alert alert-${result.type}`} role="status">
            <div>{result.message}</div>
            {result.hibp && (
              <div className="alert-meta">
                Prefix gửi đi: {result.hibp.prefix} | Kết quả HIBP trả về:{' '}
                {result.hibp.totalReturned} suffix | Số lần lộ: {result.hibp.count}
                {typeof result.historyCount === 'number' &&
                  ` | Lịch sử còn hạn (${result.historyDays} ngày): ${result.historyCount}`}
              </div>
            )}
          </div>
        )}
      </section>

      <p className="footer-note">
        React + Node.js + MongoDB &middot; SHA-1 k-Anonymity chỉ dùng cho bước kiểm tra HIBP; mật khẩu lưu DB được băm bằng bcrypt.
      </p>
    </main>
  );
}
