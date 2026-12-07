import { useState, useEffect, useMemo } from "react"
import { tipoMat, formatoDisponible } from "../../../utils/materiales"
import { precioM2, DESCUENTOS } from "../../../config/precios"
import "./AgregarPedido.css"

// Categorías visuales. Los materiales concretos salen de Supabase,
// filtrados por materiales.tipo_material.
const CATEGORIAS = [
  { id: "lona",     label: "Lonas",    icono: "🖼️", tipos: ["lona", "lona_translucida"] },
  { id: "vinil",    label: "Vinil",    icono: "🏷️", tipos: ["vinil"], laminable: true },
  { id: "pvc",      label: "PVC",      icono: "🧱", tipos: ["pvc"], laminable: true, pideVinil: true },
  { id: "acrilico", label: "Acrílico", icono: "💎", tipos: ["acrilico"] },
  { id: "letrero",  label: "Letrero",  icono: "💡", sinMaterial: true },
]

const PASOS = ["Cliente", "Material", "Medidas", "Precio"]
const TEL_REGEX = /^[0-9+\-\s]{7,15}$/
const fmt = (n) =>
  Number(n || 0).toLocaleString("es-EC", { style: "currency", currency: "USD" })

/**
 * Asistente de "Nuevo pedido" por pasos.
 * No guarda nada por sí mismo: llena `nuevoPedido` (mismos campos que ya usa
 * agregarPedido) y al final llama a `onGuardar`.
 *
 * Props:
 *  nuevoPedido, setNuevoPedido  estado del pedido en el dashboard
 *  materiales                   lista de la tabla materiales
 *  onGuardar                    tu agregarPedido existente
 *  onCancelar                   cierra el modal y reinicia el pedido
 *  puedeDescontar               true solo en el dashboard del diseñador
 */
const AgregarPedido = ({
  nuevoPedido,
  setNuevoPedido,
  materiales,
  onGuardar,
  onCancelar,
  puedeDescontar = false,
}) => {
  const [paso, setPaso] = useState(0)
  const [catId, setCatId] = useState("")
  const [acabado, setAcabado] = useState("")        // "mate" | "brillo"
  const [precioManual, setPrecioManual] = useState("")
  const [pct, setPct] = useState(0)
  const [motivo, setMotivo] = useState("")
  const [error, setError] = useState("")
  const [guardando, setGuardando] = useState(false)

  const cat = CATEGORIAS.find((c) => c.id === catId)
  const set = (campos) => setNuevoPedido((p) => ({ ...p, ...campos }))
  const onInput = (e) => set({ [e.target.name]: e.target.value })

  const matPrincipal = materiales.find((m) => m.id === nuevoPedido.material_id)
  const opcionesMaterial = cat?.tipos
    ? materiales.filter((m) => cat.tipos.includes(tipoMat(m)))
    : []
  const opcionesVinil = materiales.filter((m) => tipoMat(m) === "vinil")
  const opcionesLaminado = materiales.filter(
    (m) =>
      tipoMat(m) === "laminacion" &&
      (m.subtipo || "").toLowerCase() === acabado,
  )

  // ── Precio ────────────────────────────────────────────────
  const calculo = useMemo(() => {
    const ancho = parseFloat(nuevoPedido.ancho) || 0
    const largo = parseFloat(nuevoPedido.largo) || 0
    const cant = parseInt(nuevoPedido.cantidad) || 1
    const area = (ancho / 100) * (largo / 100)
    const p = matPrincipal
      ? precioM2(tipoMat(matPrincipal), nuevoPedido.conLaminado)
      : 0
    const auto = area * p * cant
    const subtotal = precioManual !== "" ? parseFloat(precioManual) || 0 : auto
    const descuento = subtotal * (pct / 100)
    return { area, p, auto, subtotal, descuento, total: subtotal - descuento }
  }, [
    nuevoPedido.ancho, nuevoPedido.largo, nuevoPedido.cantidad,
    nuevoPedido.conLaminado, matPrincipal, precioManual, pct,
  ])

  // Deja el total en los mismos campos que ya guarda agregarPedido.
  // descuento_* son extras de estado: agregarPedido NO los inserta en pedidos.
  useEffect(() => {
    set({
      precio_total: calculo.total > 0 ? calculo.total.toFixed(2) : "",
      descuento: pct > 0,
      descuento_pct: pct,
      descuento_motivo: motivo.trim(),
      descuento_subtotal: calculo.subtotal,
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [calculo.total, calculo.subtotal, pct, motivo])

  // ── Handlers de material ──────────────────────────────────
  const elegirCategoria = (c) => {
    setCatId(c.id)
    setAcabado("")
    set({
      esLetrero: !!c.sinMaterial,
      material_id: "", vinil_id: "", conLaminado: false, laminado_id: "",
      letrero_tipo: "", letrero_alto: "", letrero_largo: "",
    })
  }

  const elegirLaminado = (con) => {
    setAcabado("")
    set({ conLaminado: con, laminado_id: "" })
  }

  const elegirAcabado = (a) => {
    setAcabado(a)
    const lista = materiales.filter(
      (m) => tipoMat(m) === "laminacion" && (m.subtipo || "").toLowerCase() === a,
    )
    set({ laminado_id: lista.length === 1 ? lista[0].id : "" })
  }

  // ── Validación por paso ───────────────────────────────────
  const validar = () => {
    if (paso === 0) {
      if (!nuevoPedido.cliente_nombre?.trim()) return "Escribe el nombre del cliente."
      if (!TEL_REGEX.test((nuevoPedido.cliente_contacto || "").trim()))
        return "El teléfono es obligatorio (7 a 15 dígitos)."
    }
    if (paso === 1) {
      if (!cat) return "Elige un tipo de trabajo."
      if (cat.sinMaterial) {
        if (!nuevoPedido.letrero_tipo) return "Elige el tipo de letrero."
      } else {
        if (!nuevoPedido.material_id) return "Elige el material."
        if (cat.pideVinil && !nuevoPedido.vinil_id) return "Elige el vinil que se usará con el PVC."
        if (nuevoPedido.conLaminado && !acabado) return "Elige el acabado: mate o brillo."
        if (nuevoPedido.conLaminado && !nuevoPedido.laminado_id)
          return "Elige el material de laminación."
      }
    }
    if (paso === 2) {
      if (cat?.sinMaterial) {
        if (!(parseFloat(nuevoPedido.letrero_alto) > 0) || !(parseFloat(nuevoPedido.letrero_largo) > 0))
          return "Ingresa alto y largo del letrero (cm)."
      } else if (!(parseFloat(nuevoPedido.ancho) > 0) || !(parseFloat(nuevoPedido.largo) > 0)) {
        return "Ingresa ancho y largo (cm)."
      }
      if (!(parseInt(nuevoPedido.cantidad) >= 1)) return "La cantidad debe ser al menos 1."
    }
    if (paso === 3 && pct > 0 && !motivo.trim())
      return "Escribe el motivo del descuento."
    return ""
  }

  const siguiente = () => {
    const e = validar()
    setError(e)
    if (!e) setPaso((p) => p + 1)
  }

  const guardar = async () => {
    const e = validar()
    setError(e)
    if (e) return
    setGuardando(true)
    await onGuardar()
    setGuardando(false)
  }

  const saldo = Math.max(0, calculo.total - (parseFloat(nuevoPedido.abono) || 0))

  return (
    <div className="ap-overlay">
      <div className="ap-modal" role="dialog" aria-label="Nuevo pedido">
        <header className="ap-head">
          <h3>Nuevo pedido</h3>
          <ol className="ap-steps">
            {PASOS.map((n, i) => (
              <li key={n} className={i === paso ? "on" : i < paso ? "done" : ""}>
                <span>{i < paso ? "✓" : i + 1}</span>{n}
              </li>
            ))}
          </ol>
        </header>

        <div className="ap-body">
          {/* ── PASO 1: CLIENTE ── */}
          {paso === 0 && (
            <div className="ap-grid">
              <div className="ap-field ap-full">
                <label>Nombre del cliente</label>
                <input name="cliente_nombre" placeholder="Ej: Juan Pérez"
                  value={nuevoPedido.cliente_nombre} onChange={onInput} autoFocus />
              </div>
              <div className="ap-field">
                <label>Teléfono</label>
                <input name="cliente_contacto" placeholder="0999999999" inputMode="tel"
                  value={nuevoPedido.cliente_contacto} onChange={onInput} />
              </div>
              <div className="ap-field">
                <label>Fecha de entrega</label>
                <input type="date" name="fecha_entrega"
                  value={nuevoPedido.fecha_entrega} onChange={onInput} />
              </div>
              <div className="ap-field ap-full">
                <label>Prioridad</label>
                <div className="ap-seg">
                  {[["baja", "Baja"], ["media", "Media"], ["alta", "Alta"]].map(([v, t]) => (
                    <button key={v} type="button"
                      className={nuevoPedido.prioridad === v ? "on" : ""}
                      onClick={() => set({ prioridad: v })}>{t}</button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* ── PASO 2: MATERIAL ── */}
          {paso === 1 && (
            <div className="ap-stack">
              <div className="ap-cats">
                {CATEGORIAS.map((c) => (
                  <button key={c.id} type="button"
                    className={`ap-cat ${catId === c.id ? "on" : ""}`}
                    onClick={() => elegirCategoria(c)}>
                    <span className="ap-cat-ico">{c.icono}</span>{c.label}
                  </button>
                ))}
              </div>

              {cat && !cat.sinMaterial && (
                <div className="ap-field">
                  <label>Material</label>
                  <select name="material_id" value={nuevoPedido.material_id} onChange={onInput}>
                    <option value="">Seleccionar…</option>
                    {opcionesMaterial.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.nombre} — {formatoDisponible(m)}
                      </option>
                    ))}
                  </select>
                  {opcionesMaterial.length === 0 && (
                    <span className="ap-warn">No hay materiales de este tipo en inventario.</span>
                  )}
                </div>
              )}

              {cat?.pideVinil && (
                <div className="ap-field">
                  <label>Vinil que se usará con el PVC</label>
                  <select name="vinil_id" value={nuevoPedido.vinil_id} onChange={onInput}>
                    <option value="">Seleccionar…</option>
                    {opcionesVinil.map((m) => (
                      <option key={m.id} value={m.id}>{m.nombre} — {formatoDisponible(m)}</option>
                    ))}
                  </select>
                </div>
              )}

              {cat?.laminable && nuevoPedido.material_id && (
                <>
                  <div className="ap-field">
                    <label>Laminado</label>
                    <div className="ap-seg">
                      <button type="button" className={!nuevoPedido.conLaminado ? "on" : ""}
                        onClick={() => elegirLaminado(false)}>Sin laminar</button>
                      <button type="button" className={nuevoPedido.conLaminado ? "on" : ""}
                        onClick={() => elegirLaminado(true)}>Con laminado</button>
                    </div>
                  </div>
                  {nuevoPedido.conLaminado && (
                    <div className="ap-field">
                      <label>Acabado</label>
                      <div className="ap-seg">
                        <button type="button" className={acabado === "mate" ? "on" : ""}
                          onClick={() => elegirAcabado("mate")}>Mate</button>
                        <button type="button" className={acabado === "brillo" ? "on" : ""}
                          onClick={() => elegirAcabado("brillo")}>Brillo</button>
                      </div>
                      {acabado && opcionesLaminado.length === 0 && (
                        <span className="ap-warn">No hay laminación {acabado} en inventario.</span>
                      )}
                      {acabado && opcionesLaminado.length > 1 && (
                        <select name="laminado_id" value={nuevoPedido.laminado_id} onChange={onInput}>
                          <option value="">Seleccionar rollo…</option>
                          {opcionesLaminado.map((m) => (
                            <option key={m.id} value={m.id}>{m.nombre} — {formatoDisponible(m)}</option>
                          ))}
                        </select>
                      )}
                    </div>
                  )}
                </>
              )}

              {cat?.sinMaterial && (
                <div className="ap-field">
                  <label>Tipo de letrero</label>
                  <select name="letrero_tipo" value={nuevoPedido.letrero_tipo} onChange={onInput}>
                    <option value="">Seleccionar…</option>
                    <option value="luminoso">Luminoso</option>
                    <option value="no_luminoso">No luminoso</option>
                    <option value="Madera">Madera</option>
                    <option value="Metal">Metal</option>
                    <option value="otro">Otro</option>
                  </select>
                </div>
              )}
            </div>
          )}

          {/* ── PASO 3: MEDIDAS ── */}
          {paso === 2 && (
            <div className="ap-grid">
              {cat?.sinMaterial ? (
                <>
                  <div className="ap-field">
                    <label>Alto (cm)</label>
                    <input type="number" min="0" name="letrero_alto" placeholder="60"
                      value={nuevoPedido.letrero_alto} onChange={onInput} />
                  </div>
                  <div className="ap-field">
                    <label>Largo (cm)</label>
                    <input type="number" min="0" name="letrero_largo" placeholder="120"
                      value={nuevoPedido.letrero_largo} onChange={onInput} />
                  </div>
                </>
              ) : (
                <>
                  <div className="ap-field">
                    <label>Ancho (cm)</label>
                    <input type="number" min="0" name="ancho" placeholder="120"
                      value={nuevoPedido.ancho} onChange={onInput} />
                  </div>
                  <div className="ap-field">
                    <label>Largo (cm)</label>
                    <input type="number" min="0" name="largo" placeholder="80"
                      value={nuevoPedido.largo} onChange={onInput} />
                  </div>
                </>
              )}
              <div className="ap-field">
                <label>Cantidad</label>
                <input type="number" min="1" name="cantidad"
                  value={nuevoPedido.cantidad} onChange={onInput} />
              </div>
              <div className="ap-field">
                <label>Configuración</label>
                <select name="configuracion" value={nuevoPedido.configuracion} onChange={onInput}>
                  <option value="">Seleccionar…</option>
                  <option value="BIDI">BIDI</option>
                  <option value="ONE WAY">ONE WAY</option>
                  <option value="otra">Otra</option>
                </select>
              </div>
              <div className="ap-field ap-full">
                <label>Descripción del trabajo</label>
                <textarea name="especificaciones" rows={4}
                  placeholder="Qué quiere el cliente: textos, colores, acabados…"
                  value={nuevoPedido.especificaciones} onChange={onInput} />
              </div>
            </div>
          )}

          {/* ── PASO 4: PRECIO ── */}
          {paso === 3 && (
            <div className={`ap-precio ${puedeDescontar ? "con-desc" : ""}`}>
              <div className="ap-resumen">
                <h4>Resumen</h4>
                <dl>
                  <dt>Cliente</dt><dd>{nuevoPedido.cliente_nombre}</dd>
                  <dt>Trabajo</dt>
                  <dd>
                    {matPrincipal ? matPrincipal.nombre : "Letrero"}
                    {nuevoPedido.conLaminado ? ` · laminado ${acabado}` : ""}
                  </dd>
                  {!cat?.sinMaterial && (
                    <>
                      <dt>Área × cantidad</dt>
                      <dd>{calculo.area.toFixed(2)} m² × {nuevoPedido.cantidad || 1}</dd>
                      <dt>Precio por m²</dt><dd>{fmt(calculo.p)}</dd>
                    </>
                  )}
                </dl>

                <div className="ap-field">
                  <label>
                    {cat?.sinMaterial ? "Precio del letrero" : "Subtotal"}
                    {!cat?.sinMaterial && <small> — se calcula solo, puedes cambiarlo</small>}
                  </label>
                  <div className="ap-money">
                    <span>$</span>
                    <input type="number" min="0" step="0.01"
                      value={precioManual !== "" ? precioManual : calculo.auto ? calculo.auto.toFixed(2) : ""}
                      onChange={(e) => setPrecioManual(e.target.value)} />
                    {precioManual !== "" && !cat?.sinMaterial && (
                      <button type="button" className="ap-reset" title="Volver al precio calculado"
                        onClick={() => setPrecioManual("")}>↺</button>
                    )}
                  </div>
                </div>

                {pct > 0 && (
                  <div className="ap-line ap-line-desc">
                    <span>Descuento {pct}%</span><span>− {fmt(calculo.descuento)}</span>
                  </div>
                )}
                <div className="ap-line ap-total">
                  <span>Total</span><span>{fmt(calculo.total)}</span>
                </div>

                <div className="ap-grid">
                  <div className="ap-field">
                    <label>Abono</label>
                    <div className="ap-money">
                      <span>$</span>
                      <input type="number" min="0" step="0.01" name="abono"
                        value={nuevoPedido.abono ?? ""} onChange={onInput} />
                    </div>
                  </div>
                  <div className="ap-field">
                    <label>Saldo pendiente</label>
                    <div className="ap-saldo">{fmt(saldo)}</div>
                  </div>
                </div>
              </div>

              {puedeDescontar && (
                <aside className="ap-desc">
                  <h4>Descuento</h4>
                  <p>Solo con autorización del diseñador. Se aplica sobre el total.</p>
                  <div className="ap-pcts">
                    <button type="button" className={pct === 0 ? "on" : ""}
                      onClick={() => { setPct(0); setMotivo("") }}>Sin descuento</button>
                    {DESCUENTOS.map((d) => (
                      <button key={d} type="button" className={pct === d ? "on" : ""}
                        onClick={() => setPct(d)}>
                        {d}%<small>− {fmt(calculo.subtotal * d / 100)}</small>
                      </button>
                    ))}
                  </div>
                  {pct > 0 && (
                    <div className="ap-field">
                      <label>Motivo del descuento (obligatorio)</label>
                      <textarea rows={3} value={motivo}
                        placeholder="Ej: cliente frecuente, pedido corporativo…"
                        onChange={(e) => setMotivo(e.target.value)} />
                    </div>
                  )}
                </aside>
              )}
            </div>
          )}
        </div>

        {error && <p className="ap-error" role="alert">{error}</p>}

        <footer className="ap-foot">
          <button type="button" className="ap-btn ghost" onClick={onCancelar}>Cancelar</button>
          <span className="ap-spacer" />
          {paso > 0 && (
            <button type="button" className="ap-btn ghost" onClick={() => { setError(""); setPaso(paso - 1) }}>
              Atrás
            </button>
          )}
          {paso < PASOS.length - 1 ? (
            <button type="button" className="ap-btn" onClick={siguiente}>Siguiente</button>
          ) : (
            <button type="button" className="ap-btn" onClick={guardar} disabled={guardando}>
              {guardando ? "Guardando…" : "Guardar pedido"}
            </button>
          )}
        </footer>
      </div>
    </div>
  )
}

export default AgregarPedido
