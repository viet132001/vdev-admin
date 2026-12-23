import React, { useCallback, useState } from 'react';
import { Monitor, Moon, Palette, Sun } from 'lucide-react';
import { useTheme, type ThemePref } from '../context/ThemeContext';
import { PalettePicker } from './PalettePicker';

const OPTIONS: { value: ThemePref; label: string; icon: typeof Sun }[] = [
  { value: 'light', label: 'Sáng', icon: Sun },
  { value: 'dark', label: 'Tối', icon: Moon },
  { value: 'system', label: 'Hệ thống', icon: Monitor },
  { value: 'custom', label: 'Tuỳ chỉnh', icon: Palette },
];

/** Segmented control: Sáng / Tối / Hệ thống / Tuỳ chỉnh (the last one opens the palette popup). */
export const ThemeSwitch: React.FC = () => {
  const { theme, setTheme } = useTheme();
  const [picking, setPicking] = useState(false);
  const closePicker = useCallback(() => setPicking(false), []);
  return (
    <>
    <div className="theme-switch" role="radiogroup" aria-label="Giao diện">
      {OPTIONS.map(({ value, label, icon: Icon }) => (
        <button
          key={value}
          type="button"
          role="radio"
          aria-checked={theme === value}
          className={theme === value ? 'active' : ''}
          onClick={() => { setTheme(value); if (value === 'custom') setPicking(true); }}
          title={label}
        >
          <Icon size={14} />
          <span>{label}</span>
        </button>
      ))}
    </div>
    {picking && <PalettePicker onClose={closePicker} />}
    </>
  );
};

/** Single icon button that flips light ↔ dark (auth pages, mobile header). */
export const ThemeToggleButton: React.FC<{ className?: string }> = ({ className }) => {
  const { resolved, setTheme } = useTheme();
  const next = resolved === 'dark' ? 'light' : 'dark';
  const Icon = resolved === 'dark' ? Sun : Moon;
  return (
    <button
      type="button"
      className={`icon-btn theme-toggle-btn ${className || ''}`}
      onClick={() => setTheme(next)}
      aria-label={next === 'dark' ? 'Chuyển sang giao diện tối' : 'Chuyển sang giao diện sáng'}
      title={next === 'dark' ? 'Giao diện tối' : 'Giao diện sáng'}
    >
      <Icon size={18} />
    </button>
  );
};
