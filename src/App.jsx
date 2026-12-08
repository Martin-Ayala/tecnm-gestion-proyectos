import { Suspense, lazy } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import { ProtectedRoute } from './components/ProtectedRoute';
import Home from './pages/Home';

const Dashboard = lazy(() => import('./pages/Dashboard'));
const Login = lazy(() => import('./pages/Login'));
const ProyectoDetalle = lazy(() => import('./pages/ProyectoDetalle'));
const RecuperarPassword = lazy(() => import('./pages/RecuperarPassword'));
const ActualizarPassword = lazy(() => import('./pages/ActualizarPassword'));
const Perfil = lazy(() => import('./pages/Perfil'));
const Directorio = lazy(() => import('./pages/Directorio'));
const Convocatorias = lazy(() => import('./pages/Convocatorias'));

const CargandoPagina = () => (
  <div className="min-h-screen bg-slate-50 flex items-center justify-center">
    <p className="text-slate-500 font-medium">Cargando vista...</p>
  </div>
);

export default function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <BrowserRouter>
          <Suspense fallback={<CargandoPagina />}>
            <Routes>
              <Route path="/" element={<Home />} />
              <Route path="/login" element={<Login />} />
              <Route path="/recuperar-password" element={<RecuperarPassword />} />
              <Route path="/actualizar-password" element={<ActualizarPassword />} />
              <Route path="/proyecto/:id" element={<ProyectoDetalle />} />
              <Route path="/convocatorias" element={<Convocatorias />} />

              <Route path="/perfil" element={
                <ProtectedRoute>
                  <Perfil />
                </ProtectedRoute>
              } />

              <Route path="/directorio" element={
                <ProtectedRoute>
                  <Directorio />
                </ProtectedRoute>
              } />

              <Route path="/dashboard" element={
                <ProtectedRoute>
                  <Dashboard />
                </ProtectedRoute>
              } />

              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Suspense>
        </BrowserRouter>
      </AuthProvider>
    </ToastProvider>
  );
}