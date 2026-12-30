// On the other pages, or while another browser tab is in front: when nobody does anything here for a while,
// Sarah calls out. A bubble points to her tab, and the browser tab's title says who is calling.
import React, { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { CALLS } from '../pages/ai-agent/stories';
import { voiceIsOn } from '../pages/ai-agent/voice';

const IDLE_MS = 90_000;
const AGAIN_MS = 10 * 60_000;
const MAX_CALLS = 3;
// Shared by all open VDEV tabs, so they don't call one after the other
const LAST_KEY = 'vdev_ai_called';

/** Lessons and podcasts are listened to without touching anything: never talk over them */
const somethingPlays = () =>
  !!window.speechSynthesis?.speaking || !!document.querySelector('iframe') || [...document.querySelectorAll<HTMLMediaElement>('audio, video')].some((m) => !m.paused);

export const SarahCall: React.FC<{ away: boolean; calling: boolean; onCalling: (calling: boolean) => void; onOpen: () => void }> = ({ away, calling, onCalling, onOpen }) => {
  const [line, setLine] = useState('');
  // Outlives page changes, so moving around doesn't start the count again
  const made = useRef(0);
  // She called while her own page was open behind another browser tab
  const fromHerPage = useRef(false);
  const [hidden, setHidden] = useState(document.hidden);
  const sound = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    const change = () => setHidden(document.hidden);
    document.addEventListener('visibilitychange', change);
    return () => document.removeEventListener('visibilitychange', change);
  }, []);

  useEffect(() => {
    // Behind another tab nobody can answer or close the bubble, so she may call again later
    if (!hidden && (!away || calling)) return;
    let timer = 0;
    const call = () => {
      if (made.current >= MAX_CALLS || !voiceIsOn()) return;
      if (Date.now() - Number(localStorage.getItem(LAST_KEY)) < AGAIN_MS || somethingPlays()) { wait(); return; }
      const { clip, line: said } = CALLS[Math.floor(Math.random() * CALLS.length)];
      made.current += 1;
      localStorage.setItem(LAST_KEY, String(Date.now()));
      fromHerPage.current = !away;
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
  }, [away, hidden, calling, onCalling]);

  // Opening her page in any way answers the call
  useEffect(() => {
    if (away || hidden) return;
    sound.current?.pause();
    onCalling(false);
    // Back on her page, where no bubble was clicked: she still says hello
    if (fromHerPage.current) { fromHerPage.current = false; onOpen(); }
  }, [away, hidden, onCalling, onOpen]);
  useEffect(() => {
    if (!calling || !hidden) return;
    const title = document.title;
    document.title = 'Sarah đang gọi nè!';
    return () => { document.title = title; };
  }, [calling, hidden]);
  useEffect(() => () => sound.current?.pause(), []);

  if (!calling || !away) return null;
  return (
    <div className="sarah-call" role="status">
      <button type="button" className="sarah-call-open" onClick={onOpen}><b>Sarah đang gọi, bấm vào đây nè!</b><span>{line}</span></button>
      <button type="button" className="icon-btn" aria-label="Để sau" title="Để sau" onClick={() => { sound.current?.pause(); onCalling(false); }}><X size={16} /></button>
    </div>
  );
};
