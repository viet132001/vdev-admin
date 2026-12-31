// Ena watches what the person's Claude / Codex does over MCP. On her own page she says it herself (EnaPage listens to ENA_EVENT);
// anywhere else a bubble and her voice do, also while VDEV sits behind a terminal, which is where the agent usually runs.
import React, { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { api } from '../services/api';
import { ENA_EVENT, juiciest, keepNote, remarkOn, type Activity, type Note } from '../pages/ai-agent/ena';
import { voiceIsOn } from '../pages/ai-agent/voice';
import { CALLED_KEY, somethingPlays } from './calls';

const POLL_MS = 15_000;
// An agent works in bursts: one remark is funny, one per call is not
const AGAIN_MS = 45_000;
const BUBBLE_MS = 12_000;
// Shared by all open VDEV tabs, so only one of them speaks
const SAID_KEY = 'vdev_ena_said';

/** `onStage`: the AI Agent page is open. `hidden`: Sarah's bubble has the corner */
export const EnaWatch: React.FC<{ onStage: boolean; hidden: boolean; onOpen: () => void }> = ({ onStage, hidden, onOpen }) => {
  const [note, setNote] = useState<Note | null>(null);
  const sound = useRef<HTMLAudioElement | null>(null);
  const staged = useRef(onStage);
  useEffect(() => { staged.current = onStage; if (onStage) { sound.current?.pause(); setNote(null); } }, [onStage]);

  useEffect(() => {
    let cursor: number | undefined;
    let stopped = false;
    let asking = false;
    const check = async () => {
      if (asking) return;
      asking = true;
      try {
        const news: { items: Activity[]; cursor: number } = await api.get(`/api/ai-agent/activity${cursor === undefined ? '' : `?after=${cursor}`}`, { noCache: true });
        cursor = news.cursor;
        const picked = juiciest(news.items);
        if (picked && !stopped) react(picked);
      } catch { /* a failed background check is not worth an alert */ } finally { asking = false; }
    };
    const react = (activity: Activity) => {
      const now = Date.now();
      if (now - Number(localStorage.getItem(SAID_KEY)) < AGAIN_MS) return;
      const said: Note = { ...remarkOn(activity.kind), kind: activity.kind, task: activity.task, at: now };
      keepNote(said);
      if (staged.current) {
        // Only counts when she really is on screen; on Sarah's side of the page nobody answers
        if (!window.dispatchEvent(new CustomEvent(ENA_EVENT, { detail: said, cancelable: true }))) localStorage.setItem(SAID_KEY, String(now));
        return;
      }
      if (!voiceIsOn() || somethingPlays()) return;
      localStorage.setItem(SAID_KEY, String(now));
      // Sarah waits her turn
      localStorage.setItem(CALLED_KEY, String(now));
      setNote(said);
      sound.current = new Audio(`${import.meta.env.BASE_URL}${said.clip}.mp3`);
      // Blocked until the first click on the page: the bubble still shows
      sound.current.play().catch(() => {});
    };
    check();
    const timer = window.setInterval(check, POLL_MS);
    return () => { stopped = true; window.clearInterval(timer); sound.current?.pause(); };
  }, []);

  useEffect(() => {
    if (!note) return;
    // Counts only while somebody can see it
    let timer = 0;
    const count = () => { window.clearTimeout(timer); if (!document.hidden) timer = window.setTimeout(() => setNote(null), BUBBLE_MS); };
    count();
    document.addEventListener('visibilitychange', count);
    return () => { window.clearTimeout(timer); document.removeEventListener('visibilitychange', count); };
  }, [note]);

  if (!note || hidden || onStage) return null;
  return (
    <div className="sarah-call" role="status">
      <button type="button" className="sarah-call-open" onClick={onOpen}><b>Ena{note.task ? ` soi ${note.task}` : ''}</b><span>{note.line}</span></button>
      <button type="button" className="icon-btn" aria-label="Đóng" title="Đóng" onClick={() => { sound.current?.pause(); setNote(null); }}><X size={16} /></button>
    </div>
  );
};
