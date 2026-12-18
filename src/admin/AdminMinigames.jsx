import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase.js';
import GoldButton from '../components/GoldButton.jsx';
import './AdminMinigames.css';

const KINDS = [
  { value: 'memory', label: 'Магическая память' },
  { value: 'potions', label: 'Зельеварение' },
  { value: 'symbols', label: 'Тайные символы' },
  { value: 'artifacts', label: 'Поиск артефактов' },
  { value: 'spells', label: 'Заклинания' },
  { value: 'chess', label: 'Волшебные шахматы' },
];

const CONFIG_HINTS = {
  memory: '{"pairs": 8, "symbols_set": ["🦉","🐍","🦁", ...]}',
  potions: '{"recipe_length": 4, "ingredients": ["Хвост саламандры", "Сушёная поганка", ...]}',
  symbols: '{"cipher": "caesar", "messages": ["Текст для шифровки", ...], "shift": 5}',
  artifacts: '{"zones": ["Библиотека", "Подземелья", ...], "items_to_find": 3}',
  spells: '{"rounds": 3, "spells": [{"name":"...","incantation":"...","description":"..."}]}',
  chess: 'Для шахмат config не используется — задачи добавляются отдельно ниже, после создания.',
};

const EMPTY_FORM = {
  kind: 'memory',
  title: '',
  description: '',
  time_limit_sec: '',
  max_attempts: 3,
  reward: 15,
  allow_repeat_reward: false,
  config: '',
};

export default function AdminMinigames() {
  const [games, setGames] = useState(null);
  const [error, setError] = useState('');
  const [form, setForm] = useState(EMPTY_FORM);
  const [editingConfig, setEditingConfig] = useState({}); // {[gameId]: configText}

  const load = useCallback(async () => {
    const { data, error: err } = await supabase.from('minigames').select('*').order('position');
    if (err) {
      setError('Не удалось загрузить мини-игры.');
      return;
    }
    setGames(data);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  function parseConfig(text) {
    if (!text.trim()) return {};
    try {
      return JSON.parse(text);
    } catch {
      return null;
    }
  }

  async function addGame(e) {
    e.preventDefault();
    if (!form.title.trim()) return;
    const config = parseConfig(form.config);
    if (config === null) {
      setError('config должен быть корректным JSON (или пустым полем).');
      return;
    }
    const { error: err } = await supabase.from('minigames').insert({
      kind: form.kind,
      title: form.title,
      description: form.description,
      time_limit_sec: form.time_limit_sec ? Number(form.time_limit_sec) : null,
      max_attempts: form.max_attempts,
      reward: form.reward,
      allow_repeat_reward: form.allow_repeat_reward,
      config,
      position: (games?.length ?? 0) + 1,
    });
    if (err) setError('Не удалось добавить мини-игру.');
    else {
      setForm(EMPTY_FORM);
      setError('');
      load();
    }
  }

  async function saveConfig(gameId) {
    const config = parseConfig(editingConfig[gameId] ?? '');
    if (config === null) {
      setError('config должен быть корректным JSON.');
      return;
    }
    const { error: err } = await supabase.from('minigames').update({ config }).eq('id', gameId);
    if (err) setError('Не удалось сохранить настройки.');
    else {
      setError('');
      load();
    }
  }

  async function toggleEnabled(g) {
    await supabase.from('minigames').update({ is_enabled: !g.is_enabled }).eq('id', g.id);
    load();
  }

  async function deleteGame(id) {
    if (!window.confirm('Удалить мини-игру?')) return;
    await supabase.from('minigames').delete().eq('id', id);
    load();
  }

  if (!games) return <p>{error || 'Загрузка…'}</p>;

  return (
    <div className="admin-minigames">
      <h1>Мини-игры</h1>
      <p className="admin-minigames__note">
        Все 6 видов реализованы (сервер + фронтенд). Включай игру после того, как задашь
        config — для памяти/зелий/символов/артефактов/заклинаний это JSON ниже, для шахмат —
        задачи (FEN + решение) добавляются отдельно, после создания игры.
      </p>
      {error && <p className="admin-minigames__error">{error}</p>}

      <form onSubmit={addGame} className="admin-minigames__form">
        <select value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value })}>
          {KINDS.map((k) => <option key={k.value} value={k.value}>{k.label}</option>)}
        </select>
        <input placeholder="Название" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
        <input placeholder="Описание" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
        <input placeholder="Лимит времени, сек (необязательно)" type="number" value={form.time_limit_sec} onChange={(e) => setForm({ ...form, time_limit_sec: e.target.value })} />
        <input placeholder="Попыток" type="number" value={form.max_attempts} onChange={(e) => setForm({ ...form, max_attempts: Number(e.target.value) })} />
        <input placeholder="Награда ⭐" type="number" value={form.reward} onChange={(e) => setForm({ ...form, reward: Number(e.target.value) })} />
        <label className="admin-minigames__checkbox">
          <input type="checkbox" checked={form.allow_repeat_reward} onChange={(e) => setForm({ ...form, allow_repeat_reward: e.target.checked })} />
          Награда за каждую успешную попытку
        </label>
        {form.kind !== 'chess' && (
          <textarea
            className="admin-minigames__config"
            rows={3}
            placeholder={CONFIG_HINTS[form.kind]}
            value={form.config}
            onChange={(e) => setForm({ ...form, config: e.target.value })}
          />
        )}
        <GoldButton type="submit">Добавить</GoldButton>
      </form>

      <ul className="admin-minigames__list">
        {games.map((g) => (
          <li key={g.id} className="admin-minigames__game">
            <div className="admin-minigames__game-head">
              <div>
                <strong>{g.title}</strong> — {KINDS.find((k) => k.value === g.kind)?.label} · {g.reward} ⭐ · {g.max_attempts} попыток
                {g.is_enabled ? ' · включена' : ' · выключена'}
              </div>
              <div className="admin-minigames__actions">
                <GoldButton size="sm" variant="secondary" onClick={() => toggleEnabled(g)}>
                  {g.is_enabled ? 'Выключить' : 'Включить'}
                </GoldButton>
                <GoldButton size="sm" variant="danger" onClick={() => deleteGame(g.id)}>Удалить</GoldButton>
              </div>
            </div>

            {g.kind === 'chess' ? (
              <ChessPuzzles minigameId={g.id} />
            ) : (
              <div className="admin-minigames__config-edit">
                <textarea
                  rows={3}
                  defaultValue={JSON.stringify(g.config ?? {}, null, 2)}
                  onChange={(e) => setEditingConfig((prev) => ({ ...prev, [g.id]: e.target.value }))}
                />
                <GoldButton size="sm" variant="secondary" onClick={() => saveConfig(g.id)}>Сохранить config</GoldButton>
              </div>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

function ChessPuzzles({ minigameId }) {
  const [puzzles, setPuzzles] = useState(null);
  const [fen, setFen] = useState('');
  const [mateIn, setMateIn] = useState(1);
  const [moves, setMoves] = useState('');
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    const { data } = await supabase.from('minigame_puzzles').select('*').eq('minigame_id', minigameId);
    setPuzzles(data ?? []);
  }, [minigameId]);

  useEffect(() => {
    load();
  }, [load]);

  async function addPuzzle(e) {
    e.preventDefault();
    const solutionMoves = moves.split(',').map((m) => m.trim()).filter(Boolean);
    if (!fen.trim() || solutionMoves.length === 0) return;
    const { error: err } = await supabase.from('minigame_puzzles').insert({
      minigame_id: minigameId,
      data: { fen: fen.trim(), mate_in: Number(mateIn), solution_moves: solutionMoves },
      is_active: true,
    });
    if (err) setError('Не удалось добавить задачу.');
    else {
      setFen('');
      setMoves('');
      setError('');
      load();
    }
  }

  async function toggleActive(p) {
    await supabase.from('minigame_puzzles').update({ is_active: !p.is_active }).eq('id', p.id);
    load();
  }

  async function remove(id) {
    await supabase.from('minigame_puzzles').delete().eq('id', id);
    load();
  }

  return (
    <div className="chess-puzzles">
      <h3>Задачи «мат в N»</h3>
      {error && <p className="admin-minigames__error">{error}</p>}
      <form onSubmit={addPuzzle} className="chess-puzzles__form">
        <input placeholder="FEN" value={fen} onChange={(e) => setFen(e.target.value)} />
        <input type="number" min={1} placeholder="Мат в N" value={mateIn} onChange={(e) => setMateIn(e.target.value)} />
        <input placeholder="Ходы решения через запятую, напр. e1e8" value={moves} onChange={(e) => setMoves(e.target.value)} />
        <GoldButton type="submit">Добавить задачу</GoldButton>
      </form>
      <ul>
        {puzzles?.map((p) => (
          <li key={p.id}>
            <code>{p.data.fen}</code> — мат в {p.data.mate_in}, решение: {p.data.solution_moves.join(', ')}
            <GoldButton size="sm" variant="secondary" onClick={() => toggleActive(p)}>
              {p.is_active ? 'Выключить' : 'Включить'}
            </GoldButton>
            <GoldButton size="sm" variant="danger" onClick={() => remove(p.id)}>Удалить</GoldButton>
          </li>
        ))}
      </ul>
    </div>
  );
}
