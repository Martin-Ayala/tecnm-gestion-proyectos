import { useEffect, useRef, useState } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { supabase } from '../lib/supabase';
import { useToast } from '../context/ToastContext';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export default function VisorEntregableModal({
  tarea,
  user,
  esDocente,
  tabInicial = 'comentarios',
  onClose,
  onTareaActualizada,
}) {
  const toast = useToast();

  // Estado del visor PDF
  const [modoVisor, setModoVisor] = useState('cargando'); // 'cargando' | 'pdfjs' | 'error'
  const [pdfDoc, setPdfDoc] = useState(null);
  const [paginaActual, setPaginaActual] = useState(1);
  const [totalPaginas, setTotalPaginas] = useState(1);
  const [escala, setEscala] = useState(1.15);
  const [dimensionesPagina, setDimensionesPagina] = useState({ width: 0, height: 0 });
  const [itemsTexto, setItemsTexto] = useState([]);

  const canvasRef = useRef(null);
  const pageContainerRef = useRef(null);
  const textareaComentarioRef = useRef(null);

  // Selección flotante estilo Google Drive (solo docentes)
  const [botonFlotante, setBotonFlotante] = useState(null); // { top, left, texto, rectangulos }
  const [seleccionActiva, setSeleccionActiva] = useState(null); // { texto, pagina, rectangulos }

  // Panel derecho: pestañas, comentarios y calificación
  const [tabPanel, setTabPanel] = useState(esDocente ? tabInicial : 'comentarios');
  const [comentarios, setComentarios] = useState([]);
  const [loadingComentarios, setLoadingComentarios] = useState(true);
  const [mostrarResueltos, setMostrarResueltos] = useState(false);
  const [comentarioActivoId, setComentarioActivoId] = useState(null);
  const [nuevoComentario, setNuevoComentario] = useState('');
  const [paginaComentario, setPaginaComentario] = useState('1');
  const [enviandoComentario, setEnviandoComentario] = useState(false);

  // Estado de Dictamen y Calificación integrada (Docente / Admin)
  const [califEstado, setCalifEstado] = useState(
    tarea.estado === 'Corregir' ? 'Corregir' : 'Aprobado'
  );
  const [califNumero, setCalifNumero] = useState(
    tarea.calificacion !== null && tarea.calificacion !== undefined ? String(tarea.calificacion) : ''
  );
  const [califObs, setCalifObs] = useState(tarea.observaciones_retroalimentacion || '');
  const [guardandoCalif, setGuardandoCalif] = useState(false);

  // 1. Cargar documento PDF con PDF.js (cleanup seguro sin crash al desmontar)
  useEffect(() => {
    let cancelado = false;
    let loadingTask = null;
    let loadedDoc = null;

    const cargarPdf = async () => {
      const url = tarea?.archivo_adjunto_url || '';
      if (!url) {
        setModoVisor('error');
        return;
      }

      try {
        loadingTask = pdfjsLib.getDocument({ url, withCredentials: false });
        const doc = await loadingTask.promise;
        if (cancelado) {
          Promise.resolve(doc.destroy()).catch(() => {});
          return;
        }
        loadedDoc = doc;
        setPdfDoc(doc);
        setTotalPaginas(doc.numPages);
        setPaginaActual(1);
        setPaginaComentario('1');
        setModoVisor('pdfjs');
      } catch (err) {
        console.warn('Error al cargar el PDF en el visor:', err?.message);
        if (!cancelado) setModoVisor('error');
      }
    };

    cargarPdf();

    return () => {
      cancelado = true;
      try {
        if (loadedDoc) {
          Promise.resolve(loadedDoc.destroy()).catch(() => {});
        } else if (loadingTask) {
          Promise.resolve(loadingTask.destroy()).catch(() => {});
        }
      } catch {
        // Ignorar errores de limpieza al desmontar PDF.js
      }
    };
  }, [tarea?.archivo_adjunto_url]);

  // 2. Renderizar página actual en <canvas> + capa de texto seleccionable
  useEffect(() => {
    if (modoVisor !== 'pdfjs' || !pdfDoc) return;
    let cancelado = false;
    let renderTask = null;

    const renderizarPagina = async () => {
      try {
        const page = await pdfDoc.getPage(paginaActual);
        if (cancelado) return;

        const viewport = page.getViewport({ scale: escala });
        const dpr = window.devicePixelRatio || 1;
        const canvas = canvasRef.current;
        if (!canvas) return;

        canvas.width = Math.floor(viewport.width * dpr);
        canvas.height = Math.floor(viewport.height * dpr);
        canvas.style.width = `${viewport.width}px`;
        canvas.style.height = `${viewport.height}px`;

        setDimensionesPagina({ width: viewport.width, height: viewport.height });

        const ctx = canvas.getContext('2d');
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        renderTask = page.render({ canvasContext: ctx, viewport });
        await renderTask.promise;
        if (cancelado) return;

        // Extraer capa de texto para selección real estilo Google Drive
        const textContent = await page.getTextContent();
        if (cancelado) return;

        const spans = textContent.items
          .filter((item) => item.str && item.str.trim().length > 0)
          .map((item, idx) => {
            const tx = pdfjsLib.Util.transform(viewport.transform, item.transform);
            const fontHeight = Math.hypot(tx[2], tx[3]) || Math.abs(tx[0]) || 12;
            const width = item.width ? item.width * escala : undefined;
            return {
              id: `${paginaActual}-${idx}`,
              str: item.str,
              left: tx[4],
              top: tx[5] - fontHeight * 0.88,
              fontSize: fontHeight,
              width,
            };
          });

        setItemsTexto(spans);
      } catch (err) {
        if (err?.name !== 'RenderingCancelledException') {
          console.error('Error renderizando página PDF:', err);
        }
      }
    };

    renderizarPagina();

    return () => {
      cancelado = true;
      try {
        if (renderTask) renderTask.cancel();
      } catch {
        // Ignorar cancelación durante desmontaje
      }
    };
  }, [modoVisor, pdfDoc, paginaActual, escala]);

  // 3. Cargar comentarios del entregable
  useEffect(() => {
    let activo = true;
    const fetchComentarios = async () => {
      setLoadingComentarios(true);
      const { data, error } = await supabase
        .from('comentarios_entregables')
        .select('*, autor:usuarios!autor_id(nombre_completo, rol)')
        .eq('id_tarea', tarea.id)
        .order('creado_en', { ascending: true });

      if (!activo) return;
      if (error) {
        console.error('Error cargando comentarios:', error);
      } else {
        setComentarios(data || []);
      }
      setLoadingComentarios(false);
    };

    fetchComentarios();
    return () => {
      activo = false;
    };
  }, [tarea.id]);

  // Capturar selección de texto sobre el PDF (solo docentes / administradores)
  const handleMouseUpTexto = () => {
    if (!esDocente || modoVisor !== 'pdfjs' || !pageContainerRef.current) return;
    const selection = window.getSelection();
    const texto = selection?.toString().trim();

    if (!texto || texto.length < 2 || !selection.rangeCount) {
      setBotonFlotante(null);
      return;
    }

    const range = selection.getRangeAt(0);
    if (!pageContainerRef.current.contains(range.commonAncestorContainer)) {
      setBotonFlotante(null);
      return;
    }

    const containerRect = pageContainerRef.current.getBoundingClientRect();
    const clientRects = Array.from(range.getClientRects()).filter(
      (r) => r.width > 2 && r.height > 2
    );

    if (clientRects.length === 0) {
      setBotonFlotante(null);
      return;
    }

    const rectangulos = clientRects.map((r) => ({
      left: Number((((r.left - containerRect.left) / containerRect.width) * 100).toFixed(2)),
      top: Number((((r.top - containerRect.top) / containerRect.height) * 100).toFixed(2)),
      width: Number(((r.width / containerRect.width) * 100).toFixed(2)),
      height: Number(((r.height / containerRect.height) * 100).toFixed(2)),
    }));

    const primerRect = clientRects[0];
    setBotonFlotante({
      top: Math.max(8, primerRect.top - containerRect.top - 40),
      left: Math.min(
        Math.max(8, primerRect.left - containerRect.left),
        Math.max(8, containerRect.width - 170)
      ),
      texto: texto.slice(0, 300),
      rectangulos,
    });
  };

  const iniciarComentarioDesdeSeleccion = () => {
    if (!esDocente || !botonFlotante) return;
    setSeleccionActiva({
      texto: botonFlotante.texto,
      pagina: paginaActual,
      rectangulos: botonFlotante.rectangulos,
    });
    setPaginaComentario(String(paginaActual));
    setBotonFlotante(null);
    setTabPanel('comentarios');
    window.getSelection()?.removeAllRanges();
    setTimeout(() => textareaComentarioRef.current?.focus(), 50);
  };

  const handleAgregarComentario = async (e) => {
    e.preventDefault();
    if (!esDocente) return;
    const cuerpo = nuevoComentario.trim();
    if (!cuerpo) return;

    setEnviandoComentario(true);
    const paginaNum = seleccionActiva?.pagina
      ? seleccionActiva.pagina
      : paginaComentario.trim()
        ? parseInt(paginaComentario, 10) || null
        : null;

    const { data, error } = await supabase
      .from('comentarios_entregables')
      .insert([
        {
          id_tarea: tarea.id,
          autor_id: user.id,
          pagina: paginaNum,
          texto_seleccionado: seleccionActiva?.texto || null,
          rectangulos: seleccionActiva?.rectangulos || null,
          comentario: cuerpo,
        },
      ])
      .select('*, autor:usuarios!autor_id(nombre_completo, rol)')
      .single();

    if (error) {
      toast.error(`Error al guardar comentario: ${error.message}`);
      setEnviandoComentario(false);
      return;
    }

    setComentarios((prev) => [...prev, data]);
    setComentarioActivoId(data.id);
    setNuevoComentario('');
    setSeleccionActiva(null);
    toast.success('Comentario agregado.');

    // Notificar al estudiante
    if (tarea.id_estudiante && tarea.id_estudiante !== user.id) {
      const prefijoPag = paginaNum ? ` (Pág. ${paginaNum})` : '';
      await supabase.from('notificaciones').insert([
        {
          usuario_id: tarea.id_estudiante,
          tipo: 'revision',
          mensaje: `${user.nombre_completo || 'El docente'} dejó un comentario en "${tarea.titulo_tarea}"${prefijoPag}: "${cuerpo.slice(0, 120)}"`,
        },
      ]);
    }
    setEnviandoComentario(false);
  };

  const handleToggleResuelto = async (comentario) => {
    if (!esDocente) return;
    const nuevoResuelto = !comentario.resuelto;
    const { data, error } = await supabase
      .from('comentarios_entregables')
      .update({ resuelto: nuevoResuelto })
      .eq('id', comentario.id)
      .select();

    if (error || !data || data.length === 0) {
      toast.error('No se pudo actualizar el estado del comentario.');
      return;
    }

    setComentarios((prev) =>
      prev.map((c) => (c.id === comentario.id ? { ...c, resuelto: nuevoResuelto } : c))
    );
  };

  const handleEliminarComentario = async (comentarioId) => {
    if (!esDocente) return;
    const { data, error } = await supabase
      .from('comentarios_entregables')
      .delete()
      .eq('id', comentarioId)
      .select();

    if (error || !data || data.length === 0) {
      toast.error('No se pudo eliminar el comentario.');
      return;
    }

    setComentarios((prev) => prev.filter((c) => c.id !== comentarioId));
    if (comentarioActivoId === comentarioId) setComentarioActivoId(null);
  };

  const handleGuardarRevision = async (e) => {
    e.preventDefault();
    if (!esDocente) return;

    let califNum = null;
    if (califEstado === 'Aprobado' && califNumero.trim() !== '') {
      const parsed = parseInt(califNumero, 10);
      if (isNaN(parsed) || parsed < 0 || parsed > 100) {
        toast.warning('Por favor ingresa una calificación válida entre 0 y 100.');
        return;
      }
      califNum = parsed;
    }

    setGuardandoCalif(true);
    const obsLimpia = califObs.trim();
    const { data, error } = await supabase
      .from('tareas_entregables')
      .update({
        estado: califEstado,
        observaciones_retroalimentacion: obsLimpia,
        calificacion: califNum,
      })
      .eq('id', tarea.id)
      .select();

    if (error) {
      toast.error('Error al actualizar la revisión.');
      setGuardandoCalif(false);
      return;
    }
    if (!data || data.length === 0) {
      toast.error('La base de datos bloqueó la actualización (RLS).');
      setGuardandoCalif(false);
      return;
    }

    onTareaActualizada({
      ...tarea,
      estado: califEstado,
      observaciones_retroalimentacion: obsLimpia,
      calificacion: califNum,
    });

    if (tarea.id_estudiante) {
      await supabase.from('notificaciones').insert([
        {
          usuario_id: tarea.id_estudiante,
          tipo: 'revision',
          mensaje: `Tu entrega "${tarea.titulo_tarea}" fue marcada como: ${califEstado}.${obsLimpia ? ` Retroalimentación: "${obsLimpia}"` : ''}`,
        },
      ]);
    }

    toast.success(`Entregable marcado como ${califEstado}.`);
    setGuardandoCalif(false);
  };

  const comentariosVisibles = mostrarResueltos
    ? comentarios
    : comentarios.filter((c) => !c.resuelto);

  const resaltadosPaginaActual = comentarios.filter(
    (c) =>
      !c.resuelto &&
      c.pagina === paginaActual &&
      Array.isArray(c.rectangulos) &&
      c.rectangulos.length > 0
  );

  const pendientesCount = comentarios.filter((c) => !c.resuelto).length;

  return (
    <div className="fixed inset-0 bg-slate-900/75 z-[120] flex items-center justify-center p-2 sm:p-4 backdrop-blur-sm">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-7xl h-[92vh] flex flex-col overflow-hidden border border-slate-200">
        {/* CABECERA DEL VISOR */}
        <div className="px-5 py-3.5 bg-gradient-to-r from-blue-950 via-blue-900 to-indigo-900 text-white flex justify-between items-center gap-4 flex-shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="font-bold text-base sm:text-lg truncate">{tarea.titulo_tarea}</h3>
              {tarea.version > 1 && (
                <span className="text-[10px] font-bold bg-white/15 border border-white/25 px-2 py-0.5 rounded-full">
                  v{tarea.version}
                </span>
              )}
              <span
                className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${
                  tarea.estado === 'Aprobado'
                    ? 'bg-emerald-500/25 text-emerald-200 border border-emerald-400/40'
                    : tarea.estado === 'Corregir'
                      ? 'bg-red-500/25 text-red-200 border border-red-400/40'
                      : 'bg-amber-500/25 text-amber-200 border border-amber-400/40'
                }`}
              >
                {tarea.estado || 'Pendiente'}
              </span>
            </div>
            <p className="text-xs text-blue-200 truncate mt-0.5">
              {tarea.estudiante?.nombre_completo ? `Residente: ${tarea.estudiante.nombre_completo} • ` : ''}
              {tarea.tipo_entregable || 'Avance Libre'}
            </p>
          </div>

          <div className="flex items-center gap-2 flex-shrink-0">
            <a
              href={tarea.archivo_adjunto_url}
              target="_blank"
              rel="noreferrer"
              className="text-xs font-semibold bg-white/10 hover:bg-white/20 text-white border border-white/20 px-3 py-1.5 rounded-lg transition-colors"
            >
              Abrir externo ↗
            </a>
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center font-bold transition-colors"
              aria-label="Cerrar visor"
            >
              ✕
            </button>
          </div>
        </div>

        {/* CUERPO DIVIDIDO: PDF (IZQUIERDA) + COMENTARIOS/DICTAMEN (DERECHA) */}
        <div className="flex-1 flex flex-col lg:flex-row overflow-hidden">
          {/* PANEL IZQUIERDO: VISOR DE DOCUMENTO */}
          <div className="lg:w-[66%] flex flex-col bg-slate-100 border-b lg:border-b-0 lg:border-r border-slate-200 h-[48vh] lg:h-full">
            {modoVisor === 'pdfjs' && (
              <div className="px-4 py-2 bg-white border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={paginaActual <= 1}
                    onClick={() => {
                      setBotonFlotante(null);
                      setPaginaActual((p) => Math.max(1, p - 1));
                    }}
                    className="px-2.5 py-1 rounded border border-slate-300 bg-slate-50 hover:bg-slate-100 disabled:opacity-40 font-semibold text-slate-700"
                  >
                    ← Ant
                  </button>
                  <span className="px-2 font-bold text-slate-700">
                    Pág. {paginaActual} / {totalPaginas}
                  </span>
                  <button
                    type="button"
                    disabled={paginaActual >= totalPaginas}
                    onClick={() => {
                      setBotonFlotante(null);
                      setPaginaActual((p) => Math.min(totalPaginas, p + 1));
                    }}
                    className="px-2.5 py-1 rounded border border-slate-300 bg-slate-50 hover:bg-slate-100 disabled:opacity-40 font-semibold text-slate-700"
                  >
                    Sig →
                  </button>
                </div>

                <span className="hidden sm:inline text-[11px] font-medium text-blue-700 bg-blue-50 border border-blue-200 px-2.5 py-0.5 rounded-full">
                  {esDocente
                    ? '💡 Selecciona texto en el PDF para dejar un comentario'
                    : '📄 Haz clic en los comentarios del docente para ubicarlos en el PDF'}
                </span>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setEscala((s) => Math.max(0.7, Number((s - 0.15).toFixed(2))))}
                    className="px-2 py-1 rounded border border-slate-300 bg-slate-50 hover:bg-slate-100 font-bold text-slate-700"
                  >
                    −
                  </button>
                  <span className="px-1.5 font-semibold text-slate-600">{Math.round(escala * 100)}%</span>
                  <button
                    type="button"
                    onClick={() => setEscala((s) => Math.min(2.0, Number((s + 0.15).toFixed(2))))}
                    className="px-2 py-1 rounded border border-slate-300 bg-slate-50 hover:bg-slate-100 font-bold text-slate-700"
                  >
                    +
                  </button>
                </div>
              </div>
            )}

            <div className="flex-1 overflow-auto p-4 flex justify-center items-start">
              {modoVisor === 'cargando' ? (
                <div className="self-center text-slate-500 text-sm font-medium">
                  Cargando visor de documento...
                </div>
              ) : modoVisor === 'error' ? (
                <div className="self-center bg-white border border-slate-200 rounded-xl p-6 text-center max-w-sm shadow-sm space-y-3">
                  <p className="text-3xl">📄</p>
                  <p className="text-sm font-semibold text-slate-700">
                    No se pudo previsualizar este archivo PDF en el visor interno.
                  </p>
                  <a
                    href={tarea.archivo_adjunto_url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-block bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold px-4 py-2 rounded-lg"
                  >
                    Abrir documento en nueva pestaña ↗
                  </a>
                </div>
              ) : (
                <div
                  ref={pageContainerRef}
                  onMouseUp={handleMouseUpTexto}
                  className="relative bg-white shadow-lg border border-slate-300 select-text"
                  style={{
                    width: dimensionesPagina.width || 'auto',
                    height: dimensionesPagina.height || 'auto',
                  }}
                >
                  <canvas ref={canvasRef} className="block" />

                  {/* Resaltados amarillos de comentarios anclados a esta página */}
                  <div className="absolute inset-0 pointer-events-none">
                    {resaltadosPaginaActual.map((com) =>
                      com.rectangulos.map((rect, idx) => (
                        <div
                          key={`${com.id}-${idx}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            setComentarioActivoId(com.id);
                            setTabPanel('comentarios');
                          }}
                          title={`${com.autor?.nombre_completo || 'Comentario'}: ${com.comentario}`}
                          className={`absolute pointer-events-auto cursor-pointer transition-all rounded-[2px] ${
                            comentarioActivoId === com.id
                              ? 'bg-amber-400/60 ring-2 ring-amber-500'
                              : 'bg-amber-300/40 hover:bg-amber-300/60 border-b-2 border-amber-500/80'
                          }`}
                          style={{
                            left: `${rect.left}%`,
                            top: `${rect.top}%`,
                            width: `${rect.width}%`,
                            height: `${rect.height}%`,
                          }}
                        />
                      ))
                    )}
                  </div>

                  {/* Capa de texto seleccionable sobre el PDF (solo interactiva para docentes) */}
                  {esDocente && (
                    <div className="absolute inset-0 overflow-hidden">
                      {itemsTexto.map((item) => (
                        <span
                          key={item.id}
                          className="absolute whitespace-pre text-transparent selection:bg-blue-500/35 cursor-text leading-none"
                          style={{
                            left: `${item.left}px`,
                            top: `${item.top}px`,
                            fontSize: `${item.fontSize}px`,
                            width: item.width ? `${item.width}px` : undefined,
                          }}
                        >
                          {item.str}
                        </span>
                      ))}
                    </div>
                  )}

                  {/* Botón flotante para comentar la selección (solo docentes) */}
                  {esDocente && botonFlotante && (
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={iniciarComentarioDesdeSeleccion}
                      className="absolute z-30 bg-slate-900 hover:bg-blue-700 text-white text-xs font-bold px-3 py-1.5 rounded-full shadow-xl border border-white/20 flex items-center gap-1.5 transition-colors"
                      style={{ top: `${botonFlotante.top}px`, left: `${botonFlotante.left}px` }}
                    >
                      💬 Comentar selección
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* PANEL DERECHO: COMENTARIOS Y DICTAMEN */}
          <div className="lg:w-[34%] flex flex-col bg-white h-[44vh] lg:h-full">
            <div className="border-b border-slate-200 bg-slate-50 px-4 flex gap-4 flex-shrink-0">
              <button
                type="button"
                onClick={() => setTabPanel('comentarios')}
                className={`py-3 text-xs font-bold border-b-2 transition-colors flex items-center gap-1.5 ${
                  tabPanel === 'comentarios'
                    ? 'border-blue-600 text-blue-700'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                💬 Comentarios
                <span className="bg-blue-100 text-blue-700 px-1.5 py-0.5 rounded-full text-[10px]">
                  {pendientesCount}
                </span>
              </button>
              {esDocente && (
                <button
                  type="button"
                  onClick={() => setTabPanel('revision')}
                  className={`py-3 text-xs font-bold border-b-2 transition-colors ${
                    tabPanel === 'revision'
                      ? 'border-emerald-600 text-emerald-700'
                      : 'border-transparent text-slate-500 hover:text-slate-800'
                  }`}
                >
                  📋 Dictamen y Calificación
                </button>
              )}
            </div>

            {tabPanel === 'comentarios' ? (
              <div className="flex-1 flex flex-col overflow-hidden">
                {/* Formulario para agregar comentario (SOLO DOCENTE / ADMIN) */}
                {esDocente ? (
                  <form onSubmit={handleAgregarComentario} className="p-4 border-b border-slate-200 bg-slate-50/70 space-y-2.5 flex-shrink-0">
                    {seleccionActiva && (
                      <div className="bg-amber-50 border border-amber-200 rounded-lg p-2.5 text-xs flex justify-between items-start gap-2">
                        <div className="min-w-0">
                          <span className="text-[10px] font-bold uppercase text-amber-700 block">
                            Texto seleccionado (Pág. {seleccionActiva.pagina})
                          </span>
                          <p className="text-slate-700 italic line-clamp-2 mt-0.5">
                            "{seleccionActiva.texto}"
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setSeleccionActiva(null)}
                          className="text-amber-700 hover:text-amber-900 font-bold"
                          title="Quitar selección"
                        >
                          ✕
                        </button>
                      </div>
                    )}

                    <div className="flex items-center gap-2">
                      <label className="text-[11px] font-semibold text-slate-500 whitespace-nowrap">
                        Página:
                      </label>
                      <input
                        type="number"
                        min="1"
                        max={totalPaginas || 999}
                        value={seleccionActiva ? seleccionActiva.pagina : paginaComentario}
                        disabled={!!seleccionActiva}
                        onChange={(e) => setPaginaComentario(e.target.value)}
                        className="w-16 px-2 py-1 border border-slate-300 rounded text-xs bg-white disabled:bg-slate-100 outline-none focus:ring-1 focus:ring-blue-500"
                      />
                      <span className="text-[11px] text-slate-400">
                        O selecciona texto en el PDF
                      </span>
                    </div>

                    <textarea
                      ref={textareaComentarioRef}
                      required
                      rows="2"
                      value={nuevoComentario}
                      onChange={(e) => setNuevoComentario(e.target.value)}
                      placeholder="Escribe una observación o comentario para el residente..."
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs text-slate-800 focus:ring-2 focus:ring-blue-500 outline-none resize-none bg-white"
                    />

                    <div className="flex justify-between items-center">
                      <label className="flex items-center gap-1.5 text-[11px] text-slate-500 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={mostrarResueltos}
                          onChange={(e) => setMostrarResueltos(e.target.checked)}
                          className="rounded text-blue-600"
                        />
                        Ver resueltos ({comentarios.length - pendientesCount})
                      </label>
                      <button
                        type="submit"
                        disabled={enviandoComentario}
                        className="bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold px-3.5 py-1.5 rounded-lg transition-colors disabled:opacity-50"
                      >
                        {enviandoComentario ? 'Guardando...' : 'Comentar'}
                      </button>
                    </div>
                  </form>
                ) : (
                  <div className="px-4 py-3 border-b border-slate-200 bg-blue-50/70 flex justify-between items-center gap-2 flex-shrink-0">
                    <span className="text-[11px] font-medium text-blue-900">
                      Observaciones del docente (solo lectura)
                    </span>
                    <label className="flex items-center gap-1.5 text-[11px] text-slate-600 cursor-pointer select-none whitespace-nowrap">
                      <input
                        type="checkbox"
                        checked={mostrarResueltos}
                        onChange={(e) => setMostrarResueltos(e.target.checked)}
                        className="rounded text-blue-600"
                      />
                      Ver resueltos ({comentarios.length - pendientesCount})
                    </label>
                  </div>
                )}

                {/* Lista de comentarios */}
                <div className="flex-1 overflow-y-auto p-4 space-y-3">
                  {loadingComentarios ? (
                    <p className="text-center text-xs text-slate-400 py-8">Cargando comentarios...</p>
                  ) : comentariosVisibles.length === 0 ? (
                    <div className="text-center py-8 text-slate-400 text-xs">
                      <p className="text-2xl mb-1.5">💬</p>
                      <p>No hay comentarios {mostrarResueltos ? '' : 'pendientes'} en este documento.</p>
                    </div>
                  ) : (
                    comentariosVisibles.map((c) => {
                      const esActivo = comentarioActivoId === c.id;
                      return (
                        <div
                          key={c.id}
                          onClick={() => {
                            setComentarioActivoId(c.id);
                            if (c.pagina && modoVisor === 'pdfjs') {
                              setPaginaActual(c.pagina);
                            }
                          }}
                          className={`p-3 rounded-xl border text-xs cursor-pointer transition-all ${
                            c.resuelto
                              ? 'bg-slate-50 border-slate-200 opacity-70'
                              : esActivo
                                ? 'bg-amber-50/70 border-amber-400 ring-1 ring-amber-300 shadow-sm'
                                : 'bg-white border-slate-200 hover:border-blue-300'
                          }`}
                        >
                          <div className="flex justify-between items-start gap-2 mb-1">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-bold text-slate-800">
                                {c.autor?.nombre_completo || 'Docente'}
                              </span>
                              {c.autor?.rol && (
                                <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded bg-purple-100 text-purple-700">
                                  {c.autor.rol}
                                </span>
                              )}
                            </div>
                            {c.pagina && (
                              <span className="text-[10px] font-bold bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded flex-shrink-0">
                                Pág. {c.pagina}
                              </span>
                            )}
                          </div>

                          {c.texto_seleccionado && (
                            <p className="text-[11px] text-amber-900 bg-amber-100/80 border-l-2 border-amber-500 px-2 py-1 rounded-r italic mb-1.5 line-clamp-3">
                              "{c.texto_seleccionado}"
                            </p>
                          )}

                          <p className={`text-slate-700 leading-relaxed whitespace-pre-wrap ${c.resuelto ? 'line-through' : ''}`}>
                            {c.comentario}
                          </p>

                          <div className="flex justify-between items-center mt-2 pt-1.5 border-t border-slate-100">
                            <span className="text-[10px] text-slate-400">
                              {c.creado_en
                                ? new Date(c.creado_en).toLocaleDateString('es-MX', {
                                    day: '2-digit',
                                    month: 'short',
                                    hour: '2-digit',
                                    minute: '2-digit',
                                  })
                                : ''}
                            </span>
                            {esDocente && (
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleToggleResuelto(c);
                                  }}
                                  className="text-[11px] font-semibold text-emerald-700 hover:underline"
                                >
                                  {c.resuelto ? '↩️ Reabrir' : '✅ Resolver'}
                                </button>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleEliminarComentario(c.id);
                                  }}
                                  className="text-[11px] text-slate-400 hover:text-red-600 font-semibold"
                                  title="Eliminar comentario"
                                >
                                  🗑️
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            ) : (
              /* PESTAÑA: DICTAMEN Y CALIFICACIÓN INTEGRADA (DOCENTE / ADMIN) */
              <form onSubmit={handleGuardarRevision} className="p-5 space-y-4 overflow-y-auto flex-1">
                <div>
                  <label className="block text-xs font-bold text-slate-600 uppercase tracking-wide mb-2">
                    Dictamen del entregable
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setCalifEstado('Aprobado')}
                      className={`py-2.5 rounded-lg text-xs font-bold border transition-colors ${
                        califEstado === 'Aprobado'
                          ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                          : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      ✅ Aprobado
                    </button>
                    <button
                      type="button"
                      onClick={() => setCalifEstado('Corregir')}
                      className={`py-2.5 rounded-lg text-xs font-bold border transition-colors ${
                        califEstado === 'Corregir'
                          ? 'bg-red-600 text-white border-red-600 shadow-sm'
                          : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      🛠️ Pedir Corrección
                    </button>
                  </div>
                </div>

                {califEstado === 'Aprobado' && (
                  <div>
                    <label className="block text-sm font-semibold text-slate-700 mb-1">
                      Calificación (0 - 100, opcional)
                    </label>
                    <input
                      type="number"
                      min="0"
                      max="100"
                      value={califNumero}
                      onChange={(e) => setCalifNumero(e.target.value)}
                      placeholder="Ej. 95"
                      className="w-full px-3.5 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-emerald-500 outline-none"
                    />
                  </div>
                )}

                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-1">
                    Retroalimentación general
                  </label>
                  <textarea
                    rows="4"
                    value={califObs}
                    onChange={(e) => setCalifObs(e.target.value)}
                    placeholder={
                      califEstado === 'Aprobado'
                        ? 'Ej. Excelente avance, cumple con el formato oficial...'
                        : 'Ej. Revisa los comentarios marcados en el PDF y vuelve a subir tu versión corregida...'
                    }
                    className="w-full px-3.5 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 outline-none resize-none"
                  />
                </div>

                <button
                  type="submit"
                  disabled={guardandoCalif}
                  className={`w-full py-2.5 rounded-lg text-sm font-bold text-white shadow-sm transition-colors disabled:opacity-50 ${
                    califEstado === 'Aprobado'
                      ? 'bg-emerald-600 hover:bg-emerald-700'
                      : 'bg-red-600 hover:bg-red-700'
                  }`}
                >
                  {guardandoCalif ? 'Guardando...' : 'Guardar Revisión'}
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
