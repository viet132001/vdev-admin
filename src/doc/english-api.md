# VDEV English API — Học tiếng Anh mỗi ngày

Một bài một ngày, **mỗi tài khoản một lộ trình riêng**: app chỉ thấy bài của tài khoản đang đăng nhập; admin chọn người học rồi soạn, đánh giá, giao bài cho người đó. Ba nơi dùng chung một hình dạng bài:

- **App vdev-english** (Expo, thư mục cạnh vdev-admin): học bài đã giao, nộp kết quả.
- **Admin vdev-admin** (`/english`, chỉ `ADMIN`): xem kết quả, nhờ Claude đánh giá, soạn bài hôm sau theo đánh giá, dựng video, giao bài.
- **Worker vdev-video** (`http://localhost:4599/english/...`, chạy trên máy): Claude đánh giá, Claude soạn bài, dựng video Bảng phấn. BE không gọi Claude.

Luật kiểm nội dung và chấm điểm: `vdev-be src/modules/english/english-content.util.ts` (bản gốc, có test). Bản sao: `vdev-video src/english/content.ts`, `vdev-english src/lesson/content.ts`. Sửa luật thì sửa cả ba.

## 1. Vòng một ngày

1. Admin bấm **Đánh giá & tạo bài ngày mai** trên bài mới nhất: worker (Claude) đánh giá lượt nộp gần nhất → admin lưu đánh giá lên BE → worker (Claude) soạn bài ngày sau từ 10 bài gần nhất kèm điểm và đánh giá → BE lưu bài `DRAFT` → worker dựng video → trang xin URL ký sẵn, PUT video thẳng lên R2 rồi gắn `videoKey`. Lưu lỗi thì trang nhớ việc video của bài (localStorage) để bấm **Đưa video lên lại** không phải dựng lại; nút **Chọn file** đưa một mp4 có sẵn lên.
2. Admin đọc lại bài nháp, sửa nếu cần, bấm **Giao bài** (`status: READY`).
3. App mở bài hôm nay: video → từ vựng → cấu trúc câu → luyện nói (nhận giọng trên iPhone) → bài tập → **Nộp kết quả**. BE chấm lại bài tập, bài chuyển `DONE`.

Trạng thái: `DRAFT` (app không thấy) → `READY` (đã giao) → `DONE` (đã nộp) → `REVIEWED` (đã lưu đánh giá). Nộp lại bài đã chấm vẫn giữ `REVIEWED`.

## 2. Endpoint BE (JWT)

| Method | Endpoint | Ai | Ghi chú |
|---|---|---|---|
| GET | `/api/english/days` | app | Bài đã giao (không có `DRAFT`), mới nhất trước, kèm `lastScore` |
| GET | `/api/english/days/today` | app | Bài đã giao có `dayNumber` lớn nhất, kèm lượt nộp gần nhất; `null` khi chưa có |
| GET | `/api/english/progress` | app | Trình độ và tiến độ của chính mình (mục 7) |
| GET | `/api/english/days/:id` | app | Chi tiết bài đã giao, `attempts` chỉ có lượt gần nhất |
| POST | `/api/english/days/:id/attempts` | app | `{ result, durationSeconds? }` (mục 4). `400` khi bài tập không có trong bài |
| GET | `/api/english/admin/learners` | ADMIN | Người học đã có bài, luôn có chính admin: `{ id, email, fullName, hasPassword, days, lastDayNumber }`. `hasPassword: false` = tài khoản Google chưa đặt mật khẩu, chưa đăng nhập được app. Thêm người học mới: tìm bằng `GET /api/users?search=` rồi tạo bài với `userId` |
| GET | `/api/english/admin/progress?userId=` | ADMIN | Trình độ và tiến độ của một người học (mặc định chính admin), mục 7 |
| GET | `/api/english/admin/days?userId=` | ADMIN | Mọi bài của một người học (mặc định chính admin), kể cả nháp |
| GET | `/api/english/admin/days/:id` | ADMIN | Chi tiết bài của bất kỳ ai, `attempts` tối đa 50 lượt mới nhất |
| POST | `/api/english/admin/days` | ADMIN | `{ userId?, title, level?, content, dayNumber?, videoStyle? }` → bài `DRAFT` của người học đó (mặc định chính admin, `404` khi không có tài khoản); `dayNumber` mặc định lớn nhất + 1 của người đó; trùng ngày ⇒ `409` |
| POST | `/api/english/admin/days/:id/video-upload-url` | ADMIN | `{ size }` (byte, ≤ 500MB) ⇒ `{ uploadUrl, key, publicUrl, contentType: 'video/mp4', maxBytes }`. PUT file lên `uploadUrl` (sống 5 phút) với đúng `Content-Type` và cỡ, rồi PATCH `videoKey` |
| PATCH | `/api/english/admin/days/:id` | ADMIN (bài của bất kỳ ai) | `{ title?, level?, content?, videoKey? (null gỡ), videoFileId? (kho cũ, null gỡ), videoStyle? (null gỡ), videoAspect? (`9:16` | `16:9`, null gỡ), videoCues? (null xoá, mục 3.2), status?, evaluation? (null xoá) }`. Đổi video mà không gửi `videoCues` thì BE xoá cues cũ (cues chỉ đúng với file đã đo), không gửi `videoAspect` thì khổ về trống (9:16). `videoKey` phải nằm dưới `english/<ownerId>/` và đã có trên R2; gắn nguồn video này thì gỡ nguồn kia, video R2 bị thay hoặc bài bị xoá thì BE xoá object. Lưu `evaluation` cho bài `DONE` ⇒ `REVIEWED`; `status: READY` lần đầu ghi `publishedAt` |
| DELETE | `/api/english/admin/days/:id` | ADMIN (bài của bất kỳ ai) | Xoá bài và mọi lượt nộp |

Mỗi bài trả thêm `videoUrl`: có `videoKey` thì là URL tuyệt đối trên R2 (`R2_PUBLIC_URL/<key>`), không thì `/api/storage/files/:videoFileId/download` (kho cũ, không cần token, hỗ trợ `Range`). Client: URL bắt đầu bằng `http` thì dùng nguyên, không thì ghép với địa chỉ BE. `level`: `A1`–`C2`.

Đăng nhập app: email + mật khẩu (`POST /api/auth/login`). Tài khoản tạo bằng Google đặt mật khẩu trước ở admin: Cài đặt → Đặt mật khẩu (`PATCH /api/auth/password`, `auth-api.md` mục 3c).

## 3. Nội dung bài (`content`)

```jsonc
{
  "focus": "Gọi món ở quán cà phê",                       // tiếng Việt
  "vocabulary": [                                          // 3–15 (Claude soạn 6–10)
    { "word": "order", "ipa": "/ˈɔːrdər/", "meaning": "gọi món", "example": "Can I order now?", "exampleVi": "Tôi gọi món được chưa?" }
  ],
  "structures": [                                          // 1–4
    { "pattern": "Can I have + noun?", "meaning": "Cho tôi ...", "explanation": "…", "examples": [{ "en": "…", "vi": "…" }] }  // ví dụ 1–5
  ],
  "speaking": [{ "text": "Can I have a latte?", "vi": "…", "tip": "…" }],   // 3–12, text ≤ 200 ký tự, tip không bắt buộc
  "exercises": [                                           // 4–20
    { "kind": "choice", "prompt": "…", "options": ["…", "…"], "answer": 1 },        // answer = số thứ tự (từ 0), 2–6 lựa chọn
    { "kind": "fill", "prompt": "Can I ___ a tea?", "answer": "have", "accept": ["get"] },  // prompt có "___"
    { "kind": "order", "vi": "Bao nhiêu tiền?", "answer": "How much is it?" },        // ≥ 3 từ, app xáo từ
    { "kind": "translate", "vi": "Cảm ơn.", "answer": "Thank you.", "accept": ["Thanks."] }
  ],                                                       // mọi bài tập có thể thêm "explain" (tiếng Việt)
  "listening": {                                           // không bắt buộc: phần nghe ở cuối video
    "kind": "dialogue",                                    // "story" (một người kể) | "dialogue" (hai người)
    "title": "Busy Monday",
    "lines": [{ "speaker": "male", "en": "Do we have a meeting today?", "vi": "…" }]  // 6–30 câu; story: một speaker, dialogue: cả male và female
  }
}
```

Chữ tối đa 500 ký tự mỗi trường (giải thích cấu trúc 1000). Câu ví dụ nên ≤ 10 từ để vừa bảng phấn (worker kiểm khi Claude soạn).

So đáp án (`normalizeAnswer`): chữ thường, bỏ dấu câu, gộp khoảng trắng, nháy cong thành thẳng; đúng khi khớp `answer` hoặc một `accept`. `choice` so số thứ tự.

### 3.2 Video: phong cách, khổ và mốc thời gian (`videoStyle`, `videoAspect`, `videoCues`)

`videoStyle`: `chalk` (Bảng phấn, mặc định khi trống), `watercolor` (Màu nước), `comic` (Truyện tranh), `news` (Bản tin), `sketchnote`. Claude chọn khi soạn bài (worker trả kèm `styleReason`, trang admin chỉ hiện, không lưu), admin đổi được trước khi dựng.

`videoAspect`: `9:16` (dọc, mặc định khi trống) hoặc `16:9` (ngang). Bảng phấn chỉ có khổ dọc: worker nhận `chalk` + `16:9` thì dựng `sketchnote` và trả đúng phong cách, khổ đã dựng. App dựa vào khổ để chia chỗ cho video và phần lời.

`videoCues`: mảng ≤ 200 câu, xếp theo `start`, mỗi câu `{ start, end, en, vi, part: 'word' | 'structure' | 'listening', speaker?: 'male' | 'female', word? }` (giây tính từ đầu video, `end > start`, `en` ≤ 500 ký tự). Worker đo từ chính timeline đã render và trả trong kết quả việc video; trang gửi cùng lúc với `videoKey`. App dùng để chạy lời theo video (câu đang nói sáng lên, bấm câu để tua), lặp câu, tự dừng cuối câu và luyện nói từng câu. Video cũ không có cues thì app hiện trình phát thường. Luật kiểm ở `english-video.util.ts` (BE), bản sao kiểu ở vdev-video `scripts/englishStyles.ts` và vdev-english `src/lesson/cues.ts`.

## 4. Kết quả nộp (`result`)

```jsonc
{
  "videoWatched": true,
  "vocabulary": [{ "word": "order", "known": true }],                          // người học tự đánh dấu thuộc
  "speaking": [{ "text": "Can I have a latte?", "heard": "can i have a latte", "score": 100, "tries": 2 }],  // score = % từ khớp (0–100)
  "exercises": [{ "index": 0, "answer": 1 }, { "index": 1, "answer": "have" }]  // index trong content.exercises; mỗi index một lần
}
```

BE bỏ cờ `correct` app gửi và chấm lại theo `content`. Điểm lượt nộp (`scoreOf`): bài tập 60% + luyện nói 30% (trung bình `score`) + từ vựng thuộc 10%; phần trống tính đủ điểm.

## 5. Đánh giá (`evaluation`)

```jsonc
{ "score": 72, "summary": "…", "strengths": ["…"], "weaknesses": ["…"], "reviewWords": ["order"], "nextFocus": "…", "note": "…" }
```

`score` 0–100; `summary`, `nextFocus` bắt buộc; ba danh sách tối đa 20 mục; `note` là ghi chú của người học (Claude đọc khi soạn bài sau).

## 6. Worker vdev-video (`/english`, kiểm Origin như mọi route của worker)

| Method | Đường dẫn | Body | Kết quả khi xong |
|---|---|---|---|
| POST | `/english/evaluate` | `{ day: { dayNumber, title, level, content }, attempt, note? }` | `EnglishEvaluation` (chưa có `note`) |
| POST | `/english/lesson` | `{ dayNumber, level, history: [{ dayNumber, title, content, score, evaluation }], note?, format?, aspect? }` (`format`: `words` mặc định, `story`, `dialogue` ⇒ Claude viết thêm `content.listening` dùng ít nhất một nửa số từ vựng, mỗi câu ≤ 22 từ) | `{ title, level, content, videoStyle, styleReason }` (đã qua luật mục 3, Claude sửa tối đa 3 lần) |
| POST | `/english/style` | `{ title, level, content, aspect? }` | `{ videoStyle, styleReason }`: Claude chọn lại phong cách cho bài có sẵn |
| POST | `/english/video` | `{ dayNumber, title, level, content, videoStyle?, aspect? }` (`aspect`: `9:16` mặc định, `16:9`; khổ ngang thì Claude không chọn `chalk`) | `{ ok: true, videoStyle, aspect, cues }`, `hasVideo: true` |
| GET | `/english/tasks/:id` | | `{ id, kind, status: RUNNING / DONE / FAILED, step, result, error, hasVideo }` |
| GET | `/english/video/:taskId` | | File mp4 (không cần Origin để `<video>` xem; có Origin được phép thì kèm CORS để trang tải về) |

POST trả `202` kèm việc; trang hỏi lại mỗi 3 giây. Việc giữ trong RAM (tối đa 50 việc đã xong): worker khởi động lại thì mất, trang chạy lại bước đó. Video dựng theo lượt chung với các video khác, kiểu Bảng phấn 9:16 (thể loại `chalk`): mỗi từ một màn (thẻ từ đọc to bằng `ELEVENLABS_VOICE_FEMALE` + câu ví dụ), rồi ví dụ của từng cấu trúc, cuối là màn ôn; bài có `content.listening` thì dựng thêm phần nghe kiểu Podcast 9:16 (chữ đậm dần theo giọng, giọng nam / nữ của kênh Podcast) rồi ghép sau phần từ thành một file. Bốn phong cách minh hoạ (`watercolor`, `comic`, `news`, `sketchnote`, `src/english/deck/`, ý tưởng từ Lemo-Opuscar) là một video liền: bìa → từ vựng → mẫu câu → phần nghe → chào; Claude vẽ tranh SVG cho bìa, từng từ và 2–3 cảnh của phần nghe theo phong cách (tranh lỗi thì bỏ, video vẫn dựng). Ra `~/.vdev-video/out/english/`.

## 7. Trình độ và tiến độ (`progress`)

Tính ở BE (`english-progress.util.ts`, có test) từ bài đã giao và lượt nộp, không lưu riêng:

```jsonc
{
  "level": { "current": "A2", "estimated": "A2", "readyForNext": false, "recentScore": 78 },
  "toeic": { "min": 225, "max": 545, "estimate": 405 },    // null khi chưa nộp bài nào
  "ielts": { "min": 3, "max": 3.5, "estimate": 3.5 },
  "vocabulary": { "known": 114, "learned": 152 },          // từ đánh dấu đã thuộc ở lượt nộp cuối của mỗi bài / từ của các bài đã học
  "lessons": { "done": 19, "given": 19, "attempts": 19 },
  "streak": { "current": 19, "longest": 19, "activeDays": 19, "lastActive": "2026-12-26" }
}
```

- `current`: bậc của bài đã học gần nhất. `recentScore`: trung bình điểm lượt nộp cuối của tối đa 5 bài gần nhất.
- `estimated`: bằng `current`, trừ khi có ≥ 3 bài và `recentScore` < 50 thì hạ một bậc. `readyForNext`: ≥ 3 bài và `recentScore` ≥ 85.
- TOEIC (Listening & Reading, ngưỡng CEFR của ETS) và IELTS (bảng Cambridge / IDP): lấy khoảng của bậc `estimated`, vị trí trong khoảng theo `recentScore` (50 = đầu, 100 = cuối). Chỉ là quy đổi ước lượng, không thay bài thi thật.
- `streak`: ngày theo giờ Việt Nam có ít nhất một lượt nộp; chuỗi hiện tại còn giữ khi học hôm nay hoặc hôm qua.
