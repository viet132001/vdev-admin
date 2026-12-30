// On the other pages: when nobody does anything for a while, Sarah calls out and a bubble points to her tab.
import React, { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { CALLS } from '../pages/ai-agent/stories';
import { voiceIsOn } from '../pages/ai-agent/voice';

const IDLE_MS = 90_000;
const AGAIN_MS = 10 * 60_000;
const MAX_CALLS = 3;

/** Lessons and podcasts are listened to without touching anything: never talk over them */
const somethingPlays = () =>
  !!window.speechSynthesis?.speaking || !!document.querySelector('iframe') || [...document.querySelectorAll<HTMLMediaElement>('audio, video')].some((m) => !m.paused);

export const SarahCall: React.FC<{ away: boolean; calling: boolean; onCalling: (calling: boolean) => void; onOpen: () => void }> = ({ away, calling, onCalling, onOpen }) => {
  const [line, setLine] = useState('');
  // Outlives page changes, so moving around doesn't start the count again
  const calls = useRef({ made: 0, last: -Infinity });
  const sound = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    if (!away || calling) return;
    let timer = 0;
    const call = () => {
      const now = performance.now();
      const { made, last } = calls.current;
      if (made >= MAX_CALLS || !voiceIsOn()) return;
      if (document.hidden || now - last < AGAIN_MS || somethingPlays()) { wait(); return; }
      const { clip, line: said } = CALLS[(made + Math.floor(Math.random() * CALLS.length)) % CALLS.length];
      calls.current = { made: made + 1, last: now };
      setLine(said);
      onCalling(true);
      sound.current = new Audio(`${import.meta.env.BASE_URL}sarah/${clip}.mp3`);
      // Blocked until the first click on the page: the bubble still shows
      sound.current.play().catch(() => {});
    };
    const wait = () => { window.clearTimeout(timer); timer = window.setTimeout(call, IDLE_MS); };
    const events = ['pointermove', 'pointerdown', 'keydown', 'wheel', 'touchmove'];
    events.forEach((name) => window.addEventListener(name, wait, { passive: true }));
    wait();
    return () => { window.clearTimeout(timer); events.forEach((name) => window.removeEventListener(name, wait)); };
  }, [away, calling, onCalling]);

  // Opening her tab in any way answers the call
  useEffect(() => {
    if (away) return;
    sound.current?.pause();
    onCalling(false);
  }, [away, onCalling]);
  useEffect(() => () => sound.current?.pause(), []);

  if (!calling || !away) return null;
  return (
    <div className="sarah-call" role="status">
      <button type="button" className="sarah-call-open" onClick={onOpen}><b>Sarah đang gọi, bấm vào đây nè!</b><span>{line}</span></button>
      <button type="button" className="icon-btn" aria-label="Để sau" title="Để sau" onClick={() => { sound.current?.pause(); onCalling(false); }}><X size={16} /></button>
    </div>
  );
};
