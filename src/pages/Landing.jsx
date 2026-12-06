import { useNavigate } from 'react-router-dom';
import GoldButton from '../components/GoldButton.jsx';
import './Landing.css';

export default function Landing() {
  const navigate = useNavigate();

  return (
    <main className="landing fade-in">
      <div className="landing__card">
        <p className="landing__eyebrow">Hogwarts: The Magical Challenge</p>
        <h1 className="landing__title">Добро пожаловать в Хогвартс!</h1>
        <p className="landing__subtitle">Твоё магическое приключение начинается.</p>
        <GoldButton onClick={() => navigate('/login')}>Начать приключение</GoldButton>
      </div>
    </main>
  );
}
