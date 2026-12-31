// What Sarah's calls and Ena's remarks have to agree on, so they never talk over each other or over a lesson.

/** When one of them last spoke up outside her page; shared by all open VDEV tabs */
export const CALLED_KEY = 'vdev_ai_called';

/** Who is on the AI Agent page: Sarah doesn't call people back to Ena's side of it */
export const stage = { ena: false };

/** Lessons and podcasts are listened to without touching anything: never talk over them */
export const somethingPlays = () =>
  !!window.speechSynthesis?.speaking || !!document.querySelector('iframe') || [...document.querySelectorAll<HTMLMediaElement>('audio, video')].some((m) => !m.paused);
