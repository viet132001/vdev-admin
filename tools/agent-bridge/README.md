# Cầu nối AI Agent

Trang **AI Agent** (`/ai-agent`) chạy trong trình duyệt nên không tự gọi được Claude Code / Codex. Cầu nối này chạy trên máy bạn, dùng đúng tài khoản Claude Code / Codex đã đăng nhập, và chỉ nghe ở `127.0.0.1`.

```bash
pnpm agent
```

## MCP của VDEV

- **Claude**: dùng server tên `vdev` đã thêm bằng `claude mcp add --scope user ...` (lệnh lấy ở Dự án → Kết nối MCP). Các MCP khác của bạn không được nạp vào khung chat này.
- **Codex**: đặt token vào biến môi trường `VDEV_MCP_TOKEN` rồi mở lại terminal. Có biến này thì Claude cũng dùng nó.

## Agent làm được gì

- Không có shell, không đọc / ghi file. Chỉ gọi các công cụ `vdev` liệt kê trong `protocol.mjs`.
- Mặc định chỉ đọc. Bật "Cho phép sửa" thì được tạo / sửa task, bình luận, tài liệu, milestone.
- Deploy và cấu hình GitHub luôn bị khoá, làm trên màn riêng.
- Chỉ các trang trong `AGENT_BRIDGE_ORIGINS` gọi được cầu nối.

## Biến môi trường (đều không bắt buộc)

| Biến | Mặc định |
| --- | --- |
| `VDEV_MCP_TOKEN` | không có |
| `AGENT_BRIDGE_PORT` | `4610` (đổi thì sửa cả `src/pages/ai-agent/bridge.ts`) |
| `AGENT_BRIDGE_ORIGINS` | `http://localhost:5173,http://127.0.0.1:5173,https://viet132001.github.io` |
| `AGENT_CLAUDE_MODEL`, `AGENT_CODEX_MODEL` | model mặc định của từng CLI |
| `AGENT_AVATAR` | `avatar/avatar.glb` |

## Nhân vật

`avatar/avatar.glb` **không được commit**: model Sarah lấy từ game Zenless Zone Zero (bản quyền HoYoverse) mà repo này public. Trang lấy nhân vật từ bản lưu trong trình duyệt, rồi tới ghi chú riêng của tài khoản (chọn file một lần ngay trên trang), rồi tới cầu nối; nên nhân vật hiện cả khi cầu nối tắt. Tạo lại từ file Blender (24 MB → 0,66 MB):

```bash
blender -b --factory-startup -P tools/agent-bridge/avatar/export_sarah.py -- Sarah_V1.blend raw.glb
# trong một thư mục tạm, chép compress.mjs vào đó:
npm i @gltf-transform/core@4 @gltf-transform/extensions@4 @gltf-transform/functions@4 meshoptimizer sharp
node compress.mjs raw.glb avatar.glb
```

Ena (nhân vật soi việc AI làm qua MCP, không cần cầu nối) cũng lấy từ model game nên **không commit**. File Blender lưu bằng bản 5.3 nên cần Blender 5.3 trở lên; `export_ena.py` đổi xương và shape key sang tên của Sarah, rồi nén bằng `compress.mjs` như trên (khoảng 1 MB). ADMIN chọn file một lần ở phía Ena trên trang là mọi tài khoản đều thấy:

```bash
blender -b --factory-startup -P tools/agent-bridge/avatar/export_ena.py -- Ena_Default.blend raw.glb
```

Đổi nhân vật khác thì sửa tên shape key và tên xương trong `src/pages/ai-agent/avatar.ts`.

Kiểm tra: `node --test tools/agent-bridge/protocol.test.mjs`
