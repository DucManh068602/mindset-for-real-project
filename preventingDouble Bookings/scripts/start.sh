#!/usr/bin/env bash
# Bật MongoDB + Redis rồi start server (và client).
#
# Cách dùng:
#   ./scripts/start.sh          # infra + server + client (mặc định)
#   ./scripts/start.sh infra    # chỉ bật MongoDB + Redis
#   ./scripts/start.sh server   # infra + server (chạy nền ở terminal khác để chạy client)
#
# Thứ tự ưu tiên bật infra:
#   1. Đã chạy sẵn (systemd/local) trên 27017/6379 -> dùng luôn
#   2. Docker (docker compose up -d, xem docker-compose.yml)
#   3. systemctl qua sudo không mật khẩu, hoặc mongod/redis-server binary local
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
MODE="${1:-all}"
MONGO_PORT="${MONGO_PORT:-27017}"
REDIS_PORT="${REDIS_PORT:-6379}"
SERVER_PORT="${SERVER_PORT:-5000}"
CLIENT_PORT="${CLIENT_PORT:-5173}"

port_open() {
  (echo > "/dev/tcp/127.0.0.1/$1") >/dev/null 2>&1
}

wait_port() {
  local name="$1" port="$2"
  for _ in $(seq 1 30); do
    if port_open "$port"; then
      echo "✅ $name đang nghe ở port $port"
      return 0
    fi
    sleep 1
  done
  echo "❌ $name không lên được ở port $port sau 30s. Kiểm tra log/docker rồi chạy lại." >&2
  exit 1
}

compose_cmd() {
  if command -v docker >/dev/null 2>&1 && docker compose version >/dev/null 2>&1; then
    echo "docker compose"
  elif command -v docker-compose >/dev/null 2>&1; then
    echo "docker-compose"
  fi
}

ensure_infra() {
  if port_open "$MONGO_PORT" && port_open "$REDIS_PORT"; then
    echo "✅ MongoDB ($MONGO_PORT) và Redis ($REDIS_PORT) đã chạy sẵn"
    return 0
  fi

  local compose
  compose="$(compose_cmd || true)"

  if [ -n "$compose" ]; then
    echo "🐳 Bật MongoDB + Redis bằng Docker ($compose up -d)..."
    (cd "$ROOT" && $compose up -d)
  else
    echo "🐳 Docker không có sẵn, thử bật bằng binary/systemd local..."

    if command -v systemctl >/dev/null 2>&1 && sudo -n true 2>/dev/null; then
      sudo -n systemctl start mongod redis-server 2>/dev/null \
        || sudo -n systemctl start mongodb redis 2>/dev/null \
        || echo "⚠️  Không start được bằng systemctl, thử binary trực tiếp..."
    fi

    if ! port_open "$MONGO_PORT" && command -v mongod >/dev/null 2>&1; then
      mkdir -p "$ROOT/.local-data/mongodb"
      echo "🍃 Start mongod local (dbpath: .local-data/mongodb)..."
      mongod --fork --dbpath "$ROOT/.local-data/mongodb" \
        --bind_ip 127.0.0.1 --port "$MONGO_PORT" \
        --logpath "$ROOT/.local-data/mongod.log" \
        || echo "⚠️  mongod local không start được (xem .local-data/mongod.log). Nếu đang dùng /var/lib/mongodb thì cần sudo systemctl start mongod"
    fi

    if ! port_open "$REDIS_PORT" && command -v redis-server >/dev/null 2>&1; then
      mkdir -p "$ROOT/.local-data/redis"
      echo "🔴 Start redis-server local..."
      redis-server --daemonize yes --port "$REDIS_PORT" --bind 127.0.0.1 \
        --notify-keyspace-events Ex --dir "$ROOT/.local-data/redis" \
        --save '' --appendonly no \
        || echo "⚠️  redis-server local không start được"
    fi
  fi

  wait_port "MongoDB" "$MONGO_PORT"
  wait_port "Redis" "$REDIS_PORT"
}

ensure_infra

case "$MODE" in
  infra)
    echo "Infra sẵn sàng: MongoDB mongodb://localhost:$MONGO_PORT/booking_db | Redis redis://localhost:$REDIS_PORT"
    ;;
  server)
    echo "🚀 Start server ở http://localhost:$SERVER_PORT (/pay: /api/health)"
    cd "$ROOT/server"
    exec npm run dev
    ;;
  all)
    echo "🚀 Start server http://localhost:$SERVER_PORT + client http://localhost:$CLIENT_PORT"
    echo "   Nhấn Ctrl+C để dừng cả hai."
    (cd "$ROOT/server" && npm run dev) &
    SERVER_PID=$!
    (cd "$ROOT/client" && npm run dev) &
    CLIENT_PID=$!
    trap 'kill "$SERVER_PID" "$CLIENT_PID" 2>/dev/null || true' INT TERM EXIT
    wait "$SERVER_PID" "$CLIENT_PID"
    ;;
  *)
    echo "Mode không hợp lệ: $MODE (dùng: infra | server | all)" >&2
    exit 1
    ;;
esac
