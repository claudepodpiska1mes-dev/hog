import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase.js';
import GoldButton from '../components/GoldButton.jsx';
import './AdminEvent.css';

export default function AdminEvent() {
  const [settings, setSettings] = useState(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  async function load() {
    const { data, error: err } = await supabase.from('event_settings').select('*').eq('id', true).single();
    if (err) {
      setError('Не удалось загрузить настройки мероприятия.');
      return;
    }
    setSettings(data);
  }

  useEffect(() => {
    load();
  }, []);

  async function save(patch) {
    setError('');
    setSaving(true);
    const { error: err } = await supabase.from('event_settings').update(patch).eq('id', true);
    if (err) {
      setError('Не удалось сохранить изменения.');
    } else {
      await load();
    }
    setSaving(false);
  }

  if (!settings) return <p>{error || 'Загрузка…'}</p>;

  return (
    <div className="admin-event">
      <h1>Мероприятие</h1>
      {error && <p className="admin-event__error">{error}</p>}

      <section className="admin-event__card">
        <h2>Статус</h2>
        <p>
          Сейчас: <strong>{settings.is_running ? 'запущено' : 'остановлено'}</strong>. Пока остановлено, игроки не
          могут распределяться, отвечать на испытания, покупать подсказки или играть в мини-игры.
        </p>
        <GoldButton disabled={saving} onClick={() => save({ is_running: !settings.is_running })}>
          {settings.is_running ? 'Остановить мероприятие' : 'Запустить мероприятие'}
        </GoldButton>
      </section>

      <section className="admin-event__card">
        <h2>Даты</h2>
        <label>
          Начало
          <input
            type="datetime-local"
            defaultValue={toLocalInput(settings.starts_at)}
            onBlur={(e) => save({ starts_at: e.target.value ? new Date(e.target.value).toISOString() : null })}
          />
        </label>
        <label>
          Конец
          <input
            type="datetime-local"
            defaultValue={toLocalInput(settings.ends_at)}
            onBlur={(e) => save({ ends_at: e.target.value ? new Date(e.target.value).toISOString() : null })}
          />
        </label>
      </section>

      <section className="admin-event__card">
        <h2>Этап</h2>
        <input
          type="text"
          defaultValue={settings.current_stage ?? ''}
          placeholder="например, «Турнир трёх волшебников»"
          onBlur={(e) => save({ current_stage: e.target.value || null })}
        />
      </section>

      <section className="admin-event__card">
        <h2>Рейтинг</h2>
        <label className="admin-event__checkbox">
          <input
            type="checkbox"
            checked={settings.leaderboard_visible}
            onChange={(e) => save({ leaderboard_visible: e.target.checked })}
          />
          Показывать рейтинг игрокам
        </label>
        <GoldButton
          variant="secondary"
          disabled={saving}
          onClick={() => save({ leaderboard_frozen_at: settings.leaderboard_frozen_at ? null : new Date().toISOString() })}
        >
          {settings.leaderboard_frozen_at ? 'Разморозить рейтинг' : 'Заморозить рейтинг сейчас'}
        </GoldButton>
      </section>
    </div>
  );
}

function toLocalInput(isoString) {
  if (!isoString) return '';
  const d = new Date(isoString);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
