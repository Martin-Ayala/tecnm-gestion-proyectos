import { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import { useToast } from '../context/ToastContext';

export default function AdminPanel({ onRefreshProyectos, user }) {
    const toast = useToast();
    const [tabActiva, setTabActiva] = useState('usuarios');

    // Estados para Usuarios
    const [usuarios, setUsuarios] = useState([]);
    const [loadingUsuarios, setLoadingUsuarios] = useState(true);
    const [busquedaUsuario, setBusquedaUsuario] = useState('');
    const [filtroRol, setFiltroRol] = useState('Todos');

    // Estados para Edición de Usuario (Admin)
    const [isEditUserModalOpen, setIsEditUserModalOpen] = useState(false);
    const [usuarioEditando, setUsuarioEditando] = useState(null);
    const [editNombre, setEditNombre] = useState('');
    const [editControl, setEditControl] = useState('');
    const [editCarrera, setEditCarrera] = useState('');
    const [guardandoUsuario, setGuardandoUsuario] = useState(false);

    // Estados para Postulaciones
    const [todasPostulaciones, setTodasPostulaciones] = useState([]);
    const [loadingPostulaciones, setLoadingPostulaciones] = useState(false);

    // Estados para Soporte/Correcciones
    const [reportesSoporte, setReportesSoporte] = useState([]);
    const [loadingSoporte, setLoadingSoporte] = useState(false);

    // Estados para Aviso Global (Solo Admin)
    const [mensajeGlobal, setMensajeGlobal] = useState('');
    const [destinoAviso, setDestinoAviso] = useState('Todos');
    const [enviandoAviso, setEnviandoAviso] = useState(false);

    const esAdmin = user?.rol === 'Administrador';

    const OPCIONES_CARRERAS = [
        "Ingeniería en Sistemas Computacionales",
        "Ingeniería en Gestión Empresarial",
        "Ingeniería Industrial",
        "Ingeniería en Administración",
        "Ingeniería en Industrias Alimentarias"
    ];

    useEffect(() => {
        const cargarDatosIniciales = async () => {
            // 1. Cargar Usuarios
            const { data: dataUsuarios, error: errUsuarios } = await supabase
                .from('usuarios')
                .select('*')
                .order('fecha_registro', { ascending: false });

            if (errUsuarios) console.error('Error cargando usuarios:', errUsuarios);
            else setUsuarios(dataUsuarios || []);
            setLoadingUsuarios(false);

            // 2. Cargar Postulaciones
            setLoadingPostulaciones(true);
            const { data: dataPostulaciones, error: errPostulaciones } = await supabase
                .from('postulaciones')
                .select(`
                  id, estado, fecha_postulacion, documento_kardex_url, id_estudiante,
                  estudiante:usuarios!id_estudiante(nombre_completo, correo_institucional, numero_control, carrera),
                  proyecto:proyectos!id_proyecto(id, titulo, investigador_id, cupos_requeridos, investigador:usuarios!investigador_id(nombre_completo))
                `)
                .order('fecha_postulacion', { ascending: false });

            if (errPostulaciones) console.error('Error cargando postulaciones:', errPostulaciones);
            else {
                const post = esAdmin
                    ? dataPostulaciones
                    : dataPostulaciones.filter(p => p.proyecto?.investigador_id === user?.id);
                setTodasPostulaciones(post || []);
            }
            setLoadingPostulaciones(false);

            // 3. Cargar Reportes de Soporte (Solo Admin)
            if (esAdmin) {
                setLoadingSoporte(true);
                const { data: dataSoporte, error: errSoporte } = await supabase
                    .from('notificaciones')
                    .select('*')
                    .eq('tipo', 'soporte')
                    .order('id', { ascending: false });

                if (errSoporte) {
                    console.error('Error cargando soporte:', errSoporte);
                } else {
                    setReportesSoporte(dataSoporte || []);
                }
                setLoadingSoporte(false);
            }
        };

        cargarDatosIniciales();
    }, [user, esAdmin]);

    // Cambiar rol de un usuario (SOLO ADMIN)
    const handleCambiarRol = async (usuarioId, nuevoRol) => {
        if (!esAdmin) return;
        if (usuarioId === user?.id) {
            toast.warning('No puedes cambiar tu propio rol de Administrador.');
            return;
        }
        const { data, error } = await supabase
            .from('usuarios')
            .update({ rol: nuevoRol })
            .eq('id', usuarioId)
            .select();

        if (error) {
            toast.error(`Error al cambiar el rol: ${error.message}`);
            return;
        }

        if (!data || data.length === 0) {
            toast.error('La base de datos bloqueó la actualización (RLS).');
            return;
        }

        setUsuarios(usuarios.map(u => u.id === usuarioId ? { ...u, rol: nuevoRol } : u));
        toast.success(`Rol actualizado exitosamente a "${nuevoRol}".`);
    };

    // Editar Datos Básicos de Usuario (SOLO ADMIN)
    const abrirModalEdicionUsuario = (usuario) => {
        if (!esAdmin) return;
        setUsuarioEditando(usuario.id);
        setEditNombre(usuario.nombre_completo || '');
        setEditControl(usuario.numero_control || '');
        setEditCarrera(usuario.carrera || '');
        setIsEditUserModalOpen(true);
    };

    const handleGuardarEdicionUsuario = async (e) => {
        e.preventDefault();
        if (!esAdmin) return;
        setGuardandoUsuario(true);

        const { data, error } = await supabase
            .from('usuarios')
            .update({
                nombre_completo: editNombre,
                numero_control: editControl,
                carrera: editCarrera
            })
            .eq('id', usuarioEditando)
            .select();

        if (error) {
            toast.error(`Error al actualizar usuario: ${error.message}`);
        } else if (!data || data.length === 0) {
            toast.error('La base de datos bloqueó la actualización (0 filas afectadas).');
        } else {
            setUsuarios(usuarios.map(u => u.id === usuarioEditando ? {
                ...u,
                nombre_completo: editNombre,
                numero_control: editControl,
                carrera: editCarrera
            } : u));
            toast.success('Datos del usuario actualizados correctamente.');
            setIsEditUserModalOpen(false);
        }
        setGuardandoUsuario(false);
    };

    // Aprobar o rechazar solicitud de cuenta de Investigador (SOLO ADMIN)
    const handleEstadoCuenta = async (usuario, nuevoEstado) => {
        if (!esAdmin || usuario.id === user?.id) return;

        const { data, error } = await supabase
            .from('usuarios')
            .update({ estado_cuenta: nuevoEstado })
            .eq('id', usuario.id)
            .select();

        if (error) {
            toast.error(`Error al actualizar el estado de la cuenta: ${error.message}`);
            return;
        }

        if (!data || data.length === 0) {
            toast.error('La base de datos bloqueó la actualización (RLS).');
            return;
        }

        setUsuarios(usuarios.map(u => u.id === usuario.id ? { ...u, estado_cuenta: nuevoEstado } : u));

        const mensajeNotif = nuevoEstado === 'Activo'
            ? '[Administración] ¡Tu cuenta de Docente / Investigador ha sido aprobada! Ya puedes acceder y publicar proyectos.'
            : '[Administración] Tu solicitud de registro como Docente / Investigador fue rechazada.';

        await supabase.from('notificaciones').insert([{
            usuario_id: usuario.id,
            tipo: nuevoEstado === 'Activo' ? 'aceptado' : 'rechazado',
            mensaje: mensajeNotif
        }]);

        toast.success(nuevoEstado === 'Activo'
            ? `Cuenta de "${usuario.nombre_completo}" aprobada correctamente.`
            : `Solicitud de "${usuario.nombre_completo}" marcada como rechazada.`);
    };

    // Eliminar usuario por completo (public.usuarios + auth.users vía Edge Function, SOLO ADMIN)
    const handleEliminarUsuario = async (usuarioId, nombre) => {
        if (!esAdmin) return;
        if (usuarioId === user?.id) {
            toast.warning('No puedes eliminar tu propia cuenta de Administrador.');
            return;
        }
        if (!window.confirm(`¿Estás seguro de eliminar a "${nombre}" del sistema? Esta acción borrará su cuenta de acceso, proyectos y postulaciones asociadas.`)) return;

        const { data, error } = await supabase.functions.invoke('eliminar-usuario', {
            body: { usuarioId }
        });

        if (error) {
            let detalle = error.message;
            try {
                const body = await error.context?.json();
                if (body?.error) detalle = body.error;
            } catch {
                // Usa el mensaje genérico de error si no hay JSON
            }
            toast.error(`No se pudo eliminar el usuario: ${detalle}`);
            return;
        }

        if (data?.error) {
            toast.error(`No se pudo eliminar el usuario: ${data.error}`);
            return;
        }

        setUsuarios(usuarios.filter(u => u.id !== usuarioId));
        if (onRefreshProyectos) onRefreshProyectos();
        toast.success(`Usuario "${nombre}" eliminado por completo del sistema.`);
    };

    // Marcar Reporte de Soporte como Resuelto
    const handleResolverReporte = async (reporteId) => {
        if (!esAdmin) return;
        const { data, error } = await supabase
            .from('notificaciones')
            .delete()
            .eq('id', reporteId)
            .select(); // <-- Esto obliga a Supabase a devolver lo que borró

        if (error) {
            toast.error(`Error al archivar el reporte: ${error.message}`);
            return;
        }

        // Si data viene vacío, significa que Supabase bloqueó la acción por seguridad
        if (!data || data.length === 0) {
            toast.error("La base de datos bloqueó la eliminación (RLS).");
            return;
        }

        // Si pasó las validaciones, ahora sí lo quitamos de la pantalla
        setReportesSoporte(reportesSoporte.filter(r => r.id !== reporteId));
        toast.success('Reporte marcado como resuelto.');
    };

    // Intervenir postulación (ADMIN O INVESTIGADOR DUEÑO DEL PROYECTO)
    const handleDictamenAdmin = async (post, nuevoEstado) => {
        if (!esAdmin && post.proyecto?.investigador_id !== user?.id) return;

        if (nuevoEstado === 'Aceptado' && post.proyecto?.id) {
            const cuposMax = post.proyecto.cupos_requeridos || 1;
            const { count: aceptadosActuales, error: errCupos } = await supabase
                .from('postulaciones')
                .select('*', { count: 'exact', head: true })
                .eq('id_proyecto', post.proyecto.id)
                .eq('estado', 'Aceptado');

            if (errCupos) {
                toast.error('Error al verificar los cupos disponibles del proyecto.');
                return;
            }
            if ((aceptadosActuales || 0) >= cuposMax) {
                toast.warning(`Cupo lleno: este proyecto solo admite ${cuposMax} alumno(s) y ya tiene ${aceptadosActuales} aceptado(s).`);
                return;
            }
        }

        const { data, error } = await supabase
            .from('postulaciones')
            .update({ estado: nuevoEstado })
            .eq('id', post.id)
            .select();

        if (error) {
            toast.error(error.message || 'Error al actualizar la postulación.');
            return;
        }

        if (!data || data.length === 0) {
            toast.error('La base de datos bloqueó la acción. No tienes permisos para dictaminar (RLS).');
            return;
        }

        setTodasPostulaciones(todasPostulaciones.map(p => p.id === post.id ? { ...p, estado: nuevoEstado } : p));
        if (onRefreshProyectos) onRefreshProyectos();
        toast.success(`Postulación marcada como ${nuevoEstado}.`);

        if (post.id_estudiante) {
            const autorDictamen = esAdmin ? "[Administración]" : "[Investigador Titular]";
            await supabase.from('notificaciones').insert([
                {
                    usuario_id: post.id_estudiante,
                    tipo: nuevoEstado.toLowerCase(),
                    mensaje: `${autorDictamen} Tu postulación al proyecto "${post.proyecto?.titulo}" fue marcada como ${nuevoEstado}.`
                }
            ]);
        }
    };

    const handleEliminarPostulacion = async (post) => {
        if (!esAdmin && post.proyecto?.investigador_id !== user?.id) return;
        if (!window.confirm("¿Estás seguro de borrar permanentemente esta solicitud? Si lo haces, el estudiante quedará desbloqueado y podrá volver a postularse a este proyecto.")) return;

        const { data, error } = await supabase
            .from('postulaciones')
            .delete()
            .eq('id', post.id)
            .select();

        if (error) {
            toast.error(`Error al eliminar la solicitud: ${error.message}`);
            return;
        }

        if (!data || data.length === 0) {
            toast.error("La base de datos bloqueó la eliminación (0 filas afectadas).");
            return;
        }

        setTodasPostulaciones(todasPostulaciones.filter(p => p.id !== post.id));
        if (onRefreshProyectos) onRefreshProyectos();
        toast.success("Solicitud eliminada. El estudiante ya puede volver a postularse.");
    };

    // Enviar notificación masiva (SOLO ADMIN)
    const handleEnviarAvisoGlobal = async (e) => {
        e.preventDefault();
        if (!esAdmin || !mensajeGlobal.trim()) return;
        setEnviandoAviso(true);

        const destinatarios = usuarios.filter(u => {
            if (u.estado_cuenta === 'Pendiente' || u.estado_cuenta === 'Rechazado') return false;
            if (destinoAviso === 'Todos') return true;
            return u.rol === destinoAviso;
        });

        if (destinatarios.length === 0) {
            toast.warning('No hay usuarios registrados en esa categoría.');
            setEnviandoAviso(false);
            return;
        }

        const filasNotificaciones = destinatarios.map(u => ({
            usuario_id: u.id,
            tipo: 'aviso_oficial',
            mensaje: `📢 AVISO OFICIAL: ${mensajeGlobal}`
        }));

        const { error } = await supabase.from('notificaciones').insert(filasNotificaciones);

        if (error) toast.error('Error al enviar el comunicado masivo.');
        else {
            toast.success(`Comunicado enviado con éxito a ${destinatarios.length} usuario(s).`);
            setMensajeGlobal('');
        }
        setEnviandoAviso(false);
    };

    const exportarCSV = (tipo) => {
        if (tipo === 'usuarios' && !esAdmin) return;
        let encabezados, filas, nombreArchivo;

        if (tipo === 'usuarios') {
            encabezados = ['Nombre Completo', 'Rol', 'Correo Institucional', 'No. Control', 'Carrera', 'Grado Académico', 'Teléfono'];
            filas = usuarios.map(u => [
                `"${u.nombre_completo || ''}"`, `"${u.rol || ''}"`, `"${u.correo_institucional || ''}"`,
                `"${u.numero_control || 'N/A'}"`, `"${u.carrera || 'N/A'}"`, `"${u.grado_academico || 'N/A'}"`, `"${u.telefono || 'N/A'}"`
            ]);
            nombreArchivo = 'Directorio_TecNM.csv';
        } else {
            encabezados = ['Proyecto', 'Alumno', 'Correo Alumno', 'No. Control', 'Estado Postulación', 'Fecha'];
            filas = todasPostulaciones.map(p => [
                `"${(p.proyecto?.titulo || '').replace(/"/g, '""')}"`,
                `"${p.estudiante?.nombre_completo || ''}"`,
                `"${p.estudiante?.correo_institucional || ''}"`,
                `"${p.estudiante?.numero_control || 'N/A'}"`,
                `"${p.estado || ''}"`,
                `"${p.fecha_postulacion ? new Date(p.fecha_postulacion).toLocaleDateString('es-MX') : ''}"`
            ]);
            nombreArchivo = esAdmin ? 'Auditoria_Postulaciones_TecNM.csv' : 'Mis_Postulaciones_TecNM.csv';
        }

        const contenidoCSV = '\uFEFF' + [encabezados.join(','), ...filas.map(e => e.join(','))].join('\n');
        const blob = new Blob([contenidoCSV], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.setAttribute('download', nombreArchivo);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    };

    const usuariosFiltrados = usuarios.filter(u => {
        const coincideTexto =
            u.nombre_completo?.toLowerCase().includes(busquedaUsuario.toLowerCase()) ||
            u.correo_institucional?.toLowerCase().includes(busquedaUsuario.toLowerCase()) ||
            u.numero_control?.toLowerCase().includes(busquedaUsuario.toLowerCase());
        const coincideRol = filtroRol === 'Todos' || u.rol === filtroRol;
        return coincideTexto && coincideRol;
    });

    const totalEstudiantes = usuarios.filter(u => u.rol === 'Estudiante').length;
    const totalInvestigadores = usuarios.filter(u => u.rol === 'Investigador').length;
    const totalSoporte = reportesSoporte.length;
    const docentesPendientes = usuarios.filter(u => u.rol === 'Investigador' && u.estado_cuenta === 'Pendiente');
    const docentesRechazados = usuarios.filter(u => u.rol === 'Investigador' && u.estado_cuenta === 'Rechazado');

    return (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden mb-12">

            {/* CABECERA DEL PANEL */}
            <div className="bg-slate-900 text-white p-6 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                <div>
                    <div className="flex items-center gap-2">
                        <span className={`text-slate-950 text-xs font-extrabold px-2.5 py-0.5 rounded uppercase tracking-wider ${esAdmin ? 'bg-amber-500' : 'bg-purple-400'}`}>
                            {esAdmin ? 'Modo Administrador' : 'Panel del Investigador'}
                        </span>
                        <h3 className="text-xl font-bold">{esAdmin ? 'Centro de Control Institucional' : 'Gestión y Directorio'}</h3>
                    </div>
                    <p className="text-slate-400 text-sm mt-1">
                        {usuarios.length} usuarios registrados ({totalEstudiantes} Estudiantes, {totalInvestigadores} Docentes) • {todasPostulaciones.length} {esAdmin ? 'postulaciones globales' : 'solicitudes a tus proyectos'}
                    </p>
                </div>

                <div className="flex gap-2 flex-wrap">
                    {esAdmin && (
                        <button
                            onClick={() => exportarCSV('usuarios')}
                            className="bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 px-3 py-2 rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5"
                        >
                            👥 Exportar Directorio
                        </button>
                    )}
                    <button
                        onClick={() => exportarCSV('postulaciones')}
                        className="bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-2 rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 shadow-sm"
                    >
                        📑 Exportar Postulaciones
                    </button>
                </div>
            </div>

            {/* NAVEGACIÓN POR PESTAÑAS */}
            <div className="border-b border-slate-200 bg-slate-50 px-6 flex gap-6 overflow-x-auto">
                <button
                    onClick={() => setTabActiva('usuarios')}
                    className={`py-3.5 text-sm font-semibold border-b-2 transition-colors whitespace-nowrap ${tabActiva === 'usuarios' ? 'border-blue-600 text-blue-600' : 'border-transparent text-slate-500 hover:text-slate-800'}`}
                >
                    👥 Directorio de Usuarios ({usuarios.length})
                </button>
                <button
                    onClick={() => setTabActiva('postulaciones')}
                    className={`py-3.5 text-sm font-semibold border-b-2 transition-colors whitespace-nowrap ${tabActiva === 'postulaciones' ? 'border-blue-600 text-blue-600' : 'border-transparent text-slate-500 hover:text-slate-800'}`}
                >
                    📑 {esAdmin ? 'Auditoría de Postulaciones' : 'Solicitudes a Mis Proyectos'} ({todasPostulaciones.length})
                </button>

                {esAdmin && (
                    <>
                        <button
                            onClick={() => setTabActiva('aprobaciones')}
                            className={`py-3.5 text-sm font-semibold border-b-2 transition-colors whitespace-nowrap flex items-center gap-1.5 ${tabActiva === 'aprobaciones' ? 'border-purple-600 text-purple-700' : 'border-transparent text-slate-500 hover:text-slate-800'}`}
                        >
                            ⏳ Aprobación Docentes
                            {docentesPendientes.length > 0 && <span className="bg-red-500 text-white px-1.5 py-0.5 rounded-full text-[10px] font-bold">{docentesPendientes.length}</span>}
                        </button>
                        <button
                            onClick={() => setTabActiva('soporte')}
                            className={`py-3.5 text-sm font-semibold border-b-2 transition-colors whitespace-nowrap flex items-center gap-1.5 ${tabActiva === 'soporte' ? 'border-amber-500 text-amber-600' : 'border-transparent text-slate-500 hover:text-slate-800'}`}
                        >
                            🛠️ Solicitudes de Corrección
                            {totalSoporte > 0 && <span className="bg-red-500 text-white px-1.5 py-0.5 rounded-full text-[10px] font-bold">{totalSoporte}</span>}
                        </button>
                        <button
                            onClick={() => setTabActiva('avisos')}
                            className={`py-3.5 text-sm font-semibold border-b-2 transition-colors whitespace-nowrap ${tabActiva === 'avisos' ? 'border-blue-600 text-blue-600' : 'border-transparent text-slate-500 hover:text-slate-800'}`}
                        >
                            📢 Enviar Comunicado Oficial
                        </button>
                    </>
                )}
            </div>

            {/* CONTENIDO DE LAS PESTAÑAS */}
            <div className="p-6">

                {/* PESTAÑA 1: DIRECTORIO DE USUARIOS */}
                {tabActiva === 'usuarios' && (
                    <div>
                        <div className="flex flex-col md:flex-row gap-4 justify-between mb-6">
                            <input
                                type="text"
                                value={busquedaUsuario}
                                onChange={(e) => setBusquedaUsuario(e.target.value)}
                                placeholder="Buscar por nombre, correo o número de control..."
                                className="w-full md:w-96 px-4 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                            />
                            <div className="flex items-center gap-2">
                                <span className="text-xs font-semibold text-slate-500">Filtrar rol:</span>
                                <select
                                    value={filtroRol}
                                    onChange={(e) => setFiltroRol(e.target.value)}
                                    className="bg-slate-50 border border-slate-300 text-slate-700 text-sm rounded-lg px-3 py-2 outline-none"
                                >
                                    <option value="Todos">Todos</option>
                                    <option value="Estudiante">Estudiantes</option>
                                    <option value="Investigador">Investigadores</option>
                                    <option value="Administrador">Administradores</option>
                                </select>
                            </div>
                        </div>

                        {loadingUsuarios ? (
                            <p className="text-center py-8 text-slate-500 text-sm">Cargando directorio...</p>
                        ) : (
                            <div className="overflow-x-auto border border-slate-200 rounded-lg">
                                <table className="w-full text-left border-collapse">
                                    <thead>
                                        <tr className="bg-slate-50 border-b border-slate-200 text-xs font-bold text-slate-600 uppercase">
                                            <th className="p-3.5">Usuario</th>
                                            <th className="p-3.5">Información Académica</th>
                                            <th className="p-3.5">Contacto</th>
                                            <th className="p-3.5">Rol Asignado</th>
                                            {esAdmin && <th className="p-3.5 text-right">Acciones</th>}
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-200 text-sm">
                                        {usuariosFiltrados.map((u) => (
                                            <tr key={u.id} className="hover:bg-slate-50/80">
                                                <td className="p-3.5">
                                                    <p className="font-bold text-slate-800">
                                                        {u.grado_academico ? `${u.grado_academico} ` : ''}{u.nombre_completo}
                                                    </p>
                                                    <p className="text-xs text-slate-500">{u.correo_institucional}</p>
                                                </td>
                                                <td className="p-3.5 text-xs text-slate-600">
                                                    {u.rol === 'Estudiante' ? (
                                                        <>
                                                            <span className="font-semibold text-slate-800 block">Matrícula: {u.numero_control || 'S/N'}</span>
                                                            <span>{u.carrera || 'Sin carrera'}</span>
                                                        </>
                                                    ) : (
                                                        <span className="text-slate-500">Personal Docente / Investigador</span>
                                                    )}
                                                </td>
                                                <td className="p-3.5 text-xs text-slate-600">
                                                    {u.telefono || 'No registrado'}
                                                </td>
                                                <td className="p-3.5">
                                                    <div className="flex flex-wrap items-center gap-1.5">
                                                        {esAdmin ? (
                                                            <select
                                                                value={u.rol}
                                                                disabled={u.id === user?.id}
                                                                title={u.id === user?.id ? 'No puedes cambiar tu propio rol' : 'Cambiar rol'}
                                                                onChange={(e) => handleCambiarRol(u.id, e.target.value)}
                                                                className={`text-xs font-bold px-2.5 py-1.5 rounded-md border outline-none disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer ${u.rol === 'Administrador' ? 'bg-amber-50 text-amber-800 border-amber-300' :
                                                                    u.rol === 'Investigador' ? 'bg-purple-50 text-purple-800 border-purple-200' :
                                                                        'bg-blue-50 text-blue-800 border-blue-200'
                                                                    }`}
                                                            >
                                                                <option value="Estudiante">Estudiante</option>
                                                                <option value="Investigador">Investigador</option>
                                                                <option value="Administrador">Administrador</option>
                                                            </select>
                                                        ) : (
                                                            <span className={`text-xs font-bold px-2.5 py-1.5 rounded-md border ${u.rol === 'Administrador' ? 'bg-amber-50 text-amber-800 border-amber-300' :
                                                                u.rol === 'Investigador' ? 'bg-purple-50 text-purple-800 border-purple-200' :
                                                                    'bg-blue-50 text-blue-800 border-blue-200'
                                                                }`}>
                                                                {u.rol}
                                                            </span>
                                                        )}
                                                        {u.estado_cuenta === 'Pendiente' && (
                                                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-200">
                                                                Pendiente
                                                            </span>
                                                        )}
                                                        {u.estado_cuenta === 'Rechazado' && (
                                                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-red-100 text-red-700 border border-red-200">
                                                                Rechazado
                                                            </span>
                                                        )}
                                                    </div>
                                                </td>
                                                {esAdmin && (
                                                    <td className="p-3.5 text-right space-x-2">
                                                        <button
                                                            onClick={() => abrirModalEdicionUsuario(u)}
                                                            className="text-xs text-blue-600 hover:text-blue-800 font-semibold px-2 py-1 rounded hover:bg-blue-50 transition-colors"
                                                        >
                                                            Editar Datos
                                                        </button>
                                                        {u.id !== user?.id ? (
                                                            <button
                                                                onClick={() => handleEliminarUsuario(u.id, u.nombre_completo)}
                                                                className="text-xs text-red-600 hover:text-red-800 font-semibold px-2 py-1 rounded hover:bg-red-50 transition-colors"
                                                            >
                                                                Eliminar
                                                            </button>
                                                        ) : (
                                                            <span className="text-[11px] font-semibold text-slate-400 px-2 py-1">Tu cuenta</span>
                                                        )}
                                                    </td>
                                                )}
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </div>
                )}

                {/* PESTAÑA 2: BANDEJA DE POSTULACIONES */}
                {tabActiva === 'postulaciones' && (
                    <div>
                        {loadingPostulaciones ? (
                            <p className="text-center py-8 text-slate-500 text-sm">Cargando postulaciones...</p>
                        ) : todasPostulaciones.length === 0 ? (
                            <p className="text-center py-8 text-slate-500 text-sm">No hay postulaciones registradas en esta vista.</p>
                        ) : (
                            <div className="overflow-x-auto border border-slate-200 rounded-lg">
                                <table className="w-full text-left border-collapse">
                                    <thead>
                                        <tr className="bg-slate-50 border-b border-slate-200 text-xs font-bold text-slate-600 uppercase">
                                            <th className="p-3.5">Estudiante</th>
                                            <th className="p-3.5">Proyecto / Asesor</th>
                                            <th className="p-3.5">Carta de Solicitud</th>
                                            <th className="p-3.5">Estado</th>
                                            <th className="p-3.5 text-right">Dictamen</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-200 text-sm">
                                        {todasPostulaciones.map((post) => (
                                            <tr key={post.id} className="hover:bg-slate-50/80">
                                                <td className="p-3.5">
                                                    <p className="font-bold text-slate-800">{post.estudiante?.nombre_completo}</p>
                                                    <p className="text-xs text-slate-500">
                                                        {post.estudiante?.numero_control ? `${post.estudiante.numero_control} - ` : ''}
                                                        {post.estudiante?.correo_institucional}
                                                    </p>
                                                </td>
                                                <td className="p-3.5">
                                                    <p className="font-semibold text-slate-800 line-clamp-1">{post.proyecto?.titulo || 'Proyecto eliminado'}</p>
                                                    <p className="text-xs text-slate-500">Asesor: {post.proyecto?.investigador?.nombre_completo}</p>
                                                </td>
                                                <td className="p-3.5 text-xs">
                                                    {post.documento_kardex_url ? (
                                                        <a href={post.documento_kardex_url} target="_blank" rel="noreferrer" className="text-blue-600 hover:underline font-semibold">
                                                            Ver documento ↗
                                                        </a>
                                                    ) : 'Sin adjunto'}
                                                </td>
                                                <td className="p-3.5">
                                                    <span className={`text-xs px-2.5 py-1 rounded-full font-bold ${post.estado === 'Aceptado' ? 'bg-emerald-100 text-emerald-800' :
                                                        post.estado === 'Rechazado' ? 'bg-red-100 text-red-800' :
                                                            'bg-amber-100 text-amber-800'
                                                        }`}>
                                                        {post.estado}
                                                    </span>
                                                </td>
                                                <td className="p-3.5 text-right space-x-2 whitespace-nowrap">
                                                    {post.estado !== 'Aceptado' && (
                                                        <button
                                                            onClick={() => handleDictamenAdmin(post, 'Aceptado')}
                                                            className="text-xs bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200 px-2.5 py-1 rounded font-semibold"
                                                        >
                                                            Aceptar
                                                        </button>
                                                    )}
                                                    {post.estado !== 'Rechazado' && (
                                                        <button
                                                            onClick={() => handleDictamenAdmin(post, 'Rechazado')}
                                                            className="text-xs bg-amber-50 text-amber-700 hover:bg-amber-100 border border-amber-200 px-2.5 py-1 rounded font-semibold"
                                                        >
                                                            Rechazar
                                                        </button>
                                                    )}
                                                    <button
                                                        onClick={() => handleEliminarPostulacion(post)}
                                                        className="text-xs bg-red-50 text-red-700 hover:bg-red-100 border border-red-200 px-2.5 py-1 rounded font-semibold ml-1"
                                                        title="Eliminar esta solicitud"
                                                    >
                                                        🗑️
                                                    </button>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </div>
                )}

                {/* PESTAÑA: APROBACIÓN DE DOCENTES / INVESTIGADORES (SOLO ADMIN) */}
                {esAdmin && tabActiva === 'aprobaciones' && (
                    <div className="space-y-6">
                        <div>
                            <h4 className="font-bold text-slate-800">Solicitudes de Registro de Docentes / Investigadores</h4>
                            <p className="text-sm text-slate-500">Aprueba o rechaza las nuevas cuentas de docentes antes de habilitar su acceso al sistema.</p>
                        </div>

                        {loadingUsuarios ? (
                            <p className="text-center py-8 text-slate-500 text-sm">Cargando solicitudes...</p>
                        ) : docentesPendientes.length === 0 ? (
                            <div className="text-center py-8 bg-slate-50 rounded-lg border border-slate-200">
                                <p className="text-3xl mb-2">✅</p>
                                <p className="text-slate-500 font-medium">No hay docentes pendientes de aprobación.</p>
                            </div>
                        ) : (
                            <div className="space-y-4">
                                {docentesPendientes.map((docente) => (
                                    <div key={docente.id} className="bg-purple-50/70 border border-purple-200 p-5 rounded-lg flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                                        <div className="flex-1">
                                            <div className="flex items-center gap-2 mb-1.5 flex-wrap">
                                                <span className="bg-purple-600 text-white text-[10px] font-bold px-2 py-0.5 rounded uppercase tracking-wider">Pendiente</span>
                                                <span className="text-xs text-slate-500">
                                                    Registrado: {docente.fecha_registro ? new Date(docente.fecha_registro).toLocaleDateString('es-MX') : 'Reciente'}
                                                </span>
                                            </div>
                                            <p className="text-slate-800 font-bold text-base">
                                                {docente.grado_academico ? `${docente.grado_academico} ` : ''}{docente.nombre_completo}
                                            </p>
                                            <p className="text-xs text-slate-600 mt-0.5">
                                                📧 {docente.correo_institucional} {docente.telefono ? `• 📱 ${docente.telefono}` : ''}
                                            </p>
                                        </div>
                                        <div className="flex items-center gap-2 flex-wrap">
                                            <button
                                                onClick={() => handleEstadoCuenta(docente, 'Activo')}
                                                className="bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-lg text-xs font-bold shadow-sm transition-colors"
                                            >
                                                ✅ Aprobar Acceso
                                            </button>
                                            <button
                                                onClick={() => handleEstadoCuenta(docente, 'Rechazado')}
                                                className="bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-300 px-3.5 py-2 rounded-lg text-xs font-bold transition-colors"
                                            >
                                                ❌ Rechazar
                                            </button>
                                            <button
                                                onClick={() => handleEliminarUsuario(docente.id, docente.nombre_completo)}
                                                className="bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 px-3 py-2 rounded-lg text-xs font-bold transition-colors"
                                                title="Eliminar cuenta"
                                            >
                                                🗑️
                                            </button>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}

                        {docentesRechazados.length > 0 && (
                            <div className="pt-4 border-t border-slate-200 space-y-3">
                                <h5 className="text-xs font-bold text-slate-500 uppercase tracking-wider">Solicitudes Rechazadas ({docentesRechazados.length})</h5>
                                {docentesRechazados.map((docente) => (
                                    <div key={docente.id} className="bg-slate-50 border border-slate-200 p-4 rounded-lg flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
                                        <div>
                                            <p className="text-slate-700 font-semibold text-sm">
                                                {docente.grado_academico ? `${docente.grado_academico} ` : ''}{docente.nombre_completo}
                                            </p>
                                            <p className="text-xs text-slate-500">{docente.correo_institucional}</p>
                                        </div>
                                        <div className="flex items-center gap-2">
                                            <button
                                                onClick={() => handleEstadoCuenta(docente, 'Activo')}
                                                className="bg-white hover:bg-emerald-50 text-emerald-700 border border-emerald-200 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors"
                                            >
                                                🔄 Aprobar ahora
                                            </button>
                                            <button
                                                onClick={() => handleEliminarUsuario(docente.id, docente.nombre_completo)}
                                                className="bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors"
                                            >
                                                Eliminar
                                            </button>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                )}

                {/* PESTAÑA 3: SOPORTE Y CORRECCIONES (SOLO ADMIN) */}
                {esAdmin && tabActiva === 'soporte' && (
                    <div>
                        <div className="mb-4">
                            <h4 className="font-bold text-slate-800">Bandeja de Reportes de Alumnos</h4>
                            <p className="text-sm text-slate-500">Aquí se muestran las solicitudes enviadas desde el perfil de los alumnos para corregir su Matrícula o Carrera.</p>
                        </div>
                        {loadingSoporte ? (
                            <p className="text-center py-8 text-slate-500 text-sm">Cargando solicitudes...</p>
                        ) : reportesSoporte.length === 0 ? (
                            <div className="text-center py-8 bg-slate-50 rounded-lg border border-slate-200">
                                <p className="text-3xl mb-2">🎉</p>
                                <p className="text-slate-500 font-medium">No hay reportes de corrección pendientes.</p>
                            </div>
                        ) : (
                            <div className="space-y-4">
                                {reportesSoporte.map((reporte) => (
                                    <div key={reporte.id} className="bg-amber-50 border border-amber-200 p-5 rounded-lg flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                                        <div className="flex-1">
                                            <div className="flex items-center gap-2 mb-2">
                                                <span className="bg-amber-500 text-white text-[10px] font-bold px-2 py-0.5 rounded uppercase tracking-wider">Ticket de Soporte</span>
                                                <span className="text-xs text-slate-500 font-semibold">
                                                    {(reporte.creado_en || reporte.created_at || reporte.fecha_creacion)
                                                        ? new Date(reporte.creado_en || reporte.created_at || reporte.fecha_creacion).toLocaleDateString('es-MX', { hour: '2-digit', minute: '2-digit' })
                                                        : 'Reciente'}
                                                </span>
                                            </div>
                                            <p className="text-slate-800 font-medium">{reporte.mensaje}</p>
                                            <p className="text-xs text-amber-700 mt-2 italic">
                                                * Para resolverlo, busca el nombre del alumno en el <b>Directorio de Usuarios</b>, haz clic en "Editar Datos" y corrige la información.
                                            </p>
                                        </div>
                                        <button
                                            onClick={() => handleResolverReporte(reporte.id)}
                                            className="bg-white text-slate-700 border border-slate-300 hover:bg-slate-100 px-4 py-2 rounded-lg text-sm font-bold shadow-sm whitespace-nowrap"
                                        >
                                            ✅ Marcar como resuelto
                                        </button>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                )}

                {/* PESTAÑA 4: COMUNICADOS GLOBALES (SOLO ADMIN) */}
                {esAdmin && tabActiva === 'avisos' && (
                    <form onSubmit={handleEnviarAvisoGlobal} className="max-w-xl space-y-4">
                        <div>
                            <label className="block text-sm font-semibold text-slate-700 mb-1">
                                Destinatarios del Comunicado
                            </label>
                            <select
                                value={destinoAviso}
                                onChange={(e) => setDestinoAviso(e.target.value)}
                                className="w-full bg-slate-50 border border-slate-300 rounded-lg px-4 py-2.5 text-sm text-slate-800 outline-none focus:ring-2 focus:ring-blue-500"
                            >
                                <option value="Todos">Todos los usuarios registrados ({usuarios.length})</option>
                                <option value="Estudiante">Solo Estudiantes ({totalEstudiantes})</option>
                                <option value="Investigador">Solo Docentes / Investigadores ({totalInvestigadores})</option>
                            </select>
                        </div>

                        <div>
                            <label className="block text-sm font-semibold text-slate-700 mb-1">
                                Mensaje de la Notificación
                            </label>
                            <textarea
                                required
                                rows="3"
                                value={mensajeGlobal}
                                onChange={(e) => setMensajeGlobal(e.target.value)}
                                placeholder="Ej. Se les recuerda que el cierre de registro de proyectos concluye este viernes a las 18:00 hrs..."
                                className="w-full bg-slate-50 border border-slate-300 rounded-lg p-3 text-sm text-slate-800 outline-none focus:ring-2 focus:ring-blue-500 resize-none"
                            />
                        </div>

                        <button
                            type="submit"
                            disabled={enviandoAviso}
                            className="bg-blue-600 hover:bg-blue-700 text-white px-6 py-2.5 rounded-lg text-sm font-semibold transition-colors shadow-sm disabled:opacity-50"
                        >
                            {enviandoAviso ? 'Enviando notificaciones...' : 'Enviar Notificación en Tiempo Real'}
                        </button>
                    </form>
                )}
            </div>

            {/* MODAL DE EDICIÓN DE USUARIO PARA ADMINISTRADORES */}
            {isEditUserModalOpen && (
                <div className="fixed inset-0 bg-slate-900/50 flex items-center justify-center z-50 p-4 backdrop-blur-sm">
                    <div className="bg-white rounded-xl shadow-xl max-w-md w-full overflow-hidden">
                        <div className="px-6 py-4 border-b border-slate-100 flex justify-between items-center bg-slate-50">
                            <h3 className="font-bold text-slate-800">Modificar Datos de Usuario</h3>
                            <button onClick={() => setIsEditUserModalOpen(false)} className="text-slate-400 hover:text-slate-600 font-bold">✕</button>
                        </div>
                        <form onSubmit={handleGuardarEdicionUsuario} className="p-6 space-y-4">
                            <div>
                                <label className="block text-sm font-semibold text-slate-700 mb-1">Nombre Completo</label>
                                <input
                                    type="text"
                                    required
                                    value={editNombre}
                                    onChange={(e) => setEditNombre(e.target.value)}
                                    className="w-full px-4 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                                />
                            </div>
                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-sm font-semibold text-slate-700 mb-1">No. de Control</label>
                                    <input
                                        type="text"
                                        value={editControl}
                                        onChange={(e) => setEditControl(e.target.value)}
                                        placeholder="Solo para estudiantes"
                                        className="w-full px-4 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                                    />
                                </div>
                                <div>
                                    <label className="block text-sm font-semibold text-slate-700 mb-1">Carrera</label>
                                    <select
                                        value={editCarrera}
                                        onChange={(e) => setEditCarrera(e.target.value)}
                                        className="w-full px-4 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 outline-none bg-white"
                                    >
                                        <option value="">No definida</option>
                                        {OPCIONES_CARRERAS.map(c => <option key={c} value={c}>{c}</option>)}
                                    </select>
                                </div>
                            </div>
                            <div className="flex justify-end gap-3 pt-4 border-t border-slate-100 mt-4">
                                <button type="button" onClick={() => setIsEditUserModalOpen(false)} className="px-4 py-2 text-sm text-slate-600 font-medium hover:bg-slate-100 rounded-lg">
                                    Cancelar
                                </button>
                                <button type="submit" disabled={guardandoUsuario} className="px-4 py-2 text-sm bg-blue-600 text-white font-medium hover:bg-blue-700 rounded-lg disabled:opacity-50 shadow-sm">
                                    {guardandoUsuario ? 'Guardando...' : 'Guardar Cambios'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
}