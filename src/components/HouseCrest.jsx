import { useState } from 'react';
import { HOUSES } from '../lib/houses.js';
import './HouseCrest.css';

const SIZES = { sm: 40, md: 64, lg: 112 };

/**
 * Герб: houses.crest_url (загружен админом) -> /crests/<house>.png -> /crests/<house>.svg ->
 * щит-заглушка в цветах факультета. Сами гербы не рисуем и не встраиваем в код (CLAUDE.md).
 */
export default function HouseCrest({ house, crestUrl, size = 'md', className = '' }) {
  const info = HOUSES[house];
  const px = SIZES[size] ?? SIZES.md;
  const [stage, setStage] = useState(crestUrl ? 'db' : 'png');

  if (!info) return null;

  const classes = ['house-crest', className].filter(Boolean).join(' ');
  const style = { width: px, height: px };

  if (stage === 'db') {
    return (
      <img
        src={crestUrl}
        alt={`Герб факультета`}
        className={classes}
        style={style}
        onError={() => setStage('png')}
      />
    );
  }
  if (stage === 'png') {
    return (
      <img
        src={`${import.meta.env.BASE_URL}crests/${house}.png`}
        alt={`Герб факультета`}
        className={classes}
        style={style}
        onError={() => setStage('svg')}
      />
    );
  }
  if (stage === 'svg') {
    return (
      <img
        src={`${import.meta.env.BASE_URL}crests/${house}.svg`}
        alt={`Герб факультета`}
        className={classes}
        style={style}
        onError={() => setStage('placeholder')}
      />
    );
  }

  return (
    <div
      className={`${classes} house-crest--placeholder`}
      style={{ ...style, background: info.primary, color: info.secondary }}
      role="img"
      aria-label="Герб факультета (заглушка)"
    >
      {info.initial}
    </div>
  );
}
