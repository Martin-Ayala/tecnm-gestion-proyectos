import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { supabase } from '../lib/supabase';

const AuthContext = createContext({});

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const hasLoadedUser = useRef(false);
  const currentAuthUserRef = useRef(null);

  const fetchUserProfile = useCallback(async (authUser) => {
    currentAuthUserRef.current = authUser || null;

    if (!authUser) {
      hasLoadedUser.current = false;
      setUser(null);
      setLoading(false);
      return;
    }

    // Activa loading solo en el inicio de sesión inicial (sin parpadeos al cambiar de pestaña)
    if (!hasLoadedUser.current) {
      setLoading(true);
    }

    const { data, error } = await supabase
      .from('usuarios')
      .select('*')
      .eq('id', authUser.id)
      .maybeSingle();

    if (error) {
      console.error("Error al obtener perfil:", error);
      setUser(authUser);
    } else if (data) {
      setUser({ ...authUser, ...data, perfilInexistente: false });
    } else {
      setUser({ ...authUser, perfilInexistente: true });
    }

    hasLoadedUser.current = true;
    setLoading(false);
  }, []);

  const refreshUser = useCallback(async () => {
    const { data: { session } } = await supabase.auth.getSession();
    const authUser = session?.user || currentAuthUserRef.current;
    if (authUser) {
      await fetchUserProfile(authUser);
    }
  }, [fetchUserProfile]);

  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      // Desacopla la consulta a BD del callback síncrono de GoTrue
      setTimeout(() => {
        fetchUserProfile(session?.user);
      }, 0);
    });

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible' && currentAuthUserRef.current) {
        fetchUserProfile(currentAuthUserRef.current);
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      subscription.unsubscribe();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [fetchUserProfile]);

  return (
    <AuthContext.Provider value={{ user, loading, refreshUser }}>
      {children}
    </AuthContext.Provider>
  );
};

// eslint-disable-next-line react-refresh/only-export-components
export const useAuth = () => useContext(AuthContext);