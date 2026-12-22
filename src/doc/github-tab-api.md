# Tab GitHub của Dự án nhóm — contract API

Giai đoạn 1 (chỉ đọc). Bổ sung cho `team-projects-api.md`: cùng tiền tố `api/team-projects/:id`
(`:id` = UUID hoặc mã dự án), JWT người dùng, response bọc `{ success, data, message }`.

## 1. Quyết định thiết kế

- BE gọi **GitHub REST API** (`https://api.github.com`, cố định) bằng **fine-grained PAT chỉ đọc**, mỗi repo một token.
  Quyền cần: Metadata, Contents, Pull requests, Actions, Checks, Commit statuses — tất cả **Read-only**.
- Token và secret webhook mã hoá AES-256-GCM (`SecretCipherService`). API không bao giờ trả token; chỉ trả 4 ký tự cuối.
  Secret webhook chỉ trả **một lần** khi tạo / đổi.
- Không lưu PR / run vào DB. Cache trong RAM (30 giây) kèm `ETag` (GitHub trả 304 không tính vào rate limit).
- Realtime: webhook GitHub ⇒ `TeamEvent` ⇒ SSE sẵn có. Không cấu hình webhook thì FE tự tải lại mỗi 60 giây.

## 2. Mô hình dữ liệu

`TeamGithubRepo` (một dự án nhiều repo):
`id, projectId, sourceId?, owner, repo, devBranch='dev', stagingBranch='staging', mainBranch='main',`
`tokenEnc, tokenLast4, webhookSecretEnc, lastCheckedAt?, lastError?, createdById, createdAt, updatedAt`;
unique `(projectId, owner, repo)`. Gỡ repo = xoá hẳn (token không còn trong DB).

`TeamGithubDelivery`: `id` (= `X-GitHub-Delivery`), `repoId`, `createdAt` — chống phát lại, giữ 7 ngày.

Migration: `20261222000000_add_team_github_repos`, `20261222000100_add_team_github_deliveries`.

## 3. Phân quyền (vai trò trong dự án)

| Việc | VIEWER | MEMBER | MANAGER | OWNER | ADMIN hệ thống (là thành viên) |
|---|---|---|---|---|---|
| Xem repo, PR, run, job, step | ✓ | ✓ | ✓ | ✓ | ✓ |
| Xem log | – | ✓ | ✓ | ✓ | ✓ |
| Gắn / sửa / gỡ repo, đổi secret, kiểm tra kết nối | – | – | – | ✓ | ✓ |

Người ngoài dự án: **404** (quy tắc chung của dự án nhóm: không lộ dự án tồn tại). Thành viên thiếu quyền: **403**.

## 4. Endpoint

### 4.1 Repo

| Method | Đường dẫn (sau `api/team-projects/:id/github`) | Ghi chú |
|---|---|---|
| GET | `/repos` | danh sách |
| POST | `/repos` | `{ owner, repo, token, sourceId?, devBranch?, stagingBranch?, mainBranch? }` → `{ repo, webhookSecret }`. BE thử kết nối trước khi lưu |
| PATCH | `/repos/:repoId` | `{ token?, sourceId?, devBranch?, stagingBranch?, mainBranch? }` |
| POST | `/repos/:repoId/check` | `{ ok, error, missingBranches[] }` |
| POST | `/repos/:repoId/webhook-secret` | `{ webhookSecret }` |
| DELETE | `/repos/:repoId` | |

`repo` = `{ id, owner, repo, fullName, htmlUrl, sourceId, devBranch, stagingBranch, mainBranch, tokenLast4, webhookPath, lastCheckedAt, lastError }`.

### 4.2 PR — `GET /repos/:repoId/pulls?state=open|closed|all&author=&page=`

20 PR mỗi trang, mới cập nhật trước. `author` lọc trong trang hiện tại.

```json
{
  "page": 1,
  "hasMore": true,
  "items": [{
    "number": 12, "title": "…", "url": "…", "author": "login",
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

`dependsOn`: PR cùng trang, đã vào dev nhưng chưa lên staging, merge trước và đụng cùng module — nên đưa lên cùng.

### 4.3 Actions

| Method | Đường dẫn | Trả về |
|---|---|---|
| GET | `/repos/:repoId/runs?branch=&page=` | `{ page, hasMore, items: run[] }` |
| GET | `/repos/:repoId/runs/:runId/jobs` | `job[]` kèm `steps[]` |
| GET | `/repos/:repoId/jobs/:jobId/logs?step=` | `{ text, truncated }` — MEMBER trở lên |

`run` = `{ id, name, title, branch, event, status, conclusion, actor, url, startedAt, updatedAt, durationSec }`.
`job` = `{ id, name, status, conclusion, url, startedAt, completedAt, durationSec, progress: { done, total }, steps[] }`,
`step` = `{ number, name, status, conclusion, startedAt, completedAt, durationSec }`.

Log: **che bí mật trước**, rồi giữ tối đa 200 KB cuối (đầu bị cắt có dòng chú thích). `step` = số step; BE cắt theo
khoảng thời gian của step (độ chính xác tới giây nên có thể lẫn vài dòng ở ranh giới). Log chỉ có khi job đã xong.

## 5. Webhook GitHub → VDEV

`POST /api/github/webhooks/:repoId` — không JWT; xác thực `X-Hub-Signature-256` bằng secret của repo.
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
| Token sai / hết hạn / thiếu quyền, repo không thấy | 400, message tiếng Việt |
| GitHub rate limit | 429, message kèm giờ thử lại |
| GitHub lỗi / không phản hồi (timeout 15 giây) | 502 |

Không bao giờ dùng 401 cho lỗi token GitHub (FE coi 401 là hết phiên đăng nhập).

## 7. Giai đoạn

1. **Chỉ đọc** (GH-01 → GH-06): tài liệu này.
2. **Chọn PR + 2 người duyệt** (GH-07): sau khi GĐ1 chạy ổn và chốt cách kích hoạt pipeline. Prod không tự deploy.
3. **Monitoring VPS** (GH-08): sau khi có agent trên Prod (GH-09).
