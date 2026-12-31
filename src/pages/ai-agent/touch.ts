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

// Recorded, in this order, as public/sarah/<zone>-<1..3>.mp3 (annoyed-<n> for ANNOYED): a changed line needs a new recording
const REACTIONS: Record<Zone, { mood: Mood; lines: string[] }> = {
  head: { mood: 'happy', lines: ['Ui, xoa đầu em hả? Dễ chịu ghê á.', 'Em làm giỏi hông nè?', 'Nhẹ tay thôi nghen.'] },
  pat: { mood: 'happy', lines: ['Ưm... xoa thêm chút nữa đi mà.', 'Tự nhiên hết mệt luôn á.', 'Khéo tay ghê ta!'] },
  hair: { mood: 'shy', lines: ['Tóc em mới chải xong đó nha.', 'Đừng kéo mà, rối hết trơn rồi nè!', 'Thích kiểu tóc này của em hông?'] },
  eyes: { mood: 'surprised', lines: ['Á, coi chừng mắt em!', 'Gần quá rồi đó nha.', 'Em vẫn đang nhìn nè.'] },
  face: { mood: 'shy', lines: ['Ủa, mặt em dính gì hả?', 'Đừng có véo má em mà!', 'Làm em mắc cỡ quá hà.'] },
  earring: { mood: 'wink', lines: ['Đôi bông này em cưng nhất đó.', 'Nghe leng keng hông nè?', 'Có mắt thẩm mỹ ghê ta!'] },
  neck: { mood: 'surprised', lines: ['Á, nhột em mà!', 'Đừng giựt dây chuyền của em nghen.', 'Trời ơi, tay gì mà lạnh ngắt vậy!'] },
  chest: { mood: 'angry', lines: ['Nè, giữ khoảng cách giùm em nha.', 'Chỗ này hông được đâu à.', 'Lịch sự chút xíu đi nghen.'] },
  sleeve: { mood: 'happy', lines: ['Kéo tay áo em chi vậy ta?', 'Áo khoác này ấm lắm luôn á.', 'Dạ, em nghe nè, cần gì hông?'] },
  belt: { mood: 'surprised', lines: ['Ơ, đai này khó cài lắm đó!', 'Đừng có nghịch đai của em mà.', 'Hư nha, buông ra liền!'] },
  clothes: { mood: 'neutral', lines: ['Bộ này hợp với em hông?', 'Áo mới ủi xong, đừng làm nhăn nha.', 'Vải xịn lắm đó, thấy hông?'] }
};
const ANNOYED = ['Thôi mà, để em làm việc nữa chớ.', 'Rảnh quá ha?', 'Hứ, chọc nữa là em giận á!'];
const MANY = 6;
const SOON_MS = 5000;

export type Reactions = (zone: Zone, now: number) => { mood: Mood; line: string; clip: string };

/** Remembers recent touches: never the same line twice in a row, and too many pokes annoy her */
export const createReactions = (random = Math.random): Reactions => {
  let recent: number[] = [];
  let last = '';
  return (zone, now) => {
    recent = [...recent.filter((at) => now - at < SOON_MS), now];
    const annoyed = recent.length >= MANY && zone !== 'pat';
    const { mood, lines } = annoyed ? { mood: 'angry' as Mood, lines: ANNOYED } : REACTIONS[zone];
    const fresh = lines.filter((l) => l !== last);
    last = fresh[Math.floor(random() * fresh.length)];
    return { mood, line: last, clip: `${annoyed ? 'annoyed' : zone}-${lines.indexOf(last) + 1}` };
  };
};
