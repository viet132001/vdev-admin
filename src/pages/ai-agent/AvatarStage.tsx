import React, { useEffect, useRef, useState } from 'react';
import type { Avatar } from './avatar';
import { hasRole, useAuth } from '../../context/AuthContext';
import { getErrorMessage } from '../../services/api';
import type { Reactions, Zone } from './touch';
import { downloadModel, loadModel, saveModel, type Who } from './model';

interface Props {
  who: Who;
  /** What a touch does; keep it stable, she reloads with nothing but a new file */
  reactions: Reactions;
  /** The bridge has a model to give; undefined while still checking */
  online: boolean | undefined;
  /** She is answering: a touch still moves her, but she doesn't talk over the reply */
  busy: boolean;
  onReady: (avatar: Avatar | null) => void;
  onSay: (line: string, clip: string) => void;
  /** Shown under her while she tells a story */
  caption: string;
}

/** The 3D character. three.js only downloads when this is on screen. */
export const AvatarStage: React.FC<Props> = ({ who, reactions, online, busy, onReady, onSay, caption }) => {
  const { user } = useAuth();
  const canvas = useRef<HTMLCanvasElement>(null);
  const [line, setLine] = useState('');
  const picker = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<ArrayBuffer | null>(null);
  const [searching, setSearching] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');

  // Two sources, first one wins: the bridge coming and going never reloads her once she is on screen
  useEffect(() => {
    loadModel(who)
      .then((found) => setFile((current) => current ?? found))
      .catch((err) => setError(getErrorMessage(err, 'Không tải được nhân vật')))
      .finally(() => setSearching(false));
  }, [who]);
  useEffect(() => {
    // Also refreshes the kept copy, so a replaced model shows on the next visit
    if (online) downloadModel().then((fresh) => setFile((current) => current ?? fresh)).catch(console.error);
  }, [online]);

  // Read at touch time, so a new callback never reloads the model
  const touched = useRef<(avatar: Avatar, zone: Zone) => void>(() => {});
  useEffect(() => {
    touched.current = (avatar, zone) => {
      if (busy) return;
      const { mood, line: said, clip } = reactions(zone, performance.now());
      avatar.react(mood);
      setLine(said);
      onSay(said, clip);
    };
  }, [busy, onSay, reactions]);
  useEffect(() => {
    if (!line) return;
    const timer = window.setTimeout(() => setLine(''), 3200);
    return () => window.clearTimeout(timer);
  }, [line]);

  useEffect(() => {
    if (!file) return;
    let avatar: Avatar | null = null;
    let gone = false;
    (async () => {
      try {
        const { createAvatar } = await import('./avatar');
        if (gone || !canvas.current) return;
        avatar = await createAvatar(canvas.current, file, (zone) => { if (avatar) touched.current(avatar, zone); });
        if (gone) { avatar.dispose(); return; }
        setState('ready');
        onReady(avatar);
      } catch (err) {
        console.error(err);
        if (!gone) setState('failed');
      }
    })();
    return () => { gone = true; onReady(null); avatar?.dispose(); };
  }, [file, onReady]);

  const pick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = e.target.files?.[0];
    e.target.value = '';
    if (!picked) return;
    setSaving(true);
    setError('');
    try { setFile(await saveModel(who, picked)); } catch (err) { setError(getErrorMessage(err, 'Không lưu được nhân vật')); } finally { setSaving(false); }
  };

  let note: React.ReactNode = null;
  if (state === 'failed') note = 'Không hiện được nhân vật 3D. Các phần khác vẫn dùng bình thường.';
  else if (!file && !searching && !online) {
    note = !hasRole(user, 'ADMIN') ? (error || 'Chưa có nhân vật.') : (
      <div className="ai-pick">
        <span>Chưa có nhân vật. Chọn file một lần, sau đó mọi tài khoản đều thấy.</span>
        {error && <span role="alert">{error}</span>}
        <button type="button" className="btn btn-secondary btn-sm" onClick={() => picker.current?.click()} disabled={saving}>{saving ? 'Đang lưu...' : 'Chọn file .glb'}</button>
        <input ref={picker} type="file" accept=".glb" onChange={pick} hidden />
      </div>
    );
  }
  else if (state === 'loading') note = <><span className="spinner" /> Đang tải nhân vật...</>;

  return (
    <>
      <canvas ref={canvas} className="ai-canvas" role="img" aria-label={`Nhân vật ${who === 'ena' ? 'Ena' : 'Sarah'}`} title={state === 'ready' ? 'Chạm vào đầu, tóc, má, khuyên tai, áo... hoặc giữ rồi kéo' : undefined} />
      {(caption || line) && !busy && <div className="ai-line" role="status">{caption || line}</div>}
      {note && <div className="ai-stage-note">{note}</div>}
    </>
  );
};
