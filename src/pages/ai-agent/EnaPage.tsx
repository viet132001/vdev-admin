// Ena's side of the AI Agent page: she comments on what the person's own Claude / Codex does over MCP. Nothing to install or start.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import { stage } from '../../components/calls';
import { McpConnectModal } from '../projects/McpConnectModal';
import type { Avatar } from './avatar';
import { AvatarStage } from './AvatarStage';
import { ENA_EVENT, KIND_LABEL, notes, remark, type Note, type Remark } from './ena';
import { Voice, saveVoiceOn, voiceIsOn } from './voice';

const IDLE_MS = 60_000;
const clock = (at: number) => new Date(at).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
const touched = () => remark('touch');

export const EnaPage: React.FC<{ switcher: React.ReactNode }> = ({ switcher }) => {
  const [seen, setSeen] = useState<Note[]>(notes);
  const [caption, setCaption] = useState('');
  const [voiceOn, setVoiceOn] = useState(voiceIsOn);
  const [connecting, setConnecting] = useState(false);
  const [shown, setShown] = useState(false);
  const avatar = useRef<Avatar | null>(null);
  const [voice] = useState(() => new Voice(() => avatar.current));
  const onAvatar = useCallback((a: Avatar | null) => { avatar.current = a; setShown(!!a); }, []);
  useEffect(() => { stage.ena = true; return () => { stage.ena = false; voice.stop(); }; }, [voice]);

  const hiding = useRef(0);
  const say = useCallback(({ mood, line, clip }: Remark) => {
    avatar.current?.react(mood);
    setCaption(line);
    window.clearTimeout(hiding.current);
    // Also covers a sound that never starts or ends
    hiding.current = window.setTimeout(() => setCaption(''), 6000);
    if (voiceIsOn()) voice.play(clip, line);
    else { voice.stop(); avatar.current?.speak(line); }
  }, [voice]);
  useEffect(() => () => window.clearTimeout(hiding.current), []);

  useEffect(() => {
    const onRemark = (e: Event) => {
      // Tells EnaWatch that she has said it
      e.preventDefault();
      setSeen(notes());
      say((e as CustomEvent<Note>).detail);
    };
    window.addEventListener(ENA_EVENT, onRemark);
    return () => window.removeEventListener(ENA_EVENT, onRemark);
  }, [say]);

  // Says hello, then grumbles once when nothing happens for a while
  useEffect(() => {
    if (!shown) return;
    say(remark('hello'));
    let timer = 0;
    const wait = () => { window.clearTimeout(timer); timer = window.setTimeout(() => { if (!document.hidden) say(remark('idle')); }, IDLE_MS); };
    const events = ['pointermove', 'pointerdown', 'keydown', ENA_EVENT];
    events.forEach((name) => window.addEventListener(name, wait, { passive: true }));
    wait();
    return () => { window.clearTimeout(timer); events.forEach((name) => window.removeEventListener(name, wait)); };
  }, [shown, say]);

  // The stage has already moved her face and shows the line
  const onTouched = useCallback((line: string, clip: string) => {
    setCaption('');
    if (voiceIsOn()) voice.play(clip, line);
    else { voice.stop(); avatar.current?.speak(line); }
  }, [voice]);

  const toggleVoice = () => {
    const on = !voiceOn;
    saveVoiceOn(on);
    setVoiceOn(on);
    if (on) say(remark('unmuted')); else voice.stop();
  };

  return (
    <div className="ai-shell">
      <section className="ai-stage">
        <AvatarStage who="ena" online={false} busy={false} reactions={touched} onReady={onAvatar} onSay={onTouched} caption={caption} />
        <a className="ai-credit" href="https://elevenlabs.io" target="_blank" rel="noreferrer">Giọng Saigon Lily: elevenlabs.io</a>
      </section>

      <section className="ai-chat">
        <header className="ai-head">
          <h1>AI Agent</h1>
          {switcher}
          <span style={{ flex: 1 }} />
          <button type="button" className="icon-btn" onClick={toggleVoice} aria-pressed={voiceOn} aria-label="Tiếng của Ena" title={voiceOn ? 'Tắt tiếng Ena' : 'Bật tiếng Ena'}>
            {voiceOn ? <Volume2 size={18} /> : <VolumeX size={18} />}
          </button>
        </header>
        <div className="ai-list" aria-live="polite">
          {!seen.length && (
            <div className="ai-setup">
              <b>Ena đang rình AI của bạn</b>
              <span>Cứ dùng Claude hoặc Codex đã nối MCP của VDEV như mọi khi. AI vừa nhận task, sửa task, xem CI hay xin deploy là Ena lên tiếng, kể cả khi bạn đang ở trang khác.</span>
              <span>Chỉ mình bạn thấy việc AI của bạn làm.</span>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setConnecting(true)}>Chưa nối? Kết nối MCP</button>
            </div>
          )}
          {seen.map((n) => (
            <div key={n.at} className="ena-note">
              <span className="ai-muted">{clock(n.at)} · {KIND_LABEL[n.kind]}{n.task ? ` · ${n.task}` : ''}</span>
              <span>{n.line}</span>
            </div>
          ))}
        </div>
      </section>
      {connecting && <McpConnectModal onClose={() => setConnecting(false)} />}
    </div>
  );
};
