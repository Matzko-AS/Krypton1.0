
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.104.1"

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: cors })
  }

  const responder = (body: object, status = 200) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { ...cors, "Content-Type": "application/json" },
    })

  if (req.method !== "POST") {
    return responder({ error: "Método no permitido" }, 405)
  }

  try {
    const authorization = req.headers.get("Authorization")
    if (!authorization?.startsWith("Bearer ")) {
      return responder({ error: "Sesión no válida" }, 401)
    }

    const token = authorization.replace("Bearer ", "")
    const url = Deno.env.get("SUPABASE_URL")!
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!

    // Verificar sesión del usuario
    const authClient = createClient(url, anonKey)
    const { data: authData, error: authError } =
      await authClient.auth.getUser(token)

    if (authError || !authData.user) {
      return responder({ error: "Usuario no autenticado" }, 401)
    }

    // Verificar que pertenezca al personal autorizado
    const admin = createClient(url, serviceKey)

    const { data: usuario, error: userError } = await admin
      .from("usuarios")
      .select("rol")
      .eq("id", authData.user.id)
      .single()

    if (
      userError ||
      !usuario ||
      !["admin", "empleado", "diseñador"].includes(usuario.rol)
    ) {
      return responder({ error: "No tienes permiso para realizar esta acción" }, 403)
    }

    const { jid } = await req.json()

    if (
      typeof jid !== "string" ||
      !jid.trim() ||
      jid.length > 255 ||
      (!jid.endsWith("@lid") && !jid.endsWith("@s.whatsapp.net"))
    ) {
      return responder({ error: "Identificador de WhatsApp no válido" }, 400)
    }

    const { error } = await admin
      .from("chat_pausas")
      .delete()
      .eq("jid", jid)

    if (error) throw error

    return responder({
      success: true,
      message: "Bot reactivado para este cliente",
    })
  } catch (error) {
    console.error("Error al reactivar bot:", error)
    return responder({ error: "No se pudo reactivar el bot" }, 500)
  }
})
