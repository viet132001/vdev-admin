// Học tiếng Anh mỗi ngày (contract src/doc/english-api.md): bài lưu ở BE, Claude và video chạy ở worker vdev-video.
import { api, authFetch } from '../../services/api';
import { WORKER_URL, call } from '../dictation/lessonWorker';
import { API_BASE } from '../dictation/media';

export const LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
const POLL_MS = 3000;
const HISTORY_DAYS = 10;

export type DayStatus = 'DRAFT' | 'READY' | 'DONE' | 'REVIEWED';

export const DAY_STATUS: Record<DayStatus, { label: string; tone: string }> = {
  DRAFT: { label: 'Nháp', tone: 'badge-warning' },
  READY: { label: 'Đã giao', tone: 'badge-info' },
  DONE: { label: 'Đã nộp', tone: 'badge-success' },
  REVIEWED: { label: 'Đã đánh giá', tone: 'badge-success' }
};

export interface EnglishWord { word: string; ipa: string; meaning: string; example: string; exampleVi: string }
export interface EnglishStructure { pattern: string; meaning: string; explanation: string; examples: { en: string; vi: string }[] }
export interface EnglishSpeaking { text: string; vi: string; tip?: string }
export type EnglishExercise =
  | { kind: 'choice'; prompt: string; options: string[]; answer: number; explain?: string }
  | { kind: 'fill'; prompt: string; answer: string; accept?: string[]; explain?: string }
  | { kind: 'order'; vi: string; answer: string; explain?: string }
  | { kind: 'translate'; vi: string; answer: string; accept?: string[]; explain?: string };

export interface EnglishContent {
  focus: string;
  vocabulary: EnglishWord[];
  structures: EnglishStructure[];
  speaking: EnglishSpeaking[];
  exercises: EnglishExercise[];
}

export interface EnglishEvaluation {
  score: number;
  summary: string;
  strengths: string[];
  weaknesses: string[];
  reviewWords: string[];
  nextFocus: string;
  note?: string;
}

export interface EnglishAttempt {
  id: string;
  score: number;
  durationSeconds: number;
  createdAt: string;
  result: {
    videoWatched: boolean;
    vocabulary: { word: string; known: boolean }[];
    speaking: { text: string; heard: string; score: number; tries: number }[];
    exercises: { index: number; answer: string | number; correct: boolean }[];
  };
}

export interface DaySummary {
  id: string;
  dayNumber: number;
  title: string;
  level: string;
  status: DayStatus;
  videoUrl: string | null;
  lastScore: number | null;
  publishedAt: string | null;
  reviewedAt: string | null;
}

export interface EnglishDay extends Omit<DaySummary, 'lastScore'> {
  content: EnglishContent;
  videoFileId: string | null;
  evaluation: EnglishEvaluation | null;
  attempts: EnglishAttempt[];
}

export interface LessonDraft { title: string; level: string; content: EnglishContent }

export interface WorkerTask {
  id: string;
  kind: 'evaluate' | 'lesson' | 'video';
  status: 'RUNNING' | 'DONE' | 'FAILED';
  step: string;
  result: unknown;
  error: string | null;
  hasVideo: boolean;
}

export interface Learner {
  id: string;
  email: string;
  fullName: string;
  hasPassword: boolean;
  days: number;
  lastDayNumber: number | null;
}

export const listLearners = (): Promise<Learner[]> => api.get('/api/english/admin/learners', { noCache: true });
// Mọi tài khoản, để thêm người học mới (GET /api/users chỉ ADMIN)
export const searchUsers = async (search: string): Promise<{ id: string; email: string; fullName: string; providers?: string[] }[]> =>
  (await api.get(`/api/users?${new URLSearchParams({ search, limit: '10' })}`, { noCache: true })).data;
export const listDays = (userId: string): Promise<DaySummary[]> => api.get(`/api/english/admin/days?userId=${userId}`, { noCache: true });
export const getDay = (id: string): Promise<EnglishDay> => api.get(`/api/english/admin/days/${id}`, { noCache: true });
export const createDay = (userId: string, draft: LessonDraft & { dayNumber: number }): Promise<EnglishDay> => api.post('/api/english/admin/days', { ...draft, userId });
export const updateDay = (id: string, patch: Partial<Pick<EnglishDay, 'title' | 'level' | 'content' | 'videoFileId' | 'status' | 'evaluation'>>): Promise<EnglishDay> =>
  api.patch(`/api/english/admin/days/${id}`, patch);
export const deleteDay = (id: string) => api.delete(`/api/english/admin/days/${id}`);

export const videoSrc = (day: { videoUrl: string | null }) => (day.videoUrl ? `${API_BASE}${day.videoUrl}` : null);
export const workerVideoSrc = (taskId: string) => `${WORKER_URL}/english/video/${taskId}`;

// Chạy một việc ở worker rồi chờ xong; onStep nhận từng bước để hiện trên nút
export const runTask = async (path: string, body: unknown, onStep: (step: string) => void): Promise<WorkerTask> => {
  let task: WorkerTask = await call(`/english/${path}`, 'POST', body);
  while (task.status === 'RUNNING') {
    onStep(task.step);
    await new Promise((resolve) => setTimeout(resolve, POLL_MS));
    task = await call(`/english/tasks/${task.id}`);
  }
  if (task.status === 'FAILED') throw new Error(task.error || 'Worker báo lỗi');
  return task;
};

// Bài và kết quả của các ngày gần nhất, để Claude soạn bài tiếp theo bám theo
export const historyOf = async (days: DaySummary[]) => {
  const recent = [...days].sort((a, b) => b.dayNumber - a.dayNumber).slice(0, HISTORY_DAYS);
  const full = await Promise.all(recent.map((d) => getDay(d.id)));
  return full.map((d) => ({
    dayNumber: d.dayNumber,
    title: d.title,
    content: d.content,
    score: d.attempts[0]?.score ?? null,
    evaluation: d.evaluation
  }));
};

// Video nằm trên máy (worker): tải về rồi đưa lên BE để app trên điện thoại xem được
// The rendered file only lives on this machine; keep its worker task per day so a failed upload is retried
// without rendering again (the worker keeps tasks in memory until it restarts)
const PENDING_KEY = 'vdev_english_video_task';
const pendingMap = (): Record<string, string> => {
  try { return JSON.parse(localStorage.getItem(PENDING_KEY) || '{}'); } catch { return {}; }
};
export const pendingVideoTask = (dayId: string): string | null => pendingMap()[dayId] ?? null;
export const setPendingVideoTask = (dayId: string, taskId: string | null) => {
  const map = pendingMap();
  if (taskId) map[dayId] = taskId; else delete map[dayId];
  localStorage.setItem(PENDING_KEY, JSON.stringify(map));
};

export const uploadVideoFile = async (blob: Blob, dayNumber: number): Promise<string> => {
  const form = new FormData();
  form.append('file', new File([blob], `english-day-${dayNumber}.mp4`, { type: 'video/mp4' }));
  const uploaded = await authFetch('/api/storage/upload', { method: 'POST', body: form });
  const json = await uploaded.json().catch(() => null);
  if (uploaded.status === 413) {
    throw new Error(`Máy chủ từ chối file ${Math.round(blob.size / 1048576)} MB (413): nginx trước BE đang giới hạn dung lượng upload. Giới hạn hiện là 50 MB (client_max_body_size ở nginx): nén video nhỏ hơn hoặc nâng giới hạn rồi bấm "Đưa video lên lại".`);
  }
  if (!uploaded.ok) throw new Error(json?.message || `Không tải được video lên máy chủ (mã ${uploaded.status})`);
  const id = json?.data?.file?.id ?? json?.file?.id;
  if (!id) throw new Error('Máy chủ không trả mã file video');
  return id;
};

export const uploadWorkerVideo = async (taskId: string, dayNumber: number): Promise<string> => {
  const response = await fetch(workerVideoSrc(taskId)).catch(() => null);
  if (!response?.ok) throw new Error('Worker không còn video này (đã khởi động lại?). Chọn file mp4 trong ~/.vdev-video/out/english hoặc dựng lại video.');
  return uploadVideoFile(await response.blob(), dayNumber);
};

export const EXERCISE_KIND: Record<EnglishExercise['kind'], string> = {
  choice: 'Chọn đáp án',
  fill: 'Điền từ',
  order: 'Sắp xếp câu',
  translate: 'Dịch câu'
};

export const exerciseQuestion = (e: EnglishExercise) => (e.kind === 'choice' || e.kind === 'fill' ? e.prompt : e.vi);
export const exerciseAnswer = (e: EnglishExercise) => (e.kind === 'choice' ? e.options[e.answer] : e.answer);
