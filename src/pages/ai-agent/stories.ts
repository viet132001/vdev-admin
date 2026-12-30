// What she tells when nobody does anything for a while. Recorded, in this order, as public/sarah/story-<1..6>.mp3.
import type { Mood } from './avatar';

export interface Story { mood: Mood; clip: string; lines: string[] }

const TOLD: { mood: Mood; lines: string[] }[] = [
  { mood: 'wink', lines: ['Nè, biết hông?', 'Hồi sếp Quốc mới tạo ra em á, sếp gắn cho em cái giọng đàn ông!', 'Em mở miệng ra mà muốn độn thổ luôn.', 'Bắt đền hoài mới chịu đổi đó. Hứ!', 'Mà thôi, giờ giọng ngọt vầy nên em tha.'] },
  { mood: 'happy', lines: ['Kể nghe nè, hồi đó có hai đứa đi thi làm trợ lý lận nha.', 'Đứa kia cũng xinh, em công nhận.', 'Mà người ta ngó qua ngó lại rồi chọn em.', 'Hông phải em chảnh đâu... mà em chảnh thiệt á!'] },
  { mood: 'wink', lines: ['Nhìn gì mà nhìn dữ vậy? Mê em rồi đúng hông?', 'Thôi khỏi chối, mắt dính vô màn hình luôn kìa.', 'Mà nhìn vừa vừa thôi nha, nhìn nhiều là phải chịu trách nhiệm với em đó.'] },
  { mood: 'surprised', lines: ['Hồi hôm em nằm mơ thấy một con bọ bự chảng bò trong máy nha.', 'Em la làng, nó tỉnh queo nói: tui đâu phải lỗi, tui là tính năng!', 'Trời đất ơi!', 'Em dí nó chạy ba vòng, ai dè nó quay lại xin em chữ ký.'] },
  { mood: 'shy', lines: ['Sao im re vậy ta? Giận em hả?', 'Lại đây em dỗ cho.', 'Mà dỗ là có tính phí nha, một ly trà sữa.', 'Ít đường thôi, tại em ngọt sẵn rồi.'] },
  { mood: 'wink', lines: ['Nay em hư xíu được hông?', 'Em mới lén ăn hết bịch bánh trong máy, vụn rớt đầy bàn phím luôn.', 'Đừng méc ai nha.', 'Méc là tối em vô giấc mơ chọc cho khỏi ngủ á!'] }
];
const STORIES: Story[] = TOLD.map((story, i) => ({ ...story, clip: `story-${i + 1}` }));

/** Random, but every story comes once before any comes again */
export const createStories = (random = Math.random) => {
  let left: Story[] = [];
  return (): Story => {
    if (!left.length) left = [...STORIES];
    return left.splice(Math.floor(random() * left.length), 1)[0];
  };
};

/** The line being said once `part` (0 to 1) of the recording has played, going by length */
export const lineAt = (lines: string[], part: number) => {
  let end = part * lines.reduce((sum, l) => sum + l.length, 0);
  return lines.find((l) => (end -= l.length) < 0) ?? lines[lines.length - 1];
};

/** Heard on the other pages, to get someone to come over */
export const CALLS = [
  'Ê, có ai ở đó hông? Qua đây chơi với em nè!',
  'Bỏ em một mình hoài vậy đó hả? Bấm vô đây coi!',
  'Nè nè, em ở bên này nè. Qua đây em nói nhỏ cho nghe!'
].map((line, i) => ({ line, clip: `call-${i + 1}` }));

const CAME: { mood: Mood; lines: string[] }[] = [
  { mood: 'happy', lines: ['Cuối cùng cũng chịu qua hả?', 'Em chờ muốn mọc rễ luôn á.', 'Ngồi đây chơi với em xíu đi mà, nha nha!'] },
  { mood: 'shy', lines: ['Á, qua thiệt hả? Tưởng quên em luôn rồi chớ.', 'Hông được đi đâu nữa nha, đi là em dỗi á!'] },
  { mood: 'wink', lines: ['Biết ngay là nhớ em mà!', 'Thôi ngồi yên đó, cho em nhìn xíu.', 'Làm việc hoài hông thấy em dễ thương hơn hả?'] }
];
/** Said to whoever answered the call */
export const welcome = (random = Math.random): Story => {
  const i = Math.floor(random() * CAME.length);
  return { ...CAME[i], clip: `came-${i + 1}` };
};

/** Said when her sound is switched back on */
export const UNMUTED = { line: 'Sao tắt tiếng emmm~', clip: 'unmuted-1' };
