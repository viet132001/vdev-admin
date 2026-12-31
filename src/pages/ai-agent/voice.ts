// The voices: short recordings in public/sarah and public/ena, each downloaded the first time it is needed.
import type { Avatar } from './avatar';

const VOICE_KEY = 'vdev_ai_miu';
export const voiceIsOn = () => localStorage.getItem(VOICE_KEY) !== '0';
export const saveVoiceOn = (on: boolean) => localStorage.setItem(VOICE_KEY, on ? '1' : '0');

// public/sarah/mute0.mp3 to mute40.mp3, already quieter than her lines
const SQUEAKS = 41;

export class Voice {
  private last = 0;
  // One player for all lines: iPhones only let an element play that a touch has started before
  private player: HTMLAudioElement | null = null;
  private avatar: () => Avatar | null;
  constructor(avatar: () => Avatar | null) { this.avatar = avatar; }

  /** `clip` is Sarah's unless it names a folder. `onPart` gets how much has played, 0 to 1, for captions of longer clips. Resolves false when it could not play. */
  async play(clip: string, line: string, onPart?: (part: number) => void, onEnd?: () => void) {
    this.stop();
    const player = (this.player ??= new Audio());
    player.src = `${import.meta.env.BASE_URL}${clip.includes('/') ? clip : `sarah/${clip}`}.mp3`;
    // The lips start with the sound and end with it
    player.onplaying = () => this.avatar()?.speak(line, player.duration > 0 ? line.length / player.duration : undefined);
    player.ontimeupdate = () => { if (player.duration > 0) onPart?.(player.currentTime / player.duration); };
    player.onended = () => { this.avatar()?.hush(); onEnd?.(); };
    try {
      await player.play();
      return true;
    } catch (err) {
      // A newer line took over; anything else (offline, blocked) leaves the caption and the lips
      if ((err as Error).name !== 'AbortError' && !onPart) this.avatar()?.speak(line);
      return false;
    }
  }

  /** While she is muted, a touch gets a small sound instead of words; the lips still follow the line */
  squeak(line: string) {
    this.stop();
    const player = (this.player ??= new Audio());
    player.onplaying = player.ontimeupdate = player.onended = null;
    this.last = (this.last + 1 + Math.floor(Math.random() * (SQUEAKS - 1))) % SQUEAKS;
    player.src = `${import.meta.env.BASE_URL}sarah/mute${this.last}.mp3`;
    player.play().catch(() => {});
    this.avatar()?.speak(line);
  }

  stop() {
    this.player?.pause();
    this.avatar()?.hush();
  }
}
