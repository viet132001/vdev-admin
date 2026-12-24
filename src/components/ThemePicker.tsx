import React, { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ImagePlus, Play, X } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import { ACCENTS, paletteVars } from '../theme/palettes';
import { CATEGORIES, SOURCES, type Category, type Look } from '../theme/looks';
import { EFFECTS, type Effect } from '../theme/effects';
import { SCENES } from '../theme/scenes';
import { MAX_SHOW, OWN_TYPES } from '../theme/scene';
import { getErrorMessage } from '../services/api';

const PAGE = 48;
const fold = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd');
const words = (look: Look) => fold(`${look.name} ${look.series || ''} ${SOURCES[look.source].name}`);

const Moving = () => <span className="look-moving"><Play size={10} fill="currentColor" /> Động</span>;

/** Small drawing of the app in the theme's colours, on top of its picture */
const LookArt: React.FC<{ look: Look; accent?: string }> = ({ look, accent }) => {
  const v = useMemo(() => paletteVars(look, accent), [look, accent]);
  const picture = SCENES.find((s) => s.id === look.scene);
  return (
    <span className="look-art" style={{ background: !picture && look.effect ? `linear-gradient(135deg, ${v['--bg-app']} 25%, color-mix(in srgb, ${v['--accent']} 55%, ${v['--bg-app']}))` : v['--bg-app'] }} aria-hidden="true">
      {picture && <img src={picture.thumb} alt="" loading="lazy" />}
      <span className="look-panel" style={{ background: v['--bg-card'], borderColor: v['--border-color'] }}>
        <i style={{ width: '80%', background: v['--text-main'] }} />
        <i style={{ width: '50%', background: v['--text-muted'] }} />
        <span>{['--accent', '--link', '--success', '--danger'].map((k) => <b key={k} style={{ background: v[k] }} />)}</span>
      </span>
      {!picture && look.effect && <Moving />}
    </span>
  );
};

const Themes: React.FC = () => {
  const { look: current, custom, setCustom, scene, setScene } = useTheme();
  const [looks, setLooks] = useState<Look[]>();
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<Category | ''>('');
  const [tone, setTone] = useState('');
  const [shown, setShown] = useState(PAGE);
  const search = useDeferredValue(fold(query.trim()));

  useEffect(() => {
    import('../theme/library').then((m) => setLooks(m.LOOKS)).catch(() => setError('Không tải được danh sách theme, thử tải lại trang'));
  }, []);

  const matching = useMemo(() => (looks || []).filter((l) => (!tone || l.dark === (tone === 'dark')) && words(l).includes(search)), [looks, tone, search]);
  const found = category ? matching.filter((l) => l.category === category) : matching;
  const pick = (look: Look) => {
    setCustom({ look });
    // A new theme brings its own picture; the user's own file stays until they change it
    if (scene.source !== 'own') setScene({ ...scene, source: 'theme' });
  };

  if (error) return <div role="alert" className="look-error">{error}</div>;
  if (!looks) return <p>Đang tải theme...</p>;
  return (
    <>
      <div className="look-filter">
        <input className="form-input" type="search" placeholder="Tìm theme: Rem, Evangelion, Synthwave..." aria-label="Tìm theme" value={query} onChange={(e) => { setQuery(e.target.value); setShown(PAGE); }} />
        <select className="form-input look-tone" aria-label="Nền tối hay sáng" value={tone} onChange={(e) => { setTone(e.target.value); setShown(PAGE); }}>
          <option value="">Tối và sáng</option>
          <option value="dark">Nền tối</option>
          <option value="light">Nền sáng</option>
        </select>
        <div className="look-cats">
          {[{ id: '' as const, name: 'Tất cả' }, ...CATEGORIES].map(({ id, name }) => (
            <button key={id} type="button" className="pal-default" aria-pressed={category === id} onClick={() => { setCategory(id); setShown(PAGE); }}>
              {name} <i>{id ? matching.filter((l) => l.category === id).length : matching.length}</i>
            </button>
          ))}
        </div>
      </div>
      {!found.length && <p>Không có theme nào khớp. Thử tên khác hoặc chọn "Tất cả".</p>}
      <div className="look-grid">
        {found.slice(0, shown).map((l) => (
          <button key={l.id} type="button" className="look-card" aria-pressed={current?.id === l.id} onClick={() => pick(l)}>
            <LookArt look={l} accent={current?.id === l.id ? custom.accent : undefined} />
            <span className="look-label"><span><b>{l.name}</b><small>{l.series || SOURCES[l.source].name}</small></span>{current?.id === l.id && <Check size={16} />}</span>
          </button>
        ))}
      </div>
      {found.length > shown && <button type="button" className="btn btn-secondary look-more" onClick={() => setShown(shown + PAGE)}>Xem thêm {found.length - shown} theme</button>}
    </>
  );
};

const Backgrounds: React.FC = () => {
  const { look, scene, setScene, backdrop, own, uploadOwn } = useTheme();
  const file = useRef<HTMLInputElement>(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const usingOwn = scene.source === 'own' && !!own;
  const on = !!(backdrop.image || backdrop.video || backdrop.effect);

  const onFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = e.target.files?.[0];
    e.target.value = '';
    if (!picked) return;
    setSaving(true);
    setError('');
    try { await uploadOwn(picked); } catch (err) { setError(getErrorMessage(err, 'Không dùng được file này')); } finally { setSaving(false); }
  };

  return (
    <>
      <div className="look-filter" style={{ marginBottom: 0 }}>
        {(look?.scene || look?.effect) && <button type="button" className="pal-default" aria-pressed={on && !usingOwn && scene.source !== 'pic' && scene.source !== 'fx'} onClick={() => setScene({ ...scene, source: 'theme' })}>Theo theme</button>}
        <button type="button" className="pal-default" aria-pressed={!on} onClick={() => setScene({ ...scene, source: 'none' })}>Không hình</button>
        {own && <button type="button" className="pal-default" aria-pressed={usingOwn} onClick={() => setScene({ ...scene, source: 'own' })}>Hình của tôi</button>}
        <button type="button" className="pal-default" disabled={saving} onClick={() => file.current?.click()}><ImagePlus size={15} /> {saving ? 'Đang xử lý...' : own ? 'Đổi hình của tôi' : 'Tải ảnh, GIF, video lên'}</button>
        <input ref={file} type="file" accept={OWN_TYPES.join(',')} hidden onChange={onFile} />
      </div>
      {error && <div role="alert" className="look-error">{error}</div>}
      <div className="look-scene">
        {on && (
          <label>
            Độ rõ
            <input type="range" min={10} max={MAX_SHOW} step={5} value={scene.show} onChange={(e) => setScene({ ...scene, show: Number(e.target.value) })} />
            <b>{scene.show}%</b>
          </label>
        )}
        <label><input type="checkbox" checked={scene.motion} onChange={(e) => setScene({ ...scene, motion: e.target.checked })} /> Cho hình chuyển động</label>
      </div>
      <h4 className="look-heading">Nền động</h4>
      <div className="look-filter">
        {(Object.keys(EFFECTS) as Effect[]).map((id) => (
          <button key={id} type="button" className="pal-default" aria-pressed={backdrop.effect === id} onClick={() => setScene({ ...scene, source: 'fx', id, motion: true })}>{EFFECTS[id].name}</button>
        ))}
      </div>
      <h4 className="look-heading">Hình có sẵn</h4>
      <div className="look-grid">
        {SCENES.map((s) => {
          const active = on && !usingOwn && backdrop.image === s.image;
          return (
            <button key={s.id} type="button" className="look-card" aria-pressed={active} onClick={() => setScene({ ...scene, source: 'pic', id: s.id })}>
              <span className="look-art"><img src={s.thumb} alt="" loading="lazy" /></span>
              <span className="look-label"><span><b>{s.name}</b><small>{s.author}</small></span>{active && <Check size={16} />}</span>
            </button>
          );
        })}
      </div>
    </>
  );
};

const Accents: React.FC = () => {
  const { theme, custom, setCustom } = useTheme();
  const accent = theme === 'custom' ? custom.accent : undefined;
  const { look } = custom;
  return (
    <div className="pal-accents">
      <button type="button" className="pal-default" aria-pressed={!accent} onClick={() => setCustom({ look })}>Theo theme</button>
      {ACCENTS.map(({ name, color }) => (
        <button key={color} type="button" className="pal-accent" style={{ background: color }} title={name} aria-label={name} aria-pressed={accent === color} onClick={() => setCustom({ look, accent: color })} />
      ))}
      <label className={`pal-own ${accent && !ACCENTS.some((a) => a.color === accent) ? 'active' : ''}`}>
        <input type="color" value={accent || look.accent} onChange={(e) => setCustom({ look, accent: e.target.value })} />
        Tự chọn
      </label>
    </div>
  );
};

const TABS = [
  { id: 'themes', name: 'Theme', body: Themes },
  { id: 'backgrounds', name: 'Hình nền', body: Backgrounds },
  { id: 'accents', name: 'Màu nhấn', body: Accents },
] as const;
type Tab = (typeof TABS)[number]['id'];

/** Theme popup. Every click applies at once and is saved in this browser. */
export const ThemePicker: React.FC<{ onClose: () => void; start?: Tab }> = ({ onClose, start = 'themes' }) => {
  const [tab, setTab] = useState<Tab>(start);
  const Body = TABS.find((t) => t.id === tab)!.body;

  useEffect(() => {
    // Sits on top of the settings popup: Esc must close only this one
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      onClose();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);

  return createPortal(
    <div className="modal-overlay" onMouseDown={(e) => { e.stopPropagation(); if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal-content look-modal" role="dialog" aria-modal="true" aria-label="Chọn theme">
        <div className="modal-header">
          <h3 style={{ margin: 0 }}>Chọn theme</h3>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Đóng" autoFocus><X size={18} /></button>
        </div>
        <div className="look-tabs" role="tablist">
          {TABS.map(({ id, name }) => <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)}>{name}</button>)}
        </div>
        <div className="modal-body" key={tab}>
          <Body />
          <p className="look-credit">
            Theme lấy từ các dự án nguồn mở nhiều người dùng: {Object.values(SOURCES).filter((s) => s.url).map((s) => <React.Fragment key={s.name}><a href={s.url} target="_blank" rel="noreferrer">{s.name}</a>, </React.Fragment>)}
            <a href={`${import.meta.env.BASE_URL}third-party.txt`} target="_blank" rel="noreferrer">tác giả hình và giấy phép</a>.
          </p>
        </div>
      </div>
    </div>,
    document.body,
  );
};

/** Settings row: the theme in use and the way to change it */
export const CurrentTheme: React.FC = () => {
  const { look, custom } = useTheme();
  const [open, setOpen] = useState<Tab>();
  const close = useCallback(() => setOpen(undefined), []);
  return (
    <>
      <div className="look-now">
        {look && <LookArt look={look} accent={custom.accent} />}
        <div>
          <b>{look?.name || 'Chưa chọn theme'}</b>
          <small>{look ? look.series || SOURCES[look.source].name : 'Anime, game, neon, tận thế...'}</small>
        </div>
        <button type="button" className="btn btn-secondary btn-sm" onClick={() => setOpen('backgrounds')}>Hình nền</button>
        <button type="button" className="btn btn-primary btn-sm" onClick={() => setOpen('themes')}>{look ? 'Đổi theme' : 'Chọn theme'}</button>
      </div>
      {open && <ThemePicker start={open} onClose={close} />}
    </>
  );
};
