// Groups log sources by environment and kind of service, from their names alone,
// so a new server shows up without configuring anything here.

export interface LogSource { env: string; host: string; source: string }

export interface ServiceGroup { label: string; items: LogSource[] }

export interface EnvGroup {
  env: string;
  /** Value of the env label when filtering by it returns exactly this group */
  filter: string;
  groups: ServiceGroup[];
}

const KINDS: [string, RegExp][] = [
  ['CI', /(runner|actions|jenkins|gitlab|\bci\b)/i],
  ['Web / proxy', /(nginx|traefik|caddy|haproxy|gateway|ingest)/i],
  ['Middleware', /(postgres|mysql|mongo|redis|rabbit|kafka|minio|elastic|mailcatcher|socket-proxy)/i],
  ['Giám sát', /(prometheus|grafana|loki|alloy|alertmanager|exporter|blackbox)/i]
];
const APP = 'Ứng dụng';
const KIND_ORDER = [APP, 'Middleware', 'Web / proxy', 'CI', 'Giám sát'];
const ENV_ORDER = ['prod', 'uat', 'staging', 'dev'];

// Dev containers may share a machine (and its env label) with UAT: the name wins then.
// A label of its own (e.g. nexq) is a separate system, even if its containers say "staging".
export const envOf = (s: LogSource) => {
  // A rehearsal copy belongs to the machine running it, not to the environment it mimics
  if (s.env && (!ENV_ORDER.includes(s.env) || /rehearsal/i.test(s.source))) return s.env;
  return s.source.match(/[-_](prod|uat|staging|dev)\b/i)?.[1].toLowerCase() || s.env || 'khác';
};

export const kindOf = (s: LogSource) => KINDS.find(([, pattern]) => pattern.test(s.source))?.[0] || APP;

export const shortName = (source: string) =>
  source === 'nginx/5xx' ? 'nginx lỗi 5xx' : source.replace(/^docker\//, '');

/** Name a non-DevOps reader understands; unknown services keep their own name */
export const friendlyName = (source: string) => {
  if (source === 'nginx/5xx') return 'Trang web bị sập (5xx)';
  if (source === 'nginx/access') return 'Lượt truy cập web';
  if (source === 'nginx/error') return 'Lỗi máy chủ web';
  const known = /odoo/i.test(source) ? 'Odoo' : /postgres/i.test(source) ? 'Cơ sở dữ liệu' : '';
  if (!known) return shortName(source);
  const copy = source.match(/\d+$/)?.[0];
  return copy ? `${known} ${copy}` : known;
};

const rank = (order: string[], value: string) => {
  const i = order.indexOf(value);
  return i < 0 ? order.length : i;
};

export const groupSources = (found: LogSource[]): EnvGroup[] => {
  // Same shortcut as the Grafana "5xx" panel, offered wherever there is an access log
  const sources = [...found, ...found.filter((s) => s.source === 'nginx/access').map((s) => ({ ...s, source: 'nginx/5xx' }))];
  const envs = [...new Set(sources.map(envOf))]
    .sort((a, b) => rank(ENV_ORDER, a) - rank(ENV_ORDER, b) || a.localeCompare(b));
  return envs.map((env) => {
    const items = sources.filter((s) => envOf(s) === env)
      .sort((a, b) => a.source.localeCompare(b.source) || a.host.localeCompare(b.host));
    const label = items[0].env;
    const exact = !!label && items.every((s) => s.env === label) && sources.every((s) => s.env !== label || envOf(s) === env);
    const groups = KIND_ORDER
      .map((kind) => ({ label: kind, items: items.filter((s) => kindOf(s) === kind) }))
      .filter((g) => g.items.length);
    return { env, filter: exact ? label : '', groups };
  });
};
