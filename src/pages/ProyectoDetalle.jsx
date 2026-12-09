import { Suspense, lazy, useEffect, useState } from 'react';
import { Link, useParams, useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { validarArchivoPDF } from '../lib/fileValidation';
import { parsearObjetivos } from '../lib/objetivos';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import NotificacionesBell from "../components/NotificacionesBell";

const VisorEntregableModal = lazy(() => import('../components/VisorEntregableModal'));

const InfoBox = ({ titulo, texto, esLista = false }) => {
  const items = esLista ? parsearObjetivos(texto) : [];

  return (
    <div className="bg-[#f0f7ff] border border-blue-200 rounded-md p-4 flex gap-3">
      <svg className="w-6 h-6 text-blue-500 flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"></path>
      </svg>
      <div className="text-slate-700 text-sm leading-relaxed flex-1">
        {esLista && items.length > 0 ? (
          <>
            <span className="font-semibold text-blue-800 block mb-1.5">{titulo}:</span>
            <ul className="list-disc pl-5 space-y-1.5">
              {items.map((item, idx) => (
                <li key={idx}>{item}</li>
              ))}
            </ul>
          </>
        ) : (
          <p>
            <span className="font-semibold text-blue-800">{titulo}: </span>
            {texto || 'No especificado.'}
          </p>
        )}
      </div>
    </div>
  );
};

const esArchivoPdf = (url) => {
  if (!url) return false;
  const limpia = url.split('?')[0].toLowerCase();
  return limpia.includes('supabase.co/storage') || limpia.endsWith('.pdf');
};

const RenderizarEntregables = ({
  lista,
  tituloLista,
  user,
  investigadorId,
  proyectoFinalizado,
  onAbrirVisor,
  onRevisarEnlace,
  onAbrirCorreccion,
  onEliminar,
}) => (
  <div className="mb-6 last:mb-0">
    <h4 className="text-blue-950 font-bold text-xs uppercase tracking-wider mb-3 bg-blue-900/10 border border-blue-200/80 px-3.5 py-2 rounded-lg">
      {tituloLista}
    </h4>
    {lista.length === 0 ? (
      <div className="text-slate-500 text-center py-6 bg-white/80 rounded-xl border border-slate-300 border-dashed text-sm">
        No hay registros en esta categoría.
      </div>
    ) : (
      <div className="space-y-3">
        {lista.map((tarea) => {
          const esDocente = user?.id === investigadorId || user?.rol === 'Administrador';
          const esDueno = user?.id === tarea.id_estudiante;
          const estaAprobado = tarea.estado === 'Aprobado';
          const requiereCorreccion = tarea.estado === 'Corregir';
          const esPdf = esArchivoPdf(tarea.archivo_adjunto_url);
          const puedeEliminar = esDocente || (esDueno && !estaAprobado && !proyectoFinalizado);
          const puedeCorregir = esDueno && requiereCorreccion && !proyectoFinalizado;

          const estiloTarjeta = estaAprobado
            ? 'bg-emerald-50/75 border-emerald-200 border-l-emerald-600'
            : requiereCorreccion
              ? 'bg-rose-50/75 border-rose-200 border-l-rose-600'
              : 'bg-amber-50/75 border-amber-200 border-l-amber-500';

          return (
            <div
              key={tarea.id}
              className={`${estiloTarjeta} p-4 rounded-xl border border-l-4 shadow-sm flex flex-col gap-3 transition-all hover:shadow-md`}
            >
              <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap mb-1">
                    <h4 className="text-slate-900 font-bold text-base leading-snug">{tarea.titulo_tarea}</h4>
                    {tarea.version > 1 && (
                      <span className="text-[10px] font-bold bg-indigo-100 text-indigo-800 border border-indigo-200 px-2 py-0.5 rounded-full">
                        v{tarea.version}
                      </span>
                    )}
                    {!esPdf && (
                      <span className="text-[10px] font-bold bg-slate-200/80 text-slate-700 border border-slate-300 px-2 py-0.5 rounded-full">
                        🔗 Enlace externo
                      </span>
                    )}
                    {tarea.tipo_entregable && tarea.tipo_entregable !== 'Avance Libre' && (
                      <span
                        className={`text-[10px] uppercase tracking-wider px-2 py-0.5 rounded font-bold border ${
                          tarea.tipo_entregable === 'Reporte Final'
                            ? 'bg-orange-100 text-orange-800 border-orange-200'
                            : 'bg-purple-100 text-purple-800 border-purple-200'
                        }`}
                      >
                        {tarea.tipo_entregable}
                      </span>
                    )}
                    <span
                      className={`text-xs px-2.5 py-0.5 rounded-full font-bold border ${
                        estaAprobado
                          ? 'bg-emerald-600 text-white border-emerald-700'
                          : requiereCorreccion
                            ? 'bg-rose-600 text-white border-rose-700'
                            : 'bg-amber-500 text-white border-amber-600'
                      }`}
                    >
                      {tarea.estado || 'Pendiente'}
                    </span>
                    {tarea.calificacion !== null && tarea.calificacion !== undefined && (
                      <span className="text-xs bg-blue-700 text-white px-2.5 py-0.5 rounded-full font-bold shadow-sm">
                        Calificación: {tarea.calificacion}/100
                      </span>
                    )}
                  </div>
                  {tarea.estudiante && (
                    <p className="text-xs text-slate-700 mt-1 font-medium">
                      Entregado por:{' '}
                      <span className="font-bold text-blue-900 uppercase">{tarea.estudiante.nombre_completo}</span>
                    </p>
                  )}
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Enviado:{' '}
                    {tarea.creado_en
                      ? new Date(tarea.creado_en).toLocaleDateString('es-MX', {
                          year: 'numeric',
                          month: 'short',
                          day: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })
                      : 'Reciente'}
                  </p>
                </div>

                <div className="flex items-center gap-2 flex-wrap self-start md:self-auto">
                  {esPdf ? (
                    <button
                      type="button"
                      onClick={() => onAbrirVisor(tarea, 'comentarios')}
                      className="bg-white hover:bg-blue-50 text-blue-800 border border-blue-300 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors flex items-center gap-1.5 shadow-sm"
                    >
                      {esDocente ? '👁️ Ver PDF / Comentar' : '👁️ Ver PDF y Observaciones'}
                    </button>
                  ) : (
                    <a
                      href={tarea.archivo_adjunto_url}
                      target="_blank"
                      rel="noreferrer"
                      className="bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors flex items-center gap-1.5 shadow-sm"
                    >
                      🔗 Abrir enlace externo ↗
                    </a>
                  )}

                  {esDocente && (
                    <button
                      type="button"
                      onClick={() => (esPdf ? onAbrirVisor(tarea, 'revision') : onRevisarEnlace(tarea))}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors border shadow-sm ${
                        estaAprobado
                          ? 'bg-slate-700 hover:bg-slate-800 text-white border-slate-700'
                          : 'bg-blue-700 hover:bg-blue-800 text-white border-blue-700'
                      }`}
                    >
                      {estaAprobado ? '✏️ Reevaluar' : '📋 Revisar'}
                    </button>
                  )}

                  {puedeCorregir && (
                    <button
                      type="button"
                      onClick={() => onAbrirCorreccion(tarea)}
                      className="bg-rose-600 hover:bg-rose-700 text-white px-3 py-1.5 rounded-lg text-xs font-bold transition-colors shadow-sm"
                    >
                      🔄 Subir corrección
                    </button>
                  )}

                  {puedeEliminar && (
                    <button
                      type="button"
                      onClick={() => onEliminar(tarea)}
                      className="bg-white/80 text-slate-500 hover:text-rose-600 hover:bg-rose-100 border border-slate-200 p-1.5 rounded-lg transition-colors"
                      title="Eliminar entregable"
                    >
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"></path>
                      </svg>
                    </button>
                  )}
                </div>
              </div>

              {tarea.observaciones_retroalimentacion && (
                <div className="bg-white/90 p-3 rounded-lg border border-slate-200 text-xs shadow-sm">
                  <span className="font-bold text-slate-700 block mb-0.5">Retroalimentación del docente:</span>
                  <p className="text-slate-700 italic">{tarea.observaciones_retroalimentacion}</p>
                </div>
              )}
            </div>
          );
        })}
      </div>
    )}
  </div>
);

export default function ProyectoDetalle() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const toast = useToast();
  
  const [proyecto, setProyecto] = useState(null);
  const [loading, setLoading] = useState(true);
  
  const [yaPostulado, setYaPostulado] = useState(null); 
  const [idPostulacionExistente, setIdPostulacionExistente] = useState(null); 
  const [cartaAceptacionUrl, setCartaAceptacionUrl] = useState(null);
  const [postulando, setPostulando] = useState(false);
  const [alumnosAceptados, setAlumnosAceptados] = useState(0);
  const [residentesProyecto, setResidentesProyecto] = useState([]);
  const [subiendoCartaId, setSubiendoCartaId] = useState(null);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [mensaje, setMensaje] = useState('');
  const [kardexUrl, setKardexUrl] = useState('');
  const [metodoKardex, setMetodoKardex] = useState('archivo');
  const [kardexFile, setKardexFile] = useState(null);

  const [entregables, setEntregables] = useState([]);
  const [tituloTarea, setTituloTarea] = useState('');
  const [tipoEntregable, setTipoEntregable] = useState('Avance Libre');
  const [metodoSubida, setMetodoSubida] = useState('archivo'); 
  const [archivoFisico, setArchivoFisico] = useState(null);
  const [archivoAdjuntoUrl, setArchivoAdjuntoUrl] = useState('');
  const [subiendoTarea, setSubiendoTarea] = useState(false);

  // Estados para Expedientes (Modales)
  const [isAsesorModalOpen, setIsAsesorModalOpen] = useState(false);
  const [asesorSeleccionado, setAsesorSeleccionado] = useState(null);
  const [isResidenteModalOpen, setIsResidenteModalOpen] = useState(false);
  const [residenteSeleccionado, setResidenteSeleccionado] = useState(null);

  // Estados para Visor PDF + Comentarios + Dictamen (solo PDFs)
  const [visorTarea, setVisorTarea] = useState(null);
  const [visorTabInicial, setVisorTabInicial] = useState('comentarios');

  // Estados para Revisión rápida de Enlaces Externos (sin visor PDF)
  const [tareaEnlaceRevisando, setTareaEnlaceRevisando] = useState(null);
  const [enlaceEstado, setEnlaceEstado] = useState('Aprobado');
  const [enlaceCalif, setEnlaceCalif] = useState('');
  const [enlaceObs, setEnlaceObs] = useState('');
  const [guardandoEnlaceRev, setGuardandoEnlaceRev] = useState(false);

  // Estados para Modal de Subir Versión Corregida (Estudiante)
  const [tareaCorrigiendo, setTareaCorrigiendo] = useState(null);
  const [metodoCorreccion, setMetodoCorreccion] = useState('archivo');
  const [archivoCorreccion, setArchivoCorreccion] = useState(null);
  const [urlCorreccion, setUrlCorreccion] = useState('');
  const [subiendoCorreccion, setSubiendoCorreccion] = useState(false);

  useEffect(() => {
    let activo = true;

    const fetchDatos = async () => {
      const esPersonalGestion = user?.rol === 'Investigador' || user?.rol === 'Administrador';
      const selectInvestigador = user
        ? `investigador:usuarios!investigador_id(
            id, nombre_completo, grado_academico, avatar_url, correo_institucional, telefono, departamento, ubicacion_cubiculo, lineas_investigacion
          )`
        : `investigador:usuarios!investigador_id(id, nombre_completo, grado_academico)`;

      const selectPostulaciones = esPersonalGestion
        ? `postulaciones:postulaciones!id_proyecto(
            id, estado, documento_carta_aceptacion_url,
            estudiante:usuarios!id_estudiante(
                id, nombre_completo, avatar_url, telefono, correo_institucional, semestre, habilidades, enlaces_profesionales, carrera, numero_control
            )
          )`
        : `postulaciones:postulaciones!id_proyecto(id, estado)`;

      const { data: dataProyecto, error: errorProyecto } = await supabase
        .from('proyectos')
        .select(`
            *, 
            ${selectInvestigador},
            ${selectPostulaciones}
        `)
        .eq('id', id)
        .single();

      if (!activo) return;

      if (errorProyecto) {
        console.error("Error al cargar proyecto:", errorProyecto);
        setProyecto(null);
        setResidentesProyecto([]);
        setAlumnosAceptados(0);
      } else {
        setProyecto(dataProyecto);
        
        const aceptados = dataProyecto.postulaciones ? dataProyecto.postulaciones.filter(p => p.estado === 'Aceptado') : [];
        setResidentesProyecto(esPersonalGestion ? aceptados : []);
        setAlumnosAceptados(aceptados.length);
      }

      let estadoPostulacionActual = null;

      if (user?.rol === 'Estudiante') {
        const { data: dataPostulacion, error: errorPost } = await supabase
          .from('postulaciones')
          .select('id, estado, mensaje_estudiante, documento_kardex_url, documento_carta_aceptacion_url')
          .eq('id_proyecto', id)
          .eq('id_estudiante', user.id)
          .maybeSingle();

        if (!activo) return;
        if (errorPost) console.error("Error al cargar postulación:", errorPost);

        if (dataPostulacion) {
          estadoPostulacionActual = dataPostulacion.estado;
          setYaPostulado(dataPostulacion.estado); 
          setIdPostulacionExistente(dataPostulacion.id);
          setMensaje(dataPostulacion.mensaje_estudiante || '');
          setKardexUrl(dataPostulacion.documento_kardex_url || '');
          setCartaAceptacionUrl(dataPostulacion.documento_carta_aceptacion_url || null);
        } else {
          setYaPostulado(null);
          setIdPostulacionExistente(null);
          setMensaje('');
          setKardexUrl('');
          setKardexFile(null);
          setCartaAceptacionUrl(null);
        }
      } else {
        setYaPostulado(null);
        setIdPostulacionExistente(null);
        setCartaAceptacionUrl(null);
      }

      const puedeVerEntregables =
        !!user &&
        !!dataProyecto &&
        (user.rol === 'Administrador' ||
          user.id === dataProyecto.investigador_id ||
          estadoPostulacionActual === 'Aceptado');

      if (puedeVerEntregables) {
        const { data: dataEntregables, error: errorEntregables } = await supabase
          .from('tareas_entregables')
          .select('*, estudiante:usuarios!id_estudiante(nombre_completo)')
          .eq('id_proyecto', id)
          .order('creado_en', { ascending: false });

        if (!activo) return;
        if (errorEntregables) console.error("Error al cargar entregables:", errorEntregables);
        setEntregables(dataEntregables || []);
      } else {
        setEntregables([]);
      }
      setLoading(false);
    };
    fetchDatos();

    return () => {
      activo = false;
    };
  }, [id, user]);

  // Subida de Carta de Aceptación por el Docente o Admin
  const handleSubirCartaAceptacion = async (postulacion, archivo) => {
    if (!archivo) return;
    const errorArchivo = validarArchivoPDF(archivo);
    if (errorArchivo) {
      toast.warning(errorArchivo);
      return;
    }
    setSubiendoCartaId(postulacion.id);

    try {
      const extension = archivo.name.split('.').pop();
      const nombreArchivo = `carta_${postulacion.id}_${Date.now()}.${extension}`;

      const { error: errorStorage } = await supabase.storage
        .from('documentos')
        .upload(`cartas_aceptacion/${nombreArchivo}`, archivo);

      if (errorStorage) throw errorStorage;

      const { data: dataUrl } = supabase.storage
        .from('documentos')
        .getPublicUrl(`cartas_aceptacion/${nombreArchivo}`);

      const urlPublica = dataUrl.publicUrl;

      const { data, error: errorDb } = await supabase
        .from('postulaciones')
        .update({ documento_carta_aceptacion_url: urlPublica })
        .eq('id', postulacion.id)
        .select();

      if (errorDb) throw errorDb;
      if (!data || data.length === 0) {
        toast.error("La base de datos bloqueó la actualización (RLS). Verifica los permisos de 'postulaciones'.");
        setSubiendoCartaId(null);
        return;
      }

      // Notificar al residente
      if (postulacion.estudiante?.id) {
        await supabase.from('notificaciones').insert([{
          usuario_id: postulacion.estudiante.id,
          tipo: 'aceptado',
          mensaje: `Tu Carta de Aceptación oficial ya está disponible para descargar en el proyecto "${proyecto.titulo}".`
        }]);
      }

      setResidentesProyecto(prev =>
        prev.map(r => r.id === postulacion.id ? { ...r, documento_carta_aceptacion_url: urlPublica } : r)
      );
      toast.success("Carta de aceptación subida correctamente.");
    } catch (err) {
      toast.error("Error al subir la carta de aceptación: " + err.message);
      console.error(err);
    } finally {
      setSubiendoCartaId(null);
    }
  };

  const confirmarPostulacion = async (e) => {
    e.preventDefault();
    if (proyecto?.estado?.toLowerCase() !== 'activo') {
      toast.warning("Este proyecto no acepta postulaciones actualmente.");
      return;
    }
    setPostulando(true);
    let urlFinalDocumento = kardexUrl.trim();

    if (metodoKardex === 'archivo') {
      if (kardexFile) {
        const errorArchivo = validarArchivoPDF(kardexFile);
        if (errorArchivo) {
          toast.warning(errorArchivo);
          setPostulando(false);
          return;
        }
        const ext = kardexFile.name.split('.').pop();
        const fileName = `solicitud_${user.id}_${Date.now()}.${ext}`;
        const { error: errorStorage } = await supabase.storage
          .from('documentos')
          .upload(`cartas_solicitud/${fileName}`, kardexFile);

        if (errorStorage) {
          toast.error(`Error al subir el documento: ${errorStorage.message}`);
          setPostulando(false);
          return;
        }

        const { data: dataUrl } = supabase.storage
          .from('documentos')
          .getPublicUrl(`cartas_solicitud/${fileName}`);
        urlFinalDocumento = dataUrl.publicUrl;
      } else if (!urlFinalDocumento) {
        toast.warning("Por favor selecciona el archivo PDF de tu Carta de Solicitud.");
        setPostulando(false);
        return;
      }
    } else if (!urlFinalDocumento) {
      toast.warning("Por favor introduce el enlace de tu Carta de Solicitud.");
      setPostulando(false);
      return;
    }

    let errorOperacion;

    if (idPostulacionExistente && yaPostulado === 'Rechazado') {
      const { data, error } = await supabase.from('postulaciones').update({
        mensaje_estudiante: mensaje, documento_kardex_url: urlFinalDocumento, estado: 'Pendiente', fecha_postulacion: new Date().toISOString()
      }).eq('id', idPostulacionExistente).select();
      if (!error && (!data || data.length === 0)) {
        toast.error("La base de datos bloqueó la actualización (RLS). Verifica los permisos para reenviar tu postulación.");
        setPostulando(false);
        return;
      }
      errorOperacion = error;
    } else {
      const { data, error } = await supabase.from('postulaciones').insert([{ id_proyecto: id, id_estudiante: user.id, mensaje_estudiante: mensaje, documento_kardex_url: urlFinalDocumento, estado: 'Pendiente' }]).select().single();
      if (data) setIdPostulacionExistente(data.id);
      errorOperacion = error;
    }

    if (errorOperacion) { toast.error("Error al procesar tu postulación."); console.error(errorOperacion); } 
    else {
      if (proyecto?.investigador_id) { await supabase.from('notificaciones').insert([{ usuario_id: proyecto.investigador_id, tipo: 'postulacion', mensaje: `El alumno ${user?.nombre_completo || 'un estudiante'} ha enviado o actualizado su postulación a tu proyecto: "${proyecto.titulo}".` }]); }
      toast.success(yaPostulado === 'Rechazado' ? "Postulación reenviada con éxito." : "Postulación enviada con éxito.");
      setKardexUrl(urlFinalDocumento);
      setKardexFile(null);
      setYaPostulado('Pendiente');
      setIsModalOpen(false); 
    }
    setPostulando(false);
  };

  const handleSubirTarea = async (e) => {
    e.preventDefault();
    if (proyecto?.estado?.toLowerCase() === 'finalizado') {
      toast.warning("Este proyecto ya finalizó y no admite nuevos entregables.");
      return;
    }
    setSubiendoTarea(true);
    let urlFinal;
    if (metodoSubida === 'archivo') {
      if (!archivoFisico) { toast.warning("Selecciona un archivo PDF."); setSubiendoTarea(false); return; }
      const errorArchivo = validarArchivoPDF(archivoFisico);
      if (errorArchivo) { toast.warning(errorArchivo); setSubiendoTarea(false); return; }
      const extension = archivoFisico.name.split('.').pop();
      const nombreLimpio = `${Date.now()}_${user.id}.${extension}`;
      const { error: errorStorage } = await supabase.storage.from('documentos').upload(`entregables/${nombreLimpio}`, archivoFisico);
      if (errorStorage) { toast.error(`Error al subir archivo a Supabase: ${errorStorage.message}`); setSubiendoTarea(false); return; }
      const { data: dataUrl } = supabase.storage.from('documentos').getPublicUrl(`entregables/${nombreLimpio}`);
      urlFinal = dataUrl.publicUrl;
    } else {
      if (!archivoAdjuntoUrl.trim()) { toast.warning('Introduce el enlace externo.'); setSubiendoTarea(false); return; }
      urlFinal = archivoAdjuntoUrl.trim();
    }
    const { data, error } = await supabase.from('tareas_entregables').insert([{ id_proyecto: id, id_estudiante: user.id, titulo_tarea: tituloTarea, archivo_adjunto_url: urlFinal, estado: 'Pendiente', tipo_entregable: tipoEntregable }]).select('*, estudiante:usuarios!id_estudiante(nombre_completo)').single();
    if (error) { toast.error("Error al registrar entregable en base de datos."); console.error(error); } 
    else { toast.success("Entregable enviado con éxito."); setEntregables([data, ...entregables]); setTituloTarea(''); setArchivoAdjuntoUrl(''); setArchivoFisico(null); }
    setSubiendoTarea(false);
  };
  
  const abrirVisorEntregable = (tarea, tab = 'comentarios') => {
    setVisorTabInicial(tab);
    setVisorTarea(tarea);
  };

  const abrirRevisionEnlace = (tarea) => {
    setTareaEnlaceRevisando(tarea);
    setEnlaceEstado(tarea.estado === 'Corregir' ? 'Corregir' : 'Aprobado');
    setEnlaceCalif(tarea.calificacion !== null && tarea.calificacion !== undefined ? String(tarea.calificacion) : '');
    setEnlaceObs(tarea.observaciones_retroalimentacion || '');
  };

  const handleGuardarRevisionEnlace = async (e) => {
    e.preventDefault();
    if (!tareaEnlaceRevisando) return;

    let califNum = null;
    if (enlaceEstado === 'Aprobado' && enlaceCalif.trim() !== '') {
      const parsed = parseInt(enlaceCalif, 10);
      if (isNaN(parsed) || parsed < 0 || parsed > 100) {
        toast.warning('Por favor ingresa una calificación válida entre 0 y 100.');
        return;
      }
      califNum = parsed;
    }

    setGuardandoEnlaceRev(true);
    const obsLimpia = enlaceObs.trim();
    const { data, error } = await supabase
      .from('tareas_entregables')
      .update({
        estado: enlaceEstado,
        observaciones_retroalimentacion: obsLimpia,
        calificacion: califNum,
      })
      .eq('id', tareaEnlaceRevisando.id)
      .select();

    if (error || !data || data.length === 0) {
      toast.error('No se pudo guardar la revisión del enlace.');
      setGuardandoEnlaceRev(false);
      return;
    }

    setEntregables((prev) =>
      prev.map((t) =>
        t.id === tareaEnlaceRevisando.id
          ? { ...t, estado: enlaceEstado, observaciones_retroalimentacion: obsLimpia, calificacion: califNum }
          : t
      )
    );

    if (tareaEnlaceRevisando.id_estudiante) {
      await supabase.from('notificaciones').insert([
        {
          usuario_id: tareaEnlaceRevisando.id_estudiante,
          tipo: 'revision',
          mensaje: `Tu entrega "${tareaEnlaceRevisando.titulo_tarea}" fue marcada como: ${enlaceEstado}.${obsLimpia ? ` Retroalimentación: "${obsLimpia}"` : ''}`,
        },
      ]);
    }

    toast.success(`Entregable marcado como ${enlaceEstado}.`);
    setTareaEnlaceRevisando(null);
    setGuardandoEnlaceRev(false);
  };

  const handleTareaActualizadaDesdeVisor = (tareaActualizada) => {
    setEntregables((prev) => prev.map((t) => (t.id === tareaActualizada.id ? tareaActualizada : t)));
    setVisorTarea(tareaActualizada);
  };

  const abrirModalCorreccion = (tarea) => {
    setTareaCorrigiendo(tarea);
    setMetodoCorreccion('archivo');
    setArchivoCorreccion(null);
    setUrlCorreccion('');
  };

  const handleSubirCorreccion = async (e) => {
    e.preventDefault();
    if (!tareaCorrigiendo) return;
    if (proyecto?.estado?.toLowerCase() === 'finalizado') {
      toast.warning('Este proyecto ya finalizó.');
      return;
    }

    setSubiendoCorreccion(true);
    let urlFinal;

    if (metodoCorreccion === 'archivo') {
      if (!archivoCorreccion) {
        toast.warning('Selecciona el archivo PDF corregido.');
        setSubiendoCorreccion(false);
        return;
      }
      const errorArchivo = validarArchivoPDF(archivoCorreccion);
      if (errorArchivo) {
        toast.warning(errorArchivo);
        setSubiendoCorreccion(false);
        return;
      }
      const ext = archivoCorreccion.name.split('.').pop();
      const nombreLimpio = `${Date.now()}_${user.id}_v${(tareaCorrigiendo.version || 1) + 1}.${ext}`;
      const { error: errStorage } = await supabase.storage
        .from('documentos')
        .upload(`entregables/${nombreLimpio}`, archivoCorreccion);

      if (errStorage) {
        toast.error(`Error al subir el PDF: ${errStorage.message}`);
        setSubiendoCorreccion(false);
        return;
      }
      const { data: dataUrl } = supabase.storage.from('documentos').getPublicUrl(`entregables/${nombreLimpio}`);
      urlFinal = dataUrl.publicUrl;
    } else {
      if (!urlCorreccion.trim()) {
        toast.warning('Introduce el enlace externo corregido.');
        setSubiendoCorreccion(false);
        return;
      }
      urlFinal = urlCorreccion.trim();
    }

    const nuevaVersion = (tareaCorrigiendo.version || 1) + 1;
    const { data, error } = await supabase
      .from('tareas_entregables')
      .update({
        archivo_adjunto_url: urlFinal,
        estado: 'Pendiente',
        version: nuevaVersion,
      })
      .eq('id', tareaCorrigiendo.id)
      .select('*, estudiante:usuarios!id_estudiante(nombre_completo)');

    if (error) {
      toast.error(`Error al subir corrección: ${error.message}`);
      setSubiendoCorreccion(false);
      return;
    }
    if (!data || data.length === 0) {
      toast.error('La base de datos bloqueó la actualización (RLS). Ejecuta el SQL de actualización en Supabase.');
      setSubiendoCorreccion(false);
      return;
    }

    // Limpiar archivo anterior de Storage si aplicaba
    if (
      tareaCorrigiendo.archivo_adjunto_url &&
      tareaCorrigiendo.archivo_adjunto_url.includes('supabase.co/storage')
    ) {
      const partes = tareaCorrigiendo.archivo_adjunto_url.split('?')[0].split('/');
      const nombreAnterior = partes[partes.length - 1];
      await supabase.storage.from('documentos').remove([`entregables/${nombreAnterior}`]);
    }

    const actualizada = data[0];
    setEntregables((prev) => prev.map((t) => (t.id === actualizada.id ? actualizada : t)));

    if (proyecto?.investigador_id) {
      await supabase.from('notificaciones').insert([
        {
          usuario_id: proyecto.investigador_id,
          tipo: 'revision',
          mensaje: `${user?.nombre_completo || 'Un residente'} subió la versión corregida (v${nuevaVersion}) de "${tareaCorrigiendo.titulo_tarea}".`,
        },
      ]);
    }

    toast.success(`Versión corregida (v${nuevaVersion}) enviada para revisión.`);
    setTareaCorrigiendo(null);
    setSubiendoCorreccion(false);
  };

  const handleEliminarTarea = async (tarea) => {
    const esDocente = user?.id === proyecto?.investigador_id || user?.rol === 'Administrador';
    if (!esDocente && (tarea.estado === 'Aprobado' || proyecto?.estado?.toLowerCase() === 'finalizado')) {
      toast.warning("Solo el docente o administrador puede eliminar un entregable aprobado o de un proyecto finalizado.");
      return;
    }
    if (!window.confirm(`¿Estás seguro de eliminar el entregable "${tarea.titulo_tarea}"? Esta acción no se puede deshacer.`)) return;
    const { data, error } = await supabase.from('tareas_entregables').delete().eq('id', tarea.id).select(); 
    if (error) { toast.error(`Error al eliminar el entregable: ${error.message}`); console.error(error); return; }
    if (!data || data.length === 0) { toast.error("La base de datos bloqueó la eliminación (0 filas afectadas). Verifica tus permisos."); return; }

    if (tarea.archivo_adjunto_url && tarea.archivo_adjunto_url.includes('supabase.co/storage')) {
      const urlParts = tarea.archivo_adjunto_url.split('?')[0].split('/');
      const fileName = urlParts[urlParts.length - 1];
      const { error: errStorage } = await supabase.storage.from('documentos').remove([`entregables/${fileName}`]);
      if (errStorage) console.error("Error al borrar archivo de Storage:", errStorage);
    }

    setEntregables(entregables.filter(t => t.id !== tarea.id));
    toast.success("Entregable eliminado.");
  };

  const abrirModalAsesor = (asesor) => {
    setAsesorSeleccionado(asesor);
    setIsAsesorModalOpen(true);
  };

  const abrirModalResidente = (estudiante) => {
    setResidenteSeleccionado(estudiante);
    setIsResidenteModalOpen(true);
  };

  const handleRegresar = () => {
    if (window.history.state?.idx > 0) {
      navigate(-1);
    } else {
      navigate(user ? '/dashboard' : '/');
    }
  };

  if (loading) return <div className="min-h-screen flex justify-center items-center">Cargando detalles...</div>;
  if (!proyecto) return <div className="min-h-screen flex justify-center items-center">Proyecto no encontrado.</div>;

  const esDocenteOAdmin = user?.id === proyecto.investigador_id || user?.rol === 'Administrador';
  const proyectoActivo = proyecto.estado?.toLowerCase() === 'activo';
  const proyectoFinalizado = proyecto.estado?.toLowerCase() === 'finalizado';
  const gridClassNames = user?.rol === 'Estudiante' && !proyectoFinalizado ? 'lg:col-span-2 space-y-6' : 'lg:col-span-3 space-y-6';

  return (
    <div className="min-h-screen bg-slate-50 p-6 md:p-12 relative">
      <div className="max-w-6xl mx-auto space-y-8">
        
        {/* ENCABEZADO Y DETALLES DEL PROYECTO */}
        <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
          <div className="p-6 border-b border-slate-200 flex justify-between items-start gap-4 flex-wrap md:flex-nowrap">
            <h1 className="text-xl md:text-2xl font-bold text-slate-900 leading-snug">{proyecto.titulo}</h1>
            <div className="flex items-center gap-3 flex-shrink-0">
              {user && <NotificacionesBell />}
              <button onClick={handleRegresar} className="bg-slate-800 hover:bg-slate-900 text-white px-4 py-2 rounded flex items-center gap-2 text-sm font-medium transition-colors">← Regresar</button>
            </div>
          </div>

          <div className="p-6">
            <div className="bg-slate-100 p-4 rounded-t-lg border border-slate-200">
              <h2 className="text-lg font-bold text-slate-900">Detalle de la Propuesta</h2>
            </div>
            <div className="border border-t-0 border-slate-200 rounded-b-lg p-6 space-y-4">
              <InfoBox titulo="Planteamiento del problema" texto={proyecto.planteamiento_problema || proyecto.descripcion} />
              <InfoBox titulo="Objetivo general" texto={proyecto.objetivo_general || proyecto.objetivo} />
              <InfoBox titulo="Objetivos Específicos" texto={proyecto.objetivos_especificos || proyecto.pre_requisitos} esLista />
              <InfoBox titulo="Hipótesis" texto={proyecto.delimitacion || proyecto.requisitos} />
              
              {user && (
                <div className="mt-6 p-5 bg-blue-50 rounded-lg border border-blue-100 flex items-center justify-between flex-wrap gap-4">
                  <div>
                    <h4 className="text-sm font-bold text-blue-900 flex items-center gap-2">
                      <svg className="w-5 h-5 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"></path></svg>
                      Protocolo Oficial
                    </h4>
                    <p className="text-xs text-blue-700 mt-1">Revisa el documento original de investigación planteado por el docente.</p>
                  </div>
                  {proyecto.documento_protocolo_url ? (
                    <a href={proyecto.documento_protocolo_url} target="_blank" rel="noreferrer" className="bg-blue-600 hover:bg-blue-700 text-white px-5 py-2 rounded-md text-sm font-semibold transition-colors shadow-sm flex items-center gap-2">
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"></path></svg>
                      Descargar Documento
                    </a>
                  ) : (
                    <div className="flex items-center gap-2 bg-slate-200/60 text-slate-500 px-4 py-2 rounded-md text-sm font-semibold border border-slate-300 shadow-sm cursor-not-allowed">
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"></path></svg>
                      No se adjuntó documento
                    </div>
                  )}
                </div>
              )}

              {/* BARRA INFERIOR: INVESTIGADOR, CUPOS Y ACCIONES */}
              <div className="mt-8 pt-4 border-t border-slate-100 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                
                {/* Lado Izquierdo: Info del Investigador y Cupos */}
                <div className="flex flex-col gap-3 w-full md:w-auto">
                    {/* Tarjeta del Asesor (Clicable) */}
                    <div className="flex justify-between items-center w-full max-w-[280px]">
                        <button 
                            onClick={() => abrirModalAsesor(proyecto.investigador)}
                            className="flex items-center gap-2 text-left group hover:bg-slate-50 p-1.5 rounded-lg transition-colors -ml-1.5"
                            title="Ver perfil del investigador"
                        >
                            {proyecto.investigador?.avatar_url ? (
                                <img src={proyecto.investigador.avatar_url} className="w-9 h-9 rounded-full object-cover border border-slate-200 shadow-sm" alt="Asesor" />
                            ) : (
                                <div className="w-9 h-9 rounded-full bg-blue-100 text-blue-700 font-bold text-sm flex items-center justify-center shadow-sm">
                                    {proyecto.investigador?.nombre_completo?.substring(0, 2).toUpperCase() || 'IN'}
                                </div>
                            )}
                            <div>
                                <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider leading-none mb-1">Asesor Técnico</p>
                                <p className="text-xs font-bold text-slate-700 group-hover:text-blue-600 transition-colors uppercase leading-none">{proyecto.investigador?.nombre_completo}</p>
                            </div>
                        </button>
                    </div>

                    <div className="text-slate-500 text-sm pl-1.5">
                        Cupos Ocupados: <span className={`font-bold ${alumnosAceptados >= (proyecto.cupos_requeridos || 1) ? 'text-red-600' : 'text-blue-600'}`}>{alumnosAceptados} / {proyecto.cupos_requeridos || 1}</span>
                    </div>

                    {/* BLOQUE: EQUIPO DE TRABAJO Y SUBIDA DE CARTA DE ACEPTACIÓN (DOCENTES / ADMIN) */}
                    {esDocenteOAdmin && residentesProyecto.length > 0 && (
                        <div className="w-full bg-indigo-50 border border-indigo-100 p-4 rounded-xl mt-1 text-left max-w-xl">
                            <p className="text-[11px] font-bold text-indigo-800 uppercase tracking-wider mb-3 flex items-center gap-1.5">
                                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" /></svg>
                                Equipo de Trabajo y Cartas de Aceptación
                            </p>
                            <div className="space-y-2.5">
                                {residentesProyecto.map(res => (
                                    <div key={res.id} className="flex flex-wrap items-center justify-between gap-2 bg-white border border-indigo-200 p-2 rounded-lg shadow-sm">
                                        <button 
                                            onClick={() => abrirModalResidente(res.estudiante)} 
                                            className="flex items-center gap-2 hover:bg-indigo-50 px-2 py-1 rounded-md transition-colors group text-left"
                                            title="Ver expediente del residente"
                                        >
                                            {res.estudiante?.avatar_url ? (
                                                <img src={res.estudiante.avatar_url} alt="Avatar" className="w-7 h-7 rounded-full object-cover border border-slate-200" />
                                            ) : (
                                                <div className="w-7 h-7 rounded-full bg-indigo-600 text-white font-bold text-[10px] flex items-center justify-center flex-shrink-0">
                                                    {res.estudiante?.nombre_completo ? res.estudiante.nombre_completo.substring(0,2).toUpperCase() : 'RS'}
                                                </div>
                                            )}
                                            <span className="text-xs font-bold text-slate-700 group-hover:text-indigo-800">{res.estudiante?.nombre_completo}</span>
                                        </button>

                                        <div className="flex items-center gap-2">
                                            {res.documento_carta_aceptacion_url && (
                                                <a
                                                    href={res.documento_carta_aceptacion_url}
                                                    target="_blank"
                                                    rel="noreferrer"
                                                    className="text-[11px] font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 px-2.5 py-1 rounded-md transition-colors"
                                                >
                                                    Ver Carta ↗
                                                </a>
                                            )}

                                            <label className="cursor-pointer text-[11px] font-bold bg-blue-600 hover:bg-blue-700 text-white px-3 py-1 rounded-md transition-colors shadow-sm">
                                                {subiendoCartaId === res.id
                                                    ? 'Subiendo...'
                                                    : res.documento_carta_aceptacion_url
                                                        ? '🔄 Reemplazar Carta'
                                                        : '📤 Subir Carta (PDF)'}
                                                <input
                                                    type="file"
                                                    accept=".pdf"
                                                    className="hidden"
                                                    disabled={subiendoCartaId === res.id}
                                                    onChange={(e) => {
                                                        handleSubirCartaAceptacion(res, e.target.files[0]);
                                                        e.target.value = '';
                                                    }}
                                                />
                                            </label>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}
                </div>
                
                {/* Lado Derecho: Acciones del Estudiante */}
                {user?.rol === 'Estudiante' && (
                  <div>
                    {yaPostulado === 'Aceptado' ? (
                      <div className="flex items-center gap-3 flex-wrap justify-end">
                        <span className="bg-emerald-100 text-emerald-800 px-4 py-2 rounded-md font-semibold flex items-center gap-2 shadow-sm text-sm"><svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7"></path></svg> Aceptado</span>
                        {cartaAceptacionUrl ? (
                          <a
                            href={cartaAceptacionUrl}
                            target="_blank"
                            rel="noreferrer"
                            download
                            className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-md font-semibold text-sm transition-colors shadow-sm flex items-center gap-2"
                          >
                            📄 Descargar Carta de Aceptación
                          </a>
                        ) : (
                          <span className="bg-slate-100 text-slate-500 border border-slate-200 px-4 py-2 rounded-md font-medium text-xs">
                            ⏳ Carta de aceptación pendiente de subida
                          </span>
                        )}
                      </div>
                    ) : yaPostulado === 'Rechazado' ? (
                      <div className="flex items-center gap-3 flex-wrap justify-end">
                        <span className="bg-red-100 text-red-800 px-4 py-2 rounded-md font-semibold text-sm flex items-center gap-2 shadow-sm">
                          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"></path></svg> 
                          Rechazado
                        </span>
                        {proyectoActivo && alumnosAceptados < (proyecto.cupos_requeridos || 1) && (
                          <button onClick={() => setIsModalOpen(true)} className="bg-slate-800 hover:bg-slate-900 text-white px-4 py-2 rounded-md font-semibold text-sm transition-colors shadow-sm flex items-center gap-1.5">
                            🔄 Reintentar solicitud
                          </button>
                        )}
                      </div>
                    ) : yaPostulado === 'Pendiente' ? (
                      <span className="bg-amber-100 text-amber-800 px-4 py-2 rounded-md font-semibold flex items-center gap-2 shadow-sm"><svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg> En Revisión</span>
                    ) : proyectoFinalizado ? (
                      <span className="bg-blue-50 text-blue-700 px-4 py-2 rounded-md font-semibold text-sm border border-blue-200">🏁 Proyecto Finalizado</span>
                    ) : !proyectoActivo ? (
                      <span className="bg-slate-100 text-slate-600 px-4 py-2 rounded-md font-semibold text-sm border border-slate-200">🛠️ En preparación (postulaciones cerradas)</span>
                    ) : alumnosAceptados < (proyecto.cupos_requeridos || 1) ? (
                      <button onClick={() => setIsModalOpen(true)} className="bg-emerald-600 hover:bg-emerald-700 text-white px-6 py-2 rounded-md font-semibold transition-colors shadow-sm">Postularme a este proyecto</button>
                    ) : (
                      <span className="bg-slate-100 text-slate-500 px-4 py-2 rounded-md font-bold flex items-center gap-2 shadow-sm border border-slate-200">🔒 Cupo Lleno</span>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* ÁREA DE SEGUIMIENTO (ENTREGABLES — CONTRASTE INSTITUCIONAL AZUL/PIZARRA) */}
        {(yaPostulado === 'Aceptado' || esDocenteOAdmin) && (
          <div className="bg-gradient-to-b from-slate-200/80 via-indigo-50/70 to-slate-200/75 rounded-2xl shadow-md border border-slate-300 overflow-hidden">
            <div className="p-6 bg-gradient-to-r from-blue-950 via-indigo-950 to-slate-900 text-white flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
              <div>
                <h2 className="text-xl font-bold flex items-center gap-2">
                  <svg className="w-6 h-6 text-blue-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10"></path>
                  </svg>
                  Espacio de Trabajo y Seguimiento
                </h2>
                <p className="text-blue-100/85 text-sm mt-1">
                  {user?.rol === 'Estudiante'
                    ? (proyectoFinalizado
                        ? "Este proyecto ha finalizado. Puedes consultar tus entregables y observaciones en modo de solo lectura."
                        : "Consulta los avances del equipo, revisa las observaciones del docente en tus PDFs y sube tus entregas.")
                    : "Visualiza los PDFs sin descargar, selecciona texto para comentar y califica los avances."}
                </p>
              </div>
              <span className="text-xs font-bold bg-white/15 border border-white/25 px-3 py-1 rounded-full whitespace-nowrap">
                {entregables.length} {entregables.length === 1 ? 'entregable' : 'entregables'}
              </span>
            </div>

            <div className="p-6 grid grid-cols-1 lg:grid-cols-3 gap-6">
              {user?.rol === 'Estudiante' && !proyectoFinalizado && (
                <div className="lg:col-span-1 bg-white p-5 rounded-xl border border-slate-200 border-t-4 border-t-blue-700 shadow-md h-fit">
                  <h3 className="text-blue-950 font-bold mb-4 border-b border-slate-100 pb-2">Subir Documento</h3>
                  <div className="flex bg-slate-100 p-1 rounded-lg mb-4 border border-slate-200">
                    <button
                      type="button"
                      onClick={() => setMetodoSubida('archivo')}
                      className={`flex-1 py-1.5 text-xs font-semibold rounded-md transition-colors ${metodoSubida === 'archivo' ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-600 hover:text-slate-900'}`}
                    >
                      📄 Archivo PDF
                    </button>
                    <button
                      type="button"
                      onClick={() => setMetodoSubida('enlace')}
                      className={`flex-1 py-1.5 text-xs font-semibold rounded-md transition-colors ${metodoSubida === 'enlace' ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-600 hover:text-slate-900'}`}
                    >
                      🔗 Enlace Externo
                    </button>
                  </div>
                  <form onSubmit={handleSubirTarea} className="space-y-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">Clasificación</label>
                      <select
                        value={tipoEntregable}
                        onChange={(e) => setTipoEntregable(e.target.value)}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-800 text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                      >
                        <option value="Avance Libre">Avance / Tarea Semanal</option>
                        <option value="Reporte Preliminar">Reporte Preliminar Oficial</option>
                        <option value="Reporte Final">Reporte Final Oficial</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">Título de la entrega</label>
                      <input
                        type="text"
                        required
                        value={tituloTarea}
                        onChange={(e) => setTituloTarea(e.target.value)}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-800 text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                        placeholder="Ej. Reporte Semanal 1"
                      />
                    </div>
                    {metodoSubida === 'archivo' ? (
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 mb-1">Archivo PDF (Max 10MB)</label>
                        <input
                          type="file"
                          accept=".pdf"
                          onChange={(e) => setArchivoFisico(e.target.files[0])}
                          className="w-full text-xs text-slate-600 border border-slate-300 rounded-lg p-1.5 bg-slate-50 file:mr-3 file:py-1.5 file:px-3 file:rounded file:border-0 file:text-xs file:font-semibold file:bg-blue-100 file:text-blue-700 hover:file:bg-blue-200 cursor-pointer"
                        />
                      </div>
                    ) : (
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 mb-1">Enlace (Drive, OneDrive)</label>
                        <input
                          type="url"
                          required
                          value={archivoAdjuntoUrl}
                          onChange={(e) => setArchivoAdjuntoUrl(e.target.value)}
                          className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-800 text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                          placeholder="https://"
                        />
                      </div>
                    )}
                    <button
                      type="submit"
                      disabled={subiendoTarea}
                      className="w-full bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold py-2.5 rounded-lg transition-colors disabled:opacity-50 shadow-sm"
                    >
                      {subiendoTarea ? 'Enviando...' : 'Subir Entregable'}
                    </button>
                  </form>
                </div>
              )}
              <div className={gridClassNames}>
                <RenderizarEntregables
                  lista={entregables.filter(t => t.tipo_entregable === 'Reporte Preliminar' || t.tipo_entregable === 'Reporte Final')}
                  tituloLista="📑 Reportes Oficiales Institucionales"
                  user={user}
                  investigadorId={proyecto.investigador_id}
                  proyectoFinalizado={proyectoFinalizado}
                  onAbrirVisor={abrirVisorEntregable}
                  onRevisarEnlace={abrirRevisionEnlace}
                  onAbrirCorreccion={abrirModalCorreccion}
                  onEliminar={handleEliminarTarea}
                />
                <RenderizarEntregables
                  lista={entregables.filter(t => t.tipo_entregable === 'Avance Libre' || !t.tipo_entregable)}
                  tituloLista="📝 Bitácora de Avances y Tareas"
                  user={user}
                  investigadorId={proyecto.investigador_id}
                  proyectoFinalizado={proyectoFinalizado}
                  onAbrirVisor={abrirVisorEntregable}
                  onRevisarEnlace={abrirRevisionEnlace}
                  onAbrirCorreccion={abrirModalCorreccion}
                  onEliminar={handleEliminarTarea}
                />
              </div>
            </div>
          </div>
        )}
      </div>

      {/* MODAL: POSTULACIÓN ESTUDIANTE */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-slate-900 bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-lg w-full overflow-hidden flex flex-col">
            <div className="px-6 py-4 border-b border-slate-100 flex justify-between items-center bg-slate-50"><h3 className="text-lg font-bold text-slate-800">Formulario de Postulación</h3><button onClick={() => setIsModalOpen(false)} className="text-slate-400 hover:text-slate-600 font-bold text-xl">x</button></div>
            <form onSubmit={confirmarPostulacion} className="p-6 space-y-5">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Carta de Motivos / Justificación</label>
                <textarea required rows="4" value={mensaje} onChange={(e) => setMensaje(e.target.value)} className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none resize-none" placeholder="Estimado investigador..." />
                {yaPostulado === 'Rechazado' && <p className="text-xs text-blue-600 mt-1">Has recuperado tu último mensaje. Puedes modificarlo antes de reintentar.</p>}
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">Carta de Solicitud (PDF o Enlace)</label>
                <div className="flex bg-slate-100 p-1 rounded-lg mb-3 border border-slate-200">
                  <button
                    type="button"
                    onClick={() => setMetodoKardex('archivo')}
                    className={`flex-1 py-1.5 text-xs font-semibold rounded-md transition-colors ${metodoKardex === 'archivo' ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-600 hover:text-slate-900'}`}
                  >
                    📄 Subir Archivo PDF
                  </button>
                  <button
                    type="button"
                    onClick={() => setMetodoKardex('enlace')}
                    className={`flex-1 py-1.5 text-xs font-semibold rounded-md transition-colors ${metodoKardex === 'enlace' ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-600 hover:text-slate-900'}`}
                  >
                    🔗 Enlace Externo
                  </button>
                </div>

                {metodoKardex === 'archivo' ? (
                  <div>
                    <input
                      type="file"
                      accept=".pdf"
                      required={!kardexUrl}
                      onChange={(e) => setKardexFile(e.target.files[0])}
                      className="w-full text-xs text-slate-600 border border-slate-300 rounded-lg p-2 bg-slate-50 file:mr-3 file:py-1.5 file:px-3 file:rounded file:border-0 file:text-xs file:font-semibold file:bg-blue-100 file:text-blue-700 hover:file:bg-blue-200 cursor-pointer"
                    />
                    {kardexUrl && !kardexFile && (
                      <p className="text-xs text-emerald-600 mt-1.5">✓ Ya tienes un documento previo cargado (puedes subir uno nuevo para reemplazarlo).</p>
                    )}
                  </div>
                ) : (
                  <input
                    type="url"
                    required
                    value={kardexUrl}
                    onChange={(e) => setKardexUrl(e.target.value)}
                    className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-sm"
                    placeholder="https://drive.google.com/..."
                  />
                )}
              </div>
              <div className="pt-4 flex justify-end gap-3 border-t border-slate-100">
                <button type="button" onClick={() => setIsModalOpen(false)} className="px-4 py-2 text-slate-600 font-medium hover:bg-slate-100 rounded-lg transition-colors">Cancelar</button>
                <button type="submit" disabled={postulando} className="px-4 py-2 bg-emerald-600 text-white font-medium hover:bg-emerald-700 rounded-lg disabled:opacity-50 transition-colors shadow-sm">
                  {postulando ? 'Enviando...' : (yaPostulado === 'Rechazado' ? 'Reenviar Solicitud' : 'Enviar Solicitud')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* VISOR PDF INTEGRADO + COMENTARIOS + DICTAMEN (EXCLUSIVO PARA ARCHIVOS PDF) */}
      {visorTarea && (
        <Suspense
          fallback={
            <div className="fixed inset-0 bg-slate-900/70 z-[120] flex items-center justify-center">
              <div className="bg-white px-6 py-4 rounded-xl shadow-xl text-sm font-semibold text-slate-700">
                Cargando visor interactivo de PDF...
              </div>
            </div>
          }
        >
          <VisorEntregableModal
            tarea={visorTarea}
            user={user}
            esDocente={esDocenteOAdmin}
            tabInicial={visorTabInicial}
            onClose={() => setVisorTarea(null)}
            onTareaActualizada={handleTareaActualizadaDesdeVisor}
          />
        </Suspense>
      )}

      {/* MODAL: REVISIÓN DE ENTREGABLE POR ENLACE EXTERNO (DOCENTE / ADMIN) */}
      {tareaEnlaceRevisando && (
        <div className="fixed inset-0 bg-slate-900/60 flex items-center justify-center z-50 p-4 backdrop-blur-sm">
          <div className="bg-white rounded-xl shadow-2xl max-w-md w-full overflow-hidden">
            <div className="px-6 py-4 bg-gradient-to-r from-blue-950 to-indigo-900 text-white flex justify-between items-center">
              <div className="min-w-0 pr-2">
                <h3 className="text-base font-bold">Revisar Entregable (Enlace Externo)</h3>
                <p className="text-xs text-blue-200 truncate">{tareaEnlaceRevisando.titulo_tarea}</p>
              </div>
              <button type="button" onClick={() => setTareaEnlaceRevisando(null)} className="text-blue-200 hover:text-white font-bold text-lg">✕</button>
            </div>
            <form onSubmit={handleGuardarRevisionEnlace} className="p-6 space-y-4">
              <a
                href={tareaEnlaceRevisando.archivo_adjunto_url}
                target="_blank"
                rel="noreferrer"
                className="w-full flex items-center justify-center gap-2 bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300 py-2 rounded-lg text-xs font-bold transition-colors"
              >
                🔗 Abrir enlace externo en nueva pestaña ↗
              </a>

              <div>
                <label className="block text-xs font-bold text-slate-600 uppercase tracking-wide mb-1.5">Dictamen</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setEnlaceEstado('Aprobado')}
                    className={`py-2 rounded-lg text-xs font-bold border transition-colors ${enlaceEstado === 'Aprobado' ? 'bg-emerald-600 text-white border-emerald-600' : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'}`}
                  >
                    ✅ Aprobado
                  </button>
                  <button
                    type="button"
                    onClick={() => setEnlaceEstado('Corregir')}
                    className={`py-2 rounded-lg text-xs font-bold border transition-colors ${enlaceEstado === 'Corregir' ? 'bg-rose-600 text-white border-rose-600' : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'}`}
                  >
                    🛠️ Pedir Corrección
                  </button>
                </div>
              </div>

              {enlaceEstado === 'Aprobado' && (
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-1">Calificación (0 - 100, opcional)</label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={enlaceCalif}
                    onChange={(e) => setEnlaceCalif(e.target.value)}
                    placeholder="Ej. 95"
                    className="w-full px-3.5 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-emerald-500 outline-none"
                  />
                </div>
              )}

              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1">Retroalimentación para el residente</label>
                <textarea
                  rows="3"
                  value={enlaceObs}
                  onChange={(e) => setEnlaceObs(e.target.value)}
                  placeholder="Escribe tus observaciones..."
                  className="w-full px-3.5 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 outline-none resize-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setTareaEnlaceRevisando(null)}
                  className="px-4 py-2 text-sm text-slate-600 font-medium hover:bg-slate-100 rounded-lg"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={guardandoEnlaceRev}
                  className={`px-5 py-2 text-sm text-white font-semibold rounded-lg shadow-sm disabled:opacity-50 ${enlaceEstado === 'Aprobado' ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-rose-600 hover:bg-rose-700'}`}
                >
                  {guardandoEnlaceRev ? 'Guardando...' : 'Guardar Revisión'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: SUBIR VERSIÓN CORREGIDA (ESTUDIANTE) */}
      {tareaCorrigiendo && (
        <div className="fixed inset-0 bg-slate-900/60 flex items-center justify-center z-50 p-4 backdrop-blur-sm">
          <div className="bg-white rounded-xl shadow-2xl max-w-md w-full overflow-hidden">
            <div className="px-6 py-4 bg-blue-900 text-white flex justify-between items-center">
              <div>
                <h3 className="text-base font-bold">Subir Versión Corregida (v{(tareaCorrigiendo.version || 1) + 1})</h3>
                <p className="text-xs text-blue-200 line-clamp-1">{tareaCorrigiendo.titulo_tarea}</p>
              </div>
              <button type="button" onClick={() => setTareaCorrigiendo(null)} className="text-blue-200 hover:text-white font-bold text-lg">✕</button>
            </div>
            <form onSubmit={handleSubirCorreccion} className="p-6 space-y-4">
              {tareaCorrigiendo.observaciones_retroalimentacion && (
                <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 text-xs text-amber-900">
                  <span className="font-bold block mb-0.5">Observación del docente:</span>
                  <p className="italic">{tareaCorrigiendo.observaciones_retroalimentacion}</p>
                </div>
              )}

              <div className="flex bg-slate-100 p-1 rounded-lg border border-slate-200">
                <button
                  type="button"
                  onClick={() => setMetodoCorreccion('archivo')}
                  className={`flex-1 py-1.5 text-xs font-semibold rounded-md transition-colors ${metodoCorreccion === 'archivo' ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-600 hover:text-slate-900'}`}
                >
                  📄 Nuevo PDF (Max 10MB)
                </button>
                <button
                  type="button"
                  onClick={() => setMetodoCorreccion('enlace')}
                  className={`flex-1 py-1.5 text-xs font-semibold rounded-md transition-colors ${metodoCorreccion === 'enlace' ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-600 hover:text-slate-900'}`}
                >
                  🔗 Nuevo Enlace
                </button>
              </div>

              {metodoCorreccion === 'archivo' ? (
                <input
                  type="file"
                  accept=".pdf"
                  required
                  onChange={(e) => setArchivoCorreccion(e.target.files[0])}
                  className="w-full text-xs text-slate-600 border border-slate-300 rounded-lg p-2 bg-slate-50 file:mr-3 file:py-1.5 file:px-3 file:rounded file:border-0 file:text-xs file:font-semibold file:bg-blue-100 file:text-blue-700 hover:file:bg-blue-200 cursor-pointer"
                />
              ) : (
                <input
                  type="url"
                  required
                  value={urlCorreccion}
                  onChange={(e) => setUrlCorreccion(e.target.value)}
                  placeholder="https://drive.google.com/..."
                  className="w-full px-3.5 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                />
              )}

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setTareaCorrigiendo(null)}
                  className="px-4 py-2 text-sm text-slate-600 font-medium hover:bg-slate-100 rounded-lg"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={subiendoCorreccion}
                  className="px-5 py-2 text-sm bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-lg shadow-sm disabled:opacity-50"
                >
                  {subiendoCorreccion ? 'Subiendo...' : 'Enviar Corrección'}
                </button>
              </div>
            </form>
          </div>
        </div>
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
                                  {asesorSeleccionado.nombre_completo?.substring(0,2).toUpperCase()}
                              </div>
                          )}
                          <h4 className="text-xl font-bold text-slate-800 leading-tight">
                            {asesorSeleccionado.grado_academico ? `${asesorSeleccionado.grado_academico} ` : ''}{asesorSeleccionado.nombre_completo}
                          </h4>
                          <p className="text-sm font-semibold text-slate-500 mt-1">{asesorSeleccionado.departamento || 'Docente / Investigador'}</p>
                      </div>

                      {!user ? (
                        <div className="bg-white rounded-lg border border-slate-200 shadow-sm p-5 text-center space-y-3">
                          <p className="text-sm text-slate-600">
                            Inicia sesión con tu cuenta institucional para consultar el correo, teléfono, cubículo y líneas de investigación del asesor.
                          </p>
                          <Link
                            to="/login"
                            className="inline-block w-full bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg text-sm font-semibold transition-colors"
                          >
                            Iniciar Sesión
                          </Link>
                        </div>
                      ) : (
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
                                              <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51a12.8 12.8 0 00-.57-.01c-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/>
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
                      )}
                      <div className="mt-6 flex justify-end">
                          <button onClick={() => setIsAsesorModalOpen(false)} className="bg-slate-800 text-white px-6 py-2 rounded-lg text-sm font-bold hover:bg-slate-900 transition-colors shadow-sm w-full">Cerrar Perfil</button>
                      </div>
                  </div>
              </div>
          </div>
      )}

      {/* MODAL: EXPEDIENTE DE RESIDENTE ACTIVO (VISTO POR EL DOCENTE) */}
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
                                  {residenteSeleccionado.nombre_completo?.substring(0,2).toUpperCase()}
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
                                              <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51a12.8 12.8 0 00-.57-.01c-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/>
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

    </div>
  );
}