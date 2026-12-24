import React, { useState } from 'react';
import { Trash2 } from 'lucide-react';
import { API_BASE_URL, api, getErrorMessage } from '../../../services/api';
import { useBusy } from '../../tasks/agent';
import { ConfirmDialog, type ConfirmState } from '../../tasks/shared';
import { copyText } from '../shared';
import { githubBase } from './util';

const EMPTY = { owner: '', repo: '', sourceId: '', devBranch: 'dev', stagingBranch: 'staging', mainBranch: 'main' };

// Admin only. The token and webhook secret live in the backend .env, so there is no field for them here.
export const GithubRepos: React.FC<{ project: any; repos: any[]; onChanged: () => void }> = ({ project, repos, onChanged }) => {
  const [form, setForm] = useState(EMPTY);
  const [confirm, setConfirm] = useState<ConfirmState | null>(null);
  const [results, setResults] = useState<Record<string, string>>({});
  const { busy, run } = useBusy();
  const base = `${githubBase(project.id)}/repos`;

  const field = (key: keyof typeof EMPTY, label: string, placeholder = '') => (
    <div className="form-group">
      <label className="form-label">{label}</label>
      <input className="form-input" required value={form[key]} placeholder={placeholder} onChange={(e) => setForm({ ...form, [key]: e.target.value.trim() })} />
    </div>
  );

  const link = (e: React.FormEvent) => {
    e.preventDefault();
    run('link', async () => {
      try {
        await api.post(base, { ...form, sourceId: form.sourceId || undefined });
        setForm(EMPTY);
        onChanged();
      } catch (err) {
        alert(getErrorMessage(err, 'Không gắn được repo'));
      }
    });
  };

  const check = (repo: any) =>
    run(repo.id, async () => {
      try {
        const res = await api.post(`${base}/${repo.id}/check`, {});
        const text = res.ok ? 'Kết nối tốt' : res.error || `Thiếu nhánh: ${res.missingBranches.join(', ')}`;
        setResults((r) => ({ ...r, [repo.id]: text }));
      } catch (err) {
        alert(getErrorMessage(err, 'Không kiểm tra được'));
      }
    });

  const unlink = (repo: any) =>
    setConfirm({
      title: 'Gỡ repo',
      message: <>Gỡ <b>{repo.fullName}</b> khỏi dự án? Repo trên GitHub không bị ảnh hưởng.</>,
      confirmLabel: 'Gỡ',
      action: async () => {
        try {
          await api.delete(`${base}/${repo.id}`);
          onChanged();
        } catch (err) {
          alert(getErrorMessage(err, 'Không gỡ được repo'));
        }
        setConfirm(null);
      }
    });

  return (
    <div className="flex flex-col gap-3">
      {repos.length > 0 && (
        <div className="card">
          {repos.map((repo) => {
            const hook = `${API_BASE_URL}${repo.webhookPath}`;
            return (
              <div key={repo.id} className="pj-row">
                <div className="flex flex-col gap-1" style={{ flex: '1 1 280px', minWidth: 0 }}>
                  <a className="tw-md-link" href={repo.htmlUrl} target="_blank" rel="noreferrer"><b>{repo.fullName}</b></a>
                  <span style={{ color: 'var(--text-muted)', fontSize: '0.78rem', overflowWrap: 'anywhere' }}>
                    {repo.devBranch} / {repo.stagingBranch} / {repo.mainBranch} · Webhook: <code>{hook}</code>
                  </span>
                  {(results[repo.id] || repo.lastError) && <span style={{ fontSize: '0.8rem' }}>{results[repo.id] || repo.lastError}</span>}
                </div>
                <button className="btn btn-secondary btn-sm" onClick={() => copyText(hook)}>Chép URL webhook</button>
                <button className="btn btn-secondary btn-sm" disabled={busy === repo.id} onClick={() => check(repo)}>Kiểm tra</button>
                <button className="icon-btn danger" title="Gỡ repo" onClick={() => unlink(repo)}><Trash2 size={15} /></button>
              </div>
            );
          })}
        </div>
      )}

      <form className="card flex flex-col gap-3" onSubmit={link}>
        <b>Gắn repo GitHub</b>
        <span style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>
          Token đọc từ <code>GITHUB_TOKEN</code> và secret webhook từ <code>GITHUB_WEBHOOK_SECRET</code> trong file .env của backend.
        </span>
        <div className="pj-form-grid">
          {field('owner', 'Owner', 'viet-dev-fpt')}
          {field('repo', 'Repo', 'vdev-be')}
          {field('devBranch', 'Nhánh dev')}
          {field('stagingBranch', 'Nhánh staging')}
          {field('mainBranch', 'Nhánh main')}
          <div className="form-group">
            <label className="form-label">Source</label>
            <select className="form-input" value={form.sourceId} onChange={(e) => setForm({ ...form, sourceId: e.target.value })}>
              <option value="">Không chọn</option>
              {(project.sources || []).map((s: any) => <option key={s.id} value={s.id}>{s.key} — {s.name}</option>)}
            </select>
          </div>
        </div>
        <button type="submit" className="btn btn-primary" style={{ alignSelf: 'flex-start' }} disabled={!!busy}>
          {busy === 'link' ? 'Đang gắn...' : 'Gắn repo'}
        </button>
      </form>
      <ConfirmDialog state={confirm} onClose={() => setConfirm(null)} />
    </div>
  );
};
