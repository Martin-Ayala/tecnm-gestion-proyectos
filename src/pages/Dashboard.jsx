import { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { supabase } from '../lib/supabase';
import { validarArchivoPDF } from '../lib/fileValidation';
import { parsearObjetivos, formatearObjetivosParaGuardar } from '../lib/objetivos';
import { PieChart, Pie, Cell, BarChart, Bar, XAxis, YAxis, Tooltip, Legend, ResponsiveContainer, CartesianGrid } from 'recharts';
import { Link } from 'react-router-dom';
import NotificacionesBell from "../components/NotificacionesBell";
import AdminPanel from "../components/AdminPanel";

const LISTA_CARRERAS = [
    "Ingeniería en Sistemas Computacionales",
    "Ingeniería en Gestión Empresarial",
    "Ingeniería Industrial",
    "Ingeniería en Administración",
    "Ingeniería en Industrias Alimentarias"
];

const OPCIONES_MODALIDAD = ["Presencial", "Híbrida", "Virtual"];

export default function Dashboard() {
    const { user } = useAuth();
    const toast = useToast();

    const [loadingDatos, setLoadingDatos] = useState(true);
    const [refresh, setRefresh] = useState(0);

    // Estados para TODOS los proyectos (Catálogo General)
    const [proyectos, setProyectos] = useState([]);

    // Estados para Convocatorias
    const [ultimaConvocatoria, setUltimaConvocatoria] = useState(null);
    const [totalConvocatorias, setTotalConvocatorias] = useState(0);

    // Estados para Búsqueda y Filtrado
    const [busqueda, setBusqueda] = useState('');
    const [filtroEstado, setFiltroEstado] = useState('Todos');
    const [filtroModalidad, setFiltroModalidad] = useState('Todas');
    const [filtroCarrera, setFiltroCarrera] = useState('Todas');

    // Estados exclusivos del ESTUDIANTE
    const [misPostulaciones, setMisPostulaciones] = useState([]);

    // Estados Modal CREAR PROYECTO
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [nuevoTitulo, setNuevoTitulo] = useState('');
    const [nuevoPlanteamiento, setNuevoPlanteamiento] = useState('');
    const [nuevoObjetivoGeneral, setNuevoObjetivoGeneral] = useState('');
    const [nuevoObjetivosEspecificos, setNuevoObjetivosEspecificos] = useState(['']);
    const [nuevaDelimitacion, setNuevaDelimitacion] = useState('');
    const [cuposRequeridos, setCuposRequeridos] = useState(1);
    const [nuevaModalidad, setNuevaModalidad] = useState('Presencial');
    const [nuevasCarreras, setNuevasCarreras] = useState([LISTA_CARRERAS[0]]);
    const [protocoloFile, setProtocoloFile] = useState(null);
    const [protocoloUrl, setProtocoloUrl] = useState('');
    const [isSubmitting, setIsSubmitting] = useState(false);

    // Estados Modal EDITAR PROYECTO
    const [isEditModalOpen, setIsEditModalOpen] = useState(false);
    const [proyectoEditando, setProyectoEditando] = useState(null);
    const [editTitulo, setEditTitulo] = useState('');
    const [editPlanteamiento, setEditPlanteamiento] = useState('');
    const [editObjetivoGeneral, setEditObjetivoGeneral] = useState('');
    const [editObjetivosEspecificos, setEditObjetivosEspecificos] = useState(['']);
    const [editDelimitacion, setEditDelimitacion] = useState('');
    const [editEstado, setEditEstado] = useState('Activo');
    const [editCupos, setEditCupos] = useState(1);
    const [editModalidad, setEditModalidad] = useState('Presencial');
    const [editCarreras, setEditCarreras] = useState([]);
    const [editProtocoloFile, setEditProtocoloFile] = useState(null);
    const [editProtocoloUrl, setEditProtocoloUrl] = useState('');

    // Estados Modal Solicitudes
    const [isPostulacionesModalOpen, setIsPostulacionesModalOpen] = useState(false);
    const [postulaciones, setPostulaciones] = useState([]);
    const [loadingPostulaciones, setLoadingPostulaciones] = useState(false);
    const [proyectoActualTit, setProyectoActualTit] = useState('');
    const [proyectoActualInfo, setProyectoActualInfo] = useState(null);

    // Estados para Expediente del Residente (Visto por el Docente)
    const [isResidenteModalOpen, setIsResidenteModalOpen] = useState(false);
    const [residenteSeleccionado, setResidenteSeleccionado] = useState(null);

    // Estados para Expediente del Asesor (Visto por el Estudiante)
    const [isAsesorModalOpen, setIsAsesorModalOpen] = useState(false);
    const [asesorSeleccionado, setAsesorSeleccionado] = useState(null);

    // Seguro contra accidentes para el Administrador
    const [modoEdicionGlobal, setModoEdicionGlobal] = useState(false);

    const handleLogout = async () => {
        await supabase.auth.signOut();
    };

    useEffect(() => {
        const fetchDatos = async () => {
            if (!user) return;
            setLoadingDatos(true);

            // Consulta en paralelo para Proyectos y Convocatorias
            const [resProyectos, resConvocatorias] = await Promise.all([
                supabase
                    .from('proyectos')
                    .select(`
                        *, 
                        investigador:usuarios!investigador_id(nombre_completo), 
                        postulaciones:postulaciones!id_proyecto(
                            id, 
                            estado,
                            estudiante:usuarios!id_estudiante(
                                id, nombre_completo, avatar_url, telefono, correo_institucional, semestre, habilidades, enlaces_profesionales, carrera, numero_control
                            )
                        )
                    `)
                    .order('fecha_creacion', { ascending: false }),
                supabase
                    .from('convocatorias')
                    .select('*')
                    .order('fecha_creacion', { ascending: false })
            ]);

            if (resProyectos.error) console.error("Error cargando proyectos:", resProyectos.error);
            else setProyectos(resProyectos.data || []);

            if (resConvocatorias.error) console.error("Error cargando convocatorias:", resConvocatorias.error);
            else if (resConvocatorias.data && resConvocatorias.data.length > 0) {
                setUltimaConvocatoria(resConvocatorias.data[0]);
                setTotalConvocatorias(resConvocatorias.data.length);
            } else {
                setUltimaConvocatoria(null);
                setTotalConvocatorias(0);
            }

            // Consulta ENRIQUECIDA para el Estudiante (Mis Postulaciones)
            if (user.rol === 'Estudiante') {
                const { data: dataMisPost, error: errMisPost } = await supabase
                    .from('postulaciones')
                    .select(`
                        id, estado, fecha_postulacion, 
                        proyecto:proyectos!id_proyecto(
                            id, titulo, planteamiento_problema, descripcion, 
                            investigador:usuarios!investigador_id(
                                id, nombre_completo, avatar_url, correo_institucional, telefono, departamento, ubicacion_cubiculo, lineas_investigacion
                            )
                        )
                    `)
                    .eq('id_estudiante', user.id)
                    .order('fecha_postulacion', { ascending: false });

                if (errMisPost) console.error("Error cargando mis postulaciones:", errMisPost);
                else setMisPostulaciones(dataMisPost || []);
            }

            setLoadingDatos(false);
        };
        fetchDatos();
    }, [refresh, user]);

    const handleToggleCarreraCrear = (carrera) => { setNuevasCarreras(prev => prev.includes(carrera) ? prev.filter(c => c !== carrera) : [...prev, carrera]); };
    const handleToggleCarreraEditar = (carrera) => { setEditCarreras(prev => prev.includes(carrera) ? prev.filter(c => c !== carrera) : [...prev, carrera]); };

    const handleCrearProyecto = async (e) => {
        e.preventDefault();
        if (user?.rol !== 'Investigador' && user?.rol !== 'Administrador') return;
        const objetivosTexto = formatearObjetivosParaGuardar(nuevoObjetivosEspecificos);
        if (!objetivosTexto) { toast.warning("Por favor agrega al menos un objetivo específico."); return; }
        if (nuevasCarreras.length === 0) { toast.warning("Por favor selecciona al menos una carrera para el proyecto."); return; }
        setIsSubmitting(true);
        let finalUrl = '';

        if (protocoloFile) {
            const errorArchivo = validarArchivoPDF(protocoloFile);
            if (errorArchivo) { toast.warning(errorArchivo); setIsSubmitting(false); return; }
            const ext = protocoloFile.name.split('.').pop();
            const fileName = `protocolo_${Date.now()}_${user.id}.${ext}`;
            const { error: uploadError } = await supabase.storage.from('documentos').upload(`protocolos/${fileName}`, protocoloFile);
            if (uploadError) { toast.error("Error al subir protocolo: " + uploadError.message); setIsSubmitting(false); return; }
            const { data: urlData } = supabase.storage.from('documentos').getPublicUrl(`protocolos/${fileName}`);
            finalUrl = urlData.publicUrl;
        } else if (protocoloUrl) {
            finalUrl = protocoloUrl;
        }

        const carreraFinal = nuevasCarreras.length === LISTA_CARRERAS.length ? "Multidisciplinario (Todas las carreras)" : nuevasCarreras.join(', ');

        const { error } = await supabase.from('proyectos').insert([{
            titulo: nuevoTitulo, planteamiento_problema: nuevoPlanteamiento, objetivo_general: nuevoObjetivoGeneral,
            objetivos_especificos: objetivosTexto, delimitacion: nuevaDelimitacion, estado: 'Activo',
            investigador_id: user.id, cupos_requeridos: cuposRequeridos, documento_protocolo_url: finalUrl,
            modalidad: nuevaModalidad, carrera: carreraFinal, descripcion: nuevoPlanteamiento, objetivo: nuevoObjetivoGeneral,
            pre_requisitos: objetivosTexto, requisitos: nuevaDelimitacion
        }]);

        if (error) { toast.error(`Error al crear: ${error.message}`); } else {
            toast.success("Proyecto publicado correctamente.");
            setIsModalOpen(false); setNuevoTitulo(''); setNuevoPlanteamiento(''); setNuevoObjetivoGeneral(''); setNuevoObjetivosEspecificos(['']); setNuevaDelimitacion(''); setCuposRequeridos(1); setNuevaModalidad('Presencial'); setNuevasCarreras([LISTA_CARRERAS[0]]); setProtocoloFile(null); setProtocoloUrl(''); setRefresh(prev => prev + 1);
        }
        setIsSubmitting(false);
    };

    const handleEliminar = async (id) => {
        if (user?.rol !== 'Investigador' && user?.rol !== 'Administrador') return;
        if (!window.confirm("¿Estás seguro de que deseas eliminar este proyecto de forma permanente?")) return;
        const { data, error } = await supabase.from('proyectos').delete().eq('id', id).select();
        if (error) {
            toast.error(`Error al intentar eliminar el proyecto: ${error.message}`);
            return;
        }
        if (!data || data.length === 0) {
            toast.error("La base de datos bloqueó la eliminación (0 filas afectadas). Verifica los permisos RLS.");
            return;
        }
        const protocoloEliminado = data[0]?.documento_protocolo_url;
        if (protocoloEliminado && protocoloEliminado.includes('supabase.co/storage')) {
            const partes = protocoloEliminado.split('?')[0].split('/');
            const nombreArchivo = partes[partes.length - 1];
            const { error: errStorage } = await supabase.storage.from('documentos').remove([`protocolos/${nombreArchivo}`]);
            if (errStorage) console.error("Error al borrar protocolo de Storage:", errStorage);
        }
        toast.success("Proyecto eliminado.");
        setRefresh(prev => prev + 1);
    };

    const abrirModalEdicion = (proyecto) => {
        const listaObjetivos = parsearObjetivos(proyecto.objetivos_especificos || proyecto.pre_requisitos || '');
        setProyectoEditando(proyecto.id); setEditTitulo(proyecto.titulo); setEditPlanteamiento(proyecto.planteamiento_problema || proyecto.descripcion || ''); setEditObjetivoGeneral(proyecto.objetivo_general || proyecto.objetivo || ''); setEditObjetivosEspecificos(listaObjetivos.length > 0 ? listaObjetivos : ['']); setEditDelimitacion(proyecto.delimitacion || proyecto.requisitos || ''); setEditEstado(proyecto.estado === 'Borrador' ? 'Activo' : (proyecto.estado || 'Activo')); setEditCupos(proyecto.cupos_requeridos || 1); setEditModalidad(proyecto.modalidad || 'Presencial');
        if (proyecto.carrera?.includes('Multidisciplinario')) { setEditCarreras([...LISTA_CARRERAS]); } else if (proyecto.carrera) { setEditCarreras(proyecto.carrera.split(',').map(c => c.trim())); } else { setEditCarreras([]); }
        setEditProtocoloUrl(proyecto.documento_protocolo_url || ''); setEditProtocoloFile(null); setIsEditModalOpen(true);
    };

    const handleActualizarProyecto = async (e) => {
        e.preventDefault();
        if (user?.rol !== 'Investigador' && user?.rol !== 'Administrador') return;
        const objetivosTexto = formatearObjetivosParaGuardar(editObjetivosEspecificos);
        if (!objetivosTexto) { toast.warning("Por favor agrega al menos un objetivo específico."); return; }
        if (editCarreras.length === 0) { toast.warning("Por favor selecciona al menos una carrera para el proyecto."); return; }
        setIsSubmitting(true);
        let finalUrl = editProtocoloUrl;

        if (editProtocoloFile) {
            const errorArchivo = validarArchivoPDF(editProtocoloFile);
            if (errorArchivo) { toast.warning(errorArchivo); setIsSubmitting(false); return; }
            const ext = editProtocoloFile.name.split('.').pop();
            const fileName = `protocolo_${Date.now()}_${user.id}.${ext}`;
            const { error: uploadError } = await supabase.storage.from('documentos').upload(`protocolos/${fileName}`, editProtocoloFile);
            if (uploadError) { toast.error("Error al subir protocolo: " + uploadError.message); setIsSubmitting(false); return; }
            const { data: urlData } = supabase.storage.from('documentos').getPublicUrl(`protocolos/${fileName}`);
            finalUrl = urlData.publicUrl;
        }

        const carreraFinal = editCarreras.length === LISTA_CARRERAS.length ? "Multidisciplinario (Todas las carreras)" : editCarreras.join(', ');

        const { data, error } = await supabase.from('proyectos').update({
            titulo: editTitulo, planteamiento_problema: editPlanteamiento, objetivo_general: editObjetivoGeneral,
            objetivos_especificos: objetivosTexto, delimitacion: editDelimitacion, estado: editEstado,
            cupos_requeridos: editCupos, documento_protocolo_url: finalUrl, modalidad: editModalidad, carrera: carreraFinal,
            descripcion: editPlanteamiento, objetivo: editObjetivoGeneral, pre_requisitos: objetivosTexto, requisitos: editDelimitacion
        }).eq('id', proyectoEditando).select();

        if (error) {
            toast.error(`Error al guardar los cambios: ${error.message}`);
        } else if (!data || data.length === 0) {
            toast.error("La base de datos bloqueó la actualización (0 filas afectadas). Verifica los permisos RLS.");
        } else {
            toast.success("Proyecto actualizado correctamente.");
            setIsEditModalOpen(false);
            setRefresh(prev => prev + 1);
        }
        setIsSubmitting(false);
    };

    const abrirModalPostulaciones = async (proyecto) => {
        setProyectoActualTit(proyecto.titulo);
        setProyectoActualInfo({ id: proyecto.id, cupos_requeridos: proyecto.cupos_requeridos || 1 });
        setIsPostulacionesModalOpen(true);
        setLoadingPostulaciones(true);
        const { data, error } = await supabase.from('postulaciones').select('*, estudiante:usuarios!id_estudiante(nombre_completo, correo_institucional, telefono, semestre, habilidades, enlaces_profesionales)').eq('id_proyecto', proyecto.id).order('fecha_postulacion', { ascending: false });
        if (error) console.error("Error cargando postulaciones:", error); else setPostulaciones(data);
        setLoadingPostulaciones(false);
    };

    const cambiarEstadoPostulacion = async (postulacionId, nuevoEstado) => {
        if (user?.rol !== 'Investigador' && user?.rol !== 'Administrador') return;
        const post = postulaciones.find(p => p.id === postulacionId);

        if (nuevoEstado === 'Aceptado' && proyectoActualInfo?.id) {
            const cuposMax = proyectoActualInfo.cupos_requeridos || 1;
            const { count: aceptadosActuales, error: errCupos } = await supabase
                .from('postulaciones')
                .select('*', { count: 'exact', head: true })
                .eq('id_proyecto', proyectoActualInfo.id)
                .eq('estado', 'Aceptado');

            if (errCupos) {
                toast.error("Error al verificar los cupos disponibles del proyecto.");
                return;
            }
            if ((aceptadosActuales || 0) >= cuposMax) {
                toast.warning(`Cupo lleno: este proyecto solo admite ${cuposMax} alumno(s) y ya tiene ${aceptadosActuales} aceptado(s).`);
                return;
            }
        }

        const { data, error } = await supabase.from('postulaciones').update({ estado: nuevoEstado }).eq('id', postulacionId).select();
        if (error) {
            toast.error(error.message || "Error al actualizar el estado.");
            return;
        }
        if (!data || data.length === 0) {
            toast.error("La base de datos bloqueó la acción (0 filas afectadas). Verifica los permisos RLS.");
            return;
        }
        setPostulaciones(postulaciones.map(p => p.id === postulacionId ? { ...p, estado: nuevoEstado } : p));
        setRefresh(prev => prev + 1);
        toast.success(`Postulación marcada como ${nuevoEstado}.`);
        if (post?.id_estudiante) {
            await supabase.from('notificaciones').insert([{ usuario_id: post.id_estudiante, tipo: nuevoEstado.toLowerCase(), mensaje: `Tu postulación al proyecto "${proyectoActualTit}" ha sido ${nuevoEstado.toLowerCase()}.` }]);
        }
    };

    const abrirModalResidente = (estudiante) => {
        setResidenteSeleccionado(estudiante);
        setIsResidenteModalOpen(true);
    };

    const abrirModalAsesor = (asesor) => {
        setAsesorSeleccionado(asesor);
        setIsAsesorModalOpen(true);
    };

    const totalProyectos = proyectos.length;
    const proyectosActivos = proyectos.filter(p => p.estado?.toLowerCase() === 'activo').length;
    const proyectosFinalizados = proyectos.filter(p => p.estado?.toLowerCase() === 'finalizado').length;
    const proyectosPreparacion = proyectos.filter(p => !p.estado || p.estado?.toLowerCase() === 'en preparación' || p.estado?.toLowerCase() === 'borrador').length;
    const datosGraficaEstado = [
        { name: 'Activos', cantidad: proyectosActivos, color: '#10b981' },
        { name: 'Finalizados', cantidad: proyectosFinalizados, color: '#3b82f6' },
        { name: 'En preparación', cantidad: proyectosPreparacion, color: '#64748b' }
    ];

    const misProyectosDocente = proyectos.filter(p => p.investigador_id === user?.id);

    const proyectosFiltrados = proyectos.filter((proy) => {
        const textoBuscar = busqueda.toLowerCase();
        const coincideTexto = proy.titulo?.toLowerCase().includes(textoBuscar) || (proy.planteamiento_problema || proy.descripcion)?.toLowerCase().includes(textoBuscar) || proy.investigador?.nombre_completo?.toLowerCase().includes(textoBuscar);
        const coincideEstado = filtroEstado === 'Todos' || proy.estado?.toLowerCase() === filtroEstado.toLowerCase();
        const coincideModalidad = filtroModalidad === 'Todas' || proy.modalidad === filtroModalidad;
        const coincideCarrera = filtroCarrera === 'Todas' || proy.carrera?.includes(filtroCarrera) || proy.carrera?.includes('Multidisciplinario');
        return coincideTexto && coincideEstado && coincideModalidad && coincideCarrera;
    });

    return (
        <div className="min-h-screen bg-slate-50 relative">

            {/* BARRA DE NAVEGACIÓN */}
            <nav className="bg-white shadow-sm px-6 py-4 flex justify-between items-center border-b border-slate-200 sticky top-0 z-50">
                <div className="flex items-center gap-3">
                    <Link to="/" className="text-xl font-bold text-blue-900 hover:opacity-90 transition-opacity">
                        TecNM <span className="text-blue-600">Gestión Interna</span>
                    </Link>
                    <Link
                        to="/"
                        className="hidden sm:flex items-center gap-1.5 text-xs font-semibold bg-slate-100 hover:bg-blue-50 text-slate-700 hover:text-blue-700 px-3 py-1.5 rounded-md border border-slate-200 transition-colors"
                    >
                        <svg className="w-4 h-4 text-slate-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" /></svg>
                        Ir al Inicio
                    </Link>
                    <Link
                        to="/directorio"
                        className="hidden sm:flex items-center gap-1.5 text-xs font-semibold bg-indigo-50 hover:bg-indigo-100 text-indigo-700 px-3 py-1.5 rounded-md border border-indigo-200 transition-colors"
                    >
                        <svg className="w-4 h-4 text-indigo-600" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" /></svg>
                        Directorio
                    </Link>
                    <Link
                        to="/convocatorias"
                        className="hidden sm:flex items-center gap-1.5 text-xs font-semibold bg-emerald-50 hover:bg-emerald-100 text-emerald-700 px-3 py-1.5 rounded-md border border-emerald-200 transition-colors"
                    >
                        📄 Convocatorias
                    </Link>
                </div>
                <div className="flex items-center gap-3">
                    <Link to="/perfil" className="hidden md:flex items-center gap-3 bg-white hover:bg-blue-50/80 border border-slate-200 hover:border-blue-300 py-1.5 pl-2 pr-3.5 rounded-full transition-all duration-200 shadow-sm hover:shadow group no-underline" title="Ir a mi perfil">
                        {user?.avatar_url ? (
                            <img src={user.avatar_url} alt="Perfil" className="w-8 h-8 rounded-full object-cover border-2 border-white shadow-sm flex-shrink-0" />
                        ) : (
                            <div className="w-8 h-8 rounded-full bg-blue-600 text-white font-bold text-xs flex items-center justify-center flex-shrink-0 shadow-sm border border-blue-700">
                                {user?.nombre_completo ? user.nombre_completo.split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase() : 'US'}
                            </div>
                        )}
                        <div className="flex items-center gap-2">
                            <span className="text-xs font-bold text-slate-800 group-hover:text-blue-700 transition-colors leading-none">{user?.nombre_completo}</span>
                            <span className="bg-blue-100 text-blue-800 text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider leading-none">{user?.rol}</span>
                        </div>
                        <svg className="w-3.5 h-3.5 text-slate-400 group-hover:text-blue-600 group-hover:translate-x-0.5 transition-all" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M9 5l7 7-7 7" /></svg>
                    </Link>
                    <NotificacionesBell />
                    <Link to="/directorio" className="sm:hidden text-xs bg-indigo-50 text-indigo-700 px-3 py-2 rounded-lg font-semibold hover:bg-indigo-100 transition-colors">Directorio</Link>
                    <Link to="/convocatorias" className="sm:hidden text-xs bg-emerald-50 text-emerald-700 px-3 py-2 rounded-lg font-semibold hover:bg-emerald-100 transition-colors">Convocatorias</Link>
                    <Link to="/perfil" className="sm:hidden text-xs bg-blue-50 text-blue-700 px-3 py-2 rounded-lg font-semibold hover:bg-blue-100 transition-colors">Perfil</Link>
                    <Link to="/" className="sm:hidden text-xs bg-slate-100 text-slate-700 px-3 py-2 rounded-lg font-semibold hover:bg-slate-200 transition-colors">Inicio</Link>
                    <button onClick={handleLogout} className="text-sm bg-slate-100 text-slate-700 px-4 py-2 rounded-lg hover:bg-slate-200 font-semibold transition-colors">Cerrar Sesión</button>
                </div>
            </nav>

            <main className="p-6 md:p-8 max-w-7xl mx-auto relative z-10">
                {/* HERO HEADER DEL DASHBOARD */}
                <div className="relative bg-gradient-to-br from-blue-950 via-blue-900 to-indigo-900 text-white rounded-2xl p-6 md:p-8 mb-8 shadow-lg overflow-hidden">
                    <div className="absolute -top-24 -right-24 w-80 h-80 bg-blue-500/20 rounded-full blur-3xl pointer-events-none" />
                    <div className="absolute -bottom-24 -left-24 w-80 h-80 bg-emerald-500/15 rounded-full blur-3xl pointer-events-none" />

                    <div className="relative flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                        <div>
                            <span className="inline-flex items-center gap-2 bg-white/10 border border-white/20 text-blue-100 text-xs font-semibold px-3 py-1 rounded-full mb-3 backdrop-blur-sm">
                                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                                Panel Operativo • Periodo 2026
                            </span>
                            <h2 className="text-2xl md:text-3xl font-extrabold tracking-tight">Dashboard Analítico</h2>
                            <p className="text-blue-100/85 text-sm mt-1">Métricas operativas y seguimiento de proyectos del TecNM Felipe Carrillo Puerto</p>
                        </div>

                        {(user?.rol === 'Investigador' || user?.rol === 'Administrador') && (
                            <button onClick={() => setIsModalOpen(true)} className="bg-white text-blue-900 hover:bg-blue-50 px-5 py-2.5 rounded-xl font-bold transition-all shadow-md flex items-center gap-2 text-sm flex-shrink-0">
                                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 text-blue-600" viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M10 3a1 1 0 011 1v5h5a1 1 0 110 2h-5v5a1 1 0 11-2 0v-5H4a1 1 0 110-2h5V4a1 1 0 011-1z" clipRule="evenodd" /></svg>
                                Nuevo Proyecto
                            </button>
                        )}
                    </div>
                </div>

                {/* BANNER DESTACADO DE CONVOCATORIAS */}
                <div className="mb-10 bg-white rounded-2xl border border-emerald-200/80 shadow-sm p-5 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 bg-gradient-to-r from-emerald-50/70 via-white to-blue-50/50">
                    <div className="flex items-start gap-4">
                        <div className="w-12 h-12 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center text-2xl flex-shrink-0 border border-emerald-200">
                            📢
                        </div>
                        <div>
                            <div className="flex items-center gap-2 flex-wrap mb-1">
                                <span className="text-[11px] font-bold uppercase tracking-wider bg-emerald-600 text-white px-2.5 py-0.5 rounded-full">
                                    Convocatorias Oficiales
                                </span>
                                {ultimaConvocatoria?.fecha_limite && (
                                    <span className="text-xs font-semibold text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full">
                                        Límite: {new Date(`${ultimaConvocatoria.fecha_limite}T00:00:00`).toLocaleDateString('es-MX', { day: 'numeric', month: 'short', year: 'numeric' })}
                                    </span>
                                )}
                            </div>
                            <h3 className="font-bold text-slate-800 text-base md:text-lg leading-snug">
                                {ultimaConvocatoria
                                    ? ultimaConvocatoria.titulo
                                    : 'Consulta las convocatorias y lineamientos de investigación'}
                            </h3>
                            <p className="text-xs sm:text-sm text-slate-500 mt-0.5 line-clamp-1">
                                {ultimaConvocatoria?.descripcion
                                    ? ultimaConvocatoria.descripcion
                                    : 'Visualiza o descarga los documentos oficiales emitidos por Posgrado e Investigación.'}
                            </p>
                        </div>
                    </div>

                    <div className="flex items-center gap-2.5 w-full md:w-auto flex-shrink-0">
                        {ultimaConvocatoria && (
                            <a
                                href={ultimaConvocatoria.archivo_url}
                                target="_blank"
                                rel="noreferrer"
                                className="flex-1 md:flex-none text-center bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-semibold px-4 py-2 rounded-lg transition-colors shadow-sm"
                            >
                                Ver Convocatoria
                            </a>
                        )}
                        <Link
                            to="/convocatorias"
                            className="flex-1 md:flex-none text-center bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 text-xs sm:text-sm font-semibold px-4 py-2 rounded-lg transition-colors"
                        >
                            {totalConvocatorias > 1 ? `Ver todas (${totalConvocatorias})` : 'Ir a Convocatorias →'}
                        </Link>
                    </div>
                </div>

                {!loadingDatos && proyectos.length > 0 && (
                    <div className="mb-12">
                        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
                            <div className="bg-white p-6 rounded-xl border border-slate-200 border-t-4 border-t-slate-700 shadow-sm flex flex-col justify-center"><span className="text-slate-500 text-sm font-medium mb-1">Total Registrados</span><span className="text-3xl font-bold text-slate-800">{totalProyectos}</span></div>
                            <div className="bg-white p-6 rounded-xl border border-emerald-100 border-t-4 border-t-emerald-500 shadow-sm flex flex-col justify-center"><span className="text-emerald-600 text-sm font-medium mb-1">Activos</span><span className="text-3xl font-bold text-emerald-700">{proyectosActivos}</span></div>
                            <div className="bg-white p-6 rounded-xl border border-blue-100 border-t-4 border-t-blue-600 shadow-sm flex flex-col justify-center"><span className="text-blue-600 text-sm font-medium mb-1">Finalizados</span><span className="text-3xl font-bold text-blue-700">{proyectosFinalizados}</span></div>
                            <div className="bg-white p-6 rounded-xl border border-slate-200 border-t-4 border-t-slate-400 shadow-sm flex flex-col justify-center"><span className="text-slate-500 text-sm font-medium mb-1">En preparación</span><span className="text-3xl font-bold text-slate-600">{proyectosPreparacion}</span></div>
                        </div>

                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                            <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm h-80 flex flex-col"><h3 className="text-slate-700 font-semibold mb-4">Distribución por Estado</h3><div className="flex-1"><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={datosGraficaEstado} innerRadius={60} outerRadius={80} paddingAngle={5} dataKey="cantidad">{datosGraficaEstado.map((entry, index) => <Cell key={`cell-${index}`} fill={entry.color} />)}</Pie><Tooltip /><Legend verticalAlign="bottom" height={36} /></PieChart></ResponsiveContainer></div></div>
                            <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm h-80 flex flex-col"><h3 className="text-slate-700 font-semibold mb-4">Volumen de Proyectos</h3><div className="flex-1"><ResponsiveContainer width="100%" height="100%"><BarChart data={datosGraficaEstado} margin={{ top: 20, right: 30, left: 0, bottom: 5 }}><CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" /><XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: '#64748b', fontSize: 12 }} /><YAxis allowDecimals={false} axisLine={false} tickLine={false} tick={{ fill: '#64748b', fontSize: 12 }} /><Tooltip cursor={{ fill: '#f1f5f9' }} /><Bar dataKey="cantidad" radius={[4, 4, 0, 0]}>{datosGraficaEstado.map((entry, index) => <Cell key={`cell-${index}`} fill={entry.color} />)}</Bar></BarChart></ResponsiveContainer></div></div>
                        </div>
                    </div>
                )}

                {/* ========================================== */}
                {/* SECCIÓN: MIS PROYECTOS (DOCENTE / ADMIN)  */}
                {/* ========================================== */}
                {(user?.rol === 'Investigador' || user?.rol === 'Administrador') && (
                    <div className="mb-12">
                        <div className="bg-gradient-to-r from-blue-950 via-blue-900 to-indigo-900 text-white px-6 py-4 rounded-xl shadow-sm flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 mb-6">
                            <div>
                                <h3 className="text-lg font-extrabold tracking-tight">Mis Proyectos Asignados</h3>
                                <p className="text-xs text-blue-200 mt-0.5">Propuestas bajo tu asesoría y autoría técnica</p>
                            </div>
                            <span className="text-xs font-bold bg-white/15 text-white border border-white/25 px-3.5 py-1 rounded-full backdrop-blur-sm">
                                {misProyectosDocente.length} {misProyectosDocente.length === 1 ? 'proyecto' : 'proyectos'}
                            </span>
                        </div>

                        {misProyectosDocente.length === 0 ? (
                            <div className="bg-white p-8 rounded-xl shadow-sm border border-slate-200 text-center text-slate-500">Aún no has creado ningún proyecto. Haz clic en "Nuevo Proyecto" para publicar una propuesta.</div>
                        ) : (
                            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                                {misProyectosDocente.map((proyecto) => {
                                    const postulacionesArray = proyecto.postulaciones || [];
                                    const aceptados = postulacionesArray.filter(p => p.estado === 'Aceptado').length;
                                    const pendientes = postulacionesArray.filter(p => p.estado === 'Pendiente').length;
                                    const residentesActivos = postulacionesArray.filter(p => p.estado === 'Aceptado');
                                    const cuposTotales = proyecto.cupos_requeridos || 1;
                                    const estaLleno = aceptados >= cuposTotales;
                                    const porcentaje = Math.min(100, Math.round((aceptados / cuposTotales) * 100));

                                    return (
                                        <div key={proyecto.id} className="bg-white p-6 rounded-xl shadow-sm border border-slate-200 border-t-4 border-t-indigo-600 hover:shadow-md hover:-translate-y-0.5 transition-all flex flex-col h-full relative">

                                            {/* Cabecera del Proyecto */}
                                            <div className="flex flex-col items-center mb-2 gap-2 w-full text-center">
                                                <span className={`text-xs px-2.5 py-1 rounded-full font-medium border flex-shrink-0 ${proyecto.estado?.toLowerCase() === 'activo' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : proyecto.estado?.toLowerCase() === 'finalizado' ? 'bg-blue-50 text-blue-700 border-blue-200' : 'bg-slate-100 text-slate-700 border-slate-200'}`}>
                                                    {proyecto.estado || 'Activo'}
                                                </span>
                                                <h4 className="font-extrabold text-lg text-slate-800 leading-tight">{proyecto.titulo}</h4>
                                            </div>
                                            <hr className="border-slate-100 my-3 w-full" />

                                            {/* Info Básica */}
                                            <div className="flex flex-col items-center justify-center gap-1.5 my-1 text-sm w-full text-center">
                                                <p className="leading-snug"><span className="font-bold text-indigo-700 bg-indigo-50 border border-indigo-100 px-2 py-0.5 rounded-md mr-1.5 text-xs uppercase tracking-wide">Carrera:</span><span className="font-semibold text-slate-800">{proyecto.carrera || 'Multidisciplinario'}</span></p>
                                                <p className="leading-snug"><span className="font-bold text-purple-700 bg-purple-50 border border-purple-100 px-2 py-0.5 rounded-md mr-1.5 text-xs uppercase tracking-wide">Modalidad:</span><span className="font-semibold text-slate-800">{proyecto.modalidad || 'Presencial'}</span></p>
                                            </div>
                                            <hr className="border-slate-100 my-3 w-full" />

                                            <p className="text-slate-600 text-sm mb-4 line-clamp-3 text-center">
                                                {proyecto.planteamiento_problema || proyecto.descripcion}
                                            </p>

                                            <div className="flex flex-col items-center text-sm mb-4 w-full text-center">
                                                <p><span className="font-bold text-blue-700 bg-blue-50 border border-blue-100 px-2 py-0.5 rounded-md mr-1.5 text-xs uppercase tracking-wide">Investigador:</span><span className="font-bold text-slate-800 uppercase">{proyecto.investigador?.nombre_completo || 'No asignado'}</span></p>
                                            </div>

                                            {/* BARRA DE PROGRESO DE CUPOS */}
                                            <div className="w-full bg-slate-50 p-2.5 rounded-lg border border-slate-100 mt-auto">
                                                <div className="flex justify-between items-center text-xs mb-1.5">
                                                    <span className="font-medium text-slate-600">Cupos de Residentes:</span>
                                                    <span className={`font-bold ${estaLleno ? 'text-red-600' : 'text-blue-600'}`}>{aceptados} / {cuposTotales} {estaLleno ? '(Lleno)' : 'ocupados'}</span>
                                                </div>
                                                <div className="w-full bg-slate-200 h-2 rounded-full overflow-hidden">
                                                    <div className={`h-full transition-all duration-300 ${estaLleno ? 'bg-red-500' : 'bg-blue-600'}`} style={{ width: `${porcentaje}%` }} />
                                                </div>
                                            </div>

                                            {/* BLOQUE "EQUIPO DE TRABAJO" (SÓLO SI HAY RESIDENTES ACEPTADOS) */}
                                            {residentesActivos.length > 0 && (
                                                <div className="w-full bg-indigo-50 border border-indigo-100 p-3 rounded-lg mt-3 text-left">
                                                    <p className="text-[10px] font-bold text-indigo-800 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                                                        <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" /></svg>
                                                        Equipo de Trabajo ({residentesActivos.length})
                                                    </p>
                                                    <div className="flex flex-wrap gap-2">
                                                        {residentesActivos.map(res => (
                                                            <button
                                                                key={res.id}
                                                                onClick={() => abrirModalResidente(res.estudiante)}
                                                                className="flex items-center gap-2 bg-white border border-indigo-200 pl-1 pr-3 py-1 rounded-full hover:bg-indigo-100 transition-colors shadow-sm w-full sm:w-auto overflow-hidden group"
                                                                title="Ver expediente del residente"
                                                            >
                                                                {res.estudiante?.avatar_url ? (
                                                                    <img src={res.estudiante.avatar_url} alt="Avatar" className="w-6 h-6 rounded-full object-cover border border-slate-200" />
                                                                ) : (
                                                                    <div className="w-6 h-6 rounded-full bg-indigo-600 text-white font-bold text-[9px] flex items-center justify-center flex-shrink-0">
                                                                        {res.estudiante?.nombre_completo ? res.estudiante.nombre_completo.substring(0, 2).toUpperCase() : 'RS'}
                                                                    </div>
                                                                )}
                                                                <span className="text-xs font-semibold text-slate-700 truncate group-hover:text-indigo-800">{res.estudiante?.nombre_completo}</span>
                                                            </button>
                                                        ))}
                                                    </div>
                                                </div>
                                            )}

                                            {/* BOTONERA INFERIOR */}
                                            <div className="flex justify-center items-center border-t border-slate-100 pt-3 mt-4 gap-2 w-full">
                                                <button onClick={() => abrirModalPostulaciones(proyecto)} className="relative text-xs font-bold bg-purple-50 text-purple-700 hover:bg-purple-100 border border-purple-200 px-3 py-1.5 rounded-md transition-colors flex items-center gap-1.5">
                                                    Solicitudes {pendientes > 0 && <span className="bg-red-500 text-white text-[10px] px-1.5 py-0.2 rounded-full font-bold">{pendientes}</span>}
                                                </button>
                                                <div className="flex items-center justify-center gap-2">
                                                    <Link to={`/proyecto/${proyecto.id}`} className="text-xs font-semibold text-slate-600 hover:text-blue-600 transition-colors">Espacio</Link>
                                                    <button onClick={() => abrirModalEdicion(proyecto)} className="text-xs font-semibold text-blue-600 hover:text-blue-800 transition-colors">Editar</button>
                                                    <button onClick={() => handleEliminar(proyecto.id)} className="text-xs font-semibold text-red-500 hover:text-red-700 transition-colors">Borrar</button>
                                                </div>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                )}

                {/* SECCIÓN: MIS POSTULACIONES (ESTUDIANTE) */}
                {user?.rol === 'Estudiante' && (
                    <div className="mb-12">
                        <div className="bg-gradient-to-r from-blue-950 via-blue-900 to-indigo-900 text-white px-6 py-4 rounded-xl shadow-sm flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 mb-6">
                            <div>
                                <h3 className="text-lg font-extrabold tracking-tight">Mis Postulaciones</h3>
                                <p className="text-xs text-blue-200 mt-0.5">Seguimiento del dictamen de tus solicitudes enviadas</p>
                            </div>
                            <span className="text-xs font-bold bg-white/15 text-white border border-white/25 px-3.5 py-1 rounded-full backdrop-blur-sm">
                                {misPostulaciones.length} {misPostulaciones.length === 1 ? 'solicitud' : 'solicitudes'}
                            </span>
                        </div>

                        {misPostulaciones.length === 0 ? (
                            <div className="bg-white p-8 rounded-xl shadow-sm border border-slate-200 text-center text-slate-500">Aún no te has postulado a ningún proyecto.</div>
                        ) : (
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                {misPostulaciones.map((post) => (
                                    <div key={post.id} className="bg-white p-6 rounded-xl shadow-sm border border-slate-200 border-t-4 border-t-blue-600 hover:shadow-md transition-all flex flex-col h-full">
                                        <div className="flex justify-between items-start mb-3 gap-4">
                                            <h3 className="font-bold text-lg text-slate-800 leading-tight">{post.proyecto?.titulo || 'Proyecto Eliminado'}</h3>
                                            <span className={`text-xs px-3 py-1 rounded-full font-bold border flex-shrink-0 ${post.estado === 'Aceptado' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : post.estado === 'Rechazado' ? 'bg-red-50 text-red-700 border-red-200' : 'bg-amber-50 text-amber-700 border-amber-200'}`}>{post.estado}</span>
                                        </div>
                                        <p className="text-sm text-slate-500 mb-4 flex-grow line-clamp-2">{post.proyecto?.planteamiento_problema || post.proyecto?.descripcion}</p>

                                        <div className="flex flex-col gap-2 w-full mt-auto border-t border-slate-100 pt-4">
                                            <div className="flex justify-between items-center w-full">
                                                <button
                                                    onClick={() => post.proyecto?.investigador && abrirModalAsesor(post.proyecto.investigador)}
                                                    disabled={!post.proyecto?.investigador}
                                                    className="flex items-center gap-2 text-left group hover:bg-slate-50 p-1.5 rounded-lg transition-colors -ml-1.5 disabled:opacity-60 disabled:cursor-default"
                                                    title="Ver perfil del investigador"
                                                >
                                                    {post.proyecto?.investigador?.avatar_url ? (
                                                        <img src={post.proyecto.investigador.avatar_url} className="w-9 h-9 rounded-full object-cover border border-slate-200 shadow-sm" alt="Asesor" />
                                                    ) : (
                                                        <div className="w-9 h-9 rounded-full bg-blue-100 text-blue-700 font-bold text-sm flex items-center justify-center shadow-sm">
                                                            {post.proyecto?.investigador?.nombre_completo?.substring(0, 2).toUpperCase() || 'IN'}
                                                        </div>
                                                    )}
                                                    <div>
                                                        <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider leading-none mb-1">Asesor Técnico</p>
                                                        <p className="text-xs font-bold text-slate-700 group-hover:text-blue-600 transition-colors uppercase leading-none">{post.proyecto?.investigador?.nombre_completo || 'No disponible'}</p>
                                                    </div>
                                                </button>
                                                {post.proyecto?.id ? (
                                                    <Link to={`/proyecto/${post.proyecto.id}`} className="text-xs font-semibold text-blue-600 hover:text-blue-800 transition-colors bg-blue-50 px-3 py-1.5 rounded-md flex-shrink-0">Ver Proyecto</Link>
                                                ) : (
                                                    <span className="text-xs font-semibold text-slate-400 bg-slate-100 px-3 py-1.5 rounded-md flex-shrink-0">No disponible</span>
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                )}

                {/* PANEL DE GESTIÓN INTELIGENTE (ADMINISTRADOR E INVESTIGADOR) */}
                {(user?.rol === 'Administrador' || user?.rol === 'Investigador') && (
                    <AdminPanel onRefreshProyectos={() => setRefresh(prev => prev + 1)} user={user} />
                )}

                {/* ENCABEZADO: CATÁLOGO GENERAL DE PROYECTOS */}
                <div className="bg-gradient-to-r from-blue-950 via-blue-900 to-indigo-900 text-white px-6 py-4 rounded-xl shadow-sm flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6 mt-6">
                    <div>
                        <h3 className="text-lg font-extrabold tracking-tight">Catálogo General de Proyectos</h3>
                        <p className="text-xs text-blue-200 mt-0.5">
                            {proyectosFiltrados.length} {proyectosFiltrados.length === 1 ? 'propuesta registrada' : 'propuestas registradas'} en el periodo
                        </p>
                    </div>

                    {/* SEGURO MODO EDICIÓN GLOBAL PARA ADMINISTRADOR */}
                    {user?.rol === 'Administrador' && (
                        <label className="flex items-center cursor-pointer gap-2.5 bg-white/10 hover:bg-white/15 px-3.5 py-2 rounded-full border border-white/20 backdrop-blur-sm transition-colors">
                            <span className="text-xs font-bold text-amber-200">Modo Edición Global:</span>
                            <div className="relative">
                                <input
                                    type="checkbox"
                                    className="sr-only"
                                    checked={modoEdicionGlobal}
                                    onChange={() => setModoEdicionGlobal(!modoEdicionGlobal)}
                                />
                                <div className={`block w-8 h-4 rounded-full transition-colors ${modoEdicionGlobal ? 'bg-amber-400' : 'bg-slate-600'}`}></div>
                                <div className={`absolute left-0.5 top-0.5 bg-white w-3 h-3 rounded-full transition-transform ${modoEdicionGlobal ? 'translate-x-4' : 'translate-x-0'}`}></div>
                            </div>
                        </label>
                    )}
                </div>

                {/* BARRA DE BÚSQUEDA Y FILTRADO */}
                <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex flex-col gap-4 mb-6">
                    <div className="relative w-full">
                        <input type="text" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} placeholder="Buscar por proyecto, planteamiento o docente..." className="w-full pl-10 pr-4 py-2.5 border border-slate-300 rounded-lg text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 transition-colors" />
                        <svg className="w-5 h-5 text-slate-400 absolute left-3 top-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" /></svg>
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                        <select value={filtroEstado} onChange={(e) => setFiltroEstado(e.target.value)} className="bg-slate-50 border border-slate-300 text-slate-700 text-sm rounded-lg px-3 py-2 outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer">
                            <option value="Todos">Estado: Todos</option><option value="Activo">Activos</option><option value="En preparación">En preparación</option><option value="Finalizado">Finalizado</option>
                        </select>
                        <select value={filtroModalidad} onChange={(e) => setFiltroModalidad(e.target.value)} className="bg-slate-50 border border-slate-300 text-slate-700 text-sm rounded-lg px-3 py-2 outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer">
                            <option value="Todas">Modalidad: Todas</option>
                            {OPCIONES_MODALIDAD.map(m => <option key={m} value={m}>{m}</option>)}
                        </select>
                        <select value={filtroCarrera} onChange={(e) => setFiltroCarrera(e.target.value)} className="bg-slate-50 border border-slate-300 text-slate-700 text-sm rounded-lg px-3 py-2 outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer max-w-[200px] truncate">
                            <option value="Todas">Carrera: Todas</option>
                            {LISTA_CARRERAS.map(c => <option key={c} value={c}>{c}</option>)}
                        </select>

                        {(busqueda || filtroEstado !== 'Todos' || filtroModalidad !== 'Todas' || filtroCarrera !== 'Todas') && (
                            <button onClick={() => { setBusqueda(''); setFiltroEstado('Todos'); setFiltroModalidad('Todas'); setFiltroCarrera('Todas'); }} className="text-xs text-red-600 hover:text-red-700 font-bold whitespace-nowrap px-3 py-2 bg-red-50 hover:bg-red-100 rounded-lg transition-colors ml-auto">
                                Limpiar Filtros
                            </button>
                        )}
                    </div>
                </div>

                {loadingDatos ? (
                    <div className="bg-white p-8 rounded-xl shadow-sm border border-slate-200 text-center text-slate-500">Cargando base de datos...</div>
                ) : proyectos.length === 0 ? (
                    <div className="bg-white p-12 rounded-xl shadow-sm border border-slate-200 text-center flex flex-col items-center"><div className="text-slate-400 mb-2 text-4xl">📂</div><h3 className="text-lg font-medium text-slate-700">El sistema está vacío</h3></div>
                ) : proyectosFiltrados.length === 0 ? (
                    <div className="text-center py-12 bg-white rounded-xl border border-dashed border-slate-300"><svg className="w-12 h-12 text-slate-300 mx-auto mb-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9.172 16.172a4 4 0 015.656 0M9 10h.01M15 10h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg><p className="text-slate-500 text-sm">No se encontraron proyectos con los criterios de búsqueda.</p></div>
                ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                        {proyectosFiltrados.map((proyecto) => {
                            const aceptados = proyecto.postulaciones ? proyecto.postulaciones.filter(p => p.estado === 'Aceptado').length : 0;
                            const cuposTotales = proyecto.cupos_requeridos || 1;
                            const estaLleno = aceptados >= cuposTotales;
                            const porcentaje = Math.min(100, Math.round((aceptados / cuposTotales) * 100));

                            return (
                                <div key={proyecto.id} className="bg-white p-6 rounded-xl shadow-sm border border-slate-200 border-t-4 border-t-blue-600 hover:shadow-md hover:-translate-y-0.5 transition-all flex flex-col items-center text-center h-full">
                                    <div className="flex flex-col items-center mb-2 gap-2 w-full">
                                        <span className={`text-xs px-2.5 py-1 rounded-full font-medium border flex-shrink-0 ${proyecto.estado?.toLowerCase() === 'activo' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : proyecto.estado?.toLowerCase() === 'finalizado' ? 'bg-blue-50 text-blue-700 border-blue-200' : 'bg-slate-100 text-slate-700 border-slate-200'}`}>
                                            {proyecto.estado || 'Activo'}
                                        </span>
                                        <h3 className="font-extrabold text-lg text-slate-800 leading-tight">{proyecto.titulo}</h3>
                                        {estaLleno && (<span className="text-[11px] px-2 py-0.5 rounded-full font-bold bg-red-100 text-red-700 border border-red-200">Lleno</span>)}
                                    </div>
                                    <hr className="border-slate-100 my-3 w-full" />
                                    <div className="flex flex-col items-center justify-center gap-1.5 my-1 text-sm w-full">
                                        <p className="leading-snug"><span className="font-bold text-indigo-700 bg-indigo-50 border border-indigo-100 px-2 py-0.5 rounded-md mr-1.5 text-xs uppercase tracking-wide">Carrera:</span><span className="font-semibold text-slate-800">{proyecto.carrera || 'Multidisciplinario'}</span></p>
                                        <p className="leading-snug"><span className="font-bold text-purple-700 bg-purple-50 border border-purple-100 px-2 py-0.5 rounded-md mr-1.5 text-xs uppercase tracking-wide">Modalidad:</span><span className="font-semibold text-slate-800">{proyecto.modalidad || 'Presencial'}</span></p>
                                    </div>
                                    <hr className="border-slate-100 my-3 w-full" />
                                    <p className="text-slate-600 text-sm mb-4 line-clamp-3 flex-grow">{proyecto.planteamiento_problema || proyecto.descripcion}</p>
                                    <div className="flex flex-col items-center text-sm mb-4 w-full">
                                        <p><span className="font-bold text-blue-700 bg-blue-50 border border-blue-100 px-2 py-0.5 rounded-md mr-1.5 text-xs uppercase tracking-wide">Investigador:</span><span className="font-bold text-slate-800 uppercase">{proyecto.investigador?.nombre_completo || 'No asignado'}</span></p>
                                    </div>
                                    <div className="w-full bg-slate-50 p-2.5 rounded-lg border border-slate-100 mb-4 mt-auto">
                                        <div className="flex justify-between items-center text-xs mb-1.5">
                                            <span className="font-medium text-slate-600">Cupos de Residentes:</span>
                                            <span className={`font-bold ${estaLleno ? 'text-red-600' : 'text-blue-600'}`}>{aceptados} / {cuposTotales} {estaLleno ? '(Sin cupo)' : 'ocupados'}</span>
                                        </div>
                                        <div className="w-full bg-slate-200 h-2 rounded-full overflow-hidden">
                                            <div className={`h-full transition-all duration-300 ${estaLleno ? 'bg-red-500' : 'bg-blue-600'}`} style={{ width: `${porcentaje}%` }} />
                                        </div>
                                    </div>
                                    <div className="flex flex-wrap justify-center items-center border-t border-slate-100 pt-4 w-full gap-3">
                                        <Link to={`/proyecto/${proyecto.id}`} className="text-sm font-semibold text-slate-600 hover:text-blue-600 transition-colors">
                                            Ver Detalle
                                        </Link>

                                        {/* CONTROLES DISPONIBLES SÓLO SI ERES EL AUTOR (INVESTIGADOR/ADMIN) O EL ADMIN EN MODO EDICIÓN GLOBAL */}
                                        {((user?.rol === 'Investigador' && user?.id === proyecto.investigador_id) || (user?.rol === 'Administrador' && (user?.id === proyecto.investigador_id || modoEdicionGlobal))) && (
                                            <>
                                                <span className="text-slate-300">|</span>
                                                <button
                                                    onClick={() => abrirModalPostulaciones(proyecto)}
                                                    className="text-xs font-bold text-purple-600 hover:text-purple-800 transition-colors"
                                                >
                                                    Solicitudes
                                                </button>
                                                <button
                                                    onClick={() => abrirModalEdicion(proyecto)}
                                                    className="text-xs font-bold text-blue-600 hover:text-blue-800 transition-colors"
                                                >
                                                    Editar
                                                </button>
                                                <button
                                                    onClick={() => handleEliminar(proyecto.id)}
                                                    className="text-xs font-bold text-red-500 hover:text-red-700 transition-colors"
                                                >
                                                    Borrar
                                                </button>
                                            </>
                                        )}
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                )}
            </main>

            {(user?.rol === 'Investigador' || user?.rol === 'Administrador') && (
                <>
                    {/* MODAL: VER POSTULACIONES */}
                    {isPostulacionesModalOpen && (
                        <div className="fixed inset-0 bg-slate-900 bg-opacity-50 flex items-center justify-center z-50 p-4">
                            <div className="bg-white rounded-xl shadow-xl max-w-3xl w-full max-h-[90vh] flex flex-col overflow-hidden">
                                <div className="px-6 py-4 border-b border-slate-100 flex justify-between items-center bg-slate-50">
                                    <h3 className="text-lg font-bold text-slate-800 truncate pr-4">Solicitudes: {proyectoActualTit}</h3>
                                    <button onClick={() => setIsPostulacionesModalOpen(false)} className="text-slate-400 hover:text-slate-600 font-bold text-xl flex-shrink-0">✕</button>
                                </div>
                                <div className="p-6 overflow-y-auto flex-1 bg-white">
                                    {loadingPostulaciones ? (
                                        <p className="text-center text-slate-500 py-4">Cargando solicitudes...</p>
                                    ) : postulaciones.length === 0 ? (
                                        <div className="text-center py-8">
                                            <p className="text-4xl mb-2">📬</p>
                                            <p className="text-slate-500 font-medium">Aún no hay alumnos postulados a este proyecto.</p>
                                        </div>
                                    ) : (
                                        <div className="space-y-4">
                                            {postulaciones.map(postulacion => (
                                                <div key={postulacion.id} className="border border-slate-200 rounded-lg p-5 flex flex-col md:flex-row justify-between items-start md:items-center gap-4 bg-slate-50 hover:bg-slate-100 transition-colors">
                                                    <div className="flex-1 w-full">
                                                        <p className="font-bold text-slate-800 uppercase text-lg">{postulacion.estudiante?.nombre_completo || 'Alumno Desconocido'}</p>

                                                        <div className="flex flex-wrap items-center gap-3 mb-4 mt-1">
                                                            <p className="text-sm text-blue-600 font-medium flex items-center gap-1.5">
                                                                <span>📧</span> {postulacion.estudiante?.correo_institucional}
                                                            </p>
                                                            {postulacion.estudiante?.telefono && (
                                                                <>
                                                                    <span className="text-slate-300">|</span>
                                                                    <a
                                                                        href={`tel:${postulacion.estudiante.telefono.replace(/\s+/g, '')}`}
                                                                        className="text-sm font-semibold text-slate-600 hover:text-slate-800 flex items-center gap-1.5 transition-colors"
                                                                        title="Llamar o copiar teléfono"
                                                                    >
                                                                        <span>📱</span> {postulacion.estudiante.telefono}
                                                                    </a>
                                                                    <a
                                                                        href={`https://wa.me/52${postulacion.estudiante.telefono.replace(/\D/g, '')}`}
                                                                        target="_blank"
                                                                        rel="noreferrer"
                                                                        className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 px-2 py-0.5 rounded transition-colors shadow-sm"
                                                                        title="Abrir chat de WhatsApp"
                                                                    >
                                                                        <svg className="w-3.5 h-3.5 fill-current text-emerald-600" viewBox="0 0 24 24">
                                                                            <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51a12.8 12.8 0 00-.57-.01c-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
                                                                        </svg>
                                                                        WhatsApp
                                                                    </a>
                                                                </>
                                                            )}
                                                        </div>

                                                        <div className="grid grid-cols-2 gap-3 mb-4 bg-white p-3 rounded-lg border border-slate-200 shadow-sm">
                                                            <div className="text-xs">
                                                                <span className="font-bold text-slate-500 uppercase block mb-1">Semestre:</span>
                                                                <span className="font-medium text-slate-800 bg-slate-100 px-2 py-1 rounded">
                                                                    {postulacion.estudiante?.semestre ? `${postulacion.estudiante.semestre}º Semestre` : 'No registrado'}
                                                                </span>
                                                            </div>
                                                            <div className="text-xs">
                                                                <span className="font-bold text-slate-500 uppercase block mb-1">Enlaces:</span>
                                                                {postulacion.estudiante?.enlaces_profesionales ? (
                                                                    <a href={postulacion.estudiante.enlaces_profesionales} target="_blank" rel="noreferrer" className="font-semibold text-blue-600 hover:text-blue-800 hover:underline truncate block">Ver Portafolio / GitHub ↗</a>
                                                                ) : (
                                                                    <span className="text-slate-400 italic">Sin enlaces</span>
                                                                )}
                                                            </div>
                                                            <div className="text-xs col-span-2 mt-1">
                                                                <span className="font-bold text-slate-500 uppercase block mb-1">Habilidades Técnicas:</span>
                                                                <p className="font-medium text-slate-700 whitespace-pre-wrap">{postulacion.estudiante?.habilidades || 'No registradas'}</p>
                                                            </div>
                                                        </div>

                                                        <div className="bg-white p-3 rounded border border-slate-200 mb-3">
                                                            <p className="text-xs font-bold text-slate-500 uppercase mb-1">Carta de Motivos:</p>
                                                            <p className="text-sm text-slate-700 italic">"{postulacion.mensaje_estudiante || 'Sin mensaje'}"</p>
                                                        </div>

                                                        <div className="flex flex-wrap items-center gap-4 text-sm">
                                                            <p className="text-slate-500">Estado actual: <span className={`font-bold px-2 py-0.5 rounded-full ${postulacion.estado === 'Aceptado' ? 'bg-emerald-100 text-emerald-700' : postulacion.estado === 'Rechazado' ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-700'}`}>{postulacion.estado}</span></p>
                                                            {postulacion.documento_kardex_url && (
                                                                <a href={postulacion.documento_kardex_url} target="_blank" rel="noreferrer" className="text-blue-600 hover:text-blue-800 font-semibold flex items-center gap-1 bg-blue-50 px-2 py-1 rounded transition-colors">
                                                                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14"></path></svg> Ver Carta de Solicitud
                                                                </a>
                                                            )}
                                                        </div>
                                                    </div>

                                                    <div className="flex md:flex-col gap-2 w-full md:w-auto mt-2 md:mt-0 flex-shrink-0">
                                                        {postulacion.estado !== 'Aceptado' && (<button onClick={() => cambiarEstadoPostulacion(postulacion.id, 'Aceptado')} className="flex-1 md:flex-none bg-emerald-100 text-emerald-700 hover:bg-emerald-200 px-6 py-2 rounded-md text-sm font-bold transition-colors shadow-sm">Aceptar</button>)}
                                                        {postulacion.estado !== 'Rechazado' && (<button onClick={() => cambiarEstadoPostulacion(postulacion.id, 'Rechazado')} className="flex-1 md:flex-none bg-red-100 text-red-700 hover:bg-red-200 px-6 py-2 rounded-md text-sm font-bold transition-colors shadow-sm">Rechazar</button>)}
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            </div>
                        </div>
                    )}

                    {/* MODAL: EXPEDIENTE DE RESIDENTE ACTIVO */}
                    {isResidenteModalOpen && residenteSeleccionado && (
                        <div className="fixed inset-0 bg-slate-900 bg-opacity-50 flex items-center justify-center z-50 p-4">
                            <div className="bg-white rounded-xl shadow-2xl max-w-md w-full overflow-hidden">
                                <div className="bg-indigo-700 px-6 py-4 flex justify-between items-center relative overflow-hidden">
                                    <div className="absolute -right-4 -top-4 w-24 h-24 bg-white opacity-10 rounded-full blur-xl"></div>
                                    <h3 className="text-lg font-bold text-white relative z-10 flex items-center gap-2">
                                        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 6H5a2 2 0 00-2 2v9a2 2 0 002 2h14a2 2 0 002-2V8a2 2 0 00-2-2h-5m-4 0V5a2 2 0 114 0v1m-4 0a2 2 0 104 0m-5 8a2 2 0 100-4 2 2 0 000 4zm0 0c1.306 0 2.417.835 2.83 2M9 14a3.001 3.001 0 00-2.83 2M15 11h3m-3 4h2" /></svg>
                                        Expediente del Residente
                                    </h3>
                                    <button onClick={() => setIsResidenteModalOpen(false)} className="text-indigo-200 hover:text-white font-bold text-xl relative z-10">✕</button>
                                </div>
                                <div className="p-6 bg-slate-50">
                                    <div className="flex flex-col items-center mb-6 text-center">
                                        {residenteSeleccionado.avatar_url ? (
                                            <img src={residenteSeleccionado.avatar_url} className="w-20 h-20 rounded-full object-cover border-4 border-white shadow-sm mb-3" alt="Avatar" />
                                        ) : (
                                            <div className="w-20 h-20 rounded-full bg-indigo-100 border-4 border-white shadow-sm flex items-center justify-center text-indigo-700 font-bold text-2xl mb-3">
                                                {residenteSeleccionado.nombre_completo?.substring(0, 2).toUpperCase()}
                                            </div>
                                        )}
                                        <h4 className="text-xl font-bold text-slate-800 leading-tight">{residenteSeleccionado.nombre_completo}</h4>
                                        <p className="text-sm font-semibold text-slate-500 mt-1">{residenteSeleccionado.carrera || 'Ingeniería en Sistemas Computacionales'}</p>
                                        <p className="text-xs font-bold text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded-full mt-2 border border-indigo-100">Matrícula: {residenteSeleccionado.numero_control || 'N/A'}</p>
                                    </div>

                                    <div className="bg-white rounded-lg border border-slate-200 shadow-sm p-4 space-y-4">
                                        <div>
                                            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wide mb-1.5">Contacto Directo</p>
                                            <p className="text-sm font-medium text-slate-700 break-all mb-2 flex items-center gap-2">
                                                <span>📧</span> {residenteSeleccionado.correo_institucional}
                                            </p>
                                            {residenteSeleccionado.telefono ? (
                                                <div className="flex flex-wrap items-center gap-2 mt-1">
                                                    <a
                                                        href={`tel:${residenteSeleccionado.telefono.replace(/\s+/g, '')}`}
                                                        className="text-sm font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 px-2.5 py-1 rounded-md border border-slate-200 flex items-center gap-1.5 transition-colors"
                                                        title="Llamar o copiar teléfono"
                                                    >
                                                        <span>📱</span> {residenteSeleccionado.telefono}
                                                    </a>
                                                    <a
                                                        href={`https://wa.me/52${residenteSeleccionado.telefono.replace(/\D/g, '')}`}
                                                        target="_blank"
                                                        rel="noreferrer"
                                                        className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 px-2.5 py-1 rounded-md transition-colors shadow-sm"
                                                        title="Abrir chat de WhatsApp"
                                                    >
                                                        <svg className="w-3.5 h-3.5 fill-current text-emerald-600" viewBox="0 0 24 24">
                                                            <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51a12.8 12.8 0 00-.57-.01c-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
                                                        </svg>
                                                        WhatsApp
                                                    </a>
                                                </div>
                                            ) : (
                                                <p className="text-xs text-slate-400 italic mt-1">📱 Sin teléfono registrado</p>
                                            )}
                                        </div>

                                        <div className="pt-3 border-t border-slate-100">
                                            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wide mb-1">Habilidades Técnicas</p>
                                            <p className="text-sm text-slate-700 whitespace-pre-wrap">{residenteSeleccionado.habilidades || 'No especificadas.'}</p>
                                        </div>

                                        {residenteSeleccionado.enlaces_profesionales && (
                                            <div className="pt-3 border-t border-slate-100">
                                                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wide mb-1">Portafolio / Enlaces</p>
                                                <a href={residenteSeleccionado.enlaces_profesionales} target="_blank" rel="noreferrer" className="text-sm font-semibold text-blue-600 hover:underline break-all">
                                                    {residenteSeleccionado.enlaces_profesionales}
                                                </a>
                                            </div>
                                        )}
                                    </div>
                                    <div className="mt-6 flex justify-end">
                                        <button onClick={() => setIsResidenteModalOpen(false)} className="bg-slate-800 text-white px-6 py-2 rounded-lg text-sm font-bold hover:bg-slate-900 transition-colors shadow-sm w-full">Cerrar Expediente</button>
                                    </div>
                                </div>
                            </div>
                        </div>
                    )}

                    {/* MODAL: CREAR */}
                    {isModalOpen && (
                        <div className="fixed inset-0 bg-slate-900 bg-opacity-50 flex items-center justify-center z-50 p-4">
                            <div className="bg-white rounded-xl shadow-xl max-w-2xl w-full max-h-[90vh] flex flex-col">
                                <div className="px-6 py-4 border-b border-slate-100 flex-shrink-0">
                                    <h3 className="text-lg font-bold text-slate-800">Crear Nuevo Proyecto</h3>
                                </div>
                                <form onSubmit={handleCrearProyecto} className="p-6 space-y-4 overflow-y-auto">
                                    <div><label className="block text-sm font-medium text-slate-700 mb-1">Título</label><input type="text" required value={nuevoTitulo} onChange={(e) => setNuevoTitulo(e.target.value)} className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none" /></div>
                                    <div><label className="block text-sm font-medium text-slate-700 mb-1">Planteamiento del problema</label><textarea required rows="3" value={nuevoPlanteamiento} onChange={(e) => setNuevoPlanteamiento(e.target.value)} className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none resize-none" /></div>
                                    <div><label className="block text-sm font-medium text-slate-700 mb-1">Objetivo general</label><textarea required rows="2" value={nuevoObjetivoGeneral} onChange={(e) => setNuevoObjetivoGeneral(e.target.value)} className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none resize-none" /></div>
                                    <div>
                                        <div className="flex justify-between items-center mb-1.5">
                                            <label className="block text-sm font-medium text-slate-700">Objetivos Específicos</label>
                                            <button
                                                type="button"
                                                onClick={() => setNuevoObjetivosEspecificos([...nuevoObjetivosEspecificos, ''])}
                                                className="text-xs font-semibold text-blue-600 hover:text-blue-800 hover:underline"
                                            >
                                                + Agregar objetivo
                                            </button>
                                        </div>
                                        <div className="space-y-2">
                                            {nuevoObjetivosEspecificos.map((obj, idx) => (
                                                <div key={idx} className="flex items-center gap-2">
                                                    <span className="text-xs font-bold text-slate-400 w-5 text-right flex-shrink-0">{idx + 1}.</span>
                                                    <input
                                                        type="text"
                                                        required={idx === 0}
                                                        value={obj}
                                                        onChange={(e) => {
                                                            const copia = [...nuevoObjetivosEspecificos];
                                                            copia[idx] = e.target.value;
                                                            setNuevoObjetivosEspecificos(copia);
                                                        }}
                                                        placeholder={`Objetivo específico ${idx + 1}...`}
                                                        className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                                                    />
                                                    {nuevoObjetivosEspecificos.length > 1 && (
                                                        <button
                                                            type="button"
                                                            onClick={() => setNuevoObjetivosEspecificos(nuevoObjetivosEspecificos.filter((_, i) => i !== idx))}
                                                            className="text-slate-400 hover:text-red-500 font-bold px-2 py-1 rounded hover:bg-red-50 transition-colors"
                                                            title="Quitar objetivo"
                                                        >
                                                            ✕
                                                        </button>
                                                    )}
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                    <div><label className="block text-sm font-medium text-slate-700 mb-1">Hipótesis</label><textarea required rows="2" value={nuevaDelimitacion} onChange={(e) => setNuevaDelimitacion(e.target.value)} className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none resize-none" /></div>
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                        <div><label className="block text-sm font-medium text-slate-700 mb-1">Cupos Requeridos</label><input type="number" min="1" max="10" required value={cuposRequeridos} onChange={(e) => setCuposRequeridos(parseInt(e.target.value, 10) || 1)} className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none" /></div>
                                        <div><label className="block text-sm font-medium text-slate-700 mb-1">Modalidad</label><select value={nuevaModalidad} onChange={(e) => setNuevaModalidad(e.target.value)} className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none">{OPCIONES_MODALIDAD.map(m => <option key={m} value={m}>{m}</option>)}</select></div>
                                    </div>
                                    <div>
                                        <div className="flex justify-between items-center mb-1.5">
                                            <label className="block text-sm font-semibold text-slate-700">Carreras Destino</label>
                                            <button type="button" onClick={() => setNuevasCarreras(nuevasCarreras.length === LISTA_CARRERAS.length ? [] : [...LISTA_CARRERAS])} className="text-xs text-blue-600 hover:underline font-medium">{nuevasCarreras.length === LISTA_CARRERAS.length ? 'Deseleccionar todas' : 'Seleccionar todas (Multidisciplinario)'}</button>
                                        </div>
                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 bg-slate-50 p-3 rounded-lg border border-slate-200">
                                            {LISTA_CARRERAS.map(c => (
                                                <label key={c} className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer hover:text-blue-700 select-none">
                                                    <input type="checkbox" checked={nuevasCarreras.includes(c)} onChange={() => handleToggleCarreraCrear(c)} className="rounded text-blue-600 focus:ring-blue-500 w-4 h-4 cursor-pointer" /><span>{c}</span>
                                                </label>
                                            ))}
                                        </div>
                                    </div>
                                    <div className="pt-3 border-t border-slate-100">
                                        <label className="block text-sm font-bold text-slate-700 mb-2">Protocolo Oficial / Convocatoria (Opcional)</label>
                                        <div className="space-y-3 bg-slate-50 p-3 rounded-lg border border-slate-200">
                                            <div><label className="block text-xs font-medium text-slate-500 mb-1">Subir Archivo PDF</label><input type="file" accept=".pdf" onChange={(e) => { setProtocoloFile(e.target.files[0]); setProtocoloUrl(''); }} className="w-full text-xs text-slate-500 file:mr-3 file:py-1.5 file:px-3 file:rounded file:border-0 file:text-xs file:font-semibold file:bg-blue-100 file:text-blue-700 hover:file:bg-blue-200 cursor-pointer" /></div>
                                            <div className="flex items-center gap-2"><hr className="flex-grow border-slate-200" /><span className="text-xs text-slate-400 font-medium">O</span><hr className="flex-grow border-slate-200" /></div>
                                            <div><label className="block text-xs font-medium text-slate-500 mb-1">Enlace Externo (Google Drive)</label><input type="url" value={protocoloUrl} onChange={(e) => { setProtocoloUrl(e.target.value); setProtocoloFile(null); }} placeholder="https://drive.google.com/..." className="w-full px-3 py-1.5 border border-slate-300 rounded text-sm focus:ring-2 focus:ring-blue-500 outline-none" disabled={!!protocoloFile} /></div>
                                        </div>
                                    </div>
                                    <div className="pt-4 flex justify-end gap-3 border-t border-slate-100">
                                        <button type="button" onClick={() => setIsModalOpen(false)} className="px-4 py-2 text-slate-600 font-medium hover:bg-slate-100 rounded-lg">Cancelar</button>
                                        <button type="submit" disabled={isSubmitting} className="px-4 py-2 bg-blue-600 text-white font-medium hover:bg-blue-700 rounded-lg disabled:opacity-50">{isSubmitting ? 'Guardando...' : 'Guardar'}</button>
                                    </div>
                                </form>
                            </div>
                        </div>
                    )}

                    {/* MODAL: EDITAR */}
                    {isEditModalOpen && (
                        <div className="fixed inset-0 bg-slate-900 bg-opacity-50 flex items-center justify-center z-50 p-4">
                            <div className="bg-white rounded-xl shadow-xl max-w-2xl w-full max-h-[90vh] flex flex-col">
                                <div className="px-6 py-4 border-b border-slate-100 flex-shrink-0">
                                    <h3 className="text-lg font-bold text-slate-800">Editar Proyecto</h3>
                                </div>
                                <form onSubmit={handleActualizarProyecto} className="p-6 space-y-4 overflow-y-auto">
                                    <div><label className="block text-sm font-medium text-slate-700 mb-1">Título</label><input type="text" required value={editTitulo} onChange={(e) => setEditTitulo(e.target.value)} className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none" /></div>
                                    <div><label className="block text-sm font-medium text-slate-700 mb-1">Planteamiento del problema</label><textarea required rows="3" value={editPlanteamiento} onChange={(e) => setEditPlanteamiento(e.target.value)} className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none resize-none" /></div>
                                    <div><label className="block text-sm font-medium text-slate-700 mb-1">Objetivo general</label><textarea required rows="2" value={editObjetivoGeneral} onChange={(e) => setEditObjetivoGeneral(e.target.value)} className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none resize-none" /></div>
                                    <div>
                                        <div className="flex justify-between items-center mb-1.5">
                                            <label className="block text-sm font-medium text-slate-700">Objetivos Específicos</label>
                                            <button
                                                type="button"
                                                onClick={() => setEditObjetivosEspecificos([...editObjetivosEspecificos, ''])}
                                                className="text-xs font-semibold text-blue-600 hover:text-blue-800 hover:underline"
                                            >
                                                + Agregar objetivo
                                            </button>
                                        </div>
                                        <div className="space-y-2">
                                            {editObjetivosEspecificos.map((obj, idx) => (
                                                <div key={idx} className="flex items-center gap-2">
                                                    <span className="text-xs font-bold text-slate-400 w-5 text-right flex-shrink-0">{idx + 1}.</span>
                                                    <input
                                                        type="text"
                                                        required={idx === 0}
                                                        value={obj}
                                                        onChange={(e) => {
                                                            const copia = [...editObjetivosEspecificos];
                                                            copia[idx] = e.target.value;
                                                            setEditObjetivosEspecificos(copia);
                                                        }}
                                                        placeholder={`Objetivo específico ${idx + 1}...`}
                                                        className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                                                    />
                                                    {editObjetivosEspecificos.length > 1 && (
                                                        <button
                                                            type="button"
                                                            onClick={() => setEditObjetivosEspecificos(editObjetivosEspecificos.filter((_, i) => i !== idx))}
                                                            className="text-slate-400 hover:text-red-500 font-bold px-2 py-1 rounded hover:bg-red-50 transition-colors"
                                                            title="Quitar objetivo"
                                                        >
                                                            ✕
                                                        </button>
                                                    )}
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                    <div><label className="block text-sm font-medium text-slate-700 mb-1">Hipótesis</label><textarea required rows="2" value={editDelimitacion} onChange={(e) => setEditDelimitacion(e.target.value)} className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none resize-none" /></div>
                                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                        <div><label className="block text-sm font-medium text-slate-700 mb-1">Cupos</label><input type="number" min="1" max="10" required value={editCupos} onChange={(e) => setEditCupos(parseInt(e.target.value, 10) || 1)} className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none" /></div>
                                        <div><label className="block text-sm font-medium text-slate-700 mb-1">Estado</label><select value={editEstado} onChange={(e) => setEditEstado(e.target.value)} className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"><option value="Activo">Activo</option><option value="En preparación">En preparación</option><option value="Finalizado">Finalizado</option></select></div>
                                        <div><label className="block text-sm font-medium text-slate-700 mb-1">Modalidad</label><select value={editModalidad} onChange={(e) => setEditModalidad(e.target.value)} className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none">{OPCIONES_MODALIDAD.map(m => <option key={m} value={m}>{m}</option>)}</select></div>
                                    </div>
                                    <div>
                                        <div className="flex justify-between items-center mb-1.5">
                                            <label className="block text-sm font-semibold text-slate-700">Carreras Destino</label>
                                            <button type="button" onClick={() => setEditCarreras(editCarreras.length === LISTA_CARRERAS.length ? [] : [...LISTA_CARRERAS])} className="text-xs text-blue-600 hover:underline font-medium">{editCarreras.length === LISTA_CARRERAS.length ? 'Deseleccionar todas' : 'Seleccionar todas (Multidisciplinario)'}</button>
                                        </div>
                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 bg-slate-50 p-3 rounded-lg border border-slate-200">
                                            {LISTA_CARRERAS.map(c => (
                                                <label key={c} className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer hover:text-blue-700 select-none">
                                                    <input type="checkbox" checked={editCarreras.includes(c)} onChange={() => handleToggleCarreraEditar(c)} className="rounded text-blue-600 focus:ring-blue-500 w-4 h-4 cursor-pointer" /><span>{c}</span>
                                                </label>
                                            ))}
                                        </div>
                                    </div>
                                    <div className="pt-3 border-t border-slate-100">
                                        <label className="block text-sm font-bold text-slate-700 mb-2">Protocolo Oficial / Convocatoria</label>
                                        <div className="space-y-3 bg-slate-50 p-3 rounded-lg border border-slate-200">
                                            <div><label className="block text-xs font-medium text-slate-500 mb-1">Subir o reemplazar Archivo PDF</label><input type="file" accept=".pdf" onChange={(e) => { setEditProtocoloFile(e.target.files[0]); setEditProtocoloUrl(''); }} className="w-full text-xs text-slate-500 file:mr-3 file:py-1.5 file:px-3 file:rounded file:border-0 file:text-xs file:font-semibold file:bg-blue-100 file:text-blue-700 hover:file:bg-blue-200 cursor-pointer" /></div>
                                            <div className="flex items-center gap-2"><hr className="flex-grow border-slate-200" /><span className="text-xs text-slate-400 font-medium">O</span><hr className="flex-grow border-slate-200" /></div>
                                            <div><label className="block text-xs font-medium text-slate-500 mb-1">Enlace Externo (Google Drive)</label><input type="url" value={editProtocoloUrl} onChange={(e) => { setEditProtocoloUrl(e.target.value); setEditProtocoloFile(null); }} placeholder="https://drive.google.com/..." className="w-full px-3 py-1.5 border border-slate-300 rounded text-sm focus:ring-2 focus:ring-blue-500 outline-none" disabled={!!editProtocoloFile} /></div>
                                        </div>
                                    </div>
                                    <div className="pt-4 flex justify-end gap-3 border-t border-slate-100">
                                        <button type="button" onClick={() => setIsEditModalOpen(false)} className="px-4 py-2 text-slate-600 font-medium hover:bg-slate-100 rounded-lg">Cancelar</button>
                                        <button type="submit" disabled={isSubmitting} className="px-4 py-2 bg-emerald-600 text-white font-medium hover:bg-emerald-700 rounded-lg disabled:opacity-50">{isSubmitting ? 'Actualizando...' : 'Actualizar'}</button>
                                    </div>
                                </form>
                            </div>
                        </div>
                    )}
                </>
            )}

            {/* MODAL: EXPEDIENTE DEL ASESOR (VISTO POR EL ESTUDIANTE) */}
            {isAsesorModalOpen && asesorSeleccionado && (
                <div className="fixed inset-0 bg-slate-900 bg-opacity-50 flex items-center justify-center z-50 p-4">
                    <div className="bg-white rounded-xl shadow-2xl max-w-md w-full overflow-hidden">
                        <div className="bg-blue-700 px-6 py-4 flex justify-between items-center relative overflow-hidden">
                            <div className="absolute -right-4 -top-4 w-24 h-24 bg-white opacity-10 rounded-full blur-xl"></div>
                            <h3 className="text-lg font-bold text-white relative z-10 flex items-center gap-2">
                                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" /></svg>
                                Perfil del Asesor
                            </h3>
                            <button onClick={() => setIsAsesorModalOpen(false)} className="text-blue-200 hover:text-white font-bold text-xl relative z-10">✕</button>
                        </div>
                        <div className="p-6 bg-slate-50">
                            <div className="flex flex-col items-center mb-6 text-center">
                                {asesorSeleccionado.avatar_url ? (
                                    <img src={asesorSeleccionado.avatar_url} className="w-20 h-20 rounded-full object-cover border-4 border-white shadow-sm mb-3" alt="Avatar" />
                                ) : (
                                    <div className="w-20 h-20 rounded-full bg-blue-100 border-4 border-white shadow-sm flex items-center justify-center text-blue-700 font-bold text-2xl mb-3">
                                        {asesorSeleccionado.nombre_completo?.substring(0, 2).toUpperCase()}
                                    </div>
                                )}
                                <h4 className="text-xl font-bold text-slate-800 leading-tight">{asesorSeleccionado.nombre_completo}</h4>
                                <p className="text-sm font-semibold text-slate-500 mt-1">{asesorSeleccionado.departamento || 'Docente / Investigador'}</p>
                            </div>

                            <div className="bg-white rounded-lg border border-slate-200 shadow-sm p-4 space-y-4">
                                <div>
                                    <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wide mb-1.5">Contacto Institucional</p>
                                    <p className="text-sm font-medium text-slate-700 break-all mb-2 flex items-center gap-2">
                                        <span>📧</span> {asesorSeleccionado.correo_institucional}
                                    </p>
                                    {asesorSeleccionado.telefono ? (
                                        <div className="flex flex-wrap items-center gap-2 mt-1">
                                            <a
                                                href={`tel:${asesorSeleccionado.telefono.replace(/\s+/g, '')}`}
                                                className="text-sm font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 px-2.5 py-1 rounded-md border border-slate-200 flex items-center gap-1.5 transition-colors"
                                                title="Llamar o copiar teléfono"
                                            >
                                                <span>📱</span> {asesorSeleccionado.telefono}
                                            </a>
                                            <a
                                                href={`https://wa.me/52${asesorSeleccionado.telefono.replace(/\D/g, '')}`}
                                                target="_blank"
                                                rel="noreferrer"
                                                className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 px-2.5 py-1 rounded-md transition-colors shadow-sm"
                                                title="Abrir chat de WhatsApp"
                                            >
                                                <svg className="w-3.5 h-3.5 fill-current text-emerald-600" viewBox="0 0 24 24">
                                                    <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51a12.8 12.8 0 00-.57-.01c-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
                                                </svg>
                                                WhatsApp
                                            </a>
                                        </div>
                                    ) : (
                                        <p className="text-xs text-slate-400 italic mt-1">📱 Sin teléfono registrado</p>
                                    )}
                                </div>

                                <div className="pt-3 border-t border-slate-100">
                                    <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wide mb-1">Ubicación / Cubículo (Asesorías)</p>
                                    <p className="text-sm text-slate-700">{asesorSeleccionado.ubicacion_cubiculo || 'Ubicación no especificada.'}</p>
                                </div>

                                <div className="pt-3 border-t border-slate-100">
                                    <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wide mb-1">Líneas de Investigación</p>
                                    <p className="text-sm text-slate-700 whitespace-pre-wrap">{asesorSeleccionado.lineas_investigacion || 'No especificadas.'}</p>
                                </div>
                            </div>
                            <div className="mt-6 flex justify-end">
                                <button onClick={() => setIsAsesorModalOpen(false)} className="bg-slate-800 text-white px-6 py-2 rounded-lg text-sm font-bold hover:bg-slate-900 transition-colors shadow-sm w-full">Cerrar Perfil</button>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}