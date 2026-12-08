import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const jsonResponse = (body: Record<string, unknown>, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return jsonResponse({ error: "Método no permitido." }, 405);
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

    if (!supabaseUrl || !serviceRoleKey) {
      return jsonResponse({ error: "Configuración de servidor incompleta." }, 500);
    }

    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      return jsonResponse({ error: "No autorizado: falta token de sesión." }, 401);
    }
    const token = authHeader.replace("Bearer ", "").trim();

    const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    // 1. Verificar JWT del solicitante directamente con Auth
    const {
      data: { user: caller },
      error: callerError,
    } = await supabaseAdmin.auth.getUser(token);

    if (callerError || !caller) {
      return jsonResponse({ error: "Sesión inválida o expirada." }, 401);
    }

    // 2. Verificar que el solicitante sea Administrador activo
    const { data: callerProfile, error: profileError } = await supabaseAdmin
      .from("usuarios")
      .select("rol, estado_cuenta")
      .eq("id", caller.id)
      .maybeSingle();

    if (
      profileError ||
      !callerProfile ||
      callerProfile.rol !== "Administrador" ||
      callerProfile.estado_cuenta !== "Activo"
    ) {
      return jsonResponse(
        { error: "Acceso denegado: solo un Administrador activo puede eliminar usuarios." },
        403
      );
    }

    // 3. Validar cuerpo de la petición
    const { usuarioId } = await req.json();
    if (!usuarioId || typeof usuarioId !== "string" || !UUID_REGEX.test(usuarioId)) {
      return jsonResponse({ error: "ID de usuario inválido." }, 400);
    }

    if (usuarioId === caller.id) {
      return jsonResponse(
        { error: "No puedes eliminar tu propia cuenta de Administrador." },
        400
      );
    }

    // 4. Limpiar avatares del usuario en Storage (si existen)
    const { data: avatarFiles } = await supabaseAdmin.storage
      .from("avatares")
      .list(usuarioId);
    if (avatarFiles && avatarFiles.length > 0) {
      const paths = avatarFiles.map((f) => `${usuarioId}/${f.name}`);
      await supabaseAdmin.storage.from("avatares").remove(paths);
    }

    // 5. Eliminar fila en public.usuarios (cascada limpia proyectos/postulaciones/notificaciones)
    const { error: dbDeleteError } = await supabaseAdmin
      .from("usuarios")
      .delete()
      .eq("id", usuarioId);

    if (dbDeleteError) {
      return jsonResponse(
        { error: `Error al eliminar perfil en BD: ${dbDeleteError.message}` },
        500
      );
    }

    // 6. Eliminar cuenta en auth.users para liberar el correo y revocar acceso
    const { error: authDeleteError } = await supabaseAdmin.auth.admin.deleteUser(usuarioId);

    if (authDeleteError && !authDeleteError.message?.toLowerCase().includes("not found")) {
      return jsonResponse(
        { error: `Perfil eliminado, pero falló la eliminación en Auth: ${authDeleteError.message}` },
        500
      );
    }

    return jsonResponse({ ok: true, deletedId: usuarioId }, 200);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Error interno inesperado.";
    return jsonResponse({ error: message }, 500);
  }
});
