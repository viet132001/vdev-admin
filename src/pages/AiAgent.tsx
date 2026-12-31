// Chat with the Claude Code / Codex of this machine, connected to VDEV over MCP, through a 3D character that reacts to the replies.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { ArrowUp, Check, RotateCcw, Square, Volume2, VolumeX } from 'lucide-react';
import { AvatarStage } from './ai-agent/AvatarStage';
import type { Avatar } from './ai-agent/avatar';
import {
  AGENTS, BRIDGE_COMMAND, NEEDS_PERMISSION, bridgeHealth, readReply, sendChat, toolLabel, withoutImages, type AgentId, type BridgeHealth, type ChatEvent
} from './ai-agent/bridge';
import { EnaPage } from './ai-agent/EnaPage';
import type { Who } from './ai-agent/model';
import { createReactions } from './ai-agent/touch';
import { UNMUTED, createStories, lineAt, welcome, type Story } from './ai-agent/stories';
import { Voice, saveVoiceOn, voiceIsOn } from './ai-agent/voice';
import { CopyBlock } from './projects/McpConnectModal';
import { Markdown } from './tasks/PlanPanel';

interface Message { role: 'user' | 'agent'; text: string; tools?: string[]; error?: string }
interface Chat { sessionId: string | null; messages: Message[] }
type Chats = Record<AgentId, Chat>;

// Per browser tab: replies quote project data, which shouldn't outlive the session on a shared machine
const STORE = 'vdev_ai_chats';
// Left alone this long, she tells a story; after a few without any sign of life she stops
const IDLE_MS = 40_000;
const MAX_UNHEARD = 3;
const NO_CHATS: Chats = { claude: { sessionId: null, messages: [] }, codex: { sessionId: null, messages: [] } };
const SUGGESTIONS = ['Tôi đang có những task nào sắp đến hạn?', 'Tóm tắt tình hình các dự án của tôi', 'CI có đang lỗi ở đâu không?'];

const readChats = (): Chats => {
  try { return { ...NO_CHATS, ...JSON.parse(sessionStorage.getItem(STORE) || '{}') }; } catch { return NO_CHATS; }
};

const SarahPage: React.FC<{ switcher: React.ReactNode }> = ({ switcher }) => {
  const [health, setHealth] = useState<BridgeHealth | null | undefined>(undefined);
  const [agent, setAgent] = useState<AgentId>('claude');
  const [chats, setChats] = useState<Chats>(readChats);
  const [draft, setDraft] = useState('');
  const [write, setWrite] = useState(false);
  const [voiceOn, setVoiceOn] = useState(voiceIsOn);
  const [running, setRunning] = useState(false);
  const [noMcp, setNoMcp] = useState(false);
  const avatar = useRef<Avatar | null>(null);
  const abort = useRef<AbortController | null>(null);
  const list = useRef<HTMLDivElement>(null);
  const [reactions] = useState(() => createReactions());
  const [voice] = useState(() => new Voice(() => avatar.current));
  const { messages, sessionId } = chats[agent];
  const online = !!health;

  const checking = useRef(false);
  const check = useCallback(async () => {
    if (checking.current) return;
    checking.current = true;
    setHealth(await bridgeHealth());
    checking.current = false;
  }, []);
  useEffect(() => { check(); }, [check]);
  // The user starts the bridge in a terminal: pick it up without a reload
  useEffect(() => {
    if (health !== null) return;
    const timer = window.setInterval(check, 4000);
    return () => window.clearInterval(timer);
  }, [health, check]);

  useEffect(() => {
    if (running) return;
    try { sessionStorage.setItem(STORE, JSON.stringify(chats)); } catch { /* full: the chat still works */ }
  }, [chats, running]);
  useEffect(() => { list.current?.scrollTo({ top: list.current.scrollHeight }); }, [messages]);
  useEffect(() => () => { abort.current?.abort(); voice.stop(); }, [voice]);

  const [shown, setShown] = useState(false);
  const onAvatar = useCallback((a: Avatar | null) => { avatar.current = a; setShown(!!a); }, []);

  const [caption, setCaption] = useState('');
  // What she says when touched; cuts off whatever was still being read
  const onSay = useCallback((line: string, clip: string) => {
    setCaption('');
    if (voiceOn) voice.play(clip, line); else voice.squeak(line);
  }, [voice, voiceOn]);

  // Came here because she called: she speaks as soon as she is on screen
  const { state, key } = useLocation();
  const call = state?.called === true ? key : '';
  const answered = useRef('');
  const [stories] = useState(() => createStories());
  const quiet = !running && !draft && voiceOn;
  useEffect(() => {
    if (!quiet || !shown) return;
    let timer = 0;
    let unheard = 0;
    let telling = false;
    let gone = false;
    const wait = () => { window.clearTimeout(timer); timer = window.setTimeout(() => tell(), IDLE_MS); };
    const tell = async (story?: Story) => {
      // Browsers block sound before the first click on the page
      if (document.hidden || !avatar.current || !navigator.userActivation?.hasBeenActive) { wait(); return; }
      const { mood, clip, lines } = story ?? stories();
      telling = true;
      avatar.current.react(mood);
      const done = () => { telling = false; if (gone) return; setCaption(''); unheard += 1; if (unheard < MAX_UNHEARD) wait(); };
      const played = await voice.play(clip, lines.join(' '), (part) => { if (telling && !gone) setCaption(part < 1 ? lineAt(lines, part) : ''); }, done);
      if (!played && telling) done();
    };
    // Moving the mouse keeps her quiet but doesn't cut her off; a click or a key does
    const alive = (e: Event) => {
      unheard = 0;
      if (telling) {
        if (e.type === 'pointermove') return;
        telling = false;
        setCaption('');
        // A touch on her has already started its own line
        if (!(e.target as Element).closest?.('.ai-canvas')) voice.stop();
      }
      wait();
    };
    const hide = () => { if (document.hidden && telling) { telling = false; setCaption(''); voice.stop(); wait(); } };
    const events = ['pointermove', 'pointerdown', 'keydown', 'wheel'];
    events.forEach((name) => window.addEventListener(name, alive, { passive: true }));
    document.addEventListener('visibilitychange', hide);
    if (call && answered.current !== call) { answered.current = call; tell(welcome()); } else wait();
    return () => {
      gone = true;
      window.clearTimeout(timer);
      events.forEach((name) => window.removeEventListener(name, alive));
      document.removeEventListener('visibilitychange', hide);
      if (telling) { setCaption(''); voice.stop(); }
    };
  }, [quiet, shown, stories, voice, call]);

  const patch = (id: AgentId, change: (chat: Chat) => Chat) => setChats((all) => ({ ...all, [id]: change(all[id]) }));
  const patchReply = (id: AgentId, change: (m: Message) => Message) =>
    patch(id, (chat) => ({ ...chat, messages: chat.messages.map((m, i) => (i === chat.messages.length - 1 ? change(m) : m)) }));

  const send = async (text: string) => {
    const message = text.trim();
    if (!message || running || !online) return;
    const id = agent;
    const controller = new AbortController();
    abort.current = controller;
    voice.stop();
    setDraft('');
    setRunning(true);
    setNoMcp(false);
    patch(id, (chat) => ({ ...chat, messages: [...chat.messages, { role: 'user', text: message }, { role: 'agent', text: '', tools: [] }] }));
    avatar.current?.setMood('neutral');
    avatar.current?.setActivity('thinking');

    let raw = '';
    let shown = '';
    let failed = '';
    const onEvent = (e: ChatEvent) => {
      if (e.type === 'session') patch(id, (chat) => ({ ...chat, sessionId: e.id }));
      else if (e.type === 'mcp') setNoMcp(!e.connected);
      else if (e.type === 'tool') {
        avatar.current?.setActivity('thinking');
        patchReply(id, (m) => ({ ...m, tools: [...(m.tools || []), e.name] }));
      } else if (e.type === 'block') { if (raw) raw += '\n\n'; }
      else if (e.type === 'error') failed = e.message;
      else if (e.type === 'text') {
        raw += e.delta;
        const reply = readReply(raw);
        if (reply.mood) avatar.current?.setMood(reply.mood);
        const fresh = reply.text.slice(shown.length);
        if (!fresh) return;
        shown = reply.text;
        avatar.current?.setActivity('idle');
        avatar.current?.speak(fresh);
        patchReply(id, (m) => ({ ...m, text: reply.text }));
      }
    };
    try {
      await sendChat({ agent: id, message, sessionId, write }, onEvent, controller.signal);
    } catch (err) {
      if (!controller.signal.aborted) {
        failed = err instanceof TypeError ? 'Mất kết nối với cầu nối' : (err as Error).message;
        check();
      }
    }
    if (failed) {
      avatar.current?.setMood('sad');
      patchReply(id, (m) => ({ ...m, error: failed }));
    } else if (controller.signal.aborted) {
      avatar.current?.hush();
      patchReply(id, (m) => ({ ...m, error: 'Đã dừng' }));
    }
    avatar.current?.setActivity('idle');
    setRunning(false);
  };

  const stop = () => { abort.current?.abort(); voice.stop(); };
  const reset = () => {
    voice.stop();
    patch(agent, () => ({ sessionId: null, messages: [] }));
    avatar.current?.setMood('happy');
  };
  const toggleVoice = () => {
    const on = !voiceOn;
    saveVoiceOn(on);
    setVoiceOn(on);
    if (!on) { voice.stop(); setCaption(''); return; }
    if (running) return;
    avatar.current?.react('angry');
    setCaption(UNMUTED.line);
    voice.play(UNMUTED.clip, UNMUTED.line, undefined, () => setCaption('')).then((played) => { if (!played) setCaption(''); });
  };
  const onDraft = (value: string) => {
    setDraft(value);
    if (!running) avatar.current?.setActivity(value ? 'listening' : 'idle');
  };

  return (
    <div className="ai-shell">
      <section className="ai-stage">
        <AvatarStage who="sarah" reactions={reactions} online={health === undefined ? undefined : !!health?.avatar} busy={running} onReady={onAvatar} onSay={onSay} caption={caption} />
        <a className="ai-credit" href="https://elevenlabs.io" target="_blank" rel="noreferrer">Giọng Miu: elevenlabs.io</a>
      </section>

      <section className="ai-chat">
        <header className="ai-head">
          <h1>AI Agent</h1>
          {switcher}
          <div className="tw-segmented">
            {AGENTS.map((a) => (
              <button key={a.id} type="button" className={agent === a.id ? 'active' : ''} aria-pressed={agent === a.id} disabled={running} onClick={() => { setAgent(a.id); setNoMcp(false); }}>{a.label}</button>
            ))}
          </div>
          <span style={{ flex: 1 }} />
          <button type="button" className="icon-btn" onClick={toggleVoice} aria-pressed={voiceOn} aria-label="Tiếng của Sarah" title={voiceOn ? 'Tắt tiếng Sarah' : 'Bật tiếng Sarah'}>
            {voiceOn ? <Volume2 size={18} /> : <VolumeX size={18} />}
          </button>
          <button type="button" className="icon-btn" onClick={reset} disabled={running || !messages.length} aria-label="Cuộc trò chuyện mới" title="Cuộc trò chuyện mới"><RotateCcw size={18} /></button>
        </header>

        <div className="ai-list" ref={list} aria-live="polite">
          {!health && (health === null || NEEDS_PERMISSION) && (
            <div className="ai-setup">
              <b>Bật cầu nối trên máy này</b>
              <span>Trang này nói chuyện với Claude Code hoặc Codex đã đăng nhập trên máy bạn. Mở terminal ở thư mục vdev-admin rồi chạy:</span>
              <CopyBlock text={BRIDGE_COMMAND} />
              <span>Trang tự kết nối khi cầu nối chạy.</span>
              {NEEDS_PERMISSION && <>
                <b>Cho phép trình duyệt</b>
                <span>Nếu trình duyệt hỏi quyền truy cập ứng dụng hoặc mạng trên thiết bị này, hãy bấm Cho phép. Lỡ chặn thì mở biểu tượng cạnh thanh địa chỉ để bật lại rồi tải lại trang.</span>
              </>}
            </div>
          )}
          {online && !messages.length && (
            <div className="ai-setup">
              <b>Hỏi về dự án của bạn</b>
              {SUGGESTIONS.map((s) => <button key={s} type="button" className="btn btn-secondary btn-sm" onClick={() => send(s)}>{s}</button>)}
            </div>
          )}
          {messages.map((m, i) => (m.role === 'user' ? <div key={i} className="ai-msg user">{m.text}</div> : (
            <div key={i} className="ai-msg">
              {!!m.tools?.length && (
                <div className="ai-tools">
                  {m.tools.map((t, k) => {
                    const busy = running && i === messages.length - 1 && k === m.tools!.length - 1 && !m.text;
                    return <span key={k}>{busy ? <span className="spinner" /> : <Check size={12} />} {toolLabel(t)}</span>;
                  })}
                </div>
              )}
              {m.text && <Markdown text={withoutImages(m.text)} />}
              {!m.text && !m.error && !m.tools?.length && <span className="ai-muted">Đang suy nghĩ...</span>}
              {m.error && <span className={m.error === 'Đã dừng' ? 'ai-muted' : 'ai-error'}>{m.error}</span>}
            </div>
          )))}
        </div>

        {noMcp && (
          <div className="alert-banner alert-banner-danger">
            {agent === 'claude' ? 'Claude' : 'Codex'} chưa nối được MCP của VDEV nên không đọc được dự án. Vào Dự án, mở “Kết nối MCP” để lấy lệnh, rồi chạy lại cầu nối.
          </div>
        )}

        <form className="ai-form" onSubmit={(e) => { e.preventDefault(); send(draft); }}>
          <textarea
            className="form-input" rows={2} value={draft} disabled={!online} maxLength={20000}
            placeholder={online ? 'Nhắn cho Sarah...' : 'Chưa kết nối'} aria-label="Tin nhắn"
            onChange={(e) => onDraft(e.target.value)}
            // isComposing: Enter also confirms a word in Vietnamese input methods
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(draft); } }}
          />
          <div className="ai-form-row">
            <label title="Khi tắt, agent chỉ đọc được dữ liệu. Deploy và cấu hình GitHub luôn bị khoá ở đây.">
              <input type="checkbox" checked={write} disabled={running} onChange={(e) => setWrite(e.target.checked)} /> Cho phép sửa task, tài liệu
            </label>
            {running
              ? <button type="button" className="btn btn-secondary btn-sm" onClick={stop}><Square size={14} /> Dừng</button>
              : <button type="submit" className="btn btn-primary btn-sm" disabled={!online || !draft.trim()}><ArrowUp size={14} /> Gửi</button>}
          </div>
        </form>
      </section>
    </div>
  );
};

const WHO_KEY = 'vdev_ai_who';
const CHARACTERS: { id: Who; label: string; hint: string }[] = [
  { id: 'sarah', label: 'Sarah', hint: 'Trò chuyện, kể chuyện' }, { id: 'ena', label: 'Ena', hint: 'Soi việc AI của bạn làm' }
];

export const AiAgent: React.FC = () => {
  const { state, key } = useLocation();
  const [picked, setPicked] = useState<{ who: Who; key: string }>(() => ({ who: localStorage.getItem(WHO_KEY) === 'sarah' ? 'sarah' : 'ena', key: sessionStorage.getItem(WHO_KEY) ?? '' }));
  // Whoever called gets the stage, until the person picks another one
  const asked: Who | null = state?.who === 'ena' ? 'ena' : state?.called === true ? 'sarah' : null;
  const who = asked && picked.key !== key ? asked : picked.who;
  // A reload keeps the call that opened the page, so remember which call was already overruled
  const pick = (next: Who) => { localStorage.setItem(WHO_KEY, next); sessionStorage.setItem(WHO_KEY, key); setPicked({ who: next, key }); };
  const switcher = (
    <div className="tw-segmented" role="group" aria-label="Nhân vật">
      {CHARACTERS.map((c) => <button key={c.id} type="button" className={who === c.id ? 'active' : ''} aria-pressed={who === c.id} title={c.hint} onClick={() => pick(c.id)}>{c.label}</button>)}
    </div>
  );
  return who === 'ena' ? <EnaPage switcher={switcher} /> : <SarahPage switcher={switcher} />;
};
