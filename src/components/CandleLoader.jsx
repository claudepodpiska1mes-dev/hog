import './CandleLoader.css';

export default function CandleLoader({ label = 'Загрузка…' }) {
  return (
    <div className="candle-loader" role="status" aria-live="polite">
      <span className="candle-loader__flame candle-flicker" aria-hidden="true">🕯️</span>
      <span className="candle-loader__label">{label}</span>
    </div>
  );
}
