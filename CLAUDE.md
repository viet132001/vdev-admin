# CLAUDE.md — vdev-admin

Bản đồ code cho phiên Claude làm task trong repo này. Đọc trước khi sửa code.

## 1. Mục đích & tech stack

- **VDEV Admin Portal**: SPA quản trị cá nhân, gọi REST API của BE VDEV. Menu hiện chỉ có **Tasks** (quản lý công việc + Task Agent Claude), **Dự án nhóm** (route `/projects`, mọi user: chỉ thấy dự án được mời; thành viên, mời qua email, source BE/AD/APP, task (tag dùng chung của dự án, subtask một cấp), kế hoạch, tài liệu, dashboard, kết nối MCP — `src/pages/Projects.tsx` + `src/pages/projects/`, trang nhận lời mời công khai `/invite/:token` ở `src/pages/Invite.tsx`), **Quản lý page** (route `/dictation`: mỗi khoá học là một page có thể loại, luật và kênh đăng riêng → chủ đề, mỗi chủ đề có video, bài đọc, chính tả, game) **Xưởng hoạt hình** (route `/animation`, chỉ `ADMIN`: ChatGPT vẽ asset thủ công, engine ở worker vdev-video dựng video; tab Asset và tab Video, xem `src/pages/animation/`; thay hai mục Studio và Truyện viễn tưởng trong menu), **Podcast** (route `/podcast`, chỉ `ADMIN`: một chỗ tạo tập podcast, xem và hẹn đăng — `src/pages/Podcast.tsx`) và hai trang cũ đã ẩn khỏi menu nhưng còn route: **Studio** (route `/studio`, chỉ `ADMIN`: video hài ngắn người que, nhập ý tưởng → Claude viết kịch bản (hoặc phòng biên kịch Claude + Codex: cả hai viết, chấm chéo, sửa bản thắng, Codex đóng gói tiêu đề / mô tả / tag YouTube, gợi ý ý tưởng cho kênh) → sửa từng câu, xem thử, render, đăng; `src/pages/Studio.tsx` + `src/pages/studio/WritersRoom.tsx`, gọi `/comedy` của worker vdev-video) **Truyện viễn tưởng** (route `/story`, worker vdev-video hiện không có `/stories` nên trang này không chạy được; chỉ `ADMIN`: kênh truyện khoa học viễn tưởng tiếng Việt theo series, trọng tâm là kịch bản: kinh thánh series → dàn ý (Claude viết, Codex chấm, Claude sửa, người dùng duyệt / góp ý) → kịch bản 6–10 phút (Codex chấm chỗ người xem bỏ đi, Claude sửa) → Codex dựng bản ngắn 40–65 giây + đóng gói → Claude vẽ tranh SVG → sửa → render hai bản; bản đầy đủ đăng YouTube, bản ngắn đăng Facebook; `src/pages/Story.tsx` + `src/pages/story/`, gọi `/stories` của worker vdev-video) và **Người dùng** (chỉ role `ADMIN`); Dashboard / Finance / Liabilities / Learning vẫn có route nhưng đã ẩn khỏi menu (`src/components/Layout.tsx`). **User không phải `ADMIN` (người được mời) chỉ có menu Dự án nhóm**; role `PROJECT_CREATOR` ("Tạo dự án nhóm") chỉ thêm nút Tạo dự án, không mở menu khác: mọi route khác bọc `ProtectedRoute roles={['ADMIN']}`, `/` của họ (`HomeRedirect` trong `src/App.tsx`) mở `/projects`, của ADMIN mở `/tasks`.
- React `^19.2.7`, react-router-dom `^7.18.1`, TypeScript `~6.0.2`, Vite `^8.1.1` (`@vitejs/plugin-react`), icon `lucide-react`, lint bằng `oxlint ^1.71.0`. Không dùng thư viện UI / CSS framework, không có state manager (chỉ React state + Context).
- Deploy lên GitHub Pages dưới đường dẫn `/vdev-admin/` (CI: Node 22, pnpm 10).
- `expo` có trong `dependencies` (và thư mục `.expo/`) nhưng không được import ở `src/`.

## 2. Bản đồ thư mục

```
index.html, src/main.tsx      entry: render <App/>, import src/index.css
src/App.tsx                   router (basename "/vdev-admin"), ProtectedRoute / GuestRoute, "/" → "/tasks"
src/context/ThemeContext.tsx  ThemeProvider + useTheme(): Sáng / Tối / Hệ thống / Theme, lưu localStorage vdev_theme (theme đang chọn, cả bảng màu, ở vdev_palette), ghi <html data-theme data-skin>
src/theme/palettes.ts         20 bộ màu lập trình + màu nhấn, paletteVars() đổi thành biến CSS và chỉnh cho đủ tương phản
src/theme/library.ts          khoảng 220 theme nhiều người dùng, giữ tên gốc (Doki Theme, Gogh, daisyUI, 98.css, XP.css, NES.css, bộ màu chính thức), chia category; chỉ tải khi mở popup. Mỗi hình chỉ gán cho một theme. Kiểu dữ liệu, category, nguồn ở looks.ts
src/theme/scenes.ts + media/  hình nền chính thức của Dracula, Rosé Pine, Pop!_OS, KDE, GNOME. Repo public: chỉ thêm hình có tác giả và giấy phép rõ ràng; không dùng hình AI, không tự vẽ, không lấy hình nhân vật có bản quyền; thêm hình thì ghi vào public/third-party.txt
src/theme/effects.ts          nền động Vanta.js (three.js 0.134, bản mới hơn chưa thử) theo màu của theme, chỉ tải khi dùng; vẽ trong components/SceneLayer.tsx
src/theme/skins.css           kiểu nút, khung theo [data-skin] (soft, neon, mecha, win98, xp, nes, plain) và giao diện popup components/ThemePicker.tsx
src/theme/scene.ts            nền đang chọn: theo theme / hình có sẵn / nền động / ảnh, GIF, video của người dùng (chỉ nằm trong IndexedDB của trình duyệt, không gửi lên BE) / không hình; độ rõ tối đa 50% để chữ còn đọc được, tắt được chuyển động
src/context/AuthContext.tsx   AuthProvider + useAuth(): login / register / logout / Google login, tải /api/auth/profile; hasRole(user, ...roles)
src/services/api.ts           API client duy nhất: api.get/post/patch/delete, authFetch, getErrorMessage, cache, isNetworkError (không có mock: BE không chạy thì báo lỗi)
src/components/               Layout.tsx (sidebar + mobile header), ThemeToggle.tsx (ThemeSwitch ở sidebar, ThemeToggleButton ở trang đăng nhập / header mobile), MoneyInput.tsx, GoogleLoginButton.tsx,
                                NotificationBell.tsx (chuông thông báo task Dự án nhóm ở sidebar / header mobile, contract team-projects-api.md mục 11)
src/pages/*.tsx               một file / trang: Tasks, Dictation, Users, Finance, Liabilities, Learning, Dashboard, Login, Register, GoogleCallback
src/pages/tasks/              màn Tasks: TaskBoard / TaskTable / TaskCalendar (view), TaskDetail, TaskReview (diff),
                                PlanPanel (kế hoạch Claude), ReviewQueue, RunnersModal, AgentSettingsModal,
                                ProjectDocs + localDocs.ts (thư mục tài liệu local qua File System Access API + IndexedDB),
                                BlockEditor, git.tsx (PR / git flow), agent.ts (nhãn trạng thái plan/run/PR, useBusy),
                                shared.tsx (STATUS/PRIORITY options, ConfirmDialog, Popover, TagChip, format ngày)
src/pages/projects/           Dự án nhóm (contract src/doc/team-projects-api.md, tách khỏi Tasks cá nhân): shared.tsx (TEAM_STATUS, TEAM_ROLES,
                                useTasks, ProjectTabProps), ProjectOverview (dashboard), ProjectTasks (+ TaskFormModal), TeamTaskPanel (drawer chi tiết), TaskComments (bình luận: trả lời một cấp, cảm xúc, xoá),
                                ProjectPlan (milestone), ProjectGithub + github/ (tab GitHub: PR, Actions và log theo step, gắn repo chỉ ADMIN; contract src/doc/github-tab-api.md), TeamDocs, ProjectMembers (mời / vai trò), ProjectSettings (source), IntegrationSettings (webhook + token tích hợp vdi_, contract src/doc/webhooks-api.md), MarkdownEditor + attachments.ts (ô mô tả task: chọn / dán / kéo ảnh, file lên R2 qua URL ký sẵn, bỏ trùng bằng SHA-256, giới hạn ở team-projects-api.md mục 5.3), live.ts (useProjectLive: SSE `/events`, rơi về polling 20 giây khi BE chưa có) + LiveBadge, McpConnectModal (token vdp_)
src/services/afterLogin.ts    đường dẫn quay lại sau đăng nhập (sessionStorage), dùng cho link mời
src/pages/Podcast.tsx         trang Podcast (route /podcast): form một tập, danh sách tập, tự lưu bài lên khoá học bằng useBatchRunner(pick), hẹn đăng (scheduleVideos ở lessonSave.ts)
src/pages/Animation.tsx + animation/  Xưởng hoạt hình (route /animation, ADMIN, thay Studio / Truyện trong menu; video 16:9). Tab Asset: series, thẻ asset với prompt cho ChatGPT (ảnh toàn thân, bảng bộ phận, bảng bàn tay (8 dáng, ngón cử động; khớp Cổ tay), bảng đầu, miệng, bối cảnh, tiền cảnh, đạo cụ), dán / kéo ảnh, tách nền, pivot, vị trí miệng (AssetBoard, AssetTuner), ráp khớp + cỡ đầu với ô ráp thử (RigTuner; rigPreview.ts phải khớp rig.ts của vdev-video), giọng ElevenLabs cho từng nhân vật và người kể, Claude gợi ý (VoicePanel). Nút "Giao Claude vẽ" (cả series hoặc từng thẻ) chép bản giao việc cho Claude Code Desktop, trang tự đọc lại series 45 phút để ảnh mới hiện ra. Cách cầm của đạo cụ (chén / gậy / kiếm / xách) chỉnh trên thẻ và ở kho. Động tác vẽ sẵn (DrawnActions.tsx: thêm theo nhân vật, đánh dấu chỗ nắm / hướng vũ khí / trước-sau từng dáng; shot chọn hành động và vũ khí). Bối cảnh trên mặt nước (ô tích + vạch mạn thuyền, ScaleFields). Kích thước thật (cm) trên thẻ nhân vật / đạo cụ / cây cỏ, nút Claude ước lượng, đường chân trời của bối cảnh (ScaleFields), kho dùng chung lấy bối cảnh / đạo cụ / cây cỏ của series khác (SharedLibrary), tab Kho asset (?tab=library, LibraryTab.tsx: lọc theo phong cách `ASSET_STYLES` (Hoạt hình / Tả thực / 3D / Người que), rồi nhóm nhân vật / đạo cụ / vũ khí (đạo cụ cầm kiểu `sword` hoặc nhãn `vũ khí`) / con vật / bối cảnh / cây cỏ / hiện tượng (hiệu ứng engine tự vẽ, chỉ liệt kê), sửa chiều cao / phong cách / nhãn), tuỳ chọn dùng kho khi tạo series và khi viết kịch bản, tab Phòng tập (?tab=practice, PracticeRoom.tsx: video câm một nhân vật làm mọi động tác, đánh dấu đạt / chưa đạt), xa gần của nhân vật và đạo cụ trong từng shot (ShotEditor). Tab Video (?tab=video, Videos.tsx + ShotEditor.tsx): Claude viết kịch bản từ asset, chọn giọng cho người kể và từng nhân vật có lời ngay lúc duyệt (VoicePanel: nghe giọng mẫu, nghe câu thoại đầu tiên của người đó bằng giọng đang chọn), sửa từng shot (người nói / người kể, tư thế, cử chỉ, đi tới, cầm đồ, khung hình, máy quay, chuyển cảnh, tông màu, nguồn sáng, hiệu ứng), xem thử, render, đăng (ANIMATION_GENRE trong lessonWorker.ts). Gọi /assets và /animation của worker vdev-video (animationWorker.ts)
src/pages/story/              Truyện viễn tưởng: storyWorker.ts (kiểu + gọi /stories của worker, không qua BE), SeriesPanel (tạo series, sửa kinh thánh, tập mới + gợi ý, series nhớ gì),
                                OutlineView (dàn ý + ReviewCard điểm của biên tập viên, góp ý / duyệt), ScriptEditor (từng cảnh: tranh, máy quay, câu, mood; bản ngắn; lưu / render)
src/pages/users/              BlockList (chặn email / IP), blocks.ts (API + thông báo lỗi tiếng Việt)
src/pages/dictation/          PageSettings (cài đặt page của khoá học, lưu ở worker) + BatchGenerator (tạo nhiều bài một lần, xem video rồi duyệt một lần là hẹn giờ cả lô, mỗi ngày một video) + batchRunner.ts (useBatchRunner ở Dictation: trong lúc trang mở, tự đưa bài của lô lên khoá học và gắn link YouTube) + lessonSave.ts (lưu bài lên BE, gắn link, tiêu đề / nội dung bài đăng mặc định, dùng chung với LessonGenerator), VideoLibrary + videoStatus.ts (Quản lý video: mỗi bài học có video, gộp job của worker với videoUrl trên BE; trạng thái đang tạo / chỉ trên máy / đã hẹn / đã đăng, link Facebook, YouTube, link trong bài; gợi ý khung trống của lịch đăng, mở chéo với PublishSchedule) + LessonGenerator + ShotEditor (Chỉnh cảnh video Stick Talk: sửa bối cảnh, zoom, biểu cảm, hành động từng cảnh, xem thử ảnh / đoạn có tiếng do worker render, lưu rồi tạo lại video) + VideoPublish + PublishSchedule (+ FacebookOverview: Reels gần đây của page với lượt xem / thích / bình luận, bài đã lên lịch trên Facebook kể cả bài hẹn ngoài VDEV, đọc qua worker `GET /channels/:owner/facebook-content`) + ChannelManager + schedule.ts + lessonWorker.ts (form tạo bài, kết nối page Facebook và kênh YouTube cho từng thể loại, đăng và hẹn giờ Facebook, YouTube, lịch đăng theo tuần, gắn link vào bài học, gọi worker local của vdev-video), VideoLesson + video.ts (link → player), Reading (ghép câu thành bài đọc), Practice, SentenceManager, ImportSessions, grading.ts (chấm câu), media.ts (upload audio),
                                games/ (VocabGames: màn chờ + kết quả; DefenseGame: luật Thủ thành; defenseScene: đồ hoạ Canvas; defenseSound; common.ts)
src/doc/*.md                  đặc tả API của BE (contract): auth, tasks, task-agent-mcp, team-projects, webhooks (đề xuất, chờ BE; webhooks-be-prompt.md là prompt giao BE), dictation, finance, learning, notes
src/index.css                 design token (biến CSS sáng/tối) + toàn bộ class dùng chung; App.css gần như rỗng
DesignGuideline.md            chuẩn UI/UX (màu, chữ, bo góc, responsive, modal, empty state)
.github/workflows/main.yml    CI build + deploy GitHub Pages khi push main
```

## 3. Lệnh (từ `package.json` và CI)

```bash
pnpm install            # CI dùng: pnpm install --frozen-lockfile
pnpm dev                # vite
pnpm build              # tsc -b && vite build && cp dist/index.html dist/404.html
pnpm lint               # oxlint (cấu hình .oxlintrc.json: plugin react/typescript/oxc)
pnpm preview            # vite preview
```

- **Không có test** (không có script `test`, không có file test). Kiểm tra thay đổi bằng `pnpm build` (chạy cả `tsc -b`) và `pnpm lint`.
- Biến môi trường: `VITE_API_URL` trong `.env` (mặc định trong code: `http://localhost:3000`).

## 4. Quy ước code

- **Component**: named export `export const Tên: React.FC<Props> = (...) => {...}` (vd `src/pages/Tasks.tsx`, `src/components/Layout.tsx`). Chỉ `App` dùng `export default`.
- **Đặt tên**: file component PascalCase (`TaskDetail.tsx`), file helper camelCase (`agent.ts`, `localDocs.ts`); hằng số UPPER_SNAKE (`PLAN_STATUS`, `COLOR_PRESETS`).
- **Text giao diện bằng tiếng Việt**; comment trong code bằng tiếng Anh, ngắn, giải thích "vì sao".
- **Gọi API**: luôn qua `api` trong `src/services/api.ts` với path bắt đầu bằng `/api/...` — không tự `fetch` với BASE_URL. Upload `FormData` / tải file dùng `authFetch` (vd `src/pages/dictation/media.ts`, `ImportSessions.tsx`). `api.*` tự bóc `{ success, data }` và trả `data`.
- **Cache**: `api.get` cache theo `url + token`; mọi post/patch/delete xoá toàn bộ cache. Dữ liệu polling / cần mới thì gọi `api.get(url, { noCache: true })`.
- **Xử lý lỗi**: `try { ... } catch (err) { alert(getErrorMessage(err, 'Thông báo tiếng Việt')); }` (mẫu: `src/pages/Tasks.tsx`). `getErrorMessage` đọc body lỗi `{ success, message, errors }` của BE.
- **Xác nhận xoá**: dùng `ConfirmDialog` + `ConfirmState` từ `src/pages/tasks/shared.tsx` (Dictation cũng import từ đây); chỉ vài chỗ còn `window.confirm` (`AgentSettingsModal.tsx`, `ProjectDocs.tsx`), code mới nên dùng `ConfirmDialog`.
- **Nút đang chạy / chống double click**: `useBusy()` trong `src/pages/tasks/agent.ts`.
- **Phân quyền**: route chỉ cho role nào thì `<ProtectedRoute roles={['ADMIN']}>`; ẩn/hiện UI bằng `hasRole(user, 'ADMIN')`. Đây chỉ là tiện ích giao diện, BE mới là nơi chặn quyền (`src/doc/auth-api.md` mục 6).
- **State trên URL**: trang dùng `useSearchParams` cho lựa chọn hiện tại (`?project=&task=` ở Tasks, `?session=&lesson=&tab=` ở Dictation).
- **Sáng / Tối**: CSS tối viết dưới `:root[data-theme="dark"]` (không dùng `@media (prefers-color-scheme)`); script inline ở `index.html` áp theme trước khi vẽ, phải khớp `ThemeContext.tsx`.
- **Style**: class trong `src/index.css` + inline style dùng biến CSS (`var(--primary)`, `var(--text-muted)`, `var(--radius-sm)`…). Không hard-code màu cho trạng thái; theo `DesignGuideline.md` (bảng màu zinc trung tính, không gradient/blur/emoji trang trí, viền 1px).
- **Mất kết nối BE**: `authFetch` bắn `vdev:network-error` / `vdev:network-ok`, `Layout` hiện banner "Không thể kết nối đến máy chủ, vui lòng thử lại sau."; lỗi ném ra có đúng message đó (`isNetworkError`). Không còn dữ liệu giả / mock.
- **TypeScript** (`tsconfig.app.json`): `noUnusedLocals`, `noUnusedParameters` ⇒ biến/import thừa làm `pnpm build` lỗi; `verbatimModuleSyntax` ⇒ import kiểu phải ghi `type` (`import { ConfirmDialog, type ConfirmState } ...`); `erasableSyntaxOnly` ⇒ không dùng `enum`, namespace, parameter property. Dữ liệu từ API phần lớn để `any`.

## 5. Liên kết với repo khác

- **BE VDEV** (repo riêng, không nằm ở đây): mọi endpoint `/api/auth`, `/api/tasks`, `/api/task-projects`, `/api/task-tags`, `/api/agent/...`, `/api/team-projects`, `/api/team-tasks`, `/api/team-docs`, `/api/team-invites`, `/api/access-tokens`, `/api/dictation`, `/api/finance`, `/api/learning`, `/api/storage`, `/api/notes`. Contract nằm ở `src/doc/*.md` — đọc file tương ứng trước khi sửa tích hợp API.
- Auth: JWT Bearer lưu `localStorage` (`vdev_token`, `vdev_refresh_token`); 401 ⇒ `authFetch` gọi `/api/auth/refresh` một lần rồi thử lại, thất bại ⇒ phát event `vdev:session-expired` để `AuthContext` đăng xuất.
- **vdev-agent** (runner chạy trên máy người dùng, Claude Agent SDK + VDEV MCP tools): FE không gọi trực tiếp, chỉ đọc/ghi trạng thái plan / run / changeset / PR qua BE. Mô tả đầy đủ ở `src/doc/task-agent-mcp.md` (mục 15: git flow, workspace nhiều repo, `CLAUDE.md` của từng repo).
- **vdev-video** (thư mục cạnh repo này, Remotion, chạy trên máy cá nhân): tạo video bài học từ các câu rồi gắn vào `videoUrl` của lesson. Mỗi thể loại (Giao tiếp, Stickman...) cấu hình trong `src/genres.ts` của vdev-video, gồm kiểu video, series và kênh đăng riêng; form và lịch đăng đọc danh sách từ `/health` của worker, không định nghĩa lại ở đây. Thể loại "Podcast" (5–10 phút; ngày 2 bài: sáng dọc, tối ngang, job có `request.dailyTime` nên `slotFor` / `planDays` ở schedule.ts xếp theo giờ riêng) khai báo `words` qua `/health` nên hai form tạo bài lấy khoảng số từ theo đó; video trên 90 giây worker đăng Facebook thành video thường của page (không phải Reels). Form "Tạo bài bằng Claude" thể loại "Hội thoại" (English Daily Talk: Josh và Mia, chỉ 16:9, thẻ tiêu đề → Listen → Key Phrases, không Your turn) do worker khai báo qua `/health` nên form tự có, không cần sửa FE; gọi `pnpm worker` tại `http://localhost:4599` để lập kế hoạch, soạn bài, render; bài và task được trang lưu lên BE bằng phiên đăng nhập, video chỉ nằm trên máy. Đăng Reels và YouTube cũng đi qua worker, token nhập ở màn Quản lý kênh đi thẳng vào worker (không qua BE, không bao giờ đọc lại được), token chỉ nằm ở worker; đăng YouTube xong trang tự PATCH `videoUrl` của bài học.
- **Dự án nhóm**: Quyền theo vai trò dự án (`roleAtLeast` trong `src/pages/projects/shared.tsx`) chỉ để ẩn / hiện UI, BE kiểm tra lại. MCP là remote trên BE (`/api/mcp`), FE chỉ tạo token và hiển thị lệnh `claude mcp add`.
- **Chấm câu Dictation**: `src/pages/dictation/grading.ts` phải khớp 1:1 với `dictation-grading.util.ts` của BE và quy tắc ở `src/doc/dictation-api.md` mục 4 — sửa một bên thì phải sửa bên kia và cập nhật tài liệu.

## 6. Điều cần tránh / bẫy

- **Lỗi mạng**: mọi request qua `authFetch` ném `Error(NETWORK_ERROR_MESSAGE)` khi không tới được BE. `AuthContext` giữ token trong trường hợp này (không đăng xuất). Trang gọi `fetch` riêng tới worker vdev-video (`lessonWorker.ts`, `storyWorker.ts`) tự xử lý lỗi của nó.
- `base: '/vdev-admin/'` (`vite.config.ts`) và `basename="/vdev-admin"` (`src/App.tsx`) phải đổi cùng nhau. Dev server phục vụ ở `/vdev-admin/`.
- Bước `cp dist/index.html dist/404.html` trong build là để GitHub Pages trả SPA cho mọi route — đừng bỏ.
- `.github/workflows/.github/workflows/deploy.yml` nằm sai chỗ nên GitHub không chạy; workflow thật là `.github/workflows/main.yml`.
- Có cả `package-lock.json` và `pnpm-lock.yaml`; CI dùng pnpm với `--frozen-lockfile` ⇒ thêm/bỏ dependency thì phải cập nhật `pnpm-lock.yaml`.
- `.env` được commit (chứa `VITE_API_URL` trỏ BE thật); đừng thêm secret vào đó. Một số chỗ đọc `import.meta.env.VITE_API_URL` trực tiếp (`src/pages/Learning.tsx`, `src/pages/tasks/RunnersModal.tsx`).
- `Walkthrough.md` nhắc tới `src/pages/Notes.tsx` — file này không còn; `/notes` redirect sang `/tasks`.
- `src/doc/update_v1.01.md` là bản bổ sung cũ dạng text thô; ưu tiên `tasks-api.md` / `notes-api.md` khi mâu thuẫn.
- Trạng thái task `COMPLETED` (Done) chỉ người dùng đặt; luồng của Claude dừng ở `IN_REVIEW` (xem `src/doc/task-agent-mcp.md` mục 3.1). Nhãn/màu trạng thái lấy từ `STATUS_OPTIONS` (`shared.tsx`) và `PLAN_STATUS` / `RUN_STATUS` (`agent.ts`), đừng định nghĩa lại.
- Google login redirect về `FRONTEND_URL` của BE (`src/doc/auth-api.md` mục 5): chạy FE local trỏ vào BE thật sẽ bị đưa về site production sau khi đăng nhập.
- `localDocs.ts` dùng File System Access API — chỉ chạy trên Chrome / Edge; kiểm tra `isLocalDocsSupported()`.
