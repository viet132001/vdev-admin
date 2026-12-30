import React, { useEffect, useRef, useState } from 'react';
import type { Avatar } from './avatar';
import { loadAvatarFile } from './bridge';

interface Props { onReady: (avatar: Avatar | null) => void }

/** The 3D character. three.js and the model only download when this is on screen. */
export const AvatarStage: React.FC<Props> = ({ onReady }) => {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');

  useEffect(() => {
    let avatar: Avatar | null = null;
    let gone = false;
    (async () => {
      try {
        const [{ createAvatar }, file] = await Promise.all([import('./avatar'), loadAvatarFile()]);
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
  }, [onReady]);

  return (
    <>
      <canvas ref={canvas} className="ai-canvas" role="img" aria-label="Nhân vật Sarah" />
      {state !== 'ready' && (
        <div className="ai-stage-note">
          {state === 'loading' ? <><span className="spinner" /> Đang tải nhân vật...</> : 'Không hiện được nhân vật 3D. Bạn vẫn chat bình thường.'}
        </div>
      )}
    </>
  );
};
