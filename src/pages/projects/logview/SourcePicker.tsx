import React from 'react';
import { envOf, friendlyName, type EnvGroup, type LogSource } from './sources';

export interface Pick { env: string; host: string; source: string }

export const ALL: Pick = { env: '', host: '', source: '' };

/** Two rows of buttons: where, then which service. No scrolling tree to learn. */
export const SourcePicker: React.FC<{ tree: EnvGroup[]; pick: Pick; onPick: (pick: Pick) => void }> = ({ tree, pick, onPick }) => {
  const current = pick.source ? envOf(pick as LogSource) : tree.find((e) => e.filter === pick.env)?.env || pick.env;
  const env = pick.env || pick.source ? tree.find((e) => e.env === current) : undefined;
  const services = env?.groups.flatMap((g) => g.items.map((s) => ({ ...s, kind: g.label }))) || [];
  // The host is only worth showing when the same service runs on several machines
  const twice = new Set(services.map((s) => s.source).filter((name, i, all) => all.indexOf(name) !== i));

  return (
    <div className="lv-pick">
      <div className="lv-chips" role="group" aria-label="Môi trường">
        <span className="lv-pick-label">Xem ở đâu</span>
        <button type="button" className={!env ? 'active' : ''} onClick={() => onPick(ALL)}>Tất cả</button>
        {tree.map((e) => (
          <button key={e.env} type="button" className={env?.env === e.env ? 'active' : ''}
            onClick={() => onPick(e.filter ? { ...ALL, env: e.filter } : e.groups[0].items[0])}>{e.env === 'uat' ? 'UAT' : e.env.charAt(0).toUpperCase() + e.env.slice(1)}</button>
        ))}
      </div>
      {env && (
        <div className="lv-chips" role="group" aria-label="Phần nào">
          <span className="lv-pick-label">Phần nào</span>
          {env.filter && <button type="button" className={!pick.source ? 'active' : ''} onClick={() => onPick({ ...ALL, env: env.filter })}>Tất cả</button>}
          {services.map((s) => (
            <button key={`${s.host}|${s.source}`} type="button" title={`${s.kind}: ${s.source} @ ${s.host}`}
              className={pick.source === s.source && pick.host === s.host ? 'active' : ''}
              onClick={() => onPick({ env: s.env, host: s.host, source: s.source })}>
              {friendlyName(s.source)}{twice.has(s.source) && <small>{s.host}</small>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
