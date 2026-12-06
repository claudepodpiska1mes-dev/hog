import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext.jsx';
import { supabase } from '../lib/supabase.js';
import { translateError } from '../lib/errors.js';
import { useRealtimeRefresh } from '../lib/useRealtimeRefresh.js';
import Parchment from '../components/Parchment.jsx';
import GoldButton from '../components/GoldButton.jsx';
import CandleLoader from '../components/CandleLoader.jsx';
import './Shop.css';

const STATUS_LABELS = {
  pending: 'Ожидает подтверждения',
  approved: 'Подтверждено',
  rejected: 'Отклонено',
};

export default function Shop() {
  const { profile } = useAuth();
  const [packages, setPackages] = useState(null);
  const [requests, setRequests] = useState([]);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState(null);

  const load = useCallback(async () => {
    const [{ data: pkgs, error: pkgErr }, { data: reqs, error: reqErr }] = await Promise.all([
      supabase.from('shop_packages').select('*').order('position'),
      supabase
        .from('purchase_requests')
        .select('id, stars, status, created_at')
        .eq('user_id', profile.id)
        .order('created_at', { ascending: false }),
    ]);
    if (pkgErr || reqErr) {
      setError('Не удалось загрузить магазин.');
      return;
    }
    setPackages(pkgs);
    setRequests(reqs);
  }, [profile.id]);

  useEffect(() => {
    load();
  }, [load]);

  // Админ изменил пакет (цену/активность) или обработал заявку — обновляется само.
  useRealtimeRefresh('shop-page', ['shop_packages', 'purchase_requests'], load);

  async function handleBuy(pkgId) {
    setError('');
    setBusyId(pkgId);
    try {
      const { error: err } = await supabase.rpc('request_purchase', { p_package_id: pkgId });
      if (err) throw err;
      await load();
    } catch (err) {
      setError(translateError(err));
    } finally {
      setBusyId(null);
    }
  }

  if (!packages) return <CandleLoader label="Открываем магазин…" />;

  return (
    <div className="shop container fade-in">
      <h1 className="shop__title">Магазин звёзд</h1>
      <p className="shop__note">Купленные звёзды не влияют на рейтинг — только на то, что можно в игре.</p>

      {error && <Parchment><p>{error}</p></Parchment>}

      {packages.length === 0 ? (
        <Parchment><p>Магазин пока не настроен администратором.</p></Parchment>
      ) : (
        <div className="shop__grid">
          {packages.map((pkg) => (
            <Parchment key={pkg.id} className="shop__package">
              <strong>{pkg.stars} ⭐</strong>
              <span>{pkg.price > 0 ? `${pkg.price} ${pkg.currency ?? ''}` : 'Цена уточняется'}</span>
              <GoldButton disabled={busyId === pkg.id} onClick={() => handleBuy(pkg.id)}>
                {busyId === pkg.id ? 'Отправляем…' : 'Купить'}
              </GoldButton>
            </Parchment>
          ))}
        </div>
      )}

      {requests.length > 0 && (
        <section className="shop__requests">
          <h2>Твои заявки</h2>
          <ul>
            {requests.map((r) => (
              <li key={r.id}>
                {r.stars} ⭐ — <strong>{STATUS_LABELS[r.status]}</strong>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
