// Reads replies aloud with the voices already on the machine, one sentence at a time while the text is still coming in.
import type { Avatar } from './avatar';

export const canSpeak = () => 'speechSynthesis' in window;

const plain = (text: string) => text
  .replace(/```[\s\S]*?(```|$)/g, ' ').replace(/https?:\/\/\S+/g, ' ')
  .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/[*_`#>|]/g, '').replace(/^\s*[-•]\s+/gm, '');

/** Women's voices of iOS / macOS and Edge come first; the man's voice Windows ships is never hers */
const HERS = /Linh|HoaiMy|Hoài My|female/i;
const HIS = /Microsoft An\b|NamMinh|Nam Minh/i;
const voiceFor = (lang: string) => {
  const fits = speechSynthesis.getVoices().filter((v) => v.lang.replace('_', '-').startsWith(lang.slice(0, 2)) && !HIS.test(v.name));
  return fits.find((v) => HERS.test(v.name)) || fits[0];
};

/** Tells whether this browser has a Vietnamese voice that suits her; the list can arrive late */
export const watchVoice = (tell: (has: boolean) => void) => {
  if (!canSpeak()) return () => {};
  const check = () => tell(!!voiceFor('vi-VN'));
  check();
  speechSynthesis.addEventListener('voiceschanged', check);
  return () => speechSynthesis.removeEventListener('voiceschanged', check);
};

const VIETNAMESE = /[ăâđêôơưàáảãạèéẻẽẹìíỉĩịòóỏõọùúủũụỳýỷỹỵ]/i;

export class Voice {
  private pending = '';
  private avatar: () => Avatar | null;
  constructor(avatar: () => Avatar | null) {
    this.avatar = avatar;
    // Browsers load the list on the first ask, too late for the first line otherwise
    if (canSpeak()) speechSynthesis.getVoices();
  }

  push(delta: string) {
    this.pending += delta;
    const end = /^[\s\S]*[.!?…:\n](?=\s|$)/.exec(this.pending)?.[0];
    if (!end || end.length < 12) return;
    this.pending = this.pending.slice(end.length);
    this.say(end);
  }

  flush() {
    this.say(this.pending);
    this.pending = '';
  }

  private say(raw: string) {
    const text = plain(raw).trim();
    if (!text) return;
    const line = new SpeechSynthesisUtterance(text);
    // She speaks Vietnamese; only a whole sentence without a single accent is something else
    line.lang = VIETNAMESE.test(text) || text.length < 25 ? 'vi-VN' : 'en-US';
    const voice = voiceFor(line.lang);
    // An English voice reading Vietnamese is noise: move the lips and leave it to the text
    if (!voice) { this.avatar()?.speak(text); return; }
    line.voice = voice;
    let moving = false;
    const move = () => {
      if (moving) return;
      moving = true;
      this.avatar()?.hush();
      this.avatar()?.speak(text, 14);
    };
    line.onstart = move;
    line.onend = () => this.avatar()?.hush();
    const alone = !speechSynthesis.speaking && !speechSynthesis.pending;
    speechSynthesis.speak(line);
    // Some browsers list voices but never play them (muted, no speakers): the lips still go with the text
    if (alone) window.setTimeout(() => { if (!speechSynthesis.speaking && !speechSynthesis.pending) move(); }, 600);
  }

  stop() {
    this.pending = '';
    if (canSpeak()) speechSynthesis.cancel();
    this.avatar()?.hush();
  }
}
