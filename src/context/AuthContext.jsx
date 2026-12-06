import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { supabase, loginToEmail, isSupabaseConfigured } from '../lib/supabase.js';

const AuthContext = createContext(null);

async function fetchProfile(userId) {
  const { data, error } = await supabase
    .from('profiles')
    .select('id, login, display_name, role, house, sorting_allowed, is_blocked')
    .eq('id', userId)
    .single();
  if (error) throw error;
  return data;
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadProfile = useCallback(async (nextUser) => {
    if (!nextUser) {
      setProfile(null);
      return;
    }
    try {
      setProfile(await fetchProfile(nextUser.id));
    } catch {
      setProfile(null);
    }
  }, []);

  useEffect(() => {
    if (!isSupabaseConfigured) {
      setLoading(false);
      return;
    }

    let active = true;

    supabase.auth.getSession().then(async ({ data }) => {
      if (!active) return;
      const nextUser = data.session?.user ?? null;
      setUser(nextUser);
      await loadProfile(nextUser);
      if (active) setLoading(false);
    });

    const { data: subscription } = supabase.auth.onAuthStateChange(async (_event, session) => {
      const nextUser = session?.user ?? null;
      setUser(nextUser);
      await loadProfile(nextUser);
    });

    return () => {
      active = false;
      subscription.subscription.unsubscribe();
    };
  }, [loadProfile]);

  const signInWithLogin = useCallback(async (login, password) => {
    if (!isSupabaseConfigured) {
      throw new Error('backend_not_configured');
    }
    const { error } = await supabase.auth.signInWithPassword({
      email: loginToEmail(login),
      password,
    });
    if (error) throw error;
  }, []);

  const signOut = useCallback(async () => {
    await supabase.auth.signOut();
    setUser(null);
    setProfile(null);
  }, []);

  const refreshProfile = useCallback(() => loadProfile(user), [loadProfile, user]);

  // Синхронизация с внешней системой (DOM): акцент темы переключается по факультету везде,
  // где используются --accent-500/--accent-300 (см. houses.css).
  useEffect(() => {
    if (profile?.house) {
      document.body.dataset.house = profile.house;
    } else {
      delete document.body.dataset.house;
    }
  }, [profile?.house]);

  const value = useMemo(
    () => ({ user, profile, loading, signInWithLogin, signOut, refreshProfile, isSupabaseConfigured }),
    [user, profile, loading, signInWithLogin, signOut, refreshProfile],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth должен вызываться внутри <AuthProvider>');
  return ctx;
}
