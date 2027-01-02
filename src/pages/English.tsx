// Học tiếng Anh mỗi ngày: một bài một ngày, học trên app vdev-english. Ở đây xem kết quả nộp, nhờ Claude đánh giá
// rồi soạn bài hôm sau theo đánh giá, dựng video Bảng phấn và giao bài. Claude và video chạy ở worker vdev-video.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Clapperboard, ExternalLink, Pencil, Upload, RotateCcw, Send, Sparkles, Trash2 } from 'lucide-react';
import { getErrorMessage } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { ConfirmDialog, type ConfirmState } from './tasks/shared';
import { useBusy } from './tasks/agent';
import { WORKER_COMMAND, workerHealth } from './dictation/lessonWorker';
import { AttemptView, ContentEditor, EvaluationForm, LessonView } from './english/DayParts';
import { NextLesson, type StyleChoice } from './english/NextLesson';
import { LearnerBar } from './english/LearnerBar';
import { ProgressCard } from './english/ProgressCard';
import {
  DAY_STATUS, LESSON_ASPECTS, LESSON_FORMATS, LEVELS, styleFits, type LessonAspect, createDay, deleteDay, getDay, historyOf, listDays, listLearners, pendingVideoTask, runTask, getTask, followTask, LESSON_STYLES, setStyleReason, styleLabel, styleReason, type LessonStyle, type VideoCue, setPendingVideoTask, updateDay, uploadVideoFile, uploadWorkerVideo, videoSrc,
  type DaySummary, type EnglishDay, type EnglishEvaluation, type Learner, type LessonDraft, type LessonFormat
} from './english/englishApi';

type WorkerState = 'loading' | 'online' | 'offline';

const FORMAT_KEY = 'vdev_english_format';
const STYLE_KEY = 'vdev_english_style';
const ASPECT_KEY = 'vdev_english_aspect';
const savedAspect = (): LessonAspect => (localStorage.getItem(ASPECT_KEY) === '16:9' ? '16:9' : '9:16');

// Shape of a picked mp4, read by the browser, so the app lays a wide file out as wide
const fileAspect = (file: File) => new Promise<LessonAspect>((resolve) => {
  const video = document.createElement('video'), url = URL.createObjectURL(file);
  const done = (aspect: LessonAspect) => { URL.revokeObjectURL(url); resolve(aspect); };
  video.preload = 'metadata';
  video.onloadedmetadata = () => done(video.videoWidth > video.videoHeight ? '16:9' : '9:16');
  video.onerror = () => done('9:16');
  video.src = url;
});
const savedStyle = (): StyleChoice => {
  const saved = localStorage.getItem(STYLE_KEY);
  return LESSON_STYLES.some((s) => s.value === saved) ? (saved as LessonStyle) : 'auto';
};

// What a finished video task gives to save with the file (workers from before the styles give none)
const rendered = (result: unknown) => {
  const r = result as { cues?: VideoCue[]; videoStyle?: LessonStyle; aspect?: LessonAspect } | null | undefined;
  return r?.cues?.length ? { videoCues: r.cues, videoStyle: r.videoStyle ?? 'chalk', videoAspect: r.aspect ?? '9:16' } : undefined;
};
const savedFormat = (): LessonFormat => {
  const saved = localStorage.getItem(FORMAT_KEY);
  return LESSON_FORMATS.some((f) => f.value === saved) ? (saved as LessonFormat) : 'dialogue';
};

const nextNumber = (days: DaySummary[]) => Math.max(0, ...days.map((d) => d.dayNumber)) + 1;

export const English: React.FC = () => {
  const { user } = useAuth();
  const selfId = user?.id ?? '';
  const [params, setParams] = useSearchParams();
  const selectedId = params.get('day');
  // Each account has its own days; the page shows one learner at a time (default: you)
  const learnerId = params.get('user') || selfId;
  const [learners, setLearners] = useState<Learner[]>([]);
  const [days, setDays] = useState<DaySummary[] | null>(null);
  const [day, setDay] = useState<EnglishDay | null>(null);
  const [worker, setWorker] = useState<WorkerState>('loading');
  const [step, setStep] = useState('');
  const [note, setNote] = useState('');
  const [level, setLevel] = useState('A1');
  // Kiểu video của bài sắp soạn; nhớ lựa chọn lần trước
  const [format, setFormat] = useState<LessonFormat>(savedFormat);
  const pickFormat = (value: LessonFormat) => { setFormat(value); localStorage.setItem(FORMAT_KEY, value); };
  // Phong cách của bài sắp soạn: Claude tự chọn, hoặc bạn chọn trước; nhớ lựa chọn lần trước
  const [styleChoice, setStyleChoice] = useState<StyleChoice>(savedStyle);
  const pickStyleChoice = (value: StyleChoice) => { setStyleChoice(value); localStorage.setItem(STYLE_KEY, value); };
  // Khổ video của bài sắp soạn (nhớ lần trước), và khổ để dựng lại video của bài đang mở
  const [aspect, setAspect] = useState<LessonAspect>(savedAspect);
  const pickAspect = (value: LessonAspect) => { setAspect(value); localStorage.setItem(ASPECT_KEY, value); };
  const [dayAspect, setDayAspect] = useState<LessonAspect>('9:16');
  const [editing, setEditing] = useState(false);
  // Claude's evaluation not yet saved: shown in the form so it can be changed first
  const [draftEvaluation, setDraftEvaluation] = useState<EnglishEvaluation | null>(null);
  const [confirm, setConfirm] = useState<ConfirmState | null>(null);
  const { busy, run } = useBusy();

  const select = useCallback((id: string | null) => {
    setParams({ ...(learnerId !== selfId ? { user: learnerId } : {}), ...(id ? { day: id } : {}) }, { replace: true });
  }, [setParams, learnerId, selfId]);

  const pickLearner = (id: string) => {
    setDays(null);
    setParams(id !== selfId ? { user: id } : {}, { replace: true });
  };

  const loadLearners = useCallback(async () => {
    try {
      const list = await listLearners();
      // Someone just added (no day yet) stays in the list until the page reloads
      setLearners((old) => [...list, ...old.filter((o) => !list.some((l) => l.id === o.id))]);
    } catch (err) {
      alert(getErrorMessage(err, 'Không tải được danh sách người học'));
    }
  }, []);

  const loadDays = useCallback(async () => {
    if (!learnerId) return null;
    try {
      const list = await listDays(learnerId);
      setDays(list);
      return list;
    } catch (err) {
      alert(getErrorMessage(err, 'Không tải được danh sách bài'));
      return null;
    }
  }, [learnerId]);

  const loadDay = useCallback(async (id: string) => {
    try {
      setDay(await getDay(id));
    } catch (err) {
      alert(getErrorMessage(err, 'Không tải được bài học'));
    }
  }, []);

  const checkWorker = useCallback(async () => {
    setWorker('loading');
    try { await workerHealth(); setWorker('online'); } catch { setWorker('offline'); }
  }, []);

  useEffect(() => { checkWorker(); loadLearners(); }, [checkWorker, loadLearners]);
  useEffect(() => { setDays(null); loadDays(); }, [loadDays]);

  // Open the newest day when none is picked
  useEffect(() => {
    if (!days?.length || selectedId) return;
    select(days[0].id);
  }, [days, selectedId, select]);

  useEffect(() => {
    setEditing(false);
    setDraftEvaluation(null);
    if (selectedId) loadDay(selectedId); else setDay(null);
  }, [selectedId, loadDay]);

  useEffect(() => { if (day) { setLevel(day.level); setDayAspect(day.videoAspect ?? '9:16'); } }, [day]);

  // A render started before the page was left keeps going in the worker: follow it again and upload when done
  const [videoNote, setVideoNote] = useState('');
  const resumed = useRef(new Set<string>());
  useEffect(() => {
    setVideoNote('');
    if (!day || day.videoUrl || worker !== 'online' || busy) return;
    const taskId = pendingVideoTask(day.id);
    if (!taskId || resumed.current.has(taskId)) return;
    resumed.current.add(taskId);
    const target = day;
    getTask(taskId).then((task) => {
      if (task.status === 'RUNNING') {
        guarded('video', async () => {
          const done = await followTask(task, (s) => setStep(s));
          await sendVideo(target, () => uploadWorkerVideo(taskId, target.id), rendered(done.result));
          await refresh(target.id);
        }, 'Chưa dựng được video');
      } else if (task.status === 'FAILED') {
        setPendingVideoTask(target.id, null);
        setVideoNote(`Lần dựng trước bị lỗi: ${task.error || 'không rõ'}`);
      } else if (!task.hasVideo) {
        setPendingVideoTask(target.id, null);
      }
    }).catch(() => {
      // Worker restarted since: the task is gone, so the render has to be started again
      setPendingVideoTask(target.id, null);
      setVideoNote('Worker đã khởi động lại nên lần dựng trước không còn. Bấm Dựng video để dựng lại.');
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [day?.id, day?.videoUrl, worker]);

  const refresh = async (id: string) => {
    await Promise.all([loadDays(), loadDay(id)]);
  };

  // Each step reports on the button; a failure stops the chain and says where
  const guarded = (key: string, work: () => Promise<void>, fallback: string) =>
    run(key, async () => {
      try {
        await work();
      } catch (err) {
        alert(getErrorMessage(err, fallback));
      } finally {
        setStep('');
      }
    });

  const evaluateWith = async (target: EnglishDay) => {
    setStep('Claude đánh giá');
    const task = await runTask('evaluate', {
      day: { dayNumber: target.dayNumber, title: target.title, level: target.level, content: target.content },
      attempt: target.attempts[0],
      note: target.evaluation?.note ?? ''
    }, (s) => setStep(`Claude đánh giá: ${s}`));
    return task.result as EnglishEvaluation;
  };

  const saveEvaluation = async (target: EnglishDay, evaluation: EnglishEvaluation) => {
    setStep('Lưu đánh giá');
    await updateDay(target.id, { evaluation });
    setDraftEvaluation(null);
  };

  const writeNext = async (list: DaySummary[], startLevel: string, extra: string) => {
    const dayNumber = nextNumber(list);
    setStep('Claude soạn bài');
    const history = await historyOf(list);
    const task = await runTask('lesson', { dayNumber, level: startLevel, history, note: extra, format, aspect }, (s) => setStep(`Claude soạn bài ngày ${dayNumber}: ${s}`));
    const claude = task.result as LessonDraft;
    // A style picked here wins over Claude's; its reason then no longer applies
    const draft = styleChoice === 'auto' ? claude : { ...claude, videoStyle: styleChoice, styleReason: '' };
    setStep('Lưu bài nháp');
    const created = await createDay(learnerId, { ...draft, dayNumber });
    setStyleReason(created.id, draft.styleReason ?? '');
    loadLearners();
    return created;
  };

  const buildVideo = async (target: { id: string; dayNumber: number; title: string; level: string; content: EnglishDay['content']; videoStyle?: LessonStyle | null }, shape: LessonAspect) => {
    setStep(`Dựng video ${styleLabel(target.videoStyle)}${shape === '16:9' ? ' khổ ngang' : ''}`);
    // The task id is kept from the start: leaving the page mid-render lets it pick the render up again
    const task = await runTask('video', { dayNumber: target.dayNumber, title: target.title, level: target.level, content: target.content, videoStyle: target.videoStyle ?? 'chalk', aspect: shape }, (s) => setStep(s), (id) => setPendingVideoTask(target.id, id));
    await sendVideo(target, () => uploadWorkerVideo(task.id, target.id), rendered(task.result));
  };

  // The cues belong to the file they were timed on: they go up with it, or not at all (a picked file has none)
  const sendVideo = async (target: { id: string }, upload: () => Promise<string>, made?: { videoCues?: VideoCue[]; videoStyle?: LessonStyle; videoAspect: LessonAspect }) => {
    setStep('Đưa video lên máy chủ');
    const videoKey = await upload();
    await updateDay(target.id, { videoKey, ...(made ?? {}) });
    setPendingVideoTask(target.id, null);
  };

  const pickStyle = (target: EnglishDay, videoStyle: LessonStyle) => guarded('style', async () => {
    setStyleReason(target.id, '');
    await updateDay(target.id, { videoStyle });
    await refresh(target.id);
  }, 'Chưa đổi được phong cách');

  const suggest = (target: EnglishDay) => guarded('suggest', async () => {
    const task = await runTask('style', { title: target.title, level: target.level, content: target.content, aspect: dayAspect }, (s) => setStep(`Claude chọn phong cách: ${s}`));
    const { videoStyle, styleReason: reason } = task.result as { videoStyle: LessonStyle; styleReason: string };
    setStyleReason(target.id, reason);
    await updateDay(target.id, { videoStyle });
    await refresh(target.id);
  }, 'Claude chưa chọn được phong cách');

  // The whole evening in one press: evaluate today, write tomorrow from it, make its video. Tomorrow stays a draft
  // to read through before it is given.
  const evaluateAndNext = (target: EnglishDay) => guarded('chain', async () => {
    const evaluation = draftEvaluation ?? target.evaluation ?? await evaluateWith(target);
    if (!target.evaluation || draftEvaluation) await saveEvaluation(target, evaluation);
    const list = (await loadDays()) ?? days ?? [];
    const created = await writeNext(list, target.level, note);
    setNote('');
    await buildVideo(created, aspect);
    await loadDays();
    select(created.id);
  }, 'Chưa làm xong, xem bước đang dở trên trang rồi bấm lại');

  const firstLesson = () => guarded('first', async () => {
    const created = await writeNext([], level, note);
    setNote('');
    await buildVideo(created, aspect);
    await loadDays();
    select(created.id);
  }, 'Chưa tạo được bài đầu tiên');

  const publish = (target: EnglishDay) => guarded('publish', async () => {
    await updateDay(target.id, { status: 'READY' });
    await refresh(target.id);
  }, 'Chưa giao được bài');

  const remove = (target: EnglishDay) => setConfirm({
    title: `Xoá bài ngày ${target.dayNumber}?`,
    message: 'Bài, kết quả nộp và đánh giá của ngày này bị xoá hẳn.',
    confirmLabel: 'Xoá',
    action: async () => {
      try {
        await deleteDay(target.id);
        select(null);
        await loadDays();
      } catch (err) {
        alert(getErrorMessage(err, 'Không xoá được bài'));
      }
    }
  });

  const offline = worker !== 'online';
  const styleNote = day ? styleReason(day.id) : '';
  // Bài hoặc lượt nộp đổi thì thẻ trình độ tải lại
  const progressVersion = (days ?? []).map((d) => `${d.id}:${d.status}:${d.lastScore}`).join();

  const workerCard = worker === 'offline' && (
    <div className="card" style={{ marginBottom: 16 }}>
      <p style={{ marginTop: 0 }}>Chưa kết nối được công cụ tạo bài trên máy này (Claude đánh giá, soạn bài và dựng video chạy ở đó). Nếu chưa cài, mở Terminal và chạy:</p>
      <pre className="lg-command">{WORKER_COMMAND}</pre>
      <button className="btn btn-secondary btn-sm" onClick={checkWorker}><RotateCcw size={14} /> Kết nối lại</button>
    </div>
  );

  if (days === null) return <div className="loading-container"><span className="spinner"></span><span>Đang tải...</span></div>;

  if (!days.length) {
    return (
      <div style={{ maxWidth: 640 }}>
        <h1 style={{ fontSize: '1.4rem', margin: '0 0 4px' }}>English</h1>
        <p style={{ fontSize: '0.875rem', color: 'var(--text-muted)', margin: '0 0 16px' }}>Mỗi ngày một bài trên app vdev-english: video, từ vựng, cấu trúc câu, luyện nói, bài tập.</p>
        {learners.length > 0 && (
          <LearnerBar
            learners={learners}
            value={learnerId}
            selfId={selfId}
            onChange={pickLearner}
            onAdd={(u) => { setLearners((old) => [...old, { ...u, hasPassword: true, days: 0, lastDayNumber: null }]); pickLearner(u.id); }}
          />
        )}
        {workerCard}
        <NextLesson
          dayNumber={1}
          evaluate={false}
          hasResult={false}
          format={format}
          onFormat={pickFormat}
          style={styleChoice}
          onStyle={pickStyleChoice}
          aspect={aspect}
          onAspect={pickAspect}
          note={note}
          onNote={setNote}
          busy={busy === 'first'}
          disabled={offline || !!busy}
          step={step}
          onStart={firstLesson}
        >
          <div className="form-group" style={{ maxWidth: 220 }}>
            <label className="form-label">Trình độ hiện tại</label>
            <select className="form-input" value={level} onChange={(e) => setLevel(e.target.value)}>
              {LEVELS.map((l) => <option key={l} value={l}>{l}</option>)}
            </select>
          </div>
        </NextLesson>
      </div>
    );
  }

  const latest = day?.attempts[0];
  const isNewest = !!day && day.dayNumber === days[0]?.dayNumber;
  const src = day ? videoSrc(day) : null;
  const pendingTask = day && !day.videoUrl ? pendingVideoTask(day.id) : null;

  return (
    <div>
      <div className="flex gap-2" style={{ alignItems: 'center', flexWrap: 'wrap', marginBottom: 4 }}>
        <h1 style={{ fontSize: '1.4rem', margin: 0, flex: 1 }}>English</h1>
        {/* Web build of vdev-english, served beside the admin (public/learn) so it shares the login */}
        <a className="btn btn-secondary btn-sm" href={`${import.meta.env.BASE_URL}learn/`} target="_blank" rel="noreferrer">
          <ExternalLink size={14} /> Mở bản web học
        </a>
      </div>
      <p style={{ fontSize: '0.875rem', color: 'var(--text-muted)', margin: '0 0 16px' }}>Học trên app vdev-english hoặc bản web (mở trên điện thoại, dùng chung đăng nhập với trang này), nộp kết quả, rồi đánh giá và tạo bài ngày mai ở đây.</p>
      {learners.length > 0 && (
        <LearnerBar
          learners={learners}
          value={learnerId}
          selfId={selfId}
          onChange={pickLearner}
          onAdd={(u) => { setLearners((old) => [...old, { ...u, hasPassword: true, days: 0, lastDayNumber: null }]); pickLearner(u.id); }}
        />
      )}
      <ProgressCard userId={learnerId} version={progressVersion} />
      {workerCard}
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(200px, 260px) minmax(0, 1fr)', gap: 16, alignItems: 'start' }}>
        <div className="card flex flex-col" style={{ padding: 8, gap: 2 }}>
          {days.map((d) => (
            <button
              key={d.id}
              className="btn btn-secondary btn-sm"
              style={{ justifyContent: 'space-between', border: 'none', background: d.id === selectedId ? 'var(--bg-hover, var(--border))' : 'transparent', textAlign: 'left' }}
              onClick={() => select(d.id)}
            >
              <span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{d.title}</span>
              <span className="flex gap-1" style={{ flexShrink: 0 }}>
                {d.lastScore != null && <span className="badge">{d.lastScore}</span>}
                <span className={`badge ${DAY_STATUS[d.status].tone}`}>{DAY_STATUS[d.status].label}</span>
              </span>
            </button>
          ))}
        </div>

        {!day && <div className="loading-container"><span className="spinner"></span></div>}
        {day && (
          <div className="flex flex-col gap-4" style={{ minWidth: 0 }}>
            <div className="card">
              <div className="flex gap-2" style={{ alignItems: 'center', flexWrap: 'wrap' }}>
                <h2 style={{ fontSize: '1.15rem', margin: 0, flex: 1 }}>{day.title}</h2>
                <span className="badge">{day.level}</span>
                <span className={`badge ${DAY_STATUS[day.status].tone}`}>{DAY_STATUS[day.status].label}</span>
                {day.status === 'DRAFT' && (
                  <button className="btn btn-primary btn-sm" disabled={!!busy} onClick={() => publish(day)}><Send size={14} /> Giao bài</button>
                )}
                <button className="icon-btn danger" title="Xoá bài" onClick={() => remove(day)}><Trash2 size={16} /></button>
              </div>
              {day.status === 'DRAFT' && <p style={{ margin: '8px 0 0', fontSize: '0.85rem', color: 'var(--text-muted)' }}>Bản nháp: app chưa thấy bài này. Đọc lại, sửa nếu cần rồi bấm Giao bài.</p>}
            </div>

            {isNewest && day.status !== 'DRAFT' && (
              <NextLesson
                dayNumber={day.dayNumber + 1}
                evaluate={!!latest && (!day.evaluation || !!draftEvaluation)}
                hasResult={!!latest}
                format={format}
                onFormat={pickFormat}
                style={styleChoice}
                onStyle={pickStyleChoice}
                aspect={aspect}
                onAspect={pickAspect}
                note={note}
                onNote={setNote}
                busy={busy === 'chain'}
                disabled={offline || !!busy}
                step={step}
                onStart={() => (latest ? evaluateAndNext(day) : guarded('chain', async () => {
                  const created = await writeNext(days, day.level, note);
                  setNote('');
                  await buildVideo(created, aspect);
                  await loadDays();
                  select(created.id);
                }, 'Chưa tạo được bài'))}
              />
            )}

            <div className="card">
              <div className="flex gap-2" style={{ alignItems: 'center', marginBottom: 8 }}>
                <h3 style={{ margin: 0, fontSize: '1rem', flex: 1 }}>Video</h3>
                <button className="btn btn-secondary btn-sm" disabled={offline || !!busy} onClick={() => guarded('video', async () => { await buildVideo(day, dayAspect); await refresh(day.id); }, 'Chưa dựng được video')}>
                  <Clapperboard size={14} /> {busy === 'video' ? step || 'Đang dựng...' : src ? 'Dựng lại video' : 'Dựng video'}
                </button>
                {pendingTask && (
                  <button className="btn btn-primary btn-sm" disabled={offline || !!busy} title="Video đã dựng xong trên máy, chỉ đưa lên lại" onClick={() => guarded('resend', async () => { const task = await getTask(pendingTask).catch(() => null); await sendVideo(day, () => uploadWorkerVideo(pendingTask, day.id), rendered(task?.result)); await refresh(day.id); }, 'Chưa đưa được video lên')}>
                    <Upload size={14} /> {busy === 'resend' ? step || 'Đang gửi...' : 'Đưa video lên lại'}
                  </button>
                )}
                <label className="btn btn-secondary btn-sm" title="Chọn file mp4 có sẵn, vd trong ~/.vdev-video/out/english" style={{ cursor: busy ? 'not-allowed' : 'pointer', opacity: busy ? 0.6 : 1 }}>
                  <Upload size={14} /> {busy === 'file' ? step || 'Đang gửi...' : 'Chọn file'}
                  <input type="file" accept="video/mp4" hidden disabled={!!busy} onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = '';
                    if (file) guarded('file', async () => { const videoAspect = await fileAspect(file); await sendVideo(day, () => uploadVideoFile(day.id, file), { videoAspect }); await refresh(day.id); }, 'Chưa đưa được video lên');
                  }} />
                </label>
              </div>
              <div className="flex gap-2" style={{ alignItems: 'center', flexWrap: 'wrap', marginBottom: 8 }}>
                <span style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>Phong cách</span>
                <select className="form-input" style={{ width: 'auto' }} value={day.videoStyle ?? 'chalk'} disabled={!!busy} onChange={(e) => pickStyle(day, e.target.value as LessonStyle)}>
                  {LESSON_STYLES.map((s) => <option key={s.value} value={s.value} disabled={!styleFits(s.value, dayAspect)}>{s.label} · {styleFits(s.value, dayAspect) ? s.hint : 'chỉ có khổ dọc'}</option>)}
                </select>
                <select className="form-input" style={{ width: 'auto' }} value={dayAspect} disabled={!!busy} title="Khổ của lần dựng tới" onChange={(e) => setDayAspect(e.target.value as LessonAspect)}>
                  {LESSON_ASPECTS.map((a) => <option key={a.value} value={a.value}>{a.value === '9:16' ? 'Dọc 9:16' : 'Ngang 16:9'}</option>)}
                </select>
                <button className="btn btn-secondary btn-sm" disabled={offline || !!busy} onClick={() => suggest(day)} title="Claude đọc bài rồi chọn phong cách hợp nhất">
                  <Sparkles size={14} /> {busy === 'suggest' ? step || 'Đang chọn...' : 'Claude đề xuất'}
                </button>
                {day.videoCues?.length ? <span className="badge badge-success" title="App chạy lời theo video, lặp câu, luyện nói">{day.videoCues.length} câu có mốc thời gian</span> : src ? <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Video chưa có mốc thời gian từng câu: dựng lại để app chạy lời theo video</span> : null}
              </div>
              {!styleFits(day.videoStyle ?? 'chalk', dayAspect) && <p style={{ margin: '0 0 8px', fontSize: '0.85rem', color: 'var(--warning)' }}>Bảng phấn chỉ có khổ dọc: dựng khổ ngang sẽ ra Sketchnote. Chọn phong cách khác nếu muốn.</p>}
              {styleNote && <p style={{ margin: '0 0 8px', fontSize: '0.85rem', color: 'var(--text-muted)' }}>Claude: {styleNote}</p>}
              {videoNote && !busy && <p style={{ margin: '0 0 8px', fontSize: '0.85rem', color: 'var(--text-muted)' }}>{videoNote}</p>}
              {src ? <video src={src} controls playsInline style={{ width: '100%', maxWidth: day.videoAspect === '16:9' ? 560 : 320, borderRadius: 'var(--radius-sm)' }} /> : <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--text-muted)' }}>Chưa có video. App vẫn học được các phần khác.</p>}
            </div>

            <div className="card">
              <h3 style={{ margin: '0 0 8px', fontSize: '1rem' }}>Kết quả nộp</h3>
              {latest ? <AttemptView attempt={latest} content={day.content} total={day.attempts.length} /> : <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--text-muted)' }}>Chưa nộp.</p>}
            </div>

            {latest && (
              <div className="card">
                <div className="flex gap-2" style={{ alignItems: 'center', marginBottom: 8 }}>
                  <h3 style={{ margin: 0, fontSize: '1rem', flex: 1 }}>Đánh giá</h3>
                  <button className="btn btn-secondary btn-sm" disabled={offline || !!busy} onClick={() => guarded('evaluate', async () => setDraftEvaluation(await evaluateWith(day)), 'Claude chưa đánh giá được')}>
                    <Sparkles size={14} /> {busy === 'evaluate' ? step || 'Đang đánh giá...' : day.evaluation ? 'Claude đánh giá lại' : 'Claude đánh giá'}
                  </button>
                </div>
                {draftEvaluation && <p style={{ margin: '0 0 8px', fontSize: '0.85rem', color: 'var(--warning)' }}>Đánh giá mới của Claude, chưa lưu. Sửa nếu cần rồi bấm Lưu đánh giá.</p>}
                {(draftEvaluation || day.evaluation) ? (
                  <EvaluationForm
                    key={draftEvaluation ? `draft-${JSON.stringify(draftEvaluation).length}-${draftEvaluation.score}` : day.reviewedAt ?? 'saved'}
                    value={draftEvaluation ?? day.evaluation}
                    saving={busy === 'save-evaluation'}
                    onSave={(value) => guarded('save-evaluation', async () => { await saveEvaluation(day, value); await refresh(day.id); }, 'Chưa lưu được đánh giá')}
                  />
                ) : <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--text-muted)' }}>Chưa đánh giá.</p>}
              </div>
            )}

            <div className="card">
              <div className="flex gap-2" style={{ alignItems: 'center', marginBottom: 8 }}>
                <h3 style={{ margin: 0, fontSize: '1rem', flex: 1 }}>Nội dung bài</h3>
                {!editing && <button className="btn btn-secondary btn-sm" onClick={() => setEditing(true)}><Pencil size={14} /> Sửa</button>}
              </div>
              {editing ? (
                <ContentEditor
                  content={day.content}
                  saving={busy === 'content'}
                  onCancel={() => setEditing(false)}
                  onSave={(content) => guarded('content', async () => { await updateDay(day.id, { content }); setEditing(false); await refresh(day.id); }, 'Chưa lưu được nội dung')}
                />
              ) : <LessonView content={day.content} />}
            </div>
          </div>
        )}
      </div>
      <ConfirmDialog state={confirm} onClose={() => setConfirm(null)} />
    </div>
  );
};
