import { useAuth } from '../context/AuthContext.jsx';
import { HOUSES } from '../lib/houses.js';
import Parchment from '../components/Parchment.jsx';
import HouseCrest from '../components/HouseCrest.jsx';
import GoldButton from '../components/GoldButton.jsx';
import './Profile.css';

export default function Profile() {
  const { profile, signOut } = useAuth();

  return (
    <div className="profile container fade-in">
      <h1 className="profile__title">Профиль</h1>
      <Parchment className="profile__card">
        {profile.house && <HouseCrest house={profile.house} size="lg" />}
        <dl className="profile__fields">
          <div>
            <dt>Имя</dt>
            <dd>{profile.display_name}</dd>
          </div>
          <div>
            <dt>Логин</dt>
            <dd>{profile.login}</dd>
          </div>
          <div>
            <dt>Факультет</dt>
            <dd>{profile.house ? HOUSES[profile.house]?.nameRu : 'Пока не распределён'}</dd>
          </div>
        </dl>
      </Parchment>
      <p className="profile__hint">Сброс пароля — через администратора мероприятия.</p>
      <GoldButton variant="secondary" onClick={signOut}>Выйти</GoldButton>
    </div>
  );
}
