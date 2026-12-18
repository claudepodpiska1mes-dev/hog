import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../lib/supabase.js';
import GoldButton from '../components/GoldButton.jsx';
import './AdminChallenges.css';

export default function AdminChallenges() {
  const [categories, setCategories] = useState(null);
  const [challenges, setChallenges] = useState([]);
  const [error, setError] = useState('');
  const [newCatTitle, setNewCatTitle] = useState('');

  const load = useCallback(async () => {
    const [{ data: cats, error: catErr }, { data: chals, error: chalErr }] = await Promise.all([
      supabase.from('challenge_categories').select('*').order('position'),
      supabase.from('challenges').select('id, category_id, title, type, is_open').order('position'),
    ]);
    if (catErr || chalErr) {
      setError('Не удалось загрузить испытания.');
      return;
    }
    setCategories(cats);
    setChallenges(chals);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function addCategory() {
    if (!newCatTitle.trim()) return;
    const slug = newCatTitle.trim().toLowerCase().replace(/[^a-zа-яё0-9]+/gi, '_');
    const position = (categories?.length ?? 0) + 1;
    const { error: err } = await supabase.from('challenge_categories').insert({ title: newCatTitle, slug, position });
    if (err) setError('Не удалось добавить категорию (возможно, такой slug уже есть).');
    else {
      setNewCatTitle('');
      load();
    }
  }

  async function toggleCategoryOpen(cat) {
    await supabase.from('challenge_categories').update({ is_open: !cat.is_open }).eq('id', cat.id);
    load();
  }

  async function deleteCategory(id) {
    if (!window.confirm('Удалить категорию со всеми заданиями?')) return;
    await supabase.from('challenge_categories').delete().eq('id', id);
    load();
  }

  if (!categories) return <p>{error || 'Загрузка…'}</p>;

  return (
    <div className="admin-challenges">
      <h1>Испытания</h1>
      {error && <p className="admin-challenges__error">{error}</p>}

      <div className="admin-challenges__add">
        <input placeholder="Название новой категории" value={newCatTitle} onChange={(e) => setNewCatTitle(e.target.value)} />
        <GoldButton onClick={addCategory}>Добавить категорию</GoldButton>
      </div>

      {categories.map((cat) => (
        <section key={cat.id} className="admin-challenges__category">
          <header>
            <h2>{cat.title}</h2>
            <div className="admin-challenges__category-actions">
              <GoldButton size="sm" variant="secondary" onClick={() => toggleCategoryOpen(cat)}>
                {cat.is_open ? 'Закрыть' : 'Открыть'}
              </GoldButton>
              <GoldButton size="sm" variant="danger" onClick={() => deleteCategory(cat.id)}>Удалить категорию</GoldButton>
            </div>
          </header>
          <ul>
            {challenges.filter((c) => c.category_id === cat.id).map((c) => (
              <li key={c.id}>
                <Link to={`/admin/challenges/${c.id}`}>{c.title}</Link>
                <span className="admin-challenges__type">{c.type}</span>
                <span className={c.is_open ? 'admin-challenges__open' : 'admin-challenges__closed'}>
                  {c.is_open ? 'открыто' : 'закрыто'}
                </span>
              </li>
            ))}
          </ul>
          <Link to={`/admin/challenges/new?category=${cat.id}`} className="admin-challenges__add-link">
            + Новое испытание
          </Link>
        </section>
      ))}
    </div>
  );
}
