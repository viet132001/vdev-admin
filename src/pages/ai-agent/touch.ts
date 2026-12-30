// What the character does when touched. Kept apart from avatar.ts so the page can use it without loading three.js.
import type { Mood } from './avatar';

export type Zone = 'head' | 'pat' | 'hair' | 'eyes' | 'face' | 'earring' | 'neck' | 'chest' | 'sleeve' | 'belt' | 'clothes';

/** `part` is the material, `bone` the one that moves the touched spot most, `at` its place in metres (she stands at x = 0) */
export const zoneOf = (part: string, bone: string, at: { x: number; y: number }): Zone => {
  if (/Earring/.test(bone)) return 'earring';
  if (part === 'eyes') return 'eyes';
  if (part === 'face') return at.y > 1.503 && at.y < 1.535 && Math.abs(at.x) > 0.014 ? 'eyes' : 'face';
  if (/Hair/.test(bone) || /Head$/.test(bone)) return at.y > 1.57 ? 'head' : 'hair';
  if (/Neck|Clavicle_B/.test(bone)) return 'neck';
  if (/^Chest/.test(bone)) return 'chest';
  if (/Arm|Sleeve|Elbow|Shoulder|Hand|Finesse|Coat_Clavicle|Clavicle_A/i.test(bone)) return 'sleeve';
  if (/Pelvis|Spine$/.test(bone)) return 'belt';
  return 'clothes';
};

const REACTIONS: Record<Zone, { mood: Mood; lines: string[] }> = {
  head: { mood: 'happy', lines: ['Xoa đầu tôi à? Cũng dễ chịu đấy.', 'Tôi có làm tốt không?', 'Nhẹ tay thôi nhé.'] },
  pat: { mood: 'happy', lines: ['Ừm... cứ thế một lúc nữa cũng được.', 'Tự nhiên thấy đỡ mệt hẳn.', 'Bạn xoa khéo thật.'] },
  hair: { mood: 'shy', lines: ['Tóc tôi vừa chải xong đấy.', 'Đừng kéo mạnh, rối mất.', 'Bạn thích kiểu tóc này à?'] },
  eyes: { mood: 'surprised', lines: ['Ấy, coi chừng mắt tôi!', 'Gần quá rồi đấy.', 'Tôi vẫn đang nhìn bạn mà.'] },
  face: { mood: 'shy', lines: ['Mặt tôi dính gì à?', 'Đừng véo má tôi chứ.', 'Bạn làm tôi ngại đấy.'] },
  earring: { mood: 'wink', lines: ['Đôi khuyên này tôi thích nhất.', 'Nghe tiếng leng keng không?', 'Mắt thẩm mỹ của bạn được đấy.'] },
  neck: { mood: 'surprised', lines: ['Nhột!', 'Dây chuyền này đừng giật nhé.', 'Tay bạn lạnh quá.'] },
  chest: { mood: 'angry', lines: ['Giữ khoảng cách giúp tôi.', 'Chỗ này thì không được.', 'Lịch sự một chút nhé.'] },
  sleeve: { mood: 'happy', lines: ['Kéo tay áo tôi có việc gì thế?', 'Áo khoác này ấm lắm.', 'Tôi nghe đây, bạn cần gì?'] },
  belt: { mood: 'surprised', lines: ['Ơ, đai này khó cài lắm đấy.', 'Đừng nghịch khoá đai của tôi.'] },
  clothes: { mood: 'neutral', lines: ['Bộ này hợp với tôi chứ?', 'Áo mới là phẳng, đừng làm nhăn.', 'Vải tốt đấy, bạn thấy không?'] }
};
const ANNOYED = ['Thôi nào, để tôi làm việc đã.', 'Bạn rảnh quá nhỉ?', 'Chọc nữa là tôi giận đấy.'];
const MANY = 6;
const SOON_MS = 5000;

/** Remembers recent touches: never the same line twice in a row, and too many pokes annoy her */
export const createReactions = (random = Math.random) => {
  let recent: number[] = [];
  let last = '';
  return (zone: Zone, now: number): { mood: Mood; line: string } => {
    recent = [...recent.filter((at) => now - at < SOON_MS), now];
    const annoyed = recent.length >= MANY && zone !== 'pat';
    const { mood, lines } = annoyed ? { mood: 'angry' as Mood, lines: ANNOYED } : REACTIONS[zone];
    const fresh = lines.filter((l) => l !== last);
    last = fresh[Math.floor(random() * fresh.length)];
    return { mood, line: last };
  };
};
