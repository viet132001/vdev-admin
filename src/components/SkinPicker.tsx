import React, { useRef, useState } from 'react';
import { Check, ImagePlus } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import { SKINS } from '../theme/skins';
import { IMAGE_TYPES, MAX_SHOW } from '../theme/scene';
import { getErrorMessage } from '../services/api';

/** Full looks plus the background picture. Every click applies at once and is saved in this browser. */
export const SkinPicker: React.FC = () => {
  const { skin, setCustom, scene, setScene, ownImage, uploadImage } = useTheme();
  const file = useRef<HTMLInputElement>(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const own = scene.source === 'own' && !!ownImage;
  const shown = own || (scene.source !== 'none' && !!skin);

  const onFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = e.target.files?.[0];
    e.target.value = '';
    if (!picked) return;
    setSaving(true);
    setError('');
    try { await uploadImage(picked); } catch (err) { setError(getErrorMessage(err, 'Không dùng được ảnh này')); } finally { setSaving(false); }
  };

  return (
    <div className="skin-picker">
      <div className="pal-heading">Theme trọn bộ</div>
      <div className="skin-grid">
        {SKINS.map((s) => (
          <button key={s.id} type="button" className="skin-card" aria-pressed={skin === s.id}
            onClick={() => { setCustom({ id: s.id }); if (scene.source === 'none') setScene({ ...scene, source: 'theme' }); }}>
            <img src={s.scene} alt="" />
            <span>{s.name}{skin === s.id && <Check size={14} />}</span>
          </button>
        ))}
      </div>
      <div className="pal-heading">Hình nền</div>
      <div className="skin-scene">
        {skin && <button type="button" className="pal-default" aria-pressed={shown && !own} onClick={() => setScene({ ...scene, source: 'theme' })}>Theo theme</button>}
        {ownImage && (
          <button type="button" className="pal-default" aria-pressed={own} onClick={() => setScene({ ...scene, source: 'own' })}>
            <img src={ownImage} alt="" /> Ảnh của tôi
          </button>
        )}
        <button type="button" className="pal-default" disabled={saving} onClick={() => file.current?.click()}>
          <ImagePlus size={15} /> {saving ? 'Đang xử lý...' : ownImage ? 'Đổi ảnh' : 'Tải ảnh lên'}
        </button>
        <button type="button" className="pal-default" aria-pressed={!shown} onClick={() => setScene({ ...scene, source: 'none' })}>Không hình</button>
        <input ref={file} type="file" accept={IMAGE_TYPES.join(',')} hidden onChange={onFile} />
      </div>
      {shown && (
        <label className="skin-show">
          Độ rõ
          <input type="range" min={10} max={MAX_SHOW} step={5} value={scene.show} onChange={(e) => setScene({ ...scene, show: Number(e.target.value) })} />
          <b>{scene.show}%</b>
        </label>
      )}
      {error && <div role="alert" className="skin-error">{error}</div>}
    </div>
  );
};
