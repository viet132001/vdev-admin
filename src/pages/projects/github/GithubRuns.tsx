import React, { useState } from 'react';
import { ChevronDown, ChevronRight, ExternalLink, X } from 'lucide-react';
import { ProgressBar } from '../shared';
import { Loading, Pager, StateBadge } from './common';
import { formatDuration, formatTime, githubBase, useGithub } from './util';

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

export const GithubRuns: React.FC<{ projectId: string; repo: any; tick: number; canReadLogs: boolean }> = ({ projectId, repo, tick, canReadLogs }) => {
  const [branch, setBranch] = useState('');
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<number | null>(null);
  const [log, setLog] = useState<LogTarget | null>(null);
  const base = `${githubBase(projectId)}/repos/${repo.id}`;
  const { data, error } = useGithub<any>(`${base}/runs?page=${page}${branch ? `&branch=${encodeURIComponent(branch)}` : ''}`, tick);

  return (
    <div className="flex flex-col gap-3">
      <select className="form-input" style={{ width: 'auto', alignSelf: 'flex-start' }} value={branch} aria-label="Nhánh"
        onChange={(e) => { setBranch(e.target.value); setPage(1); setOpen(null); }}>
        <option value="">Mọi nhánh</option>
        {[repo.devBranch, repo.stagingBranch, repo.mainBranch].map((b: string) => <option key={b} value={b}>{b}</option>)}
      </select>

      {!data ? <Loading error={error} /> : (
        <>
          {error && <div className="alert-banner alert-banner-danger">{error}</div>}
          <div className="card">
            {data.items.length === 0 && <div style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>Chưa có lượt chạy nào.</div>}
            {data.items.map((run: any) => (
              <div key={run.id} className="pj-row">
                <button type="button" className="icon-btn" aria-expanded={open === run.id} title="Xem job" onClick={() => setOpen(open === run.id ? null : run.id)}>
                  {open === run.id ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                </button>
                <div className="flex flex-col" style={{ flex: '1 1 240px', minWidth: 0 }}>
                  <b style={{ fontSize: '0.875rem', overflowWrap: 'anywhere' }}>{run.title}</b>
                  <span style={{ color: 'var(--text-muted)', fontSize: '0.78rem', overflowWrap: 'anywhere' }}>
                    {run.name} · {run.branch} · {run.actor} · {formatTime(run.startedAt)} {formatDuration(run.durationSec)}
                  </span>
                </div>
                <StateBadge status={run.status} conclusion={run.conclusion} />
                <a className="icon-btn" href={run.url} target="_blank" rel="noreferrer" title="Mở trên GitHub"><ExternalLink size={15} /></a>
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
