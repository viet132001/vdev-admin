# VDEV Authentication Module API Integration Guide

Tài liệu này cung cấp chi tiết đặc tả API của **Authentication Module** để các lập trình viên Web Admin và App Client (iOS, Android, Web) tích hợp tính năng đăng ký, đăng nhập và phân quyền trước khi thực hiện các tính năng khác.

---

## 1. Đăng ký tài khoản (Register)

* **Endpoint:** `POST /api/auth/register`
* **Mô tả:** Đăng ký tài khoản người dùng mới.
* **Payload (Body):**
```json
{
  "email": "user@vdev.local",
  "password": "Password123",
  "fullName": "Nguyen Van A"
}
```
* **Phản hồi thành công (201 Created):**
```json
{
  "id": "7b2d5a3f-1d89-4e78-ba2e-3f890ad67a12",
  "email": "user@vdev.local",
  "fullName": "Nguyen Van A",
  "status": "ACTIVE",
  "createdAt": "2026-07-20T14:20:00.000Z"
}
```

---

## 2. Đăng nhập hệ thống (Login)

* **Endpoint:** `POST /api/auth/login`
* **Mô tả:** Đăng nhập hệ thống bằng email và mật khẩu để lấy access token.
* **Payload (Body):**
```json
{
  "email": "user@vdev.local",
  "password": "Password123"
}
```
* **Phản hồi thành công (201 Created):**
```json
{
  "user": {
    "id": "7b2d5a3f-1d89-4e78-ba2e-3f890ad67a12",
    "email": "user@vdev.local",
    "fullName": "Nguyen Van A",
    "avatarFileId": null,
    "roles": ["USER"]
  },
  "accessToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ1c2VySWQiOiI3YjJkNWEzZi0xZDg5LTRlNzgtYmEyZS0zZjg5MGFkNjdhMTIiLCJlbWFpbCI6InVzZXJAdmRldi5sb2NhbCIsImlhdCI6MTc4NTEyODAwMCwiZXhwIjoxNzg1MjE0NDAwfQ.xxxxxxx",
  "refreshToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.xxxxxxx"
}
```

* `accessToken` hết hạn sau **1 giờ**, `refreshToken` hết hạn sau **7 ngày**.

---

## 2.1. Làm mới token (Refresh)

* **Endpoint:** `POST /api/auth/refresh`
* **Mô tả:** Đổi `refreshToken` lấy cặp token mới khi `accessToken` hết hạn (API trả 401). `refreshToken` không dùng được làm Bearer token cho các API khác.
* **Payload (Body):**
```json
{
  "refreshToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.xxxxxxx"
}
```
* **Phản hồi thành công (201 Created):**
```json
{
  "accessToken": "eyJ...",
  "refreshToken": "eyJ..."
}
```
* **Lỗi (401):** refresh token sai/hết hạn → client xoá token và chuyển về màn đăng nhập.

---

## 3. Xem thông tin tài khoản hiện tại (Get Profile)

* **Endpoint:** `GET /api/auth/profile`
* **Mô tả:** Lấy thông tin chi tiết của người dùng đang đăng nhập dựa trên token.
* **Xác thực:** Yêu cầu đính kèm Header `Authorization: Bearer <JWT_TOKEN>`.
* **Phản hồi thành công (200 OK):**
```json
{
  "id": "7b2d5a3f-1d89-4e78-ba2e-3f890ad67a12",
  "email": "user@vdev.local",
  "fullName": "Nguyen Van A",
  "avatarFileId": null,
  "phoneNumber": null,
  "status": "ACTIVE",
  "emailVerified": false,
  "lastLoginAt": "2026-07-20T14:21:00.000Z",
  "createdAt": "2026-07-20T14:20:00.000Z",
  "updatedAt": "2026-07-20T14:21:00.000Z",
  "deletedAt": null,
  "roles": ["USER"]
}
```

---

## 3b. Sửa thông tin của chính mình (Update Profile)

* **Endpoint:** `PATCH /api/auth/profile`
* **Xác thực:** mọi user đã đăng nhập (không cần `ADMIN`; `PATCH /api/users/:id` ở mục 6 chỉ dành cho admin).
* **Body:** `{ "fullName": "Anh Long" }`
* **Phản hồi (200):** profile như `GET /api/auth/profile`.
* **400:** `fullName` rỗng hoặc dài quá 100 ký tự.

---

## 3c. Đặt / đổi mật khẩu (Change Password)

* **Endpoint:** `PATCH /api/auth/password`
* **Xác thực:** mọi user đã đăng nhập.
* **Body:** `{ "currentPassword": "old-secret", "newPassword": "new-secret" }`. `newPassword` 6–128 ký tự.
* Tài khoản tạo bằng Google chưa có mật khẩu (`hasPassword: false` trong profile): bỏ `currentPassword`, lần này là **đặt mật khẩu** để đăng nhập bằng email + mật khẩu (vd. app vdev-english). Đăng nhập Google vẫn dùng được.
* Đã có mật khẩu: `currentPassword` sai hoặc thiếu ⇒ `400` "Mật khẩu hiện tại không đúng".
* **Phản hồi (200):** profile như `GET /api/auth/profile`. Ghi audit `SET_PASSWORD` / `CHANGE_PASSWORD`. Phiên đăng nhập khác không bị đăng xuất.
* `GET /api/auth/profile` có thêm `hasPassword` (boolean).

---

## 4. Cách thức sử dụng Token trong các API tiếp theo

Tất cả các API được bảo vệ bằng `JwtAuthGuard` (như Note, Learning, Finance) đều yêu cầu Client đính kèm Access Token vào Header:

* **Header Key:** `Authorization`
* **Header Value:** `Bearer <ACCESS_TOKEN>`

*Ví dụ cấu hình Header:*
```http
Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ1c2VySWQiOiI3YjJkNWEzZi0xZDg5LTR...
```

---

## 5. Đăng nhập bằng Google

Luồng redirect toàn trang, BE không có session:

1. FE sinh `state` ngẫu nhiên, lưu `sessionStorage`, chuyển trình duyệt tới `GET /api/auth/google?state=<state>`.
2. BE redirect sang Google; Google gọi lại `GET /api/auth/google/callback`.
3. BE redirect về FE:
   * Thành công: `{FRONTEND_URL}/auth/google/callback#accessToken=...&refreshToken=...&state=<state>`
   * Thất bại (từ chối, lỗi Google, email chưa xác minh): `{FRONTEND_URL}/login?oauth_error=google`
4. FE đối chiếu `state` với giá trị đã lưu, không khớp thì từ chối. Khớp thì lưu token, xoá fragment khỏi URL và gọi `GET /api/auth/profile`.

* Token nằm trong fragment để không bị gửi tới server nào; `state` chống login CSRF.
* Tài khoản mới nhận role `USER`. Email đã tồn tại thì liên kết Google vào tài khoản đó.
* Biến môi trường BE: `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_CALLBACK_URL`, `FRONTEND_URL` (gồm base path, vd. `https://viet132001.github.io/vdev-admin`).

---

## 6. Vai trò (Role)

* Ba role: `ADMIN`, `USER`, `PROJECT_CREATOR` (chỉ được tạo dự án nhóm, xem `team-projects-api.md`). Mọi tài khoản có ít nhất `USER`; một user có thể có nhiều role.
* `POST /api/auth/login` (`user.roles`) và `GET /api/auth/profile` (`roles`) trả mảng mã role, ví dụ `["USER"]`.
* Role đọc từ DB ở mỗi request nên thu hồi có hiệu lực ngay, không cần đăng nhập lại.
* **Admin đầu tiên:** đặt `ADMIN_EMAILS=a@x.dev,b@x.dev` ở BE; email trong danh sách nhận `ADMIN` khi đăng nhập bằng **Google** (đăng nhập bằng mật khẩu không được cấp vì email chưa xác minh).

Các API dưới đây yêu cầu role `ADMIN`, thiếu quyền trả **403**.

### `GET /api/users?search=&page=1&limit=20`

`limit` tối đa 100; `search` tìm theo email hoặc họ tên, không phân biệt hoa thường. `lastLoginAt` là lần đăng nhập gần nhất bằng mật khẩu hoặc Google (làm mới token không tính), `null` nếu chưa có.

```json
{
  "data": [
    {
      "id": "7b2d5a3f-1d89-4e78-ba2e-3f890ad67a12",
      "email": "user@vdev.local",
      "fullName": "Nguyen Van A",
      "avatarFileId": null,
      "status": "ACTIVE",
      "lastLoginAt": "2026-07-21T08:00:00.000Z",
      "createdAt": "2026-07-20T14:20:00.000Z",
      "roles": ["USER"],
      "providers": ["GOOGLE"]
    }
  ],
  "total": 1,
  "page": 1,
  "limit": 20,
  "totalPages": 1
}
```

### `GET /api/users/roles`

```json
[{ "code": "ADMIN", "name": "Administrator", "description": "..." }]
```

### `PATCH /api/users/:id/roles`

Đặt lại **toàn bộ** role của user, trả về user như một phần tử của danh sách trên.

```json
{ "roles": ["USER", "ADMIN"] }
```

* **400:** `roles` rỗng, role không tồn tại, hoặc gỡ `ADMIN` của admin cuối cùng (`Cannot remove the last admin`).
* **404:** không tìm thấy user.

### `PATCH /api/users/:id`

Sửa họ tên, trả về user như một phần tử của danh sách trên.

```json
{ "fullName": "Anh Long" }
```

* **400:** `fullName` rỗng hoặc dài quá 100 ký tự.
* **404:** không tìm thấy user.

### `DELETE /api/users/:id`

Xoá mềm tài khoản: đặt `deletedAt`, đổi email thành `deleted.<timestamp>.<email>` để giải phóng email, bỏ liên kết Google, thu hồi token runner (`vdr_`) và token MCP (`vdp_`). Phiên đang mở bị 401 ở request tiếp theo. Người đó đăng ký / đăng nhập Google lại thì thành **tài khoản mới** (không còn dữ liệu, dự án nhóm cũ). Trả `{ "id": "..." }`.

* **400:** xoá chính mình (`Cannot delete yourself`) hoặc xoá user đang có `ADMIN` (`Cannot delete an admin`, gỡ quyền trước).
* **404:** không tìm thấy user.


---

## 7. Chặn email và IP

Yêu cầu role `ADMIN`.

| Đối tượng | Khi bị chặn |
|---|---|
| Email | Không đăng ký hay đăng nhập được (cả Google). Phiên đang mở bị đăng xuất ở request tiếp theo (401), token runner bị thu hồi |
| IP | Mọi request từ IP đó nhận **403** `Access blocked` |

* **Google:** email bị chặn được redirect về `{FRONTEND_URL}/login?oauth_error=blocked`.
* **Chuẩn hoá email:** Gmail bỏ dấu chấm và phần sau `+`, nên `a.b+x@gmail.com` và `ab@gmail.com` là một.
* `GET /api/users` có thêm `lastLoginIp`, `emailBlockId`, `ipBlockId` (`null` nếu không bị chặn).

### `GET /api/access-blocks`

```json
[{ "id": "uuid", "type": "EMAIL", "value": "ab@gmail.com", "reason": "Spam", "createdAt": "2026-11-05T07:00:00.000Z" }]
```

### `POST /api/access-blocks`

```json
{ "type": "IP", "value": "8.8.8.8", "reason": "Spam" }
```

* **400:** email/IP sai định dạng, email của admin, IP nội bộ, IP đang gọi API, hoặc IP đăng nhập gần nhất của một admin.
* **409:** đã chặn rồi.

### `DELETE /api/access-blocks/:id`

Bỏ chặn. **404** nếu không tồn tại. Token runner đã thu hồi không được khôi phục.

### Lưu ý vận hành

* Danh sách chặn được giữ trong RAM của BE: sửa trực tiếp trong DB thì phải khởi động lại BE, và BE chỉ chạy đúng với một instance.
* Lấy IP thật cần nginx gửi `X-Forwarded-For` (`proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;`).

---

## 8. Ảnh đại diện (Cloudflare R2)

Khoá R2 (Access Key / Secret) chỉ nằm ở BE, FE không giữ. Luồng: BE ký URL PUT ngắn hạn → trình duyệt PUT thẳng lên R2 → PATCH profile bằng URL công khai.

### `POST /api/auth/avatar/upload-url`
* Body: `{ "contentType": "image/png", "size": 123456 }` — chỉ `image/jpeg | image/png | image/webp`, tối đa 2MB (BE kiểm tra lại).
* Trả `{ "uploadUrl": "<presigned PUT, hết hạn ~5 phút>", "publicUrl": "https://<domain công khai của bucket>/avatars/<userId>/<uuid>.png" }`.
* Key nên cố định theo user (`avatars/<userId>/...`); `publicUrl` phải là domain public của bucket (r2.dev hoặc custom domain), KHÔNG phải `*.r2.cloudflarestorage.com` (endpoint S3, cần chữ ký).

### `PATCH /api/auth/avatar`
* Body: `{ "avatarUrl": "https://..." }` — BE chỉ nhận URL thuộc domain public của bucket. `GET /api/auth/profile` trả URL này ở `avatarFileId`.

### Cấu hình R2
* CORS của bucket: `AllowedOrigins` gồm origin FE (`http://localhost:5173`, domain GitHub Pages), `AllowedMethods: ["PUT"]`, `AllowedHeaders: ["Content-Type"]`.
