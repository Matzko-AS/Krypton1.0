
import { useState } from "react";
import { supabase } from "../../../supabase/supabaseClient";

const BotonReactivarBot = ({ jid }) => {
  const [cargando, setCargando] = useState(false);

  const reactivar = async () => {
    const confirmar = window.confirm(
      "¿Quieres reactivar el chatbot para este cliente?"
    );

    if (!confirmar) return;

    setCargando(true);

    try {
      const { data, error } = await supabase.functions.invoke(
        "reanudar-bot",
        {
          body: { jid },
        }
      );

      if (error) throw error;
      if (!data?.success) {
        throw new Error(data?.error || "No se pudo reactivar el bot.");
      }

      alert("Chatbot reactivado correctamente.");
    } catch (error) {
      console.error("Error al reactivar el bot:", error);
      alert("No se pudo reactivar el chatbot: " + error.message);
    } finally {
      setCargando(false);
    }
  };

  return (
    <button
      className="btn-accion"
      onClick={reactivar}
      disabled={cargando}
      title="Reactivar el chatbot para este cliente"
    >
      {cargando ? "Reactivando..." : "🤖 Reactivar bot"}
    </button>
  );
};

export default BotonReactivarBot;
