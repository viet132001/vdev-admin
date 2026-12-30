import React, { useEffect, useRef, useState } from 'react';
import type { Avatar } from './avatar';
import { downloadAvatar, keptAvatar } from './bridge';

interface Props {
  /** The bridge has a model to give; undefined while still checking */
  online: boolean | undefined;
  onReady: (avatar: Avatar | null) => void;
}

/** The 3D character. three.js only downloads when this is on screen. */
export const AvatarStage: React.FC<Props> = ({ online, onReady }) => {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [file, setFile] = useState<ArrayBuffer | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');

  // Two sources, first one wins: the bridge coming and going never reloads her once she is on screen
  useEffect(() => {
    keptAvatar().then((kept) => setFile((current) => current ?? kept));
  }, []);
  useEffect(() => {
    // Also refreshes the kept copy, so a replaced model shows on the next visit
    if (online) downloadAvatar().then((fresh) => setFile((current) => current ?? fresh)).catch(console.error);
  }, [online]);

  useEffect(() => {
    if (!file) return;
    let avatar: Avatar | null = null;
    let gone = false;
    (async () => {
      try {
        const { createAvatar } = await import('./avatar');
        if (gone || !canvas.current) return;
        avatar = await createAvatar(canvas.current, file);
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

  let note: React.ReactNode = null;
  if (state === 'failed') note = 'Không hiện được nhân vật 3D. Bạn vẫn chat bình thường.';
  else if (!file && online === false) note = 'Kết nối cầu nối một lần để tải nhân vật. Sau đó Sarah luôn ở đây, kể cả khi cầu nối tắt.';
  else if (state === 'loading') note = <><span className="spinner" /> Đang tải nhân vật...</>;

  return (
    <>
      <canvas ref={canvas} className="ai-canvas" role="img" aria-label="Nhân vật Sarah" />
      {note && <div className="ai-stage-note">{note}</div>}
    </>
  );
};
