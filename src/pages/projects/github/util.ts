import { useCallback, useEffect, useRef, useState } from 'react';
import { api, getErrorMessage } from '../../../services/api';

// GitHub tab (contract: src/doc/github-tab-api.md)

// Without a webhook there are no live events, so the tab also reloads on its own
const RELOAD_MS = 60_000;

export const githubBase = (projectId: string) => `/api/team-projects/${projectId}/github`;

// Last answer per URL, so switching views shows data at once while it reloads.
// Keyed by token too: another account in the same tab must not see it.
const cache = new Map<string, unknown>();
const cacheKey = (url: string) => `${localStorage.getItem('vdev_token')}:${url}`;

const remember = (url: string, data: unknown) => {
  const key = cacheKey(url);
  cache.delete(key);
  if (cache.size >= 80) cache.delete(cache.keys().next().value as string);
  cache.set(key, data);
};

/** Fetches a page the user is likely to open next. Failing is fine: opening it asks again. */
export const prefetch = async (url: string) => {
  if (cache.has(cacheKey(url))) return;
  try {
    remember(url, await api.get(url, { noCache: true }));
  } catch {
    // Shown when the user really opens it
  }
};

/** Loads `url` and again whenever `tick` changes. Errors show inline, not as alerts, since reloads are automatic. */
export function useGithub<T>(url: string | null, tick: number) {
  const [result, setResult] = useState<{ url: string; data: T } | null>(null);
  const [error, setError] = useState('');
  const current = useRef(url);
  current.current = url;

  const load = useCallback(async () => {
    if (!url) return;
    try {
      const next = await api.get(url, { noCache: true });
      // The user may have switched repo or page while this was in flight
      if (current.current !== url) return;
      remember(url, next);
      setResult({ url, data: next });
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

  const fresh = result?.url === url ? result.data : undefined;
  const cached = url ? cache.get(cacheKey(url)) as T | undefined : undefined;
  // Until the new URL answers, keep the old rows on screen (dimmed through `stale`)
  const data = fresh ?? cached ?? result?.data ?? null;
  return { data, error, reload: load, stale: fresh === undefined && cached === undefined };
}

/** State remembered in this browser, so a filter stays the way the user left it */
export function useSaved<T extends string | boolean>(name: string, initial: T) {
  const key = `vdev_gh.${name}`;
  const [value, setValue] = useState<T>(() => {
    try {
      const saved = localStorage.getItem(key);
      return saved === null ? initial : JSON.parse(saved);
    } catch {
      return initial;
    }
  });
  const save = (next: T) => {
    setValue(next);
    try { localStorage.setItem(key, JSON.stringify(next)); } catch { /* storage blocked: keep it for this visit */ }
  };
  return [value, save] as const;
}

/** Author filter meaning "whoever is signed in" */
export const ME = '@me';

/** Project members by lower-cased GitHub login */
export type Members = Map<string | undefined, { userId: string; fullName: string; githubLogin: string; photo: string }>;

export const personOptionsWith = (people: Person[], members: Members) =>
  personOptions(people.map((p) => ({ ...p, name: members.get(p.login.toLowerCase())?.fullName || p.name })));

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
