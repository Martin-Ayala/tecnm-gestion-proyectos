import { useEffect, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';

export const ProtectedRoute = ({ children, rolesPermitidos }) => {
  const { user, loading, refreshUser } = useAuth();
  const [verificando, setVerificando] = useState(false);

  const cuentaEliminada = Boolean(user && (user.perfilInexistente || !user.rol));

  useEffect(() => {
    if (cuentaEliminada) {
      supabase.auth.signOut();
    }
  }, [cuentaEliminada]);

  const handleVerificar = async () => {
    setVerificando(true);
    await refreshUser();
    setVerificando(false);
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <p className="text-slate-500 font-medium">Verificando credenciales...</p>
      </div>
    );
  }

  if (!user) return <Navigate to="/" replace />;

  if (cuentaEliminada) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <p className="text-slate-500 font-medium">Tu cuenta ya no se encuentra activa. Cerrando sesión...</p>
      </div>
    );
  }

  if (user.estado_cuenta === 'Pendiente') {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="bg-white max-w-md w-full rounded-2xl border border-amber-200 shadow-lg p-8 text-center space-y-4">
          <div className="w-16 h-16 mx-auto rounded-full bg-amber-100 text-amber-600 flex items-center justify-center text-3xl">
            ⏳
          </div>
          <h2 className="text-2xl font-bold text-slate-800">Solicitud en Revisión</h2>
          <p className="text-sm text-slate-600 leading-relaxed">
            Hola <b>{user.nombre_completo || user.email}</b>, tu registro como <b>Docente / Investigador</b> fue recibido correctamente y está pendiente de aprobación por un Administrador.
          </p>
          <div className="pt-2 flex flex-col gap-2.5">
            <button
              type="button"
              onClick={handleVerificar}
              disabled={verificando}
              className="w-full bg-blue-600 hover:bg-blue-700 text-white font-semibold py-2.5 rounded-lg text-sm transition-colors disabled:opacity-50"
            >
              {verificando ? 'Verificando...' : '🔄 Verificar si ya fui aprobado'}
            </button>
            <Link
              to="/"
              className="w-full bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold py-2.5 rounded-lg text-sm transition-colors"
            >
              Ir al Inicio Público
            </Link>
            <button
              type="button"
              onClick={handleLogout}
              className="w-full text-red-600 hover:bg-red-50 font-semibold py-2 rounded-lg text-xs transition-colors"
            >
              Cerrar Sesión
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (user.estado_cuenta === 'Rechazado') {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="bg-white max-w-md w-full rounded-2xl border border-red-200 shadow-lg p-8 text-center space-y-4">
          <div className="w-16 h-16 mx-auto rounded-full bg-red-100 text-red-600 flex items-center justify-center text-3xl">
            🚫
          </div>
          <h2 className="text-2xl font-bold text-slate-800">Solicitud Rechazada</h2>
          <p className="text-sm text-slate-600 leading-relaxed">
            Tu solicitud de registro como <b>Docente / Investigador</b> no fue aprobada por la Administración. Si consideras que es un error, comunícate con Posgrado e Investigación.
          </p>
          <div className="pt-2 flex flex-col gap-2.5">
            <Link
              to="/"
              className="w-full bg-slate-800 hover:bg-slate-900 text-white font-semibold py-2.5 rounded-lg text-sm transition-colors"
            >
              Ir al Inicio Público
            </Link>
            <button
              type="button"
              onClick={handleLogout}
              className="w-full bg-red-50 hover:bg-red-100 text-red-700 font-semibold py-2 rounded-lg text-sm transition-colors"
            >
              Cerrar Sesión
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (rolesPermitidos && !rolesPermitidos.includes(user.rol)) {
    return <Navigate to="/dashboard" replace />;
  }

  return children;
};