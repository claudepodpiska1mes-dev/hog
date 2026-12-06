import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase.js';
import GoldButton from '../components/GoldButton.jsx';
import './AdminShop.css';

export default function AdminShop() {
  const [packages, setPackages] = useState(null);
  const [requests, setRequests] = useState(null);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState(null);

  const load = useCallback(async () => {
    const [{ data: pkgs, error: pkgErr }, { data: reqs, error: reqErr }] = await Promise.all([
      supabase.from('shop_packages').select('*').order('position'),
      supabase
        .from('purchase_requests')
        .select('id, stars, price, status, created_at, profiles:user_id(display_name, login)')
        .eq('status', 'pending')
        .order('created_at'),
    ]);
    if (pkgErr || reqErr) {
      setError('Не удалось загрузить магазин.');
      return;
    }
    setPackages(pkgs);
    setRequests(reqs);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function updatePackage(id, patch) {
    setError('');
    const { error: err } = await supabase.from('shop_packages').update(patch).eq('id', id);
    if (err) setError('Не удалось сохранить пакет.');
    else load();
  }

  async function review(id, approve) {
    setBusyId(id);
    setError('');
    try {
      const { error: err } = await supabase.rpc('admin_review_purchase', { p_request_id: id, p_approve: approve });
      if (err) throw err;
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  }

  if (!packages) return <p>{error || 'Загрузка…'}</p>;

  return (
    <div className="admin-shop">
      <h1>Магазин звёзд</h1>
      {error && <p className="admin-shop__error">{error}</p>}

      <section>
        <h2>Пакеты</h2>
        <div className="admin-shop__table-wrap">
          <table className="admin-shop__table">
            <thead>
              <tr><th>Звёзды</th><th>Цена</th><th>Валюта</th><th>Активен</th></tr>
            </thead>
            <tbody>
              {packages.map((pkg) => (
                <tr key={pkg.id}>
                  <td>{pkg.stars}</td>
                  <td>
                    <input
                      type="number"
                      defaultValue={pkg.price}
                      onBlur={(e) => updatePackage(pkg.id, { price: Number(e.target.value) })}
                    />
                  </td>
                  <td>
                    <input
                      type="text"
                      defaultValue={pkg.currency ?? ''}
                      placeholder="например, RUB"
                      onBlur={(e) => updatePackage(pkg.id, { currency: e.target.value || null })}
                    />
                  </td>
                  <td>
                    <input
                      type="checkbox"
                      checked={pkg.is_active}
                      onChange={(e) => updatePackage(pkg.id, { is_active: e.target.checked })}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section>
        <h2>Заявки на подтверждение {requests ? `(${requests.length})` : ''}</h2>
        {requests?.length === 0 && <p>Нет новых заявок.</p>}
        <ul className="admin-shop__requests">
          {requests?.map((r) => (
            <li key={r.id}>
              <span>{r.profiles?.display_name} ({r.profiles?.login}) — {r.stars} ⭐ за {r.price}</span>
              <div className="admin-shop__request-actions">
                <GoldButton disabled={busyId === r.id} onClick={() => review(r.id, true)}>Подтвердить</GoldButton>
                <GoldButton variant="secondary" disabled={busyId === r.id} onClick={() => review(r.id, false)}>Отклонить</GoldButton>
              </div>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
