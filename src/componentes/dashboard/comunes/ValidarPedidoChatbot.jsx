import { useState } from "react"
import { supabase } from "../../../supabase/supabaseClient"
import {
  tipoMat,
  formatoDisponible,
  consumoMaterial,
} from "../../../utils/materiales.js"

const nombreMat = (m) =>
  m ? `${m.nombre}${m.subtipo ? ` (${m.subtipo})` : ""}` : "—"

const ValidarPedidoChatbot = ({ pedido, materiales, onCerrar, onValidado }) => {
  // Material que sugirió el chatbot (se ve solo mientras se valida)
  const materialOriginal = materiales.find((m) => m.id === pedido.material_id) || null

  const [materialId, setMaterialId] = useState(pedido.material_id || "")
  const [ancho, setAncho] = useState(pedido.ancho != null ? String(pedido.ancho) : "")
  const [largo, setLargo] = useState(pedido.largo != null ? String(pedido.largo) : "")
  const [vinilId, setVinilId] = useState("")
  const [conLaminado, setConLaminado] = useState(false)
  const [laminadoId, setLaminadoId] = useState("")
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState("")

  const cantidad = parseInt(pedido.cantidad) || 0
  const a = parseFloat(ancho)
  const l = parseFloat(largo)

  const matPrincipal = materiales.find((m) => m.id === materialId) || null
  const esPVC = tipoMat(matPrincipal) === "pvc"
  const permiteLaminado = ["vinil", "pvc"].includes(tipoMat(matPrincipal))
  const matVinil = esPVC ? materiales.find((m) => m.id === vinilId) || null : null
  const usaLaminado = permiteLaminado && conLaminado
  const matLaminado = usaLaminado
    ? materiales.find((m) => m.id === laminadoId) || null
    : null

  const medidasOk = a > 0 && l > 0

  const lineas = [
    { rol: "Material", mat: matPrincipal },
    { rol: "Vinil", mat: matVinil },
    { rol: "Laminado", mat: matLaminado },
  ]
    .filter((x) => x.mat)
    .map((x) => {
      const c = consumoMaterial(x.mat, a, l, cantidad)
      return { ...x, c, alcanza: Number(x.mat.area_disponible_cm2) >= c.area }
    })

  const faltaSeleccion =
    !matPrincipal || (esPVC && !matVinil) || (usaLaminado && !matLaminado)

  const puedeValidar =
    !guardando &&
    cantidad >= 1 &&
    medidasOk &&
    !faltaSeleccion &&
    lineas.every((x) => x.c.cabe && x.alcanza)

  const cambiarMaterial = (e) => {
    setMaterialId(e.target.value)
    setVinilId("")
    setConLaminado(false)
    setLaminadoId("")
  }

  const confirmar = async () => {
    setGuardando(true)
    setError("")
    const { error: err } = await supabase.rpc("validar_pedido_chatbot", {
      p_pedido_id: pedido.id,
      p_ancho: a,
      p_largo: l,
      p_material_id: materialId,
      p_vinil_id: esPVC ? vinilId : null,
      p_laminado_id: usaLaminado ? laminadoId : null,
    })
    setGuardando(false)
    if (err) {
      setError(err.message)
      return
    }
    onValidado()
  }

  return (
    <div className="modal-overlay">
      <div className="modal">
        <h3>Validar pedido — {pedido.cliente_nombre}</h3>

        <div className="modal-grid">
          {/* DATOS DEL CLIENTE */}
          <div className="modal-field">
            <label>Cliente</label>
            <p>{pedido.cliente_nombre || "—"}</p>
          </div>
          <div className="modal-field">
            <label>Contacto</label>
            <p>{pedido.cliente_contacto || "—"}</p>
          </div>
          <div className="modal-field">
            <label>Cantidad</label>
            <p>{pedido.cantidad ?? "—"}</p>
          </div>
          <div className="modal-field">
            <label>Entrega</label>
            <p>{pedido.fecha_entrega || "—"}</p>
          </div>
          <div className="modal-field modal-field-full">
            <label>Lo que pidió el cliente</label>
            <p style={{ whiteSpace: "pre-wrap" }}>
              {pedido.especificaciones || "Sin especificaciones"}
            </p>
          </div>

          {cantidad < 1 && (
            <p className="descuento-aviso" style={{ gridColumn: "1 / -1", color: "#ef4444" }}>
              ⚠️ El pedido no tiene cantidad. Ciérralo, edítalo y ponla antes de validar.
            </p>
          )}

          {/* MATERIAL */}
          <div className="modal-field modal-field-full">
            <label>Material que sugirió el chatbot</label>
            <p>
              {materialOriginal
                ? nombreMat(materialOriginal)
                : "El chatbot no sugirió ningún material"}
            </p>
          </div>

          <div className="modal-field modal-field-full">
            <label>Material definitivo</label>
            <select value={materialId} onChange={cambiarMaterial}>
              <option value="">Seleccionar material...</option>
              {materiales
                .filter((m) => tipoMat(m) !== "laminacion")
                .map((m) => (
                  <option key={m.id} value={m.id}>
                    {nombreMat(m)} — Disp: {formatoDisponible(m)}
                  </option>
                ))}
            </select>
            {materialOriginal && matPrincipal && matPrincipal.id !== materialOriginal.id && (
              <span style={{ fontSize: "12px", color: "#f59e0b", marginTop: "4px" }}>
                Cambiaste el material que sugirió el chatbot.
              </span>
            )}
          </div>

          {/* VINIL (obligatorio con PVC) */}
          {esPVC && (
            <div className="modal-field modal-field-full">
              <label>Vinil (se descuenta junto al PVC)</label>
              <select value={vinilId} onChange={(e) => setVinilId(e.target.value)}>
                <option value="">Seleccionar vinil...</option>
                {materiales
                  .filter((m) => tipoMat(m) === "vinil")
                  .map((m) => (
                    <option key={m.id} value={m.id}>
                      {nombreMat(m)} — Disp: {formatoDisponible(m)}
                    </option>
                  ))}
              </select>
            </div>
          )}

          {/* MEDIDAS */}
          {matPrincipal && (
            <>
              <div className="modal-field">
                <label>Ancho (cm)</label>
                <input
                  type="number"
                  min="1"
                  placeholder="ej: 120"
                  value={ancho}
                  onChange={(e) => setAncho(e.target.value)}
                />
              </div>
              <div className="modal-field">
                <label>Largo (cm)</label>
                <input
                  type="number"
                  min="1"
                  placeholder="ej: 60"
                  value={largo}
                  onChange={(e) => setLargo(e.target.value)}
                />
              </div>
            </>
          )}

          {/* LAMINADO */}
          {permiteLaminado && (
            <div className="modal-field modal-field-full">
              <label style={{ display: "flex", alignItems: "center", gap: "8px", cursor: "pointer" }}>
                <input
                  type="checkbox"
                  checked={conLaminado}
                  onChange={(e) => {
                    setConLaminado(e.target.checked)
                    if (!e.target.checked) setLaminadoId("")
                  }}
                />
                ¿Lleva laminado?
              </label>
              {conLaminado && (
                <select
                  value={laminadoId}
                  onChange={(e) => setLaminadoId(e.target.value)}
                  style={{ marginTop: "8px" }}
                >
                  <option value="">Seleccionar laminación...</option>
                  {materiales
                    .filter((m) => tipoMat(m) === "laminacion")
                    .map((m) => (
                      <option key={m.id} value={m.id}>
                        {nombreMat(m)} — Disp: {formatoDisponible(m)}
                      </option>
                    ))}
                </select>
              )}
            </div>
          )}

          {/* CONSUMO E INVENTARIO */}
          {medidasOk && cantidad >= 1 && lineas.length > 0 && (
            <div className="modal-field modal-field-full">
              <label>Consumo de inventario</label>
              {lineas.map((x) => (
                <div
                  key={x.rol}
                  style={{
                    fontSize: "13px",
                    marginTop: "6px",
                    color: !x.c.cabe || !x.alcanza ? "#ef4444" : "#94a3b8",
                  }}
                >
                  <strong>{x.rol}:</strong> {nombreMat(x.mat)} — se usarán {x.c.texto}
                  <br />
                  Disponible: {formatoDisponible(x.mat)}
                  {!x.c.cabe && " ⚠️ La pieza no cabe en el ancho del rollo"}
                  {x.c.cabe && !x.alcanza && " ⚠️ No alcanza el material"}
                </div>
              ))}
            </div>
          )}
        </div>

        {error && (
          <p style={{ fontSize: "12px", color: "#ef4444", marginBottom: "12px" }}>
            ⚠️ {error}
          </p>
        )}

        <div className="modal-buttons">
          <button className="btn-guardar" onClick={confirmar} disabled={!puedeValidar}>
            {guardando ? "Validando..." : "Confirmar validación"}
          </button>
          <button className="btn-cancelar" onClick={onCerrar} disabled={guardando}>
            Cancelar
          </button>
        </div>
      </div>
    </div>
  )
}

export default ValidarPedidoChatbot