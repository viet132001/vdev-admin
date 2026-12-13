import { api } from '../../services/api';

// Mirror of team-rules.util.ts on the BE (checked again there); contract: src/doc/team-projects-api.md "Đính kèm"
const MB = 1024 * 1024;
export const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
const FILE_TYPES = [
  'application/pdf', 'text/plain', 'text/csv', 'text/markdown', 'application/json', 'application/zip', 'application/x-zip-compressed',
  'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation'
];
export const IMAGE_MAX = 5 * MB;
export const FILE_MAX = 20 * MB;
export const MAX_FILES_PER_PICK = 10;
export const ACCEPT = [...IMAGE_TYPES, ...FILE_TYPES, '.md', '.csv', '.txt'].join(',');

// Browsers often leave type empty for .md / .csv; fall back to the extension
const BY_EXT: Record<string, string> = { md: 'text/markdown', csv: 'text/csv', txt: 'text/plain', json: 'application/json', zip: 'application/zip' };
const contentTypeOf = (file: File) => file.type || BY_EXT[file.name.split('.').pop()?.toLowerCase() || ''] || '';

export const formatSize = (bytes: number) =>
  bytes >= MB ? `${+(bytes / MB).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;

// Cheap checks before hashing, so a 2 GB video is refused without being read
export const fileProblem = (file: File): string | null => {
  const type = contentTypeOf(file);
  const isImage = IMAGE_TYPES.includes(type);
  if (!isImage && !FILE_TYPES.includes(type)) return `"${file.name}": loại file không được hỗ trợ.`;
  const max = isImage ? IMAGE_MAX : FILE_MAX;
  if (file.size > max) return `"${file.name}": ${isImage ? 'ảnh' : 'file'} tối đa ${formatSize(max)}.`;
  if (file.size === 0) return `"${file.name}": file rỗng.`;
  return null;
};

const sha256 = async (file: File) => {
  const digest = await crypto.subtle.digest('SHA-256', await file.arrayBuffer());
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
};

export interface Attachment { id: string; name: string; contentType: string; size: number; url: string }

// Ask the BE for a signed URL (it dedupes by hash and checks quotas), PUT straight to R2, then confirm
export const uploadAttachment = async (projectId: string, file: File, taskId?: string): Promise<Attachment> => {
  const problem = fileProblem(file);
  if (problem) throw new Error(problem);
  const contentType = contentTypeOf(file);
  const res = await api.post(`/api/team-projects/${projectId}/attachments`, {
    name: file.name, contentType, size: file.size, sha256: await sha256(file), taskId
  });
  if (!res.uploadUrl) return res.attachment; // same file already in this project
  const put = await fetch(res.uploadUrl, { method: 'PUT', headers: { 'Content-Type': contentType }, body: file });
  if (!put.ok) throw new Error(`Tải "${file.name}" lên kho lưu trữ thất bại.`);
  return api.post(`/api/team-projects/${projectId}/attachments/${res.attachment.id}/complete`, {});
};

export const attachmentMarkdown = (a: Attachment) =>
  IMAGE_TYPES.includes(a.contentType) ? `![${a.name}](${a.url})` : `[${a.name} (${formatSize(a.size)})](${a.url})`;
