# Tab GitHub của Dự án nhóm — contract API

Giai đoạn 1 (chỉ đọc). Bổ sung cho `team-projects-api.md`: cùng tiền tố `api/team-projects/:id`
(`:id` = UUID hoặc mã dự án), JWT người dùng, response bọc `{ success, data, message }`.

## 1. Quyết định thiết kế

- BE gọi **GitHub REST API** (`https://api.github.com`, cố định) bằng một **fine-grained PAT chỉ đọc** ở biến `GITHUB_TOKEN`.
  Quyền cần: Metadata, Contents, Pull requests, Actions, Commit statuses — tất cả **Read-only**.
  Repo thuộc tài khoản cá nhân: token fine-grained phải do **chủ repo** tạo; người chỉ là collaborator không tạo được.
  Token không đọc được check-runs thì CI lấy từ lượt chạy GitHub Actions.
- Token và `GITHUB_WEBHOOK_SECRET` **chỉ nằm trong `.env` của BE**: không lưu DB, không nhập qua giao diện, API không trả ra.
- Vì token dùng chung cho cả server, chỉ **ADMIN hệ thống** được gắn / sửa / gỡ repo (nếu không, chủ một dự án bất kỳ
  có thể đọc mọi repo mà token thấy).
- Không lưu PR / run vào DB. Cache trong RAM (30 giây) kèm `ETag` (GitHub trả 304 không tính vào rate limit).
- Realtime: webhook GitHub ⇒ `TeamEvent` ⇒ SSE sẵn có. Không cấu hình webhook thì FE tự tải lại mỗi 60 giây.

## 2. Mô hình dữ liệu

`TeamGithubRepo` (một dự án nhiều repo):
`id, projectId, sourceId?, owner, repo, devBranch='dev', stagingBranch='staging', mainBranch='main',`
`lastCheckedAt?, lastError?, createdById, createdAt, updatedAt`;
unique `(projectId, owner, repo)`. Gỡ repo = xoá hẳn.

`TeamGithubDelivery`: `id` (= `X-GitHub-Delivery`), `repoId`, `createdAt` — chống phát lại, giữ 7 ngày.

Migration: `20261222000000_add_team_github_repos`, `20261222000100_add_team_github_deliveries`.

## 3. Phân quyền (vai trò trong dự án)

| Việc | VIEWER | MEMBER | MANAGER | OWNER | ADMIN hệ thống (là thành viên) |
|---|---|---|---|---|---|
| Xem repo, PR, run, job, step | ✓ | ✓ | ✓ | ✓ | ✓ |
| Xem log | – | ✓ | ✓ | ✓ | ✓ |
| Gắn / sửa / gỡ repo, kiểm tra kết nối | – | – | – | – | ✓ |

Người ngoài dự án: **404** (quy tắc chung của dự án nhóm: không lộ dự án tồn tại). Thành viên thiếu quyền: **403**.

## 4. Endpoint

### 4.1 Repo

| Method | Đường dẫn (sau `api/team-projects/:id/github`) | Ghi chú |
|---|---|---|
| GET | `/repos` | danh sách |
| POST | `/repos` | `{ owner, repo, sourceId?, devBranch?, stagingBranch?, mainBranch? }`. BE thử kết nối trước khi lưu |
| PATCH | `/repos/:repoId` | `{ sourceId?, devBranch?, stagingBranch?, mainBranch? }` |
| POST | `/repos/:repoId/check` | `{ ok, error, missingBranches[] }` |
| DELETE | `/repos/:repoId` | |

`repo` = `{ id, owner, repo, fullName, htmlUrl, sourceId, devBranch, stagingBranch, mainBranch, webhookPath, lastCheckedAt, lastError }`.

### 4.2 PR — `GET /repos/:repoId/pulls`

| Tham số | Giá trị |
|---|---|
| `state` | `all` (mặc định), `open`, `draft`, `merged`, `closed` (đóng mà không merge) |
| `q` | tìm trong tiêu đề, nhánh, login, tên, `#số` |
| `author`, `base` | login GitHub, nhánh đích |
| `env` | `in:dev`, `out:dev`, `in:staging`, `out:staging`, `in:main`, `out:main` |
| `ci` | `success`, `failure`, `pending`, `none` |
| `module` | tên module |
| `days` | cập nhật trong N ngày (1–365) |
| `sort` | `updated` (mặc định), `created` |
| `page` | 20 PR mỗi trang |

BE lọc trên tối đa 300 PR đang mở và 300 PR đã đóng mới nhất. `ci` và `module` phải gọi GitHub cho từng PR nên chỉ xét 100 PR.
`limited: true` khi còn PR cũ hơn chưa được xét.
`counts`: số PR theo trạng thái với các bộ lọc khác đang áp; `null` khi lọc `ci` / `module`.

```json
{
  "page": 1,
  "hasMore": true,
  "total": 42,
  "counts": { "all": 42, "open": 5, "draft": 1, "merged": 30, "closed": 7 },
  "limited": false,
  "facets": { "authors": [{ "login": "a", "name": "A", "avatarUrl": "…" }], "bases": ["dev"], "modules": [] },
  "items": [{
    "number": 12, "title": "…", "url": "…", "author": "login", "authorName": "Tên trên GitHub", "avatarUrl": "…",
    "head": "feat/x", "base": "dev", "state": "open|closed|merged", "draft": false,
    "createdAt": "…", "updatedAt": "…", "mergedAt": null,
    "ci": "success|failure|pending|none|unknown",
    "modules": ["satori_payroll"],
    "env": { "dev": true, "staging": false, "main": null },
    "dependsOn": [9]
  }]
}
```

`env`: `true` đã có trên nhánh, `false` chưa, `null` không xác định (PR cũ hơn phần lịch sử được quét: 300 commit).
Một PR được coi là đã lên nhánh khi nhánh có commit: đúng SHA merge / head, hoặc message chứa
`(cherry picked from commit <sha>)`, hoặc dòng tiêu đề kết thúc bằng `(#<số PR>)` (squash / cherry-pick giữ tiêu đề).
Hạn chế: revert sau đó không được trừ ra.

`dependsOn`: PR trong kết quả đã xét, đã vào dev nhưng chưa lên staging, merge trước và đụng cùng module — nên đưa lên cùng.

### 4.3 Actions

| Method | Đường dẫn | Trả về |
|---|---|---|
| GET | `/repos/:repoId/runs?branch=&status=&event=&actor=&workflow=&page=` | `{ page, hasMore, items: run[], facets: { workflows[], actors[] } }` |
| GET | `/repos/:repoId/runs/:runId/jobs` | `job[]` kèm `steps[]` |
| GET | `/repos/:repoId/jobs/:jobId/logs?step=` | `{ text, truncated }` — MEMBER trở lên |

`run` = `{ id, name, title, branch, event, status, conclusion, actor, actorName, avatarUrl, url, startedAt, updatedAt, durationSec }`.
`job` = `{ id, name, status, conclusion, url, startedAt, completedAt, durationSec, progress: { done, total }, steps[] }`,
`step` = `{ number, name, status, conclusion, startedAt, completedAt, durationSec }`.

Log: **che bí mật trước**, rồi giữ tối đa 200 KB cuối (đầu bị cắt có dòng chú thích). `step` = số step; BE cắt theo
khoảng thời gian của step (độ chính xác tới giây nên có thể lẫn vài dòng ở ranh giới). Log chỉ có khi job đã xong.

### 4.4 Hàng chờ deploy

Chỉ ghi nhận yêu cầu và kết quả. VDEV **không** tự chạy pipeline, không đổi gì trên GitHub hay server.

| Method | Đường dẫn | Ai | Ghi chú |
|---|---|---|---|
| GET | `/deploys` | VIEWER+ | `{ pending[], history[], devops[], canRequest, canHandle, canAssignDevops }` |
| POST | `/repos/:repoId/deploys` | MEMBER+ | `{ prNumber, target: "staging"\|"main" }`; tên nhánh, tiêu đề BE tự lấy từ GitHub |
| PATCH | `/deploys/:deployId` | devops / người xin | `{ status }`: `DEPLOYED`, `REJECTED` (devops, ADMIN); `CANCELLED` (thêm người xin) |
| POST | `/devops` | MANAGER+, ADMIN | `{ userIds[] }` thay toàn bộ danh sách devops |

Mỗi PR chỉ có một yêu cầu đang chờ cho mỗi đích (409). Sự kiện `github.deploy`.
Migration `20261222000200_add_team_github_deploys` (thêm `TeamMember.isDevops`, bảng `TeamGithubDeploy`).

### 4.5 Tài khoản GitHub của thành viên

| Method | Đường dẫn | Ai | Ghi chú |
|---|---|---|---|
| GET | `/repos/:repoId/release` | VIEWER+ | `{ branches, uat: { nextBranch, items }, prod: { nextBranch, items }, backports, unknown, limited }`: PR đã vào dev chờ lên UAT / Prod (nhận theo dấu `cherry-pick -x`), hotfix chưa bù; chỉ đọc |
| GET | `/accounts` | VIEWER+ | `{ items: [{ userId, fullName, avatarFileId, githubLogin }], canEditAll, people: [{ login, name, avatarUrl }] }` (`people`: cộng tác viên của repo đã gắn, để chọn) |
| PATCH | `/accounts/:userId` | bản thân; MANAGER+, ADMIN sửa người khác | `{ login }`, `null` để gỡ; lưu chữ thường, trùng trong dự án trả 409 |

Chỉ tự khai, không xác thực với GitHub. Migration `20261222000300_add_team_member_github_login`.

### 4.6 Phiên bản các nhánh

`GET /repos/:repoId/branches?page=&q=` (VIEWER+), 20 nhánh mỗi trang, `main` / `staging` / `dev` đứng đầu.
Mỗi nhánh: `name, isEnv, protected, sha, tags[], message, url, author, authorName, avatarUrl, updatedAt, ahead, behind, pull`.
`ahead` / `behind` so với nhánh main (`null` cho chính main). Chỉ xét tối đa 300 nhánh (`limited`).

### 4.7 Cache

BE giữ kết quả GitHub 30 giây; từ 30 giây đến 5 phút trả ngay bản cũ và làm mới ở nền. Webhook xoá cache của repo.

## 5. Webhook GitHub → VDEV

`POST /api/github/webhooks/:repoId` — không JWT; xác thực `X-Hub-Signature-256` bằng `GITHUB_WEBHOOK_SECRET`
(chưa đặt biến này thì mọi request bị từ chối).
Content type `application/json`, body tối đa 1 MB. Sự kiện chọn ở GitHub: Pull requests, Workflow runs, Check runs, Pushes.

| Kết quả | Mã |
|---|---|
| Nhận và phát sự kiện | 200 `{ accepted: true }` |
| Trùng delivery / sự kiện không quan tâm | 200 `{ accepted: false }` |
| Sai / thiếu chữ ký, repo không tồn tại | 401 |
| Body quá lớn | 413 |

`TeamEvent` mới: `github.repo` (gắn / sửa / gỡ), `github.pr`, `github.run`, `github.push`; `data.github = { repoId, … }`.
Webhook **ra ngoài** của dự án chỉ nhận `github.*` khi đăng ký đích danh (bộ lọc rỗng không gồm chúng).

## 6. Lỗi

| Tình huống | Mã |
|---|---|
| Chưa đặt `GITHUB_TOKEN`, token sai / hết hạn / thiếu quyền, repo không thấy | 400, message tiếng Việt |
| GitHub rate limit | 429, message kèm giờ thử lại |
| GitHub lỗi / không phản hồi (timeout 15 giây) | 502 |

Không bao giờ dùng 401 cho lỗi token GitHub (FE coi 401 là hết phiên đăng nhập).

## 7. Giai đoạn

1. **Chỉ đọc** (GH-01 → GH-06): tài liệu này.
2. **Hàng chờ deploy** (GH-07): người làm xin, devops xử lý (mục 4.4). Chưa tự kích hoạt pipeline.
3. **Monitoring VPS** (GH-08): sau khi có agent trên Prod (GH-09).
