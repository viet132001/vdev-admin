// The parts of one English day (the form starts from `value`: the page remounts it with a new key when Claude answers)
// on the admin page: the lesson, what was handed in, and the evaluation form.
import React, { useState } from 'react';
import { Check, X } from 'lucide-react';
import { formatDate } from '../tasks/shared';
import {
  EXERCISE_KIND, exerciseAnswer, exerciseQuestion,
  type EnglishAttempt, type EnglishContent, type EnglishEvaluation
} from './englishApi';

const muted: React.CSSProperties = { color: 'var(--text-muted)', fontSize: '0.8rem' };
const sectionTitle: React.CSSProperties = { fontSize: '0.95rem', margin: '0 0 8px' };

export const LessonView: React.FC<{ content: EnglishContent }> = ({ content }) => (
  <div className="flex flex-col gap-4">
    <p style={{ margin: 0 }}><b>Mục tiêu:</b> {content.focus}</p>
    <div>
      <h4 style={sectionTitle}>Từ vựng ({content.vocabulary.length})</h4>
      {content.vocabulary.map((w) => (
        <div key={w.word} style={{ padding: '6px 0', borderTop: '1px solid var(--border)' }}>
          <b>{w.word}</b> <span style={muted}>{w.ipa}</span> · {w.meaning}
          <div style={muted}>{w.example} — {w.exampleVi}</div>
        </div>
      ))}
    </div>
    <div>
      <h4 style={sectionTitle}>Cấu trúc câu ({content.structures.length})</h4>
      {content.structures.map((s) => (
        <div key={s.pattern} style={{ padding: '6px 0', borderTop: '1px solid var(--border)' }}>
          <b>{s.pattern}</b> · {s.meaning}
          <div style={{ fontSize: '0.85rem' }}>{s.explanation}</div>
          {s.examples.map((e) => <div key={e.en} style={muted}>{e.en} — {e.vi}</div>)}
        </div>
      ))}
    </div>
    {content.listening && (
      <div>
        <h4 style={sectionTitle}>{content.listening.kind === 'story' ? 'Câu chuyện' : 'Hội thoại'}: {content.listening.title} ({content.listening.lines.length} câu)</h4>
        {content.listening.lines.map((line, i) => (
          <div key={i} style={{ padding: '4px 0', borderTop: '1px solid var(--border)', fontSize: '0.88rem' }}>
            {content.listening?.kind === 'dialogue' && <b>{line.speaker === 'male' ? 'Nam' : 'Nữ'}: </b>}
            {line.en} <span style={muted}>— {line.vi}</span>
          </div>
        ))}
      </div>
    )}
    <div>
      <h4 style={sectionTitle}>Luyện nói ({content.speaking.length})</h4>
      {content.speaking.map((s) => (
        <div key={s.text} style={{ padding: '4px 0', borderTop: '1px solid var(--border)', fontSize: '0.88rem' }}>
          {s.text} <span style={muted}>— {s.vi}{s.tip ? ` · Mẹo: ${s.tip}` : ''}</span>
        </div>
      ))}
    </div>
    <div>
      <h4 style={sectionTitle}>Bài tập ({content.exercises.length})</h4>
      {content.exercises.map((e, i) => (
        <div key={i} style={{ padding: '4px 0', borderTop: '1px solid var(--border)', fontSize: '0.88rem' }}>
          <span className="badge">{EXERCISE_KIND[e.kind]}</span> {exerciseQuestion(e)}
          {e.kind === 'choice' && <div style={muted}>{e.options.join(' / ')}</div>}
          <div style={muted}>Đáp án: {exerciseAnswer(e)}{e.explain ? ` · ${e.explain}` : ''}</div>
        </div>
      ))}
    </div>
  </div>
);

// Raw JSON of the lesson for small fixes; the BE checks it on save and says what is wrong
export const ContentEditor: React.FC<{ content: EnglishContent; saving: boolean; onSave: (content: EnglishContent) => void; onCancel: () => void }> = ({ content, saving, onSave, onCancel }) => {
  const [text, setText] = useState(() => JSON.stringify(content, null, 2));
  const [error, setError] = useState('');
  const save = () => {
    try {
      onSave(JSON.parse(text));
    } catch {
      setError('JSON không hợp lệ');
    }
  };
  return (
    <div className="flex flex-col gap-2">
      <textarea className="form-input" rows={22} spellCheck={false} style={{ fontFamily: 'monospace', fontSize: '0.8rem' }} value={text} onChange={(e) => { setText(e.target.value); setError(''); }} />
      {error && <span style={{ color: 'var(--danger)', fontSize: '0.85rem' }}>{error}</span>}
      <div className="flex gap-2">
        <button className="btn btn-primary btn-sm" disabled={saving} onClick={save}>Lưu nội dung</button>
        <button className="btn btn-secondary btn-sm" onClick={onCancel}>Huỷ</button>
      </div>
    </div>
  );
};

const Mark: React.FC<{ ok: boolean }> = ({ ok }) =>
  ok ? <Check size={14} style={{ color: 'var(--success)', flexShrink: 0 }} /> : <X size={14} style={{ color: 'var(--danger)', flexShrink: 0 }} />;

export const AttemptView: React.FC<{ attempt: EnglishAttempt; content: EnglishContent; total: number }> = ({ attempt, content, total }) => {
  const r = attempt.result;
  const unknown = r.vocabulary.filter((v) => !v.known).map((v) => v.word);
  return (
    <div className="flex flex-col gap-3">
      <div style={{ fontSize: '0.9rem' }}>
        <b style={{ fontSize: '1.2rem' }}>{attempt.score}</b>/100 · {Math.round(attempt.durationSeconds / 60)} phút · nộp {formatDate(attempt.createdAt)}
        {total > 1 && <span style={muted}> · lần nộp gần nhất trong {total} lần</span>}
        {!r.videoWatched && <span className="badge badge-warning" style={{ marginLeft: 8 }}>Chưa xem video</span>}
      </div>
      <div>
        <h4 style={sectionTitle}>Bài tập: đúng {r.exercises.filter((e) => e.correct).length}/{r.exercises.length}</h4>
        {r.exercises.map((x) => {
          const e = content.exercises[x.index];
          if (!e) return null;
          const given = e.kind === 'choice' ? e.options[Number(x.answer)] ?? '—' : String(x.answer || '—');
          return (
            <div key={x.index} className="flex gap-2" style={{ padding: '4px 0', borderTop: '1px solid var(--border)', fontSize: '0.85rem', alignItems: 'baseline' }}>
              <Mark ok={x.correct} />
              <div>
                {exerciseQuestion(e)}
                <div style={muted}>Trả lời: {given}{!x.correct && ` · Đúng: ${exerciseAnswer(e)}`}</div>
              </div>
            </div>
          );
        })}
      </div>
      <div>
        <h4 style={sectionTitle}>Luyện nói</h4>
        {r.speaking.map((s) => (
          <div key={s.text} className="flex gap-2" style={{ padding: '4px 0', borderTop: '1px solid var(--border)', fontSize: '0.85rem', alignItems: 'baseline' }}>
            <Mark ok={s.score >= 80} />
            <div>
              {s.text} <b>{s.score}%</b> <span style={muted}>({s.tries} lần)</span>
              <div style={muted}>iPhone nghe: {s.heard || '—'}</div>
            </div>
          </div>
        ))}
      </div>
      <div style={{ fontSize: '0.85rem' }}>
        <b>Từ vựng:</b> thuộc {r.vocabulary.length - unknown.length}/{r.vocabulary.length}
        {unknown.length > 0 && <span style={muted}> · chưa thuộc: {unknown.join(', ')}</span>}
      </div>
    </div>
  );
};

const lines = (list: string[]) => list.join('\n');
const fromLines = (text: string) => text.split('\n').map((s) => s.trim()).filter(Boolean);

export const EvaluationForm: React.FC<{ value: EnglishEvaluation | null; saving: boolean; onSave: (value: EnglishEvaluation) => void }> = ({ value, saving, onSave }) => {
  const empty = { score: 0, summary: '', strengths: '', weaknesses: '', reviewWords: '', nextFocus: '', note: '' };
  const toForm = (v: EnglishEvaluation | null) => (v ? { ...v, strengths: lines(v.strengths), weaknesses: lines(v.weaknesses), reviewWords: lines(v.reviewWords), note: v.note ?? '' } : empty);
  const [form, setForm] = useState(() => toForm(value));
  const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }));
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave({
      score: Math.max(0, Math.min(100, Math.round(Number(form.score) || 0))),
      summary: form.summary.trim(),
      strengths: fromLines(form.strengths),
      weaknesses: fromLines(form.weaknesses),
      reviewWords: fromLines(form.reviewWords),
      nextFocus: form.nextFocus.trim(),
      ...(form.note.trim() ? { note: form.note.trim() } : {})
    });
  };
  const area = (key: 'strengths' | 'weaknesses' | 'reviewWords', label: string) => (
    <div className="form-group">
      <label className="form-label">{label} <span style={muted}>(mỗi dòng một ý)</span></label>
      <textarea rows={3} className="form-input" value={form[key]} onChange={(e) => set({ [key]: e.target.value })} />
    </div>
  );
  return (
    <form onSubmit={submit}>
      <div className="grid grid-cols-2 gap-4">
        <div className="form-group">
          <label className="form-label">Điểm đánh giá</label>
          <input type="number" min={0} max={100} required className="form-input" value={form.score} onChange={(e) => set({ score: Number(e.target.value) })} />
        </div>
      </div>
      <div className="form-group">
        <label className="form-label">Nhận xét <span className="form-required">*</span></label>
        <textarea rows={2} required className="form-input" value={form.summary} onChange={(e) => set({ summary: e.target.value })} />
      </div>
      <div className="grid grid-cols-2 gap-4">
        {area('strengths', 'Làm tốt')}
        {area('weaknesses', 'Còn yếu')}
      </div>
      {area('reviewWords', 'Từ cần ôn')}
      <div className="form-group">
        <label className="form-label">Bài sau học gì <span className="form-required">*</span></label>
        <textarea rows={2} required className="form-input" value={form.nextFocus} onChange={(e) => set({ nextFocus: e.target.value })} />
      </div>
      <div className="form-group">
        <label className="form-label">Ghi chú của bạn <span style={muted}>(Claude đọc khi soạn bài sau)</span></label>
        <textarea rows={2} className="form-input" value={form.note} onChange={(e) => set({ note: e.target.value })} />
      </div>
      <button className="btn btn-primary btn-sm" disabled={saving}>Lưu đánh giá</button>
    </form>
  );
};
