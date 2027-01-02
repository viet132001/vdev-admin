// Học tiếng Anh mỗi ngày (contract src/doc/english-api.md): bài lưu ở BE, Claude và video chạy ở worker vdev-video.
import { api } from '../../services/api';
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
  listening?: EnglishListening;
}

export interface EnglishListening {
  kind: 'story' | 'dialogue';
  title: string;
  lines: { speaker: 'male' | 'female'; en: string; vi: string }[];
}

// Kiểu video khi Claude soạn bài: phần từ + câu luôn có, phần nghe ở cuối tuỳ chọn
export type LessonFormat = 'words' | 'story' | 'dialogue';
export const LESSON_FORMATS: { value: LessonFormat; label: string }[] = [
  { value: 'dialogue', label: 'Từ + hội thoại 2 người' },
  { value: 'story', label: 'Từ + câu chuyện 1 người kể' },
  { value: 'words', label: 'Chỉ từ + câu' }
];

// Phong cách video (worker vdev-video scripts/englishStyles.ts, BE english-video.util.ts). Claude đề xuất khi soạn bài
export type LessonStyle = 'chalk' | 'watercolor' | 'comic' | 'news' | 'sketchnote';
export const LESSON_STYLES: { value: LessonStyle; label: string; hint: string }[] = [
  { value: 'chalk', label: 'Bảng phấn', hint: 'ngữ pháp, từ trừu tượng' },
  { value: 'watercolor', label: 'Màu nước', hint: 'câu chuyện nhẹ nhàng, du lịch, gia đình' },
  { value: 'comic', label: 'Truyện tranh', hint: 'hội thoại đời thường, tình huống' },
  { value: 'news', label: 'Bản tin', hint: 'công việc, tin tức, công nghệ, tiền bạc' },
  { value: 'sketchnote', label: 'Sketchnote', hint: 'cách làm, quy trình, lời khuyên' }
];
export const styleLabel = (style: string | null | undefined) => LESSON_STYLES.find((s) => s.value === style)?.label ?? 'Bảng phấn';

// Khổ video. Bảng phấn chỉ có khổ dọc: chọn ngang thì worker dựng Sketchnote thay
export type LessonAspect = '9:16' | '16:9';
export const LESSON_ASPECTS: { value: LessonAspect; label: string }[] = [
  { value: '9:16', label: 'Dọc 9:16 (xem trên điện thoại)' },
  { value: '16:9', label: 'Ngang 16:9 (tranh bên trái, lời bên phải)' }
];
export const styleFits = (style: LessonStyle, aspect: LessonAspect) => aspect === '9:16' || style !== 'chalk';

// Khi nào từng câu được nói trong video: app chạy lời theo video, lặp câu, luyện nói (BE english-video.util.ts)
export interface VideoCue {
  start: number;
  end: number;
  en: string;
  vi: string;
  part: 'word' | 'structure' | 'listening';
  speaker?: 'male' | 'female';
  word?: string;
}

export interface EnglishProgress {
  level: { current: string | null; estimated: string | null; readyForNext: boolean; recentScore: number | null };
  toeic: { min: number; max: number; estimate: number } | null;
  ielts: { min: number; max: number; estimate: number } | null;
  vocabulary: { known: number; learned: number };
  lessons: { done: number; given: number; attempts: number };
  streak: { current: number; longest: number; activeDays: number; lastActive: string | null };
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
  videoKey: string | null;
  videoStyle: LessonStyle | null;
  videoAspect: LessonAspect | null;
  videoCues: VideoCue[] | null;
  evaluation: EnglishEvaluation | null;
  attempts: EnglishAttempt[];
}

export interface LessonDraft { title: string; level: string; content: EnglishContent; videoStyle?: LessonStyle; styleReason?: string }

export interface WorkerTask {
  id: string;
  kind: 'evaluate' | 'lesson' | 'video' | 'style';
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
export const getProgress = (userId: string): Promise<EnglishProgress> => api.get(`/api/english/admin/progress?userId=${userId}`, { noCache: true });
export const getDay = (id: string): Promise<EnglishDay> => api.get(`/api/english/admin/days/${id}`, { noCache: true });
// styleReason stays on this page (setStyleReason): the BE keeps only the style
export const createDay = (userId: string, { styleReason: _reason, ...draft }: LessonDraft & { dayNumber: number }): Promise<EnglishDay> => api.post('/api/english/admin/days', { ...draft, userId });
export const updateDay = (id: string, patch: Partial<Pick<EnglishDay, 'title' | 'level' | 'content' | 'videoKey' | 'videoStyle' | 'videoAspect' | 'videoCues' | 'status' | 'evaluation'>>): Promise<EnglishDay> =>
  api.patch(`/api/english/admin/days/${id}`, patch);
export const deleteDay = (id: string) => api.delete(`/api/english/admin/days/${id}`);

// R2 gives an absolute URL; days from the old storage give a BE path
export const videoSrc = (day: { videoUrl: string | null }) => (!day.videoUrl ? null : /^https?:/.test(day.videoUrl) ? day.videoUrl : `${API_BASE}${day.videoUrl}`);
export const workerVideoSrc = (taskId: string) => `${WORKER_URL}/english/video/${taskId}`;

// Chạy một việc ở worker rồi chờ xong; onStep nhận từng bước để hiện trên nút. onStart gets the task id as soon as
// the worker accepts it, so a page left mid-way can pick the task up again (followTask)
export const runTask = async (path: string, body: unknown, onStep: (step: string) => void, onStart?: (taskId: string) => void): Promise<WorkerTask> => {
  const task: WorkerTask = await call(`/english/${path}`, 'POST', body);
  onStart?.(task.id);
  return followTask(task, onStep);
};

export const getTask = (id: string): Promise<WorkerTask> => call(`/english/tasks/${id}`);

export const followTask = async (start: WorkerTask, onStep: (step: string) => void): Promise<WorkerTask> => {
  let task = start;
  while (task.status === 'RUNNING') {
    onStep(task.step);
    await new Promise((resolve) => setTimeout(resolve, POLL_MS));
    task = await getTask(task.id);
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

// Vì sao Claude chọn phong cách của bài: chỉ để hiện cạnh ô chọn, không lưu lên BE
const REASON_KEY = 'vdev_english_style_reason';
const reasons = (): Record<string, string> => {
  try { return JSON.parse(localStorage.getItem(REASON_KEY) || '{}'); } catch { return {}; }
};
export const styleReason = (dayId: string): string => reasons()[dayId] ?? '';
export const setStyleReason = (dayId: string, reason: string) => {
  const map = reasons();
  if (reason) map[dayId] = reason; else delete map[dayId];
  localStorage.setItem(REASON_KEY, JSON.stringify(map));
};
export const setPendingVideoTask = (dayId: string, taskId: string | null) => {
  const map = pendingMap();
  if (taskId) map[dayId] = taskId; else delete map[dayId];
  localStorage.setItem(PENDING_KEY, JSON.stringify(map));
};

// The video goes straight from the browser to R2 with a signed PUT (nginx and the BE never carry it), then the
// day keeps its key. Returns the key to PATCH as videoKey.
export const uploadVideoFile = async (dayId: string, blob: Blob): Promise<string> => {
  const signed: { uploadUrl: string; key: string; contentType: string; maxBytes: number } =
    await api.post(`/api/english/admin/days/${dayId}/video-upload-url`, { size: blob.size });
  const put = await fetch(signed.uploadUrl, { method: 'PUT', headers: { 'Content-Type': signed.contentType }, body: blob }).catch(() => null);
  if (!put?.ok) throw new Error(`Không đưa được video lên R2${put ? ` (mã ${put.status})` : ' (lỗi mạng hoặc CORS của bucket)'}`);
  return signed.key;
};

export const uploadWorkerVideo = async (taskId: string, dayId: string): Promise<string> => {
  const response = await fetch(workerVideoSrc(taskId)).catch(() => null);
  if (!response?.ok) throw new Error('Worker không còn video này (đã khởi động lại?). Chọn file mp4 trong ~/.vdev-video/out/english hoặc dựng lại video.');
  return uploadVideoFile(dayId, await response.blob());
};

export const EXERCISE_KIND: Record<EnglishExercise['kind'], string> = {
  choice: 'Chọn đáp án',
  fill: 'Điền từ',
  order: 'Sắp xếp câu',
  translate: 'Dịch câu'
};

export const exerciseQuestion = (e: EnglishExercise) => (e.kind === 'choice' || e.kind === 'fill' ? e.prompt : e.vi);
export const exerciseAnswer = (e: EnglishExercise) => (e.kind === 'choice' ? e.options[e.answer] : e.answer);
