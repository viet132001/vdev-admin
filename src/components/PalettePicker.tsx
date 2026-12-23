import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Check, X } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import { ACCENTS, PALETTES, paletteVars, type Palette } from '../theme/palettes';

const GROUPS = [
  { label: 'Nền tối', items: PALETTES.filter((p) => p.dark) },
  { label: 'Nền sáng', items: PALETTES.filter((p) => !p.dark) },
];

const Preview: React.FC<{ palette: Palette; accent?: string }> = ({ palette, accent }) => {
  const v = paletteVars(palette, accent);
  return (
    <span className="pal-preview" style={{ background: v['--bg-app'], borderColor: v['--border-color'] }} aria-hidden="true">
      <span className="pal-side" style={{ background: v['--bg-sidebar'] }} />
      <span className="pal-body" style={{ background: v['--bg-card'] }}>
        <i style={{ width: '70%', background: v['--text-main'] }} />
        <i style={{ width: '45%', background: v['--text-muted'] }} />
        <span className="pal-dots">
          {['--accent', '--link', '--success', '--warning', '--danger'].map((k) => <b key={k} style={{ background: v[k] }} />)}
        </span>
      </span>
    </span>
  );
};

/** Palette and accent popup. A click applies at once and is saved in this browser. */
export const PalettePicker: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const { theme, custom, setCustom } = useTheme();
  const active = theme === 'custom' ? custom : null;
  const ownAccent = !!active?.accent && !ACCENTS.some((a) => a.color === active.accent);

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
    <div
      className="modal-overlay"
      onMouseDown={(e) => { e.stopPropagation(); if (e.target === e.currentTarget) onClose(); }}
    >
      <div className="modal-content" style={{ maxWidth: 720 }} role="dialog" aria-modal="true" aria-label="Chọn màu giao diện">
        <div className="modal-header">
          <h3 style={{ margin: 0 }}>Màu giao diện</h3>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Đóng" autoFocus><X size={18} /></button>
        </div>
        <div className="modal-body flex flex-col gap-4">
          <section>
            <div className="pal-heading">Màu nhấn</div>
            <div className="pal-accents">
              <button type="button" className="pal-default" aria-pressed={!custom.accent} onClick={() => setCustom({ id: custom.id })}>Theo bộ màu</button>
              {ACCENTS.map(({ name, color }) => (
                <button
                  key={color}
                  type="button"
                  className="pal-accent"
                  style={{ background: color }}
                  title={name}
                  aria-label={name}
                  aria-pressed={active?.accent === color}
                  onClick={() => setCustom({ id: custom.id, accent: color })}
                />
              ))}
              <label className={`pal-own ${ownAccent ? 'active' : ''}`}>
                <input
                  type="color"
                  value={custom.accent || PALETTES.find((p) => p.id === custom.id)?.accent}
                  onChange={(e) => setCustom({ id: custom.id, accent: e.target.value })}
                />
                Tự chọn
              </label>
            </div>
          </section>
          {GROUPS.map(({ label, items }) => (
            <section key={label}>
              <div className="pal-heading">{label}</div>
              <div className="pal-grid">
                {items.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    className="pal-card"
                    aria-pressed={active?.id === p.id}
                    onClick={() => setCustom({ ...custom, id: p.id })}
                  >
                    <Preview palette={p} accent={custom.accent} />
                    <span className="pal-name">{p.name}{active?.id === p.id && <Check size={14} />}</span>
                  </button>
                ))}
              </div>
            </section>
          ))}
        </div>
      </div>
    </div>,
    document.body,
  );
};
