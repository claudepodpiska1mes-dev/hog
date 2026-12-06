import Parchment from '../components/Parchment.jsx';
import './ComingSoon.css';

/** Честная заглушка раздела, который ещё не реализован (а не фиктивная "рабочая" страница). */
export default function ComingSoon({ title, description }) {
  return (
    <div className="coming-soon container fade-in">
      <Parchment>
        <h1>{title}</h1>
        <p>{description ?? 'Этот раздел появится на следующих этапах разработки.'}</p>
      </Parchment>
    </div>
  );
}
