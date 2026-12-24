import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { startEffect, type Effect } from '../theme/effects';

export interface Backdrop { image?: string; video?: string; loop?: boolean; effect?: Effect }

const Video: React.FC<{ src: string; poster?: string; loop?: boolean; playing: boolean }> = ({ src, poster, loop, playing }) => {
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
      else if (!video.ended) video.play().catch(() => { /* autoplay blocked: the poster stays */ });
    };
    sync();
    document.addEventListener('visibilitychange', sync);
    return () => document.removeEventListener('visibilitychange', sync);
  }, [playing, src]);
  return <video ref={ref} src={src} poster={poster} loop={loop} muted playsInline preload="auto" />;
};

const Particles: React.FC<{ effect: Effect; accent: string }> = ({ effect, accent }) => {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let stopped = false;
    let stop: (() => void) | undefined;
    if (ref.current) {
      startEffect(ref.current, effect, accent)
        .then((c) => { if (stopped) c?.destroy(); else stop = () => c?.destroy(); })
        .catch(() => { /* decoration only: the page works without it */ });
    }
    return () => { stopped = true; stop?.(); };
  }, [effect, accent]);
  return <div ref={ref} className="scene-effect" />;
};

interface Props { backdrop: Backdrop; show: number; motion: boolean; accent: string }

/** Fixed layer under the whole page */
export const SceneLayer: React.FC<Props> = ({ backdrop: { image, video, loop, effect }, show, motion, accent }) => createPortal(
  <div className="scene-layer" aria-hidden="true">
    <div style={{ opacity: show / 100 }}>
      {video && (motion || !image)
        ? <Video key={video} src={video} poster={image} loop={loop} playing={motion} />
        : image && <img key={image} src={image} alt="" />}
    </div>
    {effect && motion && <Particles key={`${effect}${accent}`} effect={effect} accent={accent} />}
  </div>,
  document.body,
);
