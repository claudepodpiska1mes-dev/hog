import { HashRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext.jsx';
import { RequireAuth, RequireStudent, RequireAdmin } from './components/RouteGuards.jsx';
import AppLayout from './components/AppLayout.jsx';
import Landing from './pages/Landing.jsx';
import Login from './pages/Login.jsx';
import Cabinet from './pages/Cabinet.jsx';
import Sorting from './pages/Sorting.jsx';
import Challenges from './pages/Challenges.jsx';
import ChallengeView from './pages/ChallengeView.jsx';
import Leaderboard from './pages/Leaderboard.jsx';
import History from './pages/History.jsx';
import Profile from './pages/Profile.jsx';
import Shop from './pages/Shop.jsx';
import Minigames from './pages/Minigames.jsx';
import MinigamePlay from './pages/MinigamePlay.jsx';
import More from './pages/More.jsx';
import AdminLayout from './admin/AdminLayout.jsx';
import AdminEvent from './admin/AdminEvent.jsx';
import AdminPlayers from './admin/AdminPlayers.jsx';
import AdminSorting from './admin/AdminSorting.jsx';
import AdminChallenges from './admin/AdminChallenges.jsx';
import AdminChallengeEditor from './admin/AdminChallengeEditor.jsx';
import AdminMinigames from './admin/AdminMinigames.jsx';
import AdminShop from './admin/AdminShop.jsx';
import AdminStats from './admin/AdminStats.jsx';
import AdminAdmins from './admin/AdminAdmins.jsx';

// HashRouter — обязателен для GitHub Pages (там нет серверной маршрутизации).
export default function App() {
  return (
    <HashRouter>
      <AuthProvider>
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route path="/login" element={<Login />} />

          <Route element={<RequireAuth />}>
            <Route element={<RequireStudent />}>
              <Route path="/sorting" element={<Sorting />} />
              <Route element={<AppLayout />}>
                <Route path="/cabinet" element={<Cabinet />} />
                <Route path="/challenges" element={<Challenges />} />
                <Route path="/challenges/:id" element={<ChallengeView />} />
                <Route path="/minigames" element={<Minigames />} />
                <Route path="/minigames/:id" element={<MinigamePlay />} />
                <Route path="/shop" element={<Shop />} />
                <Route path="/leaderboard" element={<Leaderboard />} />
                <Route path="/history" element={<History />} />
                <Route path="/profile" element={<Profile />} />
                <Route path="/more" element={<More />} />
              </Route>
            </Route>

            <Route element={<RequireAdmin />}>
              <Route element={<AdminLayout />}>
                <Route path="/admin" element={<Navigate to="/admin/event" replace />} />
                <Route path="/admin/event" element={<AdminEvent />} />
                <Route path="/admin/players" element={<AdminPlayers />} />
                <Route path="/admin/sorting" element={<AdminSorting />} />
                <Route path="/admin/challenges" element={<AdminChallenges />} />
                <Route path="/admin/challenges/:id" element={<AdminChallengeEditor />} />
                <Route path="/admin/minigames" element={<AdminMinigames />} />
                <Route path="/admin/shop" element={<AdminShop />} />
                <Route path="/admin/stats" element={<AdminStats />} />
                <Route path="/admin/admins" element={<AdminAdmins />} />
              </Route>
            </Route>
          </Route>
        </Routes>
      </AuthProvider>
    </HashRouter>
  );
}
