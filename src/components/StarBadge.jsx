import './StarBadge.css';

/**
 * amount — текущий баланс (earned + purchased - spent). Купленные звёзды НЕ влияют на рейтинг,
 * но тратятся вместе с заработанными — поэтому бейдж показывает именно баланс, а earned
 * показывается отдельно (на рейтинге/в кабинете), а не здесь.
 */
export default function StarBadge({ amount, title }) {
  return (
    <span className="star-badge" title={title}>
      <span aria-hidden="true">⭐</span>
      {amount}
    </span>
  );
}
