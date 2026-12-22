import { useCallback, useEffect, useRef, useState } from 'react';
import { api, getErrorMessage } from '../../../services/api';

// GitHub tab (contract: src/doc/github-tab-api.md)

// Without a webhook there are no live events, so the tab also reloads on its own
const RELOAD_MS = 60_000;

export const githubBase = (projectId: string) => `/api/team-projects/${projectId}/github`;

/** Loads `url` and again whenever `tick` changes. Errors show inline, not as alerts, since reloads are automatic. */
export function useGithub<T>(url: string | null, tick: number) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState('');
  const [loaded, setLoaded] = useState<string | null>(null);
  const current = useRef(url);
  current.current = url;

  const load = useCallback(async () => {
    if (!url) return;
    try {
      const next = await api.get(url, { noCache: true });
      // The user may have switched repo or page while this was in flight
      if (current.current !== url) return;
      setData(next);
      setLoaded(url);
      setError('');
    } catch (err) {
      if (current.current === url) setError(getErrorMessage(err, 'Không tải được dữ liệu GitHub'));
    }
  }, [url]);

  useEffect(() => { setError(''); }, [url]);
  useEffect(() => { load(); }, [load, tick]);
  useEffect(() => {
    const timer = window.setInterval(() => { if (document.visibilityState === 'visible') load(); }, RELOAD_MS);
    return () => window.clearInterval(timer);
  }, [load]);

  return { data, error, reload: load, stale: loaded !== url };
}

/** Query string from the filters that are set */
export const toQuery = (values: Record<string, string | number>) => {
  const params = new URLSearchParams();
  Object.entries(values).forEach(([key, value]) => { if (value) params.set(key, String(value)); });
  return params.toString();
};

export const formatAgo = (iso: string | null | undefined) => {
  if (!iso) return '';
  const minutes = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60_000));
  if (minutes < 1) return 'vừa xong';
  if (minutes < 60) return `${minutes} phút trước`;
  if (minutes < 24 * 60) return `${Math.floor(minutes / 60)} giờ trước`;
  if (minutes < 30 * 24 * 60) return `${Math.floor(minutes / (24 * 60))} ngày trước`;
  return new Date(iso).toLocaleDateString('vi-VN');
};

export const formatDuration = (seconds: number | null | undefined) => {
  if (seconds === null || seconds === undefined) return '';
  return seconds < 60 ? `${seconds}s` : `${Math.floor(seconds / 60)}m ${seconds % 60}s`;
};

export const formatTime = (iso: string | null | undefined) =>
  iso ? new Date(iso).toLocaleString('vi-VN', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '';

export interface Person { login: string; name: string | null; avatarUrl: string | null }

export interface MenuOption {
  value: string;
  label: string;
  hint?: string;
  person?: Person;
}

export const personOptions = (people: Person[]): MenuOption[] =>
  people.map((p) => ({ value: p.login, label: p.name || p.login, hint: p.name ? `@${p.login}` : undefined, person: p }));
