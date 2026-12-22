import React, { useState } from 'react';
import { ChevronDown, ChevronRight, ExternalLink, X } from 'lucide-react';
import { Avatar, ProgressBar } from '../shared';
import { FilterPanel, FilterSelect, Loading, Pager, PeopleChips, StateBadge, type Person } from './common';
import { formatAgo, formatDuration, formatTime, githubBase, toQuery, useGithub } from './util';

interface LogTarget { jobId: number; step?: number; title: string }

const LogModal: React.FC<{ base: string; target: LogTarget; onClose: () => void }> = ({ base, target, onClose }) => {
  const { data, error } = useGithub<{ text: string }>(
    `${base}/jobs/${target.jobId}/logs${target.step ? `?step=${target.step}` : ''}`, 0);
  return (
    <div className="modal-overlay">
      <div className="modal-content" style={{ maxWidth: 960 }}>
        <div className="modal-header">
          <h3 style={{ margin: 0, fontSize: '1rem', overflowWrap: 'anywhere' }}>{target.title}</h3>
          <button type="button" className="icon-btn" title="Đóng" onClick={onClose}><X size={18} /></button>
        </div>
        <div className="modal-body">
          {!data ? <Loading error={error} /> : (
            <pre className="tw-code-block" style={{ maxHeight: '65vh', overflow: 'auto', margin: 0, fontSize: '0.75rem', whiteSpace: 'pre' }}>
              {data.text || 'Không có dòng log nào.'}
            </pre>
          )}
        </div>
      </div>
    </div>
  );
};

const Jobs: React.FC<{ base: string; runId: number; tick: number; canReadLogs: boolean; onLog: (t: LogTarget) => void }> = ({ base, runId, tick, canReadLogs, onLog }) => {
  const { data, error } = useGithub<any[]>(`${base}/runs/${runId}/jobs`, tick);
  if (!data) return <Loading error={error} />;
  return (
    <div className="flex flex-col gap-3" style={{ width: '100%', paddingLeft: 12 }}>
      {data.map((job) => (
        <div key={job.id} className="flex flex-col gap-1">
          <div className="flex align-center gap-2" style={{ flexWrap: 'wrap' }}>
            <b style={{ fontSize: '0.85rem' }}>{job.name}</b>
            <StateBadge status={job.status} conclusion={job.conclusion} />
            <span style={{ color: 'var(--text-muted)', fontSize: '0.75rem' }}>
              {job.progress.done}/{job.progress.total} step {formatDuration(job.durationSec)}
            </span>
            {canReadLogs && job.status === 'completed' && (
              <button className="btn btn-ghost btn-sm" onClick={() => onLog({ jobId: job.id, title: job.name })}>Log cả job</button>
            )}
          </div>
          <ProgressBar value={job.progress.total ? (job.progress.done / job.progress.total) * 100 : 0} height={4} />
          {job.steps.map((step: any) => (
            <div key={step.number} className="flex align-center gap-2" style={{ fontSize: '0.8rem', flexWrap: 'wrap' }}>
              <span style={{ flex: 1, minWidth: 0, overflowWrap: 'anywhere' }}>{step.number}. {step.name}</span>
              <span style={{ color: 'var(--text-muted)' }}>{formatDuration(step.durationSec)}</span>
              <StateBadge status={step.status} conclusion={step.conclusion} />
              {canReadLogs && job.status === 'completed' && step.startedAt && step.conclusion !== 'skipped' && (
                <button className="btn btn-ghost btn-sm" onClick={() => onLog({ jobId: job.id, step: step.number, title: `${job.name} · ${step.name}` })}>Log</button>
              )}
            </div>
          ))}
        </div>
      ))}
    </div>
  );
};

const EMPTY = { branch: '', status: '', workflow: '', actor: '', event: '' };

export const GithubRuns: React.FC<{ projectId: string; repo: any; tick: number; canReadLogs: boolean }> = ({ projectId, repo, tick, canReadLogs }) => {
  const [filters, setFilters] = useState(EMPTY);
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<number | null>(null);
  const [log, setLog] = useState<LogTarget | null>(null);
  const base = `${githubBase(projectId)}/repos/${repo.id}`;
  const { data, error, stale } = useGithub<any>(`${base}/runs?${toQuery({ ...filters, page })}`, tick);
  const set = (key: keyof typeof EMPTY, value: string) => { setFilters((f) => ({ ...f, [key]: value })); setPage(1); setOpen(null); };
  const actors: Person[] = data?.facets?.actors || [];
  const workflows: { id: number; name: string }[] = data?.facets?.workflows || [];
  const branches = Array.from(new Set<string>([repo.devBranch, repo.stagingBranch, repo.mainBranch]));
  const filtered = Object.values(filters).some(Boolean);

  return (
    <div className="flex flex-col gap-3">
      <div className="card gh-toolbar">
        <FilterPanel count={Object.values(filters).filter(Boolean).length}>
          <FilterSelect label="Trạng thái" value={filters.status} onChange={(v) => set('status', v)} options={[
            { value: 'success', label: 'Thành công' }, { value: 'failure', label: 'Lỗi' }, { value: 'in_progress', label: 'Đang chạy' },
            { value: 'queued', label: 'Đang chờ' }, { value: 'cancelled', label: 'Đã huỷ' }, { value: 'skipped', label: 'Bỏ qua' },
            { value: 'action_required', label: 'Chờ thao tác' }
          ]} />
          <FilterSelect label="Workflow" value={filters.workflow} onChange={(v) => set('workflow', v)}
            options={workflows.map((w) => ({ value: String(w.id), label: w.name }))} />
          <FilterSelect label="Nhánh" value={filters.branch} onChange={(v) => set('branch', v)} options={branches.map((b) => ({ value: b, label: b }))} />
          <FilterSelect label="Sự kiện" value={filters.event} onChange={(v) => set('event', v)} options={[
            { value: 'push', label: 'Push' }, { value: 'pull_request', label: 'Pull request' },
            { value: 'workflow_dispatch', label: 'Chạy tay' }, { value: 'schedule', label: 'Theo lịch' }
          ]} />
          <FilterSelect label="Người chạy" value={filters.actor} onChange={(v) => set('actor', v)}
            options={actors.map((a) => ({ value: a.login, label: a.name ? `${a.name} (@${a.login})` : a.login }))} />
        </FilterPanel>
        <PeopleChips people={actors} value={filters.actor} onChange={(v) => set('actor', v)} />
      </div>

      {!data ? <Loading error={error} /> : (
        <>
          {error && <div className="alert-banner alert-banner-danger">{error}</div>}
          <div className="gh-summary">
            <span>{stale && !error ? 'Đang lọc...' : `${data.items.length} lượt chạy trong trang`}</span>
            {filtered && <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setFilters(EMPTY); setPage(1); }}><X size={14} /> Xoá bộ lọc</button>}
          </div>
          <div className={`card gh-list ${stale ? 'stale' : ''}`}>
            {data.items.length === 0 && <div className="gh-none">Không có lượt chạy nào khớp bộ lọc.</div>}
            {data.items.map((run: any) => (
              <div key={run.id} className="gh-item">
                <Avatar name={run.actorName || run.actor} src={run.avatarUrl} size={36} title={`@${run.actor}`} />
                <div className="gh-item-main">
                  <a className="gh-title" href={run.url} target="_blank" rel="noreferrer">{run.title} <ExternalLink size={12} /></a>
                  <div className="gh-meta">
                    <b>{run.actorName || run.actor}</b>
                    <span>{run.name}</span>
                    <span className="gh-branch">{run.branch}</span>
                    <span title={formatTime(run.startedAt)}>{formatAgo(run.startedAt)}</span>
                    <span>{formatDuration(run.durationSec)}</span>
                  </div>
                </div>
                <div className="gh-envs">
                  <StateBadge status={run.status} conclusion={run.conclusion} />
                  <button type="button" className="btn btn-ghost btn-sm" aria-expanded={open === run.id} onClick={() => setOpen(open === run.id ? null : run.id)}>
                    {open === run.id ? <ChevronDown size={14} /> : <ChevronRight size={14} />} Job
                  </button>
                </div>
                {open === run.id && <Jobs base={base} runId={run.id} tick={tick} canReadLogs={canReadLogs} onLog={setLog} />}
              </div>
            ))}
          </div>
          <Pager page={page} hasMore={data.hasMore} onPage={(p) => { setPage(p); setOpen(null); }} />
        </>
      )}
      {log && <LogModal base={base} target={log} onClose={() => setLog(null)} />}
    </div>
  );
};
