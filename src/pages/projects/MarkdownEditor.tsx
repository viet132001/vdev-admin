import React, { useRef, useState } from 'react';
import { Paperclip } from 'lucide-react';
import { getErrorMessage } from '../../services/api';
import { ACCEPT, FILE_MAX, IMAGE_MAX, MAX_FILES_PER_PICK, attachmentMarkdown, fileProblem, formatSize, uploadAttachment } from './attachments';

interface Props {
  projectId: string;
  taskId?: string;
  value: string;
  onChange: (value: string) => void;
  rows?: number;
  disabled?: boolean;
}

// Markdown textarea that takes images / files by button, paste or drop; each one is uploaded to R2
// and inserted as a Markdown link where the cursor was
export const MarkdownEditor: React.FC<Props> = ({ projectId, taskId, value, onChange, rows = 10, disabled }) => {
  const area = useRef<HTMLTextAreaElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const latest = useRef(value);
  latest.current = value;
  const [uploading, setUploading] = useState(0);
  const [dragOver, setDragOver] = useState(false);

  const insert = (text: string) => {
    const el = area.current;
    const current = latest.current;
    const at = el ? el.selectionEnd : current.length;
    const before = current.slice(0, at);
    const block = `${before && !before.endsWith('\n') ? '\n' : ''}${text}\n`;
    const next = before + block + current.slice(at);
    latest.current = next;
    onChange(next);
    requestAnimationFrame(() => { if (el) el.selectionStart = el.selectionEnd = at + block.length; });
  };

  const upload = async (files: File[]) => {
    if (!files.length || disabled) return;
    if (files.length > MAX_FILES_PER_PICK) {
      alert(`Mỗi lần tối đa ${MAX_FILES_PER_PICK} file.`);
      return;
    }
    const problems = files.map(fileProblem).filter(Boolean);
    if (problems.length) {
      alert(problems.join('\n'));
      return;
    }
    setUploading((n) => n + files.length);
    // One at a time: keeps the order and stops at the first quota error
    for (const file of files) {
      try {
        insert(attachmentMarkdown(await uploadAttachment(projectId, file, taskId)));
      } catch (err) {
        alert(getErrorMessage(err, `Không tải được "${file.name}"`));
        setUploading(0);
        return;
      } finally {
        setUploading((n) => Math.max(0, n - 1));
      }
    }
  };

  return (
    <div className="flex flex-col gap-1">
      <textarea
        ref={area}
        className={`form-input pj-mono${dragOver ? ' pj-drop-target' : ''}`}
        rows={rows}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        onPaste={(e) => {
          const files = Array.from(e.clipboardData.files);
          if (files.length) { e.preventDefault(); upload(files); }
        }}
        onDragOver={(e) => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); setDragOver(true); } }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          const files = Array.from(e.dataTransfer.files);
          setDragOver(false);
          if (files.length) { e.preventDefault(); upload(files); }
        }}
      />
      <div className="flex align-center gap-2" style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
        <button type="button" className="btn btn-secondary btn-sm" disabled={disabled || uploading > 0} onClick={() => picker.current?.click()}>
          <Paperclip size={14} /> {uploading > 0 ? `Đang tải ${uploading} file...` : 'Đính kèm ảnh / file'}
        </button>
        <span>Hoặc dán / kéo thả vào ô. Ảnh tối đa {formatSize(IMAGE_MAX)}, file tối đa {formatSize(FILE_MAX)}.</span>
        <input
          ref={picker}
          type="file"
          multiple
          accept={ACCEPT}
          hidden
          onChange={(e) => { upload(Array.from(e.target.files || [])); e.target.value = ''; }}
        />
      </div>
    </div>
  );
};
