import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { startEffect, type Effect, type Tones } from '../theme/effects';

export interface Backdrop { image?: string; video?: string; effect?: Effect }

const Video: React.FC<{ src: string; playing: boolean }> = ({ src, playing }) => {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    if (!playing) {
      video.pause();
      return;
    }
    // A tab nobody looks at should not keep decoding video
    const sync = () => {
      if (document.hidden) video.pause();
      else video.play().catch(() => { /* autoplay blocked: the first frame stays */ });
    };
    sync();
    document.addEventListener('visibilitychange', sync);
    return () => document.removeEventListener('visibilitychange', sync);
  }, [playing, src]);
  return <video ref={ref} src={src} loop muted playsInline preload="auto" />;
};

const Moving: React.FC<{ effect: Effect; tones: Tones }> = ({ effect, tones: { background, accent, second } }) => {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let stopped = false;
    let stop: (() => void) | undefined;
    if (ref.current) {
      startEffect(ref.current, effect, { background, accent, second })
        .then((v) => { if (stopped) v.destroy(); else stop = () => v.destroy(); })
        .catch(() => { /* no WebGL: the page keeps its plain colour */ });
    }
    return () => { stopped = true; stop?.(); };
  }, [effect, background, accent, second]);
  return <div ref={ref} className="scene-effect" />;
};

interface Props { backdrop: Backdrop; show: number; motion: boolean; tones: Tones }

/** Fixed layer under the whole page */
export const SceneLayer: React.FC<Props> = ({ backdrop: { image, video, effect }, show, motion, tones }) => createPortal(
  <div className="scene-layer" aria-hidden="true">
    <div style={{ opacity: show / 100 }}>
      {video && <Video key={video} src={video} playing={motion} />}
      {image && <img key={image} src={image} alt="" />}
      {effect && motion && <Moving key={effect} effect={effect} tones={tones} />}
    </div>
  </div>,
  document.body,
);
