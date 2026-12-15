// supabase/functions/crear-usuario/index.ts
// Crea un usuario (Auth + fila en "usuarios"). Solo puede llamarla un admin.
// Despliegue: npx supabase functions deploy crear-usuario --no-verify-jwt
// (la verificación del admin se hace aquí abajo, no en el gateway)
import { createClient } from "npm:@supabase/supabase-js@2"

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  })

// Clave secreta nueva (sb_secret_...) con respaldo a la legacy service_role
const secretKey = (() => {
  try {
    const keys = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}")
    if (keys.default) return keys.default as string
  } catch { /* usa la legacy */ }
  return Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
})()

const admin = createClient(Deno.env.get("SUPABASE_URL")!, secretKey, {
  auth: { persistSession: false, autoRefreshToken: false },
})

const ROLES_PERMITIDOS = ["empleado", "diseñador"]

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors })
  if (req.method !== "POST") return json({ error: "Método no permitido" }, 405)

  // 1. ¿Quién llama?
  const token = (req.headers.get("Authorization") ?? "").replace("Bearer ", "")
  if (!token) return json({ error: "No autenticado" }, 401)

  const { data: auth, error: authErr } = await admin.auth.getUser(token)
  if (authErr || !auth.user) return json({ error: "Sesión inválida" }, 401)

  const { data: perfil } = await admin
    .from("usuarios")
    .select("rol")
    .eq("id", auth.user.id)
    .single()
  if (perfil?.rol !== "admin") return json({ error: "Solo el administrador puede crear usuarios" }, 403)

  // 2. Validar datos
  let body: Record<string, string>
  try { body = await req.json() } catch { return json({ error: "Datos inválidos" }, 400) }

  const nombre = (body.nombre ?? "").trim()
  const usuario = (body.usuario ?? "").trim().toLowerCase()
  const correo = (body.correo ?? "").trim().toLowerCase()
  const password = body.password ?? ""
  const rol = body.rol ?? ""

  if (!nombre) return json({ error: "El nombre es obligatorio" }, 400)
  if (!/^[a-z0-9.]{2,30}$/.test(usuario)) return json({ error: "Usuario: 2–30 caracteres, solo letras minúsculas, números y punto" }, 400)
  if (!/^\S+@\S+\.\S+$/.test(correo)) return json({ error: "Correo inválido" }, 400)
  if (password.length < 6) return json({ error: "La contraseña debe tener al menos 6 caracteres" }, 400)
  if (!ROLES_PERMITIDOS.includes(rol)) return json({ error: "Rol no permitido" }, 400)

  const { data: existe } = await admin.from("usuarios").select("id").eq("usuario", usuario).maybeSingle()
  if (existe) return json({ error: "Ese nombre de usuario ya está en uso" }, 409)

  // 3. Crear en Auth (sin tocar la sesión del admin) y en la tabla usuarios
  const { data: creado, error: createErr } = await admin.auth.admin.createUser({
    email: correo,
    password,
    email_confirm: true,
  })
  if (createErr || !creado.user) {
    const yaExiste = /already|registered|exists/i.test(createErr?.message ?? "")
    return json({ error: yaExiste ? "Ese correo ya está registrado" : (createErr?.message ?? "No se pudo crear el usuario") }, yaExiste ? 409 : 400)
  }

  const { error: dbErr } = await admin.from("usuarios").insert({
    id: creado.user.id,
    nombre,
    usuario,
    correo,
    rol,
  })
  if (dbErr) {
    await admin.auth.admin.deleteUser(creado.user.id) // no dejar un usuario a medias
    return json({ error: "No se pudo guardar el perfil: " + dbErr.message }, 500)
  }

  return json({ ok: true, id: creado.user.id })
})
