// On the other pages, or while another tab, window or app is in front: when nobody does anything here for a while,
// Sarah calls out. A bubble points to her tab, and the browser tab's title says who is calling.
import React, { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { CALLS } from '../pages/ai-agent/stories';
import { voiceIsOn } from '../pages/ai-agent/voice';

const IDLE_MS = 90_000;
const AGAIN_MS = 10 * 60_000;
// Sooner when VDEV is not what the person is looking at
const GONE_IDLE_MS = 20_000;
const GONE_AGAIN_MS = 3 * 60_000;
const MAX_CALLS = 5;
// Shared by all open VDEV tabs, so they don't call one after the other
const LAST_KEY = 'vdev_ai_called';

const isGone = () => document.hidden || !document.hasFocus();

/** Lessons and podcasts are listened to without touching anything: never talk over them */
const somethingPlays = () =>
  !!window.speechSynthesis?.speaking || !!document.querySelector('iframe') || [...document.querySelectorAll<HTMLMediaElement>('audio, video')].some((m) => !m.paused);

export const SarahCall: React.FC<{ away: boolean; calling: boolean; onCalling: (calling: boolean) => void; onOpen: () => void }> = ({ away, calling, onCalling, onOpen }) => {
  const [line, setLine] = useState('');
  // Outlives page changes, so moving around doesn't start the count again
  const made = useRef(0);
  // She called while her own page was open behind something else
  const fromHerPage = useRef(false);
  const [gone, setGone] = useState(isGone);
  const sound = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    const change = () => setGone(isGone());
    document.addEventListener('visibilitychange', change);
    window.addEventListener('focus', change);
    window.addEventListener('blur', change);
    return () => {
      document.removeEventListener('visibilitychange', change);
      window.removeEventListener('focus', change);
      window.removeEventListener('blur', change);
    };
  }, []);

  useEffect(() => {
    // While they are gone nobody can answer or close the bubble, so she may call again later
    if (!gone && (!away || calling)) return;
    let timer = 0;
    const call = () => {
      if (made.current >= MAX_CALLS) return;
      wait();
      if (!voiceIsOn() || somethingPlays()) return;
      if (Date.now() - Number(localStorage.getItem(LAST_KEY)) < (gone ? GONE_AGAIN_MS : AGAIN_MS)) return;
      const { clip, line: said } = CALLS[Math.floor(Math.random() * CALLS.length)];
      made.current += 1;
      localStorage.setItem(LAST_KEY, String(Date.now()));
      fromHerPage.current = !away;
      setLine(said);
      onCalling(true);
      sound.current = new Audio(`${import.meta.env.BASE_URL}sarah/${clip}.mp3`);
      // Blocked until the first click on the page: the bubble and the title still show, and it doesn't use up a call
      sound.current.play().catch((err: Error) => { if (err.name === 'NotAllowedError') { made.current -= 1; localStorage.removeItem(LAST_KEY); } });
    };
    const wait = () => { window.clearTimeout(timer); timer = window.setTimeout(call, gone ? GONE_IDLE_MS : IDLE_MS); };
    const events = ['pointermove', 'pointerdown', 'keydown', 'wheel', 'touchmove'];
    events.forEach((name) => window.addEventListener(name, wait, { passive: true }));
    wait();
    return () => { window.clearTimeout(timer); events.forEach((name) => window.removeEventListener(name, wait)); };
  }, [away, gone, calling, onCalling]);

  // Opening her page in any way answers the call
  useEffect(() => {
    if (away || gone) return;
    sound.current?.pause();
    onCalling(false);
    // Back on her page, where no bubble was clicked: she still says hello
    if (fromHerPage.current) { fromHerPage.current = false; onOpen(); }
  }, [away, gone, onCalling, onOpen]);
  useEffect(() => {
    if (!calling || !gone) return;
    const title = document.title;
    document.title = 'Sarah đang gọi nè!';
    return () => { document.title = title; };
  }, [calling, gone]);
  useEffect(() => () => sound.current?.pause(), []);

  if (!calling || !away) return null;
  return (
    <div className="sarah-call" role="status">
      <button type="button" className="sarah-call-open" onClick={onOpen}><b>Sarah đang gọi, bấm vào đây nè!</b><span>{line}</span></button>
      <button type="button" className="icon-btn" aria-label="Để sau" title="Để sau" onClick={() => { sound.current?.pause(); onCalling(false); }}><X size={16} /></button>
    </div>
  );
};
