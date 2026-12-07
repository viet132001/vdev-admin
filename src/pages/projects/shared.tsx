import React from 'react';
import { api, getErrorMessage } from '../../services/api';
import { avatarSrc } from '../../services/avatar';

// Team project ("Dự án nhóm") constants — mirrors TeamTaskStatus / TeamRole in vdev-be (src/doc/team-projects-api.md)
export const TEAM_STATUS = [
  { value: 'TODO', label: 'Cần làm', color: 'var(--text-muted)' },
  { value: 'IN_PROGRESS', label: 'Đang làm', color: 'var(--text-main)' },
  { value: 'IN_REVIEW', label: 'Chờ review', color: 'var(--warning)' },
  { value: 'BLOCKED', label: 'Bị chặn', color: 'var(--danger)' },
  { value: 'DONE', label: 'Done', color: 'var(--success)' },
  { value: 'CANCELLED', label: 'Đã huỷ', color: 'var(--text-muted)' }
];
export const OPEN_STATUSES = ['TODO', 'IN_PROGRESS', 'IN_REVIEW', 'BLOCKED'];

export const TEAM_ROLES = [
  { value: 'OWNER', label: 'Chủ dự án', hint: 'Toàn quyền, xoá dự án' },
  { value: 'MANAGER', label: 'Quản lý', hint: 'Mời người, sửa source / kế hoạch' },
  { value: 'MEMBER', label: 'Thành viên', hint: 'Tạo, nhận và cập nhật task' },
  { value: 'VIEWER', label: 'Người xem', hint: 'Chỉ xem' }
];

const ROLE_RANK: Record<string, number> = { OWNER: 4, MANAGER: 3, MEMBER: 2, VIEWER: 1 };

// UI convenience only: the backend checks the project role on every request
export const roleAtLeast = (role: string | undefined, min: string) => (ROLE_RANK[role || ''] || 0) >= ROLE_RANK[min];

export const teamStatusMeta = (status: string) => TEAM_STATUS.find((s) => s.value === status) || TEAM_STATUS[0];
export const roleLabel = (role: string) => TEAM_ROLES.find((r) => r.value === role)?.label || role;

export const TeamStatusBadge: React.FC<{ status: string }> = ({ status }) => {
  const meta = teamStatusMeta(status);
  return (
    <span className="tw-tag neutral" style={{ color: meta.color }}>
      <span className="tw-column-dot" style={{ backgroundColor: meta.color, width: 6, height: 6 }} />
      {meta.label}
    </span>
  );
};

export const initials = (name: string | null | undefined) =>
  (name || '?').trim().split(/\s+/).slice(-2).map((p) => p[0]?.toUpperCase() || '').join('') || '?';

// `src` is the user's avatarFileId: shows the picture when it is an uploaded URL, otherwise initials
export const Avatar: React.FC<{ name?: string | null; src?: string | null; size?: number; title?: string }> = ({ name, src, size = 22, title }) => {
  const url = avatarSrc(src);
  return (
    <span className="pj-avatar" style={{ width: size, height: size, fontSize: size * 0.42, overflow: 'hidden' }} title={title || name || 'Chưa giao'}>
      {url ? <img src={url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : name ? initials(name) : '–'}
    </span>
  );
};

export const ProgressBar: React.FC<{ value: number; height?: number }> = ({ value, height = 6 }) => (
  <div className="progress-bar-container" style={{ height }}>
    <div className="progress-bar-fill" style={{ width: `${Math.max(0, Math.min(100, value))}%`, backgroundColor: value >= 100 ? 'var(--success)' : 'var(--primary)' }} />
  </div>
);

export const copyText = async (text: string) => {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
};

// Plain-text dump of a task for pasting into any AI chat when MCP isn't set up
export const taskToMarkdown = (task: any, project: any) => {
  const lines = [
    `# ${task.key}: ${task.title}`,
    `Dự án: ${project.name} (${project.key})`,
    task.source ? `Source: ${task.source.key} — ${task.source.name}${task.source.repoUrl ? ` (${task.source.repoUrl})` : ''}${task.source.techStack ? ` · ${task.source.techStack}` : ''}` : '',
    `Trạng thái: ${teamStatusMeta(task.status).label} · Ưu tiên: ${task.priority}`,
    task.assignee ? `Người làm: ${task.assignee.fullName} <${task.assignee.email}>` : 'Người làm: chưa giao',
    task.dueDate ? `Hạn: ${new Date(task.dueDate).toISOString().slice(0, 10)}` : '',
    task.tags?.length ? `Tag: ${task.tags.map((t: any) => t.name).join(', ')}` : '',
    task.parent ? `Subtask của: ${task.parent.key} — ${task.parent.title}` : '',
    '',
    '## Mô tả',
    task.description?.trim() || '(chưa có mô tả)',
    '',
    '## Tiêu chí nghiệm thu',
    ...(task.acceptanceCriteria?.length ? task.acceptanceCriteria.map((c: string) => `- [ ] ${c}`) : ['(chưa có)']),
    ...(task.subtasks?.length
      ? ['', '## Subtask', ...task.subtasks.map((st: any) => `- [${st.status === 'DONE' ? 'x' : ' '}] ${st.key}: ${st.title} (${teamStatusMeta(st.status).label})`)]
      : [])
  ];
  return lines.filter((l, i, arr) => l !== '' || arr[i - 1] !== '').join('\n');
};

export const aiPrompt = (task: any) =>
  `Làm task ${task.key} bằng MCP "vdev": gọi get_task("${task.key}") để đọc mô tả, tiêu chí và tài liệu; chuyển status IN_PROGRESS khi bắt đầu; làm xong thì update_task status IN_REVIEW kèm comment tóm tắt thay đổi và cách kiểm tra.`;

// Props every project tab receives from Projects.tsx
export interface ProjectTabProps {
  project: any;
  reloadProject: () => void;
  openTask: (ref: string | null) => void;
  /** Bumped when a task changes elsewhere (side panel) so the tab refetches */
  version: number;
}

export const useTasks = (projectId: string, version: number) => {
  const [tasks, setTasks] = React.useState<any[] | null>(null);
  const reload = React.useCallback(async () => {
    try {
      setTasks(await api.get(`/api/team-projects/${projectId}/tasks`, { noCache: true }));
    } catch (err) {
      setTasks([]);
      alert(getErrorMessage(err, 'Không tải được danh sách task'));
    }
  }, [projectId]);
  React.useEffect(() => { reload(); }, [reload, version]);
  return { tasks, reload, setTasks };
};

export const memberAvatar = (project: any, userId: string | null | undefined) =>
  project.members.find((m: any) => m.userId === userId)?.avatarFileId || null;

export const memberName = (project: any, userId: string | null | undefined) =>
  project.members.find((m: any) => m.userId === userId)?.fullName || 'Chưa giao';

// ---------- Tag & subtask ----------

// Older backends return no `tags`; treat as empty so the screen still works
export const projectTags = (project: any): any[] => project.tags || [];

export const TeamTagChip: React.FC<{ tag: any; onRemove?: () => void; small?: boolean }> = ({ tag, onRemove, small }) => (
  <span className="tw-tag neutral pj-tag" style={small ? { fontSize: '0.7rem', padding: '0 6px' } : undefined}>
    <span className="tw-column-dot" style={{ backgroundColor: tag.color || 'var(--text-muted)', width: 6, height: 6 }} />
    {tag.name}
    {onRemove && (
      <button type="button" className="pj-tag-remove" aria-label={`Bỏ tag ${tag.name}`} onClick={onRemove}>×</button>
    )}
  </span>
);

/**
 * Pick project tags by name; typing a new name and pressing Enter creates it.
 * `value` / `onChange` are tag ids. `onTagCreated` lets the page reload `project.tags`.
 */
export const TagPicker: React.FC<{
  project: any;
  value: string[];
  onChange: (ids: string[]) => void;
  onTagCreated?: () => void;
  disabled?: boolean;
}> = ({ project, value, onChange, onTagCreated, disabled }) => {
  const [text, setText] = React.useState('');
  const [created, setCreated] = React.useState<any[]>([]);
  const [busy, setBusy] = React.useState(false);
  const all = [...projectTags(project), ...created.filter((c) => !projectTags(project).some((t) => t.id === c.id))];
  const selected = value.map((id) => all.find((t) => t.id === id)).filter(Boolean);
  const listId = `pj-tags-${project.id}`;

  const add = async () => {
    const name = text.trim().replace(/\s+/g, ' ');
    if (!name || busy) return;
    const existing = all.find((t) => t.name.toLowerCase() === name.toLowerCase());
    if (existing) {
      if (!value.includes(existing.id)) onChange([...value, existing.id]);
      setText('');
      return;
    }
    setBusy(true);
    try {
      const tag = await api.post(`/api/team-projects/${project.id}/tags`, { name });
      setCreated((c) => [...c, tag]);
      onChange([...value, tag.id]);
      setText('');
      onTagCreated?.();
    } catch (err) {
      alert(getErrorMessage(err, 'Không tạo được tag'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="pj-tag-picker">
      {selected.map((t: any) => (
        <TeamTagChip key={t.id} tag={t} onRemove={disabled ? undefined : () => onChange(value.filter((id) => id !== t.id))} />
      ))}
      {!disabled && (
        <>
          <input
            className="pj-tag-input"
            list={listId}
            value={text}
            placeholder={selected.length ? 'Thêm tag...' : 'Gõ tên tag rồi Enter'}
            onChange={(e) => {
              const next = e.target.value;
              // Picking from the datalist fills the whole name: add it right away
              const match = all.find((t) => t.name === next);
              if (match && !value.includes(match.id)) { onChange([...value, match.id]); setText(''); return; }
              setText(next);
            }}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } }}
            disabled={busy}
          />
          <datalist id={listId}>
            {all.filter((t) => !value.includes(t.id)).map((t) => <option key={t.id} value={t.name} />)}
          </datalist>
        </>
      )}
      {disabled && selected.length === 0 && <span style={{ color: 'var(--text-muted)', fontSize: '0.82rem' }}>—</span>}
    </div>
  );
};

export const SubtaskProgress: React.FC<{ task: any }> = ({ task }) =>
  task.subtaskCount > 0 ? (
    <span title="Subtask đã xong / tổng (không tính subtask đã huỷ)">
      {task.subtaskDoneCount}/{task.subtaskCount} subtask
    </span>
  ) : null;
