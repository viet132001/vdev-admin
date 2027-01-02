import React from 'react';
import { Check, Wand2 } from 'lucide-react';
import { LESSON_ASPECTS, LESSON_FORMATS, LESSON_STYLES, styleFits, type LessonAspect, type LessonFormat, type LessonStyle } from './englishApi';

// 'auto': Claude picks the style while it writes the lesson
export type StyleChoice = LessonStyle | 'auto';

// Quick asks added to the note with one click; the note goes to Claude as the learner's own request
const QUICK_NOTES = ['Ôn lại từ hay sai', 'Chủ đề mới', 'Nhẹ hơn, ít từ hơn', 'Khó hơn một chút', 'Nhiều câu giao tiếp'];

type StageKey = 'evaluate' | 'write' | 'video' | 'upload';

// Which step the running chain is on, read from the text the page already shows on the button
const stageOf = (step: string): StageKey | null => {
  if (!step) return null;
  if (/Đưa video/i.test(step)) return 'upload';
  if (/đánh giá/i.test(step)) return 'evaluate';
  if (/soạn bài|bài nháp/i.test(step)) return 'write';
  return 'video';
};

export const NextLesson: React.FC<{
  dayNumber: number;
  evaluate: boolean; // today's result is in and not yet evaluated: Claude does that first
  hasResult: boolean;
  format: LessonFormat;
  onFormat: (value: LessonFormat) => void;
  style: StyleChoice;
  onStyle: (value: StyleChoice) => void;
  aspect: LessonAspect;
  onAspect: (value: LessonAspect) => void;
  note: string;
  onNote: (value: string) => void;
  busy: boolean; // this card's chain is running
  disabled: boolean;
  step: string;
  onStart: () => void;
  children?: React.ReactNode; // extra fields (level of the first lesson)
}> = ({ dayNumber, evaluate, hasResult, format, onFormat, style, onStyle, aspect, onAspect, note, onNote, busy, disabled, step, onStart, children }) => {
  const stages: { key: StageKey; label: string }[] = [
    ...(evaluate ? [{ key: 'evaluate' as const, label: 'Claude đánh giá bài hôm nay' }] : []),
    { key: 'write', label: 'Claude soạn bài theo điểm và lỗi sai các bài trước' },
    { key: 'video', label: style === 'auto' ? 'Claude chọn phong cách, dựng video' : `Dựng video ${LESSON_STYLES.find((s) => s.value === style)?.label}` },
    { key: 'upload', label: 'Lưu thành bản nháp để bạn xem trước khi giao' }
  ];
  const current = busy ? stageOf(step) : null;
  const at = current ? stages.findIndex((s) => s.key === current) : -1;
  const addNote = (text: string) => onNote(note.includes(text) ? note : note ? `${note.replace(/[.\s]+$/, '')}. ${text}` : text);

  return (
    <div className="card">
      <div className="flex gap-2" style={{ alignItems: 'baseline', flexWrap: 'wrap', marginBottom: 4 }}>
        <h3 style={{ margin: 0, fontSize: '1rem', flex: 1 }}>Bài ngày {dayNumber}</h3>
        <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>{hasResult ? 'Dựa trên kết quả hôm nay' : dayNumber === 1 ? 'Bài đầu tiên' : 'Hôm nay chưa nộp: Claude dựa vào các bài trước'}</span>
      </div>
      <p style={{ margin: '0 0 14px', fontSize: '0.85rem', color: 'var(--text-muted)' }}>Không cần chọn gì thêm: bấm nút là Claude lo hết. Đổi các ô dưới khi muốn bài theo ý riêng.</p>

      {children}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12 }}>
        <div className="form-group" style={{ margin: 0 }}>
          <label className="form-label">Phần nghe cuối video</label>
          <select className="form-input" value={format} disabled={busy} onChange={(e) => onFormat(e.target.value as LessonFormat)}>
            {LESSON_FORMATS.map((f) => <option key={f.value} value={f.value}>{f.label}</option>)}
          </select>
        </div>
        <div className="form-group" style={{ margin: 0 }}>
          <label className="form-label">Khổ video</label>
          <select className="form-input" value={aspect} disabled={busy} onChange={(e) => {
            const value = e.target.value as LessonAspect;
            onAspect(value);
            // The chalk board is tall only: a wide video lets Claude pick among the others
            if (style !== 'auto' && !styleFits(style, value)) onStyle('auto');
          }}>
            {LESSON_ASPECTS.map((a) => <option key={a.value} value={a.value}>{a.label}</option>)}
          </select>
        </div>
        <div className="form-group" style={{ margin: 0 }}>
          <label className="form-label">Phong cách video</label>
          <select className="form-input" value={style} disabled={busy} onChange={(e) => onStyle(e.target.value as StyleChoice)}>
            <option value="auto">Claude tự chọn theo chủ đề</option>
            {LESSON_STYLES.map((s) => <option key={s.value} value={s.value} disabled={!styleFits(s.value, aspect)}>{s.label} · {styleFits(s.value, aspect) ? s.hint : 'chỉ có khổ dọc'}</option>)}
          </select>
        </div>
      </div>

      <div className="form-group" style={{ margin: '12px 0 0' }}>
        <label className="form-label">Yêu cầu thêm (không bắt buộc)</label>
        <textarea rows={2} maxLength={2000} className="form-input" disabled={busy} placeholder="VD: chủ đề đi siêu thị, ôn thì quá khứ" value={note} onChange={(e) => onNote(e.target.value)} />
        <div className="flex gap-2" style={{ flexWrap: 'wrap', marginTop: 8 }}>
          {QUICK_NOTES.map((q) => (
            <button key={q} type="button" className="btn btn-secondary btn-sm" disabled={busy} onClick={() => addNote(q)} style={{ opacity: note.includes(q) ? 0.5 : 1 }}>+ {q}</button>
          ))}
        </div>
      </div>

      <ol style={{ listStyle: 'none', padding: 0, margin: '16px 0', display: 'flex', flexDirection: 'column', gap: 6 }}>
        {stages.map((s, i) => {
          const done = busy && i < at, now = busy && i === at;
          return (
            <li key={s.key} className="flex gap-2" style={{ alignItems: 'center', fontSize: '0.85rem', color: now || done ? 'var(--text-main)' : 'var(--text-muted)' }}>
              <span style={{ width: 20, height: 20, flexShrink: 0, borderRadius: '50%', border: '1px solid var(--border-color)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.7rem', background: done ? 'var(--success)' : now ? 'var(--primary)' : 'transparent', color: done || now ? 'var(--primary-fg)' : 'inherit' }}>
                {done ? <Check size={12} /> : now ? <span className="spinner" style={{ width: 10, height: 10 }} /> : i + 1}
              </span>
              <span style={{ fontWeight: now ? 600 : 400 }}>{s.label}{now && step ? <span style={{ color: 'var(--text-muted)', fontWeight: 400 }}> · {step}</span> : null}</span>
            </li>
          );
        })}
      </ol>

      <button className="btn btn-primary" disabled={disabled} onClick={onStart}>
        <Wand2 size={16} /> {busy ? 'Đang làm...' : evaluate ? 'Đánh giá & tạo bài ngày mai' : dayNumber === 1 ? 'Claude soạn bài ngày 1' : 'Tạo bài ngày mai'}
      </button>
    </div>
  );
};
