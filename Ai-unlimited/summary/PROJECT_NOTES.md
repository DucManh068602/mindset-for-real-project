# 📝 PROJECT NOTES — AI Unlimited Chatbot (đã fix xong ngày 01/12/2026)

## 🎯 Mục đích file này
Summary + review cho phiên AI sau đọc nhanh, KHÔNG cần khám phá lại dự án từ đầu.

## 🏗️ Cấu trúc dự án
Full-stack AI chatbot (Gemini) với key rotation từ MongoDB:
- `server.js` — Express server, port 5000, kết nối MongoDB + init key rotation
- `services/geminiKeyRotation.js` — logic xoay vòng API key, call Gemini API, cache
- `services/apiKeyService.js` — CRUD key trong MongoDB (có cache 60s)
- `models/ApiKey.js` — schema: key, name, isActive, priority, usage, rateLimit
- `routes/chat.js`, `routes/image.js`, `routes/translate.js`, `routes/keys.js` — API routes
- `client/` — React (port 3000), proxy `/api` → port 5000
- `.env` — PORT, MONGODB_URI (mongodb://localhost:27017/ai-chatbot), GEMINI_MODEL, GEMINI_API_KEYS

## 🔧 Đã sửa (3 lỗi chính + 2 phụ)

### 1. Lỗi 500 "No API keys available" — server.js
**Nguyên nhân:** `initializeKeyRotation()` chạy NGAY khi server start, trước khi MongoDB
kết nối xong → `loadKeysFromDB()` query DB thất bại → không có key → mọi request /api/chat/send trả 500.

**Fix:** chuyển `await initializeKeyRotation()` vào `.then()` của `mongoose.connect()`.

### 2. Key lỗi 404 không tự chuyển key khác — geminiKeyRotation.js
**Nguyên nhân:** Key đầu trong .env (`AQ.Ab8RN6Jz...`) bị Google từ chối với lỗi 404
("This model is no longer available to new users"). Code cũ chỉ retry khi 429, còn 404/401/403 thì throw → 500.

**Fix (trong `callGeminiAPI` và `callGeminiVisionAPI`):**
- Khi gặp 400 (invalid key), 401, 403, 404 → vô hiệu hóa key đó trong MongoDB
  (`isActive: false`), splice khỏi mảng `dbKeys`, rồi **thử key tiếp theo** (tối đa 5 lần, qua `options.attempt`).
- Key 429 vẫn giữ nguyên logic retry cũ.

### 3. Crash `Cannot read properties of undefined (reading 'key')` — getNextHealthyKey()
**Nguyên nhân:** Sau khi splice key khỏi `dbKeys`, `keyHealthStatus[currentKeyIndex]` có thể undefined, và fallback dùng `dbKeys[fallbackIndex]` lệch index.

**Fix:** status mặc định nếu undefined; fallback lấy `dbKeys[currentKeyIndex] || dbKeys[0]` và tính index bằng `dbKeys.indexOf(doc)`.

### 4. (Phụ) Crash khi Gemini trả candidates rỗng — routes/chat.js dòng ~93
**Fix:** check `candidates?.length` và `candidates[0].content?.parts?.[0]?.text` trước khi đọc, throw message rõ ràng nếu rỗng.

### 5. (Phụ) Fallback seed key từ .env vào MongoDB — loadKeysFromDB()
Nếu DB chưa có key mà `.env` có `GEMINI_API_KEYS` (phân tách dấu phẩy) → tự add vào MongoDB
(name "Env key"). Lưu ý: đoạn này chạy TRƯỚC khi check length nên cần để trong try-catch (đã làm).

### 6. Lỗi 500 '"[object Object]" is not valid JSON' — routes/chat.js dòng ~26
**Nguyên nhân:** Route /chat/send làm `JSON.parse(settings)` mà không phân biệt kiểu.
Client gửi JSON thường → `settings` đã là OBJECT sẵn → JSON.parse(object) ra chuỗi
"[object Object]" → crash 500. Chỉ khi gửi FormData (kèm ảnh) thì settings mới là string.
**Fix:** check typeof — string thì JSON.parse (có try-catch), object thì dùng luôn.
Đã test với settings object → thành công.

## ✅ Trạng thái đã verify
- `node server.js` → "MongoDB connected" + "Loaded N Gemini API keys from database"
- `POST /api/chat/send` với `{sessionId: "test-123", message: "xin chao"}` → trả `"Chào bạn!"` thành công
- `POST /api/chat/send` CÓ settings object (kịch bản client thật) → trả "Xin chào! Bạn khỏe không?" thành công
- `/api/health` → `{"status":"ok"}`
- Backend + client đang chạy: server port 5000, React dev server port 3000
- Key thứ hai `AQ.Ab8RN6LE...` hoạt động tốt với model `gemini-2.5-flash`

## ⚠️ Lưu ý quan trọng cho phiên sau
1. **Key `AQ.Ab8RN6Jz...` đã bị DISABLE trong MongoDB** (isActive=false) vì lỗi 404. Chỉ key `AQ.Ab8RN6LE...` active.
2. Model `.env` = `gemini-2.5-flash` — ĐỪNG đổi sang `gemini-1.5-flash` (Google trả 404, đã từng test).
   Danh sách model available: gemini-2.5-flash, gemini-2.5-pro, gemini-2.5-flash-lite, gemini-flash-latest, gemini-3.8-flash...
   (check bằng: GET /v1beta/models?key=...)
3. API key format `AQ.Ab8...` là key AI Studio mới — hoạt động OK với query param `?key=`.
4. Server + client chạy bằng: `node server.js` (root) và `npm start` (thư mục client/).
5. PowerShell 5.1: KHÔNG dùng `&&`, `curl` phải là `curl.exe`, POST body qua file hoặc ConvertTo-Json.
6. Muốn test Gemini trực tiếp: viết JSON payload vào file rồi `curl.exe -s "...:generateContent?key=..." --data-binary "@file.json"`.

## ✨ Tính năng đã thêm (01/12/2026)

### Gửi tối đa 5 ảnh + text cùng lúc
- **Client:** đổi `selectedImage` (1 file) → `selectedImages` (mảng, tối đa 5).
  - `ChatContext.jsx`: state `selectedImages: []`, action `SET_SELECTED_IMAGES`, hàm `setSelectedImages`.
  - `InputArea.jsx`: input file có `multiple`, giới hạn 5 ảnh (`5 - selectedImages.length`),
    preview dạng grid thumbnail nhiều ảnh kèm nút xóa từng ảnh + đếm "n/5 ảnh".
- **Backend:** đã hỗ trợ sẵn (`upload.array('images', 5)`, inline_data images + text trong cùng request).
  Gemini đọc ảnh OK — verify test: ảnh đỏ + vòng tròn xanh → trả "Đỏ và xanh dương" đúng.
- Hành vi: gửi ảnh → Gemini nhận cả ảnh + text cùng lúc; gửi chỉ text → chỉ gửi text.
- Lưu ý: ảnh PNG test quá nhỏ (10x10) Gemini từ chối (400 INVALID_ARGUMENT) — ảnh thật thì OK.

## 💡 Đề xuất cải thiện sau (chưa làm)
- Log lỗi server hiện chỉ console — có thể thêm middleware logging tập trung.
- Key bị disable sẽ KHÔNG tự re-enable khi restart (vì isActive=false đã lưu DB) → cân nhắc cơ chế auto re-test key disabled mỗi X giờ.
- Client hiển thị `error.message` của axios ("Request failed with status code 500") thay vì thông báo lỗi thân thiện → nên đọc `error.response.data.error/details`.
