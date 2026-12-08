# Sistema de Gestión de Proyectos — TecNM Campus Felipe Carrillo Puerto

Plataforma web para la publicación, postulación, seguimiento y evaluación de **proyectos de investigación y residencias profesionales** del **Tecnológico Nacional de México Campus Felipe Carrillo Puerto** (Departamento de Posgrado e Investigación).

---

## Características principales

### Roles y permisos
- **Visitante público (sin sesión):**
  - Explora el catálogo de proyectos activos, filtra por carrera/modalidad/búsqueda y consulta convocatorias oficiales con visor PDF integrado.
  - Visualiza únicamente datos públicos (cupos ocupados y nombre del asesor).
- **Estudiante:**
  - Se postula a proyectos en estado **Activo** adjuntando carta de motivos y carta de solicitud (PDF hasta 10 MB o enlace externo), con opción a reintento si es rechazado.
  - Descarga su **Carta de Aceptación** (incluso cuando el proyecto finaliza).
  - Sube avances y reportes oficiales (*Preliminar*, *Final*, *Avance Libre*) y consulta calificaciones y retroalimentación del docente.
  - Administra su perfil (semestre, habilidades, portafolio, teléfono, avatar WebP optimizado) y solicita corrección de datos escolares.
- **Docente / Investigador:**
  - Al registrarse queda en estado `Pendiente` hasta ser aprobado por un Administrador.
  - Crea, edita y administra sus proyectos (hasta 10 cupos, carreras destino, modalidad y protocolo oficial PDF).
  - Revisa postulaciones, acepta/rechaza residentes (con validación de cupos en frontend y base de datos), sube cartas de aceptación y evalúa entregables mediante modal de calificación (`0–100`) y retroalimentación.
- **Administrador:**
  - **Centro de Control Institucional:** directorio de usuarios, cambio de roles, edición de datos oficiales y eliminación completa de cuentas (`public.usuarios` + `auth.users` + avatar vía Edge Function).
  - **Aprobación de Docentes:** bandeja para aprobar, rechazar o reconsiderar nuevos registros de investigadores.
  - **Modo Edición Global:** intervención de proyectos y auditoría global de postulaciones.
  - **Soporte, Convocatorias y Comunicados:** gestión de tickets de corrección, publicación/borrado de convocatorias PDF, exportación CSV y avisos oficiales en tiempo real.

---

## Stack tecnológico

- **Frontend:** React 19, Vite 8, React Router v7 (code-splitting con `React.lazy`), Tailwind CSS v3, Recharts.
- **Backend / BaaS:** Supabase (PostgreSQL 17, Auth, Row Level Security, Storage, Realtime y Edge Functions en Deno).
- **Despliegue:** Vercel (con `vercel.json` para SPA rewrites).

---

## Estructura del proyecto

```text
├── public/                     # Activos estáticos (favicon)
├── src/
│   ├── components/
│   │   ├── AdminPanel.jsx      # Centro de control (Admin e Investigador)
│   │   ├── NotificacionesBell.jsx # Campana de notificaciones en tiempo real
│   │   └── ProtectedRoute.jsx  # Guardia de rutas, roles y estado_cuenta
│   ├── context/
│   │   ├── AuthContext.jsx     # Sesión, perfil, refreshUser y revalidación
│   │   └── ToastContext.jsx    # Notificaciones flotantes (toasts)
│   ├── lib/
│   │   ├── fileValidation.js   # Validación de archivos PDF (máx. 10 MB)
│   │   └── supabase.js         # Cliente Supabase
│   └── pages/
│       ├── Home.jsx            # Catálogo público y banner de convocatorias
│       ├── Login.jsx           # Inicio de sesión y registro por rol
│       ├── RecuperarPassword.jsx
│       ├── ActualizarPassword.jsx
│       ├── Dashboard.jsx       # Métricas, gráficas y gestión de proyectos
│       ├── ProyectoDetalle.jsx # Detalle, postulación, cartas y entregables
│       ├── Convocatorias.jsx   # Visor y administración de convocatorias PDF
│       ├── Directorio.jsx      # Directorio institucional
│       └── Perfil.jsx          # Perfil personal, avatar y métricas
└── supabase/
    └── functions/
        └── eliminar-usuario/   # Edge Function para borrado completo en Auth + BD
```

---

## Instalación y desarrollo local

1. **Clonar e instalar dependencias:**
   ```bash
   git clone https://github.com/Martin-Ayala/tecnm-gestion-proyectos.git
   cd tecnm-gestion-proyectos
   npm install
   ```

2. **Configurar variables de entorno:**
   Crea un archivo `.env` en la raíz del proyecto con las credenciales públicas de tu proyecto de Supabase:
   ```env
   VITE_SUPABASE_URL=https://tu-proyecto.supabase.co
   VITE_SUPABASE_ANON_KEY=tu-anon-key
   ```

3. **Ejecutar en desarrollo:**
   ```bash
   npm run dev
   ```

4. **Verificar linter y compilación de producción:**
   ```bash
   npm run lint
   npm run build
   ```

---

## Seguridad y base de datos (Supabase)

- **RLS habilitado en todas las tablas** (`usuarios`, `proyectos`, `postulaciones`, `tareas_entregables`, `notificaciones`, `convocatorias`) y en los buckets de Storage (`documentos`, `avatares`).
- Funciones auxiliares de autorización en esquema `private` (`private.es_admin()`, `private.mi_rol()`, `private.mi_estado_cuenta()`) con `SET search_path = ''`, no expuestas en la API pública.
- **Protección contra concurrencia:** trigger `BEFORE INSERT OR UPDATE` en `postulaciones` con bloqueo `FOR UPDATE` sobre el proyecto para impedir exceder `cupos_requeridos` ante clics simultáneos.
- **Edge Function `eliminar-usuario`:** requiere JWT válido de un `Administrador` activo y elimina el avatar en Storage, el perfil en `public.usuarios` y la cuenta en `auth.users`.
