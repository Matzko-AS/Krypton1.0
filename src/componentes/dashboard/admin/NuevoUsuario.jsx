import { useState, useMemo } from "react"
import { supabase } from "../../../supabase/supabaseClient"
import "./NuevoUsuario.css"

const generarUsuario = (nombre) => {
  const partes = nombre
    .trim()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z\s]/g, "")
    .split(/\s+/)
    .filter(Boolean)
  if (partes.length === 0) return ""
  return partes[0][0] + (partes[1] || "")
}

const generarPassword = () => {
  const car = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789"
  const bytes = crypto.getRandomValues(new Uint8Array(10))
  return Array.from(bytes, (b) => car[b % car.length]).join("")
}

const inicial = { nombre: "", usuario: "", correo: "", password: "", rol: "empleado" }

// usuarios: lista ya cargada en el dashboard (para avisar si el usuario está repetido)
const NuevoUsuario = ({ usuarios, onCerrar, onCreado }) => {
  const [form, setForm] = useState(inicial)
  const [usuarioEditado, setUsuarioEditado] = useState(false)
  const [verPassword, setVerPassword] = useState(false)
  const [error, setError] = useState("")
  const [guardando, setGuardando] = useState(false)

  const usuarioRepetido = useMemo(
    () => !!form.usuario && usuarios.some((u) => (u.usuario || "").toLowerCase() === form.usuario),
    [usuarios, form.usuario]
  )

  const cambiar = (e) => {
    const { name, value } = e.target
    if (name === "usuario") {
      setUsuarioEditado(true)
      setForm({ ...form, usuario: value.toLowerCase().replace(/[^a-z0-9.]/g, "") })
    } else if (name === "nombre") {
      setForm({ ...form, nombre: value, usuario: usuarioEditado ? form.usuario : generarUsuario(value) })
    } else {
      setForm({ ...form, [name]: value })
    }
  }

  const guardar = async (e) => {
    e.preventDefault()
    setError("")
    if (usuarioRepetido) return setError("Ese nombre de usuario ya está en uso.")
    if (form.password.length < 6) return setError("La contraseña debe tener al menos 6 caracteres.")

    setGuardando(true)
    const { error: fnError } = await supabase.functions.invoke("crear-usuario", { body: form })
    if (fnError) {
      let msg = fnError.message
      try {
        const cuerpo = await fnError.context.json()
        if (cuerpo?.error) msg = cuerpo.error
      } catch { /* deja el mensaje genérico */ }
      setError(msg)
      setGuardando(false)
      return
    }
    setGuardando(false)
    onCreado()
    onCerrar()
  }

  return (
    <div className="nu-overlay" onClick={onCerrar}>
      <form className="nu-modal" onClick={(e) => e.stopPropagation()} onSubmit={guardar}>
        <h3>Nuevo usuario</h3>

        <label className="nu-campo">
          <span>Nombre y apellido</span>
          <input name="nombre" value={form.nombre} onChange={cambiar} placeholder="Ej: Juan Pérez" required autoFocus />
        </label>

        <label className="nu-campo">
          <span>Usuario</span>
          <input name="usuario" value={form.usuario} onChange={cambiar} placeholder="jperez" required />
          {usuarioRepetido && <small className="nu-error-campo">Ya está en uso. Prueba con {form.usuario}2</small>}
        </label>

        <label className="nu-campo">
          <span>Correo</span>
          <input name="correo" type="email" value={form.correo} onChange={cambiar} placeholder="correo@ejemplo.com" required />
        </label>

        <label className="nu-campo">
          <span>Contraseña</span>
          <div className="nu-fila">
            <input
              name="password"
              type={verPassword ? "text" : "password"}
              value={form.password}
              onChange={cambiar}
              minLength={6}
              required
            />
            <button type="button" className="nu-sec" onClick={() => setVerPassword((v) => !v)}>
              {verPassword ? "Ocultar" : "Ver"}
            </button>
            <button
              type="button"
              className="nu-sec"
              onClick={() => { setForm({ ...form, password: generarPassword() }); setVerPassword(true) }}
            >
              Generar
            </button>
          </div>
        </label>

        <label className="nu-campo">
          <span>Rol</span>
          <select name="rol" value={form.rol} onChange={cambiar}>
            <option value="empleado">Empleado</option>
            <option value="diseñador">Diseñador</option>
          </select>
        </label>

        {error && <p className="nu-error">{error}</p>}

        <div className="nu-botones">
          <button type="button" className="nu-cancelar" onClick={onCerrar}>Cancelar</button>
          <button type="submit" className="nu-guardar" disabled={guardando || usuarioRepetido}>
            {guardando ? "Creando…" : "Crear usuario"}
          </button>
        </div>
      </form>
    </div>
  )
}

export default NuevoUsuario
