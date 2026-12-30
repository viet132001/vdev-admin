// Client of the local bridge (`pnpm agent`, tools/agent-bridge): it talks to the Claude Code / Codex signed in on this machine.
// Not the VDEV BE, so it doesn't go through services/api: no session token is ever sent here.
import type { Mood } from './avatar';

export const BRIDGE_URL = 'http://localhost:4610';
export const BRIDGE_COMMAND = 'pnpm agent';

export type AgentId = 'claude' | 'codex';
export const AGENTS: { id: AgentId; label: string }[] = [{ id: 'claude', label: 'Claude' }, { id: 'codex', label: 'Codex' }];

export interface BridgeHealth { agents: Record<AgentId, boolean>; avatar: boolean; token: boolean }

export type ChatEvent =
  | { type: 'session'; id: string }
  | { type: 'mcp'; connected: boolean }
  | { type: 'block' }
  | { type: 'text'; delta: string }
  | { type: 'tool'; name: string }
  | { type: 'done' }
  | { type: 'error'; message: string };

/** On the deployed site Chrome asks before a page may reach this machine */
export const NEEDS_PERMISSION = !['localhost', '127.0.0.1'].includes(window.location.hostname);

// No timeout: it would cancel the browser's permission question. With the bridge off, the connection fails at once anyway.
export const bridgeHealth = async (): Promise<BridgeHealth | null> => {
  try {
    const res = await fetch(`${BRIDGE_URL}/health`);
    return res.ok ? await res.json() : null;
  } catch { return null; }
};

const AVATAR_URL = `${BRIDGE_URL}/avatar`;
const openStore = () => caches.open('vdev-avatar');

/** The copy kept from an earlier visit */
export const keptAvatar = async (): Promise<ArrayBuffer | null> => {
  try { return (await (await (await openStore()).match(AVATAR_URL))?.arrayBuffer()) ?? null; } catch { return null; }
};

/** Kept in this browser only (the model isn't ours to publish), so the character shows even with the bridge off */
export const downloadAvatar = async () => {
  const res = await fetch(AVATAR_URL);
  if (!res.ok) throw new Error('Không tải được nhân vật');
  const file = await res.arrayBuffer();
  try { await (await openStore()).put(AVATAR_URL, new Response(file)); } catch { /* private window or full disk: works until the tab closes */ }
  return file;
};

interface ChatRequest { agent: AgentId; message: string; sessionId: string | null; write: boolean }

export const sendChat = async (request: ChatRequest, onEvent: (e: ChatEvent) => void, signal: AbortSignal) => {
  const res = await fetch(`${BRIDGE_URL}/chat`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(request), signal
  });
  if (!res.ok || !res.body) throw new Error((await res.json().catch(() => null))?.message || 'Cầu nối từ chối yêu cầu');
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let rest = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    const lines = (rest + value).split('\n');
    rest = lines.pop() || '';
    for (const line of lines) if (line) onEvent(JSON.parse(line));
  }
};

const TAG = /\*{0,2}\[(neutral|happy|sad|angry|surprised|shy|wink)\]\*{0,2}[ \t]*/g;

/** Splits the expression tags from what the user reads. A tag still being streamed ("[hap") stays hidden. */
export const readReply = (raw: string): { text: string; mood: Mood | null } => {
  const tags = [...raw.matchAll(TAG)];
  return { text: raw.replace(TAG, '').replace(/\*{0,2}\[[a-z]*$/, '').trimStart(), mood: (tags.at(-1)?.[1] as Mood) ?? null };
};

/** Pictures load by themselves, so a planted link could carry project data out: show them as links instead */
export const withoutImages = (text: string) => text.replace(/!\[([^\]]*)\]\(/g, (_, alt) => `[${alt || 'ảnh'}](`);

const TOOL_LABELS: Record<string, string> = {
  list_projects: 'Xem danh sách dự án', project_overview: 'Xem tổng quan dự án', list_tasks: 'Xem danh sách task', get_task: 'Đọc task',
  list_docs: 'Xem tài liệu', get_doc: 'Đọc tài liệu', list_pulls: 'Xem pull request', get_ci_failures: 'Xem lỗi CI', list_log_sources: 'Xem nguồn log',
  read_server_logs: 'Đọc log server', release_status: 'Xem tình trạng phát hành', list_ci_runs: 'Xem lượt chạy CI', list_deploys: 'Xem yêu cầu deploy',
  server_health: 'Xem tình trạng server', create_tasks: 'Tạo task', update_task: 'Sửa task', add_comment: 'Bình luận', save_doc: 'Lưu tài liệu',
  create_milestone: 'Tạo milestone'
};
export const toolLabel = (name: string) => TOOL_LABELS[name] || name;
