import { useState } from "react"
import { supabase } from "../../../supabase/supabaseClient"

const numeroWhatsApp = (pedido) => {
  const jid = pedido.whatsapp_jid || ""
  if (jid.endsWith("@s.whatsapp.net")) return jid.split("@")[0]
  let n = String(pedido.cliente_contacto || "").replace(/\D/g, "")
  if (n.startsWith("0")) n = "593" + n.slice(1)
  else if (n.length === 9) n = "593" + n
  return n.length >= 10 ? n : null
}

const AccionesPedidoChatbot = ({ pedido }) => {
  const [abierto, setAbierto] = useState(false)
  const [cargando, setCargando] = useState(false)
  const [mensajes, setMensajes] = useState([])
  const [error, setError] = useState("")

  if (pedido.origen !== "chatbot") return null

  const numero = numeroWhatsApp(pedido)

  const verConversacion = async () => {
    setAbierto(true)
    setCargando(true)
    setError("")
    setMensajes([])
    // Hasta 5 min después de crear el pedido, para no mezclar pedidos posteriores
    const limite = new Date(new Date(pedido.created_at).getTime() + 5 * 60000).toISOString()
    const { data, error: err } = await supabase
      .from("chat_mensajes")
      .select("id, rol, contenido, created_at")
      .eq("conversacion_id", pedido.conversacion_id)
      .lte("created_at", limite)
      .order("created_at", { ascending: false })
      .limit(60)
    if (err) setError("No se pudo cargar la conversación.")
    else setMensajes((data || []).reverse())
    setCargando(false)
  }

  const hora = (iso) =>
    new Date(iso).toLocaleString("es-EC", {
      timeZone: "America/Guayaquil",
      day: "2-digit",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    })

  return (
    <>
      {pedido.conversacion_id && (
        <button className="btn-accion" onClick={verConversacion}>Conversación</button>
      )}
      {numero && (
        <a
          className="btn-accion"
          href={`https://wa.me/${numero}`}
          target="_blank"
          rel="noreferrer"
          style={{ textDecoration: "none" }}
        >
          WhatsApp
        </a>
      )}

      {abierto && (
        <div className="modal-overlay" onClick={() => setAbierto(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h3>Conversación — {pedido.cliente_nombre}</h3>

            {cargando && <p className="texto-secondary">Cargando...</p>}
            {error && <p style={{ color: "#ef4444", fontSize: "13px" }}>{error}</p>}
            {!cargando && !error && mensajes.length === 0 && (
              <p className="texto-secondary">No hay mensajes guardados para este pedido.</p>
            )}

            <div style={{ maxHeight: "60vh", overflowY: "auto", display: "flex", flexDirection: "column", gap: "8px", marginBottom: "16px" }}>
              {mensajes.map((m) => {
                const esCliente = m.rol === "user"
                return (
                  <div
                    key={m.id}
                    style={{
                      alignSelf: esCliente ? "flex-start" : "flex-end",
                      maxWidth: "80%",
                      background: esCliente ? "rgba(255,255,255,0.08)" : "rgba(79,110,247,0.25)",
                      borderRadius: "10px",
                      padding: "8px 12px",
                    }}
                  >
                    <div style={{ fontSize: "11px", color: "rgba(255,255,255,0.45)", marginBottom: "2px" }}>
                      {esCliente ? "Cliente" : "Bot"} · {hora(m.created_at)}
                    </div>
                    <div style={{ fontSize: "13px", whiteSpace: "pre-wrap" }}>{m.contenido}</div>
                  </div>
                )
              })}
            </div>

            <div className="modal-buttons">
              <button className="btn-cancelar" onClick={() => setAbierto(false)}>Cerrar</button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}

export default AccionesPedidoChatbot