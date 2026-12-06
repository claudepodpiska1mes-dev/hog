import { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext.jsx';
import { supabase } from '../lib/supabase.js';
import Parchment from '../components/Parchment.jsx';
import CandleLoader from '../components/CandleLoader.jsx';
import './History.css';

const KIND_LABELS = {
  earned: 'Заработано',
  purchased: 'Куплено',
  spent: 'Потрачено',
  admin: 'От администратора',
};

export default function History() {
  const { profile } = useAuth();
  const [rows, setRows] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    supabase
      .from('star_transactions')
      .select('id, amount, kind, reason, created_at')
      .eq('user_id', profile.id)
      .order('created_at', { ascending: false })
      .then(({ data, error: err }) => {
        if (!active) return;
        if (err) {
          setError('Не удалось загрузить историю.');
          return;
        }
        setRows(data);
      });
    return () => {
      active = false;
    };
  }, [profile.id]);

  if (error) return <div className="container"><Parchment><p>{error}</p></Parchment></div>;
  if (!rows) return <CandleLoader label="Разворачиваем свиток истории…" />;

  return (
    <div className="history container fade-in">
      <h1 className="history__title">История операций</h1>
      {rows.length === 0 && <Parchment><p>Пока нет ни одной операции.</p></Parchment>}
      <ul className="history__list">
        {rows.map((row) => (
          <li key={row.id} className="history__row">
            <div>
              <div className="history__reason">{row.reason || KIND_LABELS[row.kind]}</div>
              <div className="history__date">
                {new Date(row.created_at).toLocaleString('ru-RU', { dateStyle: 'medium', timeStyle: 'short' })}
              </div>
            </div>
            <span className={`history__amount${row.amount >= 0 ? ' history__amount--positive' : ' history__amount--negative'}`}>
              {row.amount >= 0 ? '+' : ''}{row.amount} ⭐
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
