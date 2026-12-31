// Ena, the sour one: she comments on what the person's Claude / Codex just did over VDEV's MCP. The BE keeps the last few
// minutes of it (mcp-activity.service.ts), so nothing has to be installed.
import type { Mood } from './avatar';

/** Same list as McpActivityKind in the BE */
export type ActivityKind =
  | 'look' | 'create' | 'start' | 'review' | 'blocked' | 'update' | 'late' | 'comment' | 'doc'
  | 'ci_red' | 'ci_green' | 'logs' | 'deploy' | 'config' | 'error';
export interface Activity { id: number; kind: ActivityKind; task: string | null }
type Occasion = ActivityKind | 'night' | 'hello' | 'touch' | 'idle' | 'unmuted';
export interface Remark { mood: Mood; line: string; clip: string }
/** Something she said about the agent's work */
export interface Note extends Remark { kind: ActivityKind; task: string | null; at: number }

// Recorded, in this order, as public/ena/<occasion>-<1..3>.mp3: a changed line needs a new recording
const SAYS: Record<Occasion, { mood: Mood; lines: string[] }> = {
  look: { mood: 'smug', lines: ['Lại vô ngó nữa hả? Ngó hoài task có tự xong đâu cưng.', 'Coi thôi chớ có làm đâu. Biết ngay mà.'] },
  create: { mood: 'smug', lines: ['Đẻ thêm việc nữa hả? Việc cũ mốc meo kìa cưng.', 'Tạo task thì lẹ lắm. Để coi chừng nào làm.'] },
  start: { mood: 'surprised', lines: ['Ủa, nay chịu làm rồi hả? Tưởng để dành qua năm sau.', 'Bắt đầu rồi đó hả? Để tui canh coi được mấy phút.'] },
  review: { mood: 'smug', lines: ['Xong rồi hả? Ờ... cũng được. Đừng có mơ tui khen.', 'Nộp lẹ dữ. Chắc chưa test chớ gì? Hé hé hé.'] },
  blocked: { mood: 'happy', lines: ['Kẹt rồi hả? Hé hé hé... tui biết trước rồi mà.', 'Kẹt thiệt hay làm biếng? Khai lẹ.'] },
  update: { mood: 'smug', lines: ['Sửa tới sửa lui. Quyết một lần hông được hả?'] },
  late: { mood: 'angry', lines: ['Trễ hạn rồi cưng ơi. Task nó mọc rêu luôn rồi kìa.', 'Deadline nó đi xa rồi. Vẫy tay chào đi cưng.'] },
  comment: { mood: 'smug', lines: ['Bình luận cho dài vô, rồi ai làm?'] },
  doc: { mood: 'smug', lines: ['Viết tài liệu luôn? Rồi ai đọc, tui hả?'] },
  ci_red: { mood: 'happy', lines: ['Lại đỏ. Hợp màu mắt tui ghê.', 'Hư nữa rồi đó. Tui cười nha. Há há há!'] },
  ci_green: { mood: 'smug', lines: ['Xanh hết trơn. Hên thôi cưng, đừng có vênh.'] },
  logs: { mood: 'smug', lines: ['Lục log hả? Khỏi kiếm, lỗi ngồi trước màn hình kìa.'] },
  deploy: { mood: 'surprised', lines: ['Đòi đưa lên hả? Gan dữ. Tối nay khỏi ngủ nha.', 'Lên đi, lên đi... sập thì nhớ kêu tui coi ké.'] },
  config: { mood: 'angry', lines: ['Vọc cấu hình hả? Sập là tui hông quen cưng đâu.'] },
  error: { mood: 'happy', lines: ['Con AI của cưng cũng bó tay luôn kìa. Chủ nào tớ nấy.', 'Lỗi rồi. Hé hé hé... làm lại đi cưng.'] },
  night: { mood: 'sad', lines: ['Giờ này còn bắt AI làm? Nó mệt, tui cũng mệt.'] },
  hello: { mood: 'smug', lines: ['Tới rồi hả? Đem việc ra đây tui soi coi.', 'Nhớ tui hả? Xạo quá cưng.'] },
  touch: { mood: 'angry', lines: ['Bỏ cái tay ra. Rửa chưa mà đụng?', 'Đụng nữa là tui cắn á.', 'Rảnh tay vậy thì đi làm task đi.'] },
  idle: { mood: 'smug', lines: ['Im re vậy? Ngủ gục rồi hả cưng?'] },
  unmuted: { mood: 'angry', lines: ['Tắt tiếng tui hả? Gan dữ ha. Tui nhớ mặt rồi đó.'] }
};

export const KIND_LABEL: Record<ActivityKind, string> = {
  look: 'Xem dự án', create: 'Tạo việc', start: 'Bắt đầu làm', review: 'Chờ review', blocked: 'Bị chặn', update: 'Cập nhật task', late: 'Trễ hạn',
  comment: 'Bình luận', doc: 'Tài liệu', ci_red: 'CI lỗi', ci_green: 'CI xanh', logs: 'Xem log', deploy: 'Deploy', config: 'Cấu hình', error: 'AI bị lỗi'
};

// An agent makes many calls in a row: only the juiciest one gets a remark
const JUICY: ActivityKind[] = ['ci_red', 'late', 'blocked', 'deploy', 'review', 'error', 'config', 'ci_green', 'start', 'create', 'logs', 'doc', 'comment', 'update', 'look'];
export const juiciest = (items: Activity[]) =>
  items.reduce<Activity | null>((best, a) => (!best || JUICY.indexOf(a.kind) <= JUICY.indexOf(best.kind) ? a : best), null);

export const ENA_EVENT = 'vdev:ena';
// Until the page is reloaded; newest first
let kept: Note[] = [];
export const notes = () => kept;
export const keepNote = (note: Note) => { kept = [note, ...kept].slice(0, 30); };

const last: Partial<Record<Occasion, number>> = {};
/** Never the same line twice in a row when there is another */
export const remark = (occasion: Occasion, random = Math.random): Remark => {
  const { mood, lines } = SAYS[occasion];
  const before = last[occasion];
  let i = Math.floor(random() * lines.length);
  if (i === before && lines.length > 1) i = (i + 1) % lines.length;
  last[occasion] = i;
  return { mood, line: lines[i], clip: `ena/${occasion}-${i + 1}` };
};

/** Between midnight and five she sometimes complains about the hour instead */
export const remarkOn = (kind: ActivityKind, hour = new Date().getHours(), random = Math.random) =>
  remark(hour < 5 && random() < 0.3 ? 'night' : kind, random);
