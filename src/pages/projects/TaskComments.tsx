import React, { useEffect, useRef, useState } from 'react';
import { CornerDownRight, Reply, SmilePlus, Trash2 } from 'lucide-react';
import { api, getErrorMessage } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useBusy } from '../tasks/agent';
import { Markdown } from '../tasks/PlanPanel';
import type { ConfirmState } from '../tasks/shared';
import { Avatar } from './shared';

// Must match COMMENT_EMOJIS of the backend (src/doc/team-projects-api.md section 5.4)
const EMOJIS = [
  { value: '👍', label: 'Thích' },
  { value: '❤️', label: 'Yêu thích' },
  { value: '😂', label: 'Haha' },
  { value: '🎉', label: 'Chúc mừng' },
  { value: '😮', label: 'Ngạc nhiên' },
  { value: '😢', label: 'Buồn' }
];

const ReactionPicker: React.FC<{ mine?: string; disabled: boolean; onPick: (emoji: string) => void }> = ({ mine, disabled, onPick }) => {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open]);
  return (
    <span ref={ref} className="pj-react" onKeyDown={(e) => { if (e.key === 'Escape' && open) { e.stopPropagation(); setOpen(false); } }}>
      <button type="button" className="pj-comment-action" disabled={disabled} aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        <SmilePlus size={14} /> Cảm xúc
      </button>
      {open && (
        <span className="pj-react-picker">
          {EMOJIS.map((e) => (
            <button type="button" key={e.value} className={mine === e.value ? 'mine' : ''} title={e.label} aria-label={e.label} aria-pressed={mine === e.value}
              onClick={() => { setOpen(false); onPick(e.value); }}>{e.value}</button>
          ))}
        </span>
      )}
    </span>
  );
};

/** Comments of a task: one level of replies, one reaction per person per comment */
export const TaskComments: React.FC<{
  taskId: string;
  comments: any[];
  canEdit: boolean;
  isManager: boolean;
  /** Patch the comment list in place, so drafts elsewhere in the panel survive */
  onComments: (update: (comments: any[]) => any[]) => void;
  onChanged: () => void;
  setConfirm: (state: ConfirmState) => void;
}> = ({ taskId, comments, canEdit, isManager, onComments, onChanged, setConfirm }) => {
  const { user } = useAuth();
  const { busy, run } = useBusy();
  const [draft, setDraft] = useState('');
  const [reply, setReply] = useState<{ rootId: string; target: any; text: string } | null>(null);

  const post = async (content: string, replyToId?: string) => {
    const created = await api.post(`/api/team-tasks/${taskId}/comments`, { content: content.trim(), replyToId });
    // The live event may have reloaded the list already
    onComments((list) => (list.some((c) => c.id === created.id) ? list : [...list, created]));
    onChanged();
  };

  const send = () =>
    run('comment', async () => {
      if (!draft.trim()) return;
      try {
        await post(draft);
        setDraft('');
      } catch (err) {
        alert(getErrorMessage(err, 'Không gửi được bình luận'));
      }
    });

  const sendReply = () =>
    run('reply', async () => {
      if (!reply?.text.trim()) return;
      try {
        await post(reply.text, reply.target.id);
        setReply(null);
      } catch (err) {
        alert(getErrorMessage(err, 'Không gửi được câu trả lời'));
      }
    });

  const react = (c: any, emoji: string) =>
    run(`react-${c.id}`, async () => {
      const mine = c.reactions?.find((r: any) => r.user.id === user?.id)?.emoji;
      try {
        const data = await api.patch(`/api/team-tasks/${taskId}/comments/${c.id}/reaction`, { emoji: mine === emoji ? null : emoji });
        onComments((list) => list.map((x) => (x.id === c.id ? { ...x, reactions: data.reactions } : x)));
      } catch (err) {
        alert(getErrorMessage(err, 'Không thả được cảm xúc'));
      }
    });

  const askDelete = (c: any) =>
    setConfirm({
      title: 'Xoá bình luận?',
      message: `${c.author.id === user?.id ? 'Bình luận của bạn' : `Bình luận của ${c.author.fullName}`} sẽ bị xoá khỏi task này.${comments.some((x) => x.parentId === c.id) ? ' Các câu trả lời vẫn được giữ lại.' : ''}`,
      confirmLabel: 'Xoá bình luận',
      action: async () => {
        try {
          await api.delete(`/api/team-tasks/${taskId}/comments/${c.id}`);
          onComments((list) => list.filter((x) => x.id !== c.id));
          onChanged();
        } catch (err) {
          alert(getErrorMessage(err, 'Không xoá được bình luận'));
        }
      }
    });

  // Answering a reply still lands in the same thread, so name the person being answered
  const startReply = (c: any) =>
    setReply({ rootId: c.parentId || c.id, target: c, text: c.parentId && c.author.id !== user?.id ? `@${c.author.fullName} ` : '' });

  const submitKey = (e: React.KeyboardEvent, submit: () => void) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) submit(); };

  const renderComment = (c: any) => {
    const reactions: any[] = c.reactions || [];
    const mine = reactions.find((r) => r.user.id === user?.id)?.emoji;
    return (
      <div className="pj-comment-row">
        <Avatar name={c.author.fullName} src={c.author.avatarFileId} size={24} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
            <b style={{ color: 'var(--text-main)' }}>{c.author.fullName}</b>
            {c.via === 'MCP' && <span className="badge" style={{ marginLeft: 6 }}>qua Claude</span>}
            {' · '}{new Date(c.createdAt).toLocaleString('vi-VN')}
          </div>
          <div className="pj-comment-body"><Markdown text={c.content} /></div>
          <div className="pj-comment-actions">
            {EMOJIS.map((e) => {
              const who = reactions.filter((r) => r.emoji === e.value);
              return who.length > 0 && (
                <button type="button" key={e.value} className={`pj-react-chip ${mine === e.value ? 'mine' : ''}`} disabled={!canEdit || busy === `react-${c.id}`}
                  title={who.map((r) => r.user.fullName).join(', ')} aria-label={`${e.label}: ${who.map((r) => r.user.fullName).join(', ')}`} aria-pressed={mine === e.value}
                  onClick={() => react(c, e.value)}>
                  {e.value} <span>{who.length}</span>
                </button>
              );
            })}
            {canEdit && (
              <>
                <ReactionPicker mine={mine} disabled={busy === `react-${c.id}`} onPick={(emoji) => react(c, emoji)} />
                <button type="button" className="pj-comment-action" onClick={() => startReply(c)}><Reply size={14} /> Trả lời</button>
              </>
            )}
          </div>
        </div>
        {canEdit && (c.author.id === user?.id || isManager) && (
          <button type="button" className="icon-btn danger" style={{ alignSelf: 'flex-start' }} title="Xoá bình luận" aria-label="Xoá bình luận" onClick={() => askDelete(c)}>
            <Trash2 size={14} />
          </button>
        )}
      </div>
    );
  };

  // Threads in the order they started; a deleted root still holds its replies
  const threads = new Map<string, { root: any; replies: any[] }>();
  for (const c of comments) {
    const id = c.parentId || c.id;
    const thread = threads.get(id) || { root: null, replies: [] };
    if (c.parentId) thread.replies.push(c);
    else thread.root = c;
    threads.set(id, thread);
  }

  return (
    <>
      <div className="tw-section-title">Bình luận ({comments.length})</div>
      <div className="flex flex-col gap-2">
        {[...threads].map(([id, { root, replies }]) => (
          <div key={id} className="pj-comment">
            {root ? renderComment(root) : <div className="pj-comment-gone">Bình luận gốc đã bị xoá</div>}
            {(replies.length > 0 || reply?.rootId === id) && (
              <div className="pj-replies">
                {replies.map((c) => <React.Fragment key={c.id}>{renderComment(c)}</React.Fragment>)}
                {reply?.rootId === id && (
                  <div className="flex flex-col gap-2">
                    <div className="pj-replying"><CornerDownRight size={13} /> Trả lời {reply.target.author.id === user?.id ? 'bình luận của bạn' : reply.target.author.fullName}</div>
                    <textarea key={reply.target.id} className="form-input" rows={2} autoFocus placeholder="Viết câu trả lời..." value={reply.text}
                      onFocus={(e) => e.target.setSelectionRange(e.target.value.length, e.target.value.length)}
                      onChange={(e) => setReply({ ...reply, text: e.target.value })}
                      onKeyDown={(e) => submitKey(e, sendReply)} />
                    <div className="flex gap-2">
                      <button type="button" className="btn btn-primary btn-sm" disabled={!reply.text.trim() || busy === 'reply'} onClick={sendReply}>Trả lời</button>
                      <button type="button" className="btn btn-secondary btn-sm" onClick={() => setReply(null)}>Huỷ</button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        ))}
        {canEdit && (
          <div className="flex flex-col gap-2">
            <textarea className="form-input" rows={2} placeholder="Viết bình luận..." value={draft} onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => submitKey(e, send)} />
            <div><button className="btn btn-primary btn-sm" disabled={!draft.trim() || busy === 'comment'} onClick={send}>Gửi</button></div>
          </div>
        )}
      </div>
    </>
  );
};
