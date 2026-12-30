// Reads replies aloud with the voices already on the machine, one sentence at a time while the text is still coming in.
import type { Avatar } from './avatar';

export const canSpeak = () => 'speechSynthesis' in window;

const plain = (text: string) => text
  .replace(/```[\s\S]*?(```|$)/g, ' ').replace(/https?:\/\/\S+/g, ' ')
  .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/[*_`#>|]/g, '').replace(/^\s*[-•]\s+/gm, '');

const VIETNAMESE = /[ăâđêôơưàáảãạèéẻẽẹìíỉĩịòóỏõọùúủũụỳýỷỹỵ]/i;

export class Voice {
  private pending = '';
  private avatar: () => Avatar | null;
  constructor(avatar: () => Avatar | null) { this.avatar = avatar; }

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
    line.lang = VIETNAMESE.test(text) ? 'vi-VN' : 'en-US';
    const voice = speechSynthesis.getVoices().find((v) => v.lang.replace('_', '-').startsWith(line.lang.slice(0, 2)));
    if (voice) line.voice = voice;
    line.onstart = () => { this.avatar()?.hush(); this.avatar()?.speak(text, 14); };
    line.onend = () => this.avatar()?.hush();
    speechSynthesis.speak(line);
  }

  stop() {
    this.pending = '';
    if (canSpeak()) speechSynthesis.cancel();
    this.avatar()?.hush();
  }
}
