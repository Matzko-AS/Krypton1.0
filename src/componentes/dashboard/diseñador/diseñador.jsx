import { useState, useEffect } from "react";
import AccionesPedidoChatbot from "../comunes/AccionesPedidoChatbot";
import ValidarPedidoChatbot from "../comunes/ValidarPedidoChatbot";
import { supabase } from "../../../supabase/supabaseClient";
import { useNavigate } from "react-router-dom";
import Calculadora from "./calculadora/calculadora";
import Contabilidad from "../contabilidad/contabilidad";
import "./diseñador.css";
import "react-toastify/dist/ReactToastify.css";
import { ToastContainer, toast, Zoom } from "react-toastify";
import HomeDashboard from "../inicio/HomeDashboard";
import PerfilModal from "../perfil/PerfilModal";
import "../perfil/PerfilModal.css";
import ChatbotWidget from "../../chatbot/ChatbotWidget";
import BuscarOrdenar from "../comunes/BuscarOrdenar";
import { useFiltroLista, filtrarYOrdenar } from "../comunes/listaUtils";
import {
  tipoMat,
  formatoDisponible,
  consumoMaterial,
} from "../../../utils/materiales.js";

const validarTelefono = (valor) =>
  /^[0-9+\-\s]{7,15}$/.test((valor || "").trim());

const DashboardDisenador = () => {
  const [seccion, setSeccion] = useState("inicio");
  const filtro = useFiltroLista(seccion);
  const [pedidos, setPedidos] = useState([]);
  const [disenos, setDisenos] = useState([]);
  const [materiales, setMateriales] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [usuario, setUsuario] = useState(null);

  // Modales pedidos
  const [mostrarModal, setMostrarModal] = useState(false);
  const [modalEditar, setModalEditar] = useState(false);
  const [pedidoEditar, setPedidoEditar] = useState(null);
  const [esLetreroEditar, setEsLetreroEditar] = useState(false);
  const [stockDisponible, setStockDisponible] = useState(null);

  // Modales diseños
  const [mostrarModalDiseno, setMostrarModalDiseno] = useState(false);
  const [archivoDis, setArchivoDis] = useState(null);
  const [pedidoIdDiseno, setPedidoIdDiseno] = useState("");
  const [subiendoArchivo, setSubiendoArchivo] = useState(false);
  const [errorSubida, setErrorSubida] = useState("");
  const [modalVerPedido, setModalVerPedido] = useState(false);
  const [pedidoVer, setPedidoVer] = useState(null);
  const [procesando, setProcesando] = useState(false);
  const [pedidoValidar, setPedidoValidar] = useState(null);
  const [sidebarColapsado, setSidebarColapsado] = useState(false);

  const [mostrarPerfil, setMostrarPerfil] = useState(false);
  const [perfil, setPerfil] = useState(null);
  const [nombreUsuario, setNombreUsuario] = useState("");
  const [notificaciones, setNotificaciones] = useState([]);
  const [mostrarNotif, setMostrarNotif] = useState(false);

  const navigate = useNavigate();

  const pedidoInicial = {
    cliente_nombre: "",
    cliente_contacto: "",
    cantidad: 1,
    descuento: false,
    prioridad: "media",
    fecha_entrega: "",
    especificaciones: "",
    perfil_impresion: "",
    configuracion: "",
    estado: "en_diseño",
    material_id: "",
    ancho: "",
    largo: "",
    conLaminado: false,
    laminado_id: "",
    vinil_id: "",
    esLetrero: false,
    letrero_tipo: "",
    letrero_alto: "",
    letrero_largo: "",
    precio_total: "",
    abono: "",
  };

  const [nuevoPedido, setNuevoPedido] = useState(pedidoInicial);

  useEffect(() => {
    cargarPedidos();
    cargarMateriales();
    cargarDisenos();
    cargarNotificaciones();

    supabase.auth.getUser().then(({ data }) => {
      setUsuario(data?.user);
      if (data?.user) {
        supabase
          .from("usuarios")
          .select("nombre, usuario, rol")
          .eq("id", data.user.id)
          .single()
          .then(({ data: p }) => {
            if (p) setPerfil(p);
          });

        cargarNombreUsuario(data.user.id);
      }
    });

    // Suscripción realtime: recarga la tabla cuando hay cambios en pedidos
    const canal = supabase
      .channel("pedidos-realtime")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "pedidos" },
        () => {
          cargarPedidos();
          cargarNotificaciones();
        },
      )
      .subscribe();

    return () => {
      supabase.removeChannel(canal);
    };
  }, []);
  // ─── CARGA ──────────────────────────────────────────────────────────

  const cargarPedidos = async () => {
    setCargando(true);
    const { data, error } = await supabase
      .from("pedidos")
      .select("*, disenos(*), pedido_materiales(material_id, cantidad)")
      .order("created_at", { ascending: false });
    if (!error) setPedidos(data);
    setCargando(false);
  };

  const cargarMateriales = async () => {
    const { data, error } = await supabase
      .from("materiales")
      .select("*")
      .order("created_at", { ascending: false });
    if (!error) setMateriales(data);
  };

  const cargarDisenos = async () => {
    const { data, error } = await supabase
      .from("disenos")
      .select("*, pedidos(cliente_nombre, estado)")
      .order("created_at", { ascending: false });
    if (error) {
      console.error("Error cargarDisenos:", error.message);
    } else {
      setDisenos(data ?? []);
    }
  };

  const cambiarsesion = async () => {
    await supabase.auth.signOut();
    navigate("/login");
  };

  const cerrarSesion = async () => {
    await supabase.auth.signOut();
    navigate("/");
  };

  const abrirDesdeNotificacion = (notif) => {
    const pedidoCompleto = pedidos.find((p) => p.id === notif.id);
    if (pedidoCompleto) {
      abrirVerPedido(pedidoCompleto);
    }
    setMostrarNotif(false);
  };

  // ─── PEDIDOS ────────────────────────────────────────────────────────

  const handleChangePedido = (e) => {
    const { name, value, type, checked } = e.target;
    const nuevoValor = type === "checkbox" ? checked : value;

    if (name === "esLetrero") {
      setNuevoPedido({
        ...nuevoPedido,
        esLetrero: checked,
        material_id: checked ? "" : nuevoPedido.material_id,
        ancho: checked ? "" : nuevoPedido.ancho,
        largo: checked ? "" : nuevoPedido.largo,
        conLaminado: false,
        laminado_id: "",
        vinil_id: "",
        letrero_tipo: checked ? nuevoPedido.letrero_tipo : "",
        letrero_alto: checked ? nuevoPedido.letrero_alto : "",
        letrero_largo: checked ? nuevoPedido.letrero_largo : "",
      });
      setStockDisponible(null);
      return;
    }

    if (name === "material_id") {
      setNuevoPedido({
        ...nuevoPedido,
        material_id: nuevoValor,
        conLaminado: false,
        laminado_id: "",
        vinil_id: "",
      });
      verificarStock(nuevoValor);
      return;
    }

    if (name === "conLaminado") {
      setNuevoPedido({
        ...nuevoPedido,
        conLaminado: checked,
        laminado_id: checked ? nuevoPedido.laminado_id : "",
      });
      return;
    }

    if (name === "cantidad") {
      setNuevoPedido({
        ...nuevoPedido,
        cantidad: value,
        descuento: parseInt(value) > 10,
      });
      return;
    }

    setNuevoPedido({ ...nuevoPedido, [name]: nuevoValor });
  };

  const agregarPedido = async () => {
    if (!nuevoPedido.cliente_nombre) return;

    if (!validarTelefono(nuevoPedido.cliente_contacto)) {
      alert(
        "El número de teléfono del cliente es obligatorio y debe ser válido (10 dígitos).",
      );
      return;
    }

    const ancho = parseFloat(nuevoPedido.ancho);
    const largo = parseFloat(nuevoPedido.largo);
    const cantidad = parseInt(nuevoPedido.cantidad) || 1;
    const usaMaterial = !nuevoPedido.esLetrero && !!nuevoPedido.material_id;

    // 1) Primero se definen los materiales...
    const matPrincipal = materiales.find(
      (m) => m.id === nuevoPedido.material_id,
    );
    const esPVC = usaMaterial && tipoMat(matPrincipal) === "pvc";

    if (usaMaterial && (!ancho || !largo)) {
      alert("Ingresa el ancho y largo del pedido (cm).");
      return;
    }
    if (esPVC && !nuevoPedido.vinil_id) {
      alert("Selecciona el vinil que se usará con el PVC.");
      return;
    }
    if (usaMaterial && nuevoPedido.conLaminado && !nuevoPedido.laminado_id) {
      alert("Selecciona el material de laminación.");
      return;
    }

    const matVinil = esPVC
      ? materiales.find((m) => m.id === nuevoPedido.vinil_id)
      : null;
    const matLaminado = nuevoPedido.conLaminado
      ? materiales.find((m) => m.id === nuevoPedido.laminado_id)
      : null;

    // 2) ...y recién después se usan
    if (usaMaterial) {
      const noCabe = [matPrincipal, matVinil, matLaminado].filter(
        (m) => m && !consumoMaterial(m, ancho, largo, cantidad).cabe,
      );
      if (noCabe.length > 0) {
        const seguir = window.confirm(
          "La pieza es más ancha que el rollo de " +
            noCabe.map((m) => m.nombre).join(" y ") +
            ". ¿Guardar de todos modos?",
        );
        if (!seguir) return;
      }
    }

    const alcanza = (m) =>
      m &&
      Number(m.area_disponible_cm2) >=
        consumoMaterial(m, ancho, largo, cantidad).area;

    const todoAlcanza =
      alcanza(matPrincipal) &&
      (!matVinil || alcanza(matVinil)) &&
      (!matLaminado || alcanza(matLaminado));

    const estadoFinal = !usaMaterial
      ? "en_diseño"
      : todoAlcanza
        ? "en_diseño"
        : "sin_material";

    const { data: userData } = await supabase.auth.getUser();

    const { data: pedidoCreado, error } = await supabase
      .from("pedidos")
      .insert({
        usuario_id: userData.user.id,
        cliente_nombre: nuevoPedido.cliente_nombre,
        cliente_contacto: nuevoPedido.cliente_contacto.trim(),
        cantidad,
        descuento: nuevoPedido.descuento,
        prioridad: nuevoPedido.prioridad,
        fecha_entrega: nuevoPedido.fecha_entrega || null,
        especificaciones: nuevoPedido.especificaciones,
        perfil_impresion: nuevoPedido.perfil_impresion,
        configuracion: nuevoPedido.configuracion,
        estado: estadoFinal,
        material_id: usaMaterial ? nuevoPedido.material_id : null,
        ancho: usaMaterial ? ancho : null,
        largo: usaMaterial ? largo : null,
        letrero_tipo: nuevoPedido.esLetrero ? nuevoPedido.letrero_tipo : null,
        letrero_alto: nuevoPedido.esLetrero
          ? parseFloat(nuevoPedido.letrero_alto) || null
          : null,
        letrero_largo: nuevoPedido.esLetrero
          ? parseFloat(nuevoPedido.letrero_largo) || null
          : null,
        precio_total: nuevoPedido.precio_total
          ? parseFloat(nuevoPedido.precio_total)
          : null,
        abono: nuevoPedido.abono ? parseFloat(nuevoPedido.abono) : 0,
      })
      .select()
      .single();

    if (error) {
      console.error(error.message);
      alert("No se pudo guardar el pedido: " + error.message);
      return;
    }

    if (usaMaterial && pedidoCreado) {
      const filas = [
        {
          pedido_id: pedidoCreado.id,
          material_id: nuevoPedido.material_id,
          cantidad,
        },
      ];
      if (matVinil) {
        filas.push({
          pedido_id: pedidoCreado.id,
          material_id: matVinil.id,
          cantidad,
        });
      }
      if (nuevoPedido.conLaminado && nuevoPedido.laminado_id) {
        filas.push({
          pedido_id: pedidoCreado.id,
          material_id: nuevoPedido.laminado_id,
          cantidad,
        });
      }
      const { error: errPM } = await supabase
        .from("pedido_materiales")
        .insert(filas);
      if (errPM) {
        console.error(errPM.message);
        alert(
          "El pedido se creó, pero no se pudo registrar el material: " +
            errPM.message,
        );
      }
    }

    setMostrarModal(false);
    setNuevoPedido(pedidoInicial);
    setStockDisponible(null);
    cargarPedidos();
    toast.success("Guardado exitosamente", {
      position: "bottom-right",
      autoClose: 5000,
      hideProgressBar: false,
      closeOnClick: false,
      pauseOnHover: true,
      draggable: true,
      theme: "dark",
      transition: Zoom,
    });
  };

  const abrirEditar = (pedido) => {
    setPedidoEditar({ ...pedido });
    setEsLetreroEditar(!!pedido.letrero_tipo);
    setModalEditar(true);
  };

  const handleChangeEditar = (e) => {
    const { name, value } = e.target;
    setPedidoEditar({ ...pedidoEditar, [name]: value });
  };

  const guardarEdicion = async () => {
    if (!validarTelefono(pedidoEditar.cliente_contacto)) {
      alert(
        "El número de teléfono del cliente es obligatorio y debe ser válido (7 a 15 dígitos).",
      );
      return;
    }

    const tieneMateriales = (pedidoEditar.pedido_materiales || []).length > 0;
    const editaDims =
      tieneMateriales && !esLetreroEditar && !pedidoEditar.material_descontado;

    if (
      editaDims &&
      pedidoEditar.estado === "en_impresion" &&
      (!parseFloat(pedidoEditar.ancho) || !parseFloat(pedidoEditar.largo))
    ) {
      alert("Para pasar a impresión ingresa el ancho y largo del pedido.");
      return;
    }

    const { error } = await supabase
      .from("pedidos")
      .update({
        estado: pedidoEditar.estado,
        prioridad: pedidoEditar.prioridad,
        fecha_entrega: pedidoEditar.fecha_entrega,
        especificaciones: pedidoEditar.especificaciones,
        perfil_impresion: pedidoEditar.perfil_impresion,
        configuracion: pedidoEditar.configuracion,
        cliente_contacto: pedidoEditar.cliente_contacto,
        cantidad: parseInt(pedidoEditar.cantidad),
        descuento: parseInt(pedidoEditar.cantidad) > 10,
        letrero_tipo: esLetreroEditar
          ? pedidoEditar.letrero_tipo || null
          : null,
        letrero_alto: esLetreroEditar
          ? parseFloat(pedidoEditar.letrero_alto) || null
          : null,
        letrero_largo: esLetreroEditar
          ? parseFloat(pedidoEditar.letrero_largo) || null
          : null,
        precio_total: pedidoEditar.precio_total
          ? parseFloat(pedidoEditar.precio_total)
          : null,
        abono: pedidoEditar.abono ? parseFloat(pedidoEditar.abono) : 0,
        ...(editaDims
          ? {
              ancho: parseFloat(pedidoEditar.ancho) || null,
              largo: parseFloat(pedidoEditar.largo) || null,
            }
          : {}),
      })
      .eq("id", pedidoEditar.id);

    if (!error) {
      setModalEditar(false);
      setPedidoEditar(null);
      setEsLetreroEditar(false);
      cargarMateriales();
      cargarPedidos();
      toast.success("Guardado exitosamente", {
        position: "bottom-right",
        autoClose: 5000,
        hideProgressBar: false,
        closeOnClick: false,
        pauseOnHover: true,
        draggable: true,
        theme: "dark",
        transition: Zoom,
      });
    } else {
      console.error(error.message);
    }
  };

  const verificarStock = async (materialId) => {
    if (!materialId) {
      setStockDisponible(null);
      return;
    }
    const { data } = await supabase
      .from("materiales")
      .select("stock, nombre, unidad, estado, area_disponible_cm2")
      .eq("id", materialId)
      .single();
    if (data) setStockDisponible(data);
  };

  // ─── DISEÑOS ────────────────────────────────────────────────────────

  const handleArchivoChange = (e) => {
    setArchivoDis(e.target.files[0] || null);
  };

  const subirDiseno = async () => {
    if (!pedidoIdDiseno || !archivoDis) return;

    const pedidoSeleccionado = pedidos.find((p) => p.id === pedidoIdDiseno);
    if (pedidoSeleccionado && !pedidoSeleccionado.validado) {
      setErrorSubida(
        "Este pedido necesita ser validado antes de poder subir un diseño.",
      );
      return;
    }
    setSubiendoArchivo(true);
    setErrorSubida("");

    const { data: userData } = await supabase.auth.getUser();
    const extension = archivoDis.name.split(".").pop();
    const nombreUnico = `${Date.now()}_${userData.user.id}.${extension}`;

    const { error: storageError } = await supabase.storage
      .from("disenos")
      .upload(nombreUnico, archivoDis);

    if (storageError) {
      setErrorSubida(`Error al subir archivo: ${storageError.message}`);
      setSubiendoArchivo(false);
      return;
    }

    const { data: urlData } = supabase.storage
      .from("disenos")
      .getPublicUrl(nombreUnico);

    const { error: dbError } = await supabase.from("disenos").insert({
      pedido_id: pedidoIdDiseno,
      archivo_url: urlData.publicUrl,
      hash_archivo: nombreUnico,
    });

    if (dbError) {
      setErrorSubida(`Error al guardar en BD: ${dbError.message}`);
    } else {
      await supabase
        .from("pedidos")
        .update({ estado: "en_diseño" })
        .eq("id", pedidoIdDiseno);
      setMostrarModalDiseno(false);
      setPedidoIdDiseno("");
      setArchivoDis(null);
      setErrorSubida("");
      cargarDisenos();
      cargarPedidos();
      toast.success("Subido  exitosamente", {
        position: "bottom-right",
        autoClose: 5000,
        hideProgressBar: false,
        closeOnClick: false,
        pauseOnHover: true,
        draggable: true,
        theme: "dark",
        transition: Zoom,
      });
    }

    setSubiendoArchivo(false);
  };

  const aprobarDiseno = async (diseno) => {
    // Buscar el pedido asociado para verificar si está validado
    const pedidoAsociado = pedidos.find((p) => p.id === diseno.pedido_id);
    if (pedidoAsociado && !pedidoAsociado.validado) {
      alert(
        "Este pedido fue creado por el chatbot y necesita ser validado antes de avanzar a impresión.",
      );
      return;
    }

    if (
      pedidoAsociado &&
      (pedidoAsociado.pedido_materiales || []).length > 0 &&
      !pedidoAsociado.material_descontado &&
      (!pedidoAsociado.ancho || !pedidoAsociado.largo)
    ) {
      alert(
        "Este pedido no tiene ancho y largo. Edítalo y complétalos antes de aprobar el diseño.",
      );
      return;
    }

    await supabase
      .from("pedidos")
      .update({ estado: "en_impresion" })
      .eq("id", diseno.pedido_id);
    cargarDisenos();
    cargarPedidos();
    cargarMateriales();
  };

  const rechazarDiseno = async (diseno) => {
    const confirmar = window.confirm(
      "¿Rechazar este diseño? El pedido volverá a en_diseño.",
    );
    if (!confirmar) return;
    await supabase
      .from("pedidos")
      .update({ estado: "en_diseño" })
      .eq("id", diseno.pedido_id);

    cargarDisenos();
    cargarPedidos();
  };

  // ─── ACCIONES PEDIDOS ───────────────────────────────────────────────

  const eliminarPedido = async (pedido) => {
    const confirmar = window.confirm(
      `¿Estás seguro de que quieres eliminar el pedido de "${pedido.cliente_nombre}"? Esta acción no se puede deshacer.`,
    );
    if (!confirmar) return;

    setProcesando(true);
    try {
      if (pedido.disenos && pedido.disenos.length > 0) {
        for (const diseno of pedido.disenos) {
          if (diseno.hash_archivo) {
            await supabase.storage
              .from("disenos")
              .remove([diseno.hash_archivo]);
          }
        }
      }
      const { error } = await supabase
        .from("pedidos")
        .delete()
        .eq("id", pedido.id);
      if (error) throw error;

      cargarPedidos();
    } catch (error) {
      console.error("Error al eliminar:", error.message);
      alert("No se pudo eliminar el pedido");
    } finally {
      setProcesando(false);
    }
  };

  const finalizarPedido = async (pedido) => {
    const confirmar = window.confirm(
      `¿Finalizar pedido de ${pedido.cliente_nombre}? Se borrarán los archivos de diseño.`,
    );
    if (!confirmar) return;

    setProcesando(true);
    try {
      const disenosVinc = pedido.disenos || [];
      for (const diseno of disenosVinc) {
        if (diseno.hash_archivo) {
          await supabase.storage.from("disenos").remove([diseno.hash_archivo]);
        }
      }

      const { error: errDiseno } = await supabase
        .from("disenos")
        .delete()
        .eq("pedido_id", pedido.id);
      if (errDiseno) throw errDiseno;

      const { error: errPedido } = await supabase
        .from("pedidos")
        .update({ estado: "terminado" })
        .eq("id", pedido.id);
      if (errPedido) throw errPedido;

      cargarPedidos();
    } catch (e) {
      console.error("Error al finalizar pedido:", e.message);
      alert("Error: " + e.message);
    } finally {
      setProcesando(false);
    }
  };

  const abrirVerPedido = (pedido) => {
    setPedidoVer(pedido);
    setModalVerPedido(true);
  };
  const validarPedido = async (pedido) => {
    const { data: userData } = await supabase.auth.getUser();
    await supabase
      .from("pedidos")
      .update({
        validado: true,
        validado_por: userData.user.id,
        validado_at: new Date().toISOString(),
      })
      .eq("id", pedido.id);
    cargarPedidos();
  };
  const cargarNotificaciones = async () => {
    const hoy = new Date();
    const limite = new Date();
    limite.setDate(hoy.getDate() + 3);

    const hoyStr = hoy.toISOString().split("T")[0];
    const limiteStr = limite.toISOString().split("T")[0];

    const { data, error } = await supabase
      .from("pedidos")
      .select("id, cliente_nombre, estado, fecha_entrega")
      .neq("estado", "terminado")
      .gte("fecha_entrega", hoyStr)
      .lte("fecha_entrega", limiteStr)
      .order("fecha_entrega", { ascending: true });

    if (!error) setNotificaciones(data || []);
  };

  const cargarNombreUsuario = async (userId) => {
    const { data } = await supabase
      .from("usuarios")
      .select("nombre")
      .eq("id", userId)
      .single();
    if (data) setNombreUsuario(data.nombre);
  };

  // ─── HELPERS ────────────────────────────────────────────────────────

  const colorEstado = (estado) => {
    const colores = {
      pendiente: "#f59e0b",
      en_diseño: "#4f6ef7",
      en_impresion: "#8b5cf6",
      sin_material: "#ef4444",
      terminado: "#64748b",
    };
    return colores[estado] || "#ffffff";
  };

  const colorPrioridad = (prioridad) => {
    const colores = { alta: "#ef4444", media: "#f59e0b", baja: "#22c55e" };
    return colores[prioridad] || "#ffffff";
  };

  const fmt = (n) => `$${Number(n || 0).toFixed(2)}`;
  const diasRestantes = (fecha) => {
    const hoy = new Date();
    hoy.setHours(0, 0, 0, 0);
    const entrega = new Date(fecha + "T00:00:00");
    return Math.ceil((entrega - hoy) / (1000 * 60 * 60 * 24));
  };

  const claseUrgencia = (fecha) => {
    const dias = diasRestantes(fecha);
    if (dias <= 0) return "urgente";
    if (dias === 1) return "proxima";
    return "normal";
  };

  const materialSel = materiales.find((m) => m.id === nuevoPedido.material_id);
  const permiteLaminado = ["vinil", "pvc"].includes(tipoMat(materialSel));
  const esPVCSel = tipoMat(materialSel) === "pvc";
  const consumoSel = materialSel
    ? consumoMaterial(
        materialSel,
        nuevoPedido.ancho,
        nuevoPedido.largo,
        parseInt(nuevoPedido.cantidad) || 1,
      )
    : null;

  // Búsqueda y orden (lupa)
  const pedidosVista = filtrarYOrdenar(
    pedidos,
    "pedidos",
    filtro.q,
    filtro.orden,
  );
  const disenosVista = filtrarYOrdenar(
    disenos,
    "disenos",
    filtro.q,
    filtro.orden,
  );

  // ─── RENDER ─────────────────────────────────────────────────────────

  return (
    <div className="dashboard">
      {/* SIDEBAR */}
      <aside className={`sidebar ${sidebarColapsado ? "colapsado" : ""}`}>
        <div className="sidebar-logo">
          <div className="sidebar-logo-row">
            <h2>KRYPTON</h2>
            <button
              className="btn-colapsar"
              onClick={() => setSidebarColapsado(!sidebarColapsado)}
              title={sidebarColapsado ? "Expandir" : "Colapsar"}
            >
              {sidebarColapsado ? "»" : "«"}
            </button>
          </div>
          <span>Diseño</span>
        </div>
        <nav className="sidebar-nav">
          <button
            className={`nav-item ${seccion === "inicio" ? "active" : ""}`}
            onClick={() => setSeccion("inicio")}
            title="Inicio"
          >
            <img src="/iconos/inicio.svg" alt="" className="nav-icon" />

            <span className="nav-text">Inicio</span>
          </button>
          <button
            className={`nav-item ${seccion === "pedidos" ? "active" : ""}`}
            onClick={() => setSeccion("pedidos")}
            title="Pedidos"
          >
            <img src="/iconos/pedidos.svg" alt="" className="nav-icon" />
            <span className="nav-text">Pedidos</span>
          </button>
          <button
            className={`nav-item ${seccion === "disenos" ? "active" : ""}`}
            onClick={() => setSeccion("disenos")}
            title="Diseños"
          >
            <img src="/iconos/diseños.svg" alt="" className="nav-icon" />
            <span className="nav-text">Diseños</span>
          </button>
          <button
            className={`nav-item ${seccion === "calculadora" ? "active" : ""}`}
            onClick={() => setSeccion("calculadora")}
            title="Calculadora"
          >
            <img src="/iconos/calculadora.svg" alt="" className="nav-icon" />
            <span className="nav-text">Calculadora</span>
          </button>
          <button
            className={`nav-item ${seccion === "contabilidad" ? "active" : ""}`}
            onClick={() => setSeccion("contabilidad")}
            title="Contabilidad"
          >
            <img src="/iconos/contabilidad.svg" alt="" className="nav-icon" />
            <span className="nav-text">Contabilidad</span>
          </button>
        </nav>
        <button
          className="sidebar-logout"
          onClick={cambiarsesion}
          title="Cambiar sesión"
        >
          <span className="nav-icon">🔄</span>
          <span className="nav-text">Cambiar sesión</span>
        </button>
        <button
          className="sidebar-logout"
          onClick={cerrarSesion}
          title="Cerrar sesión"
        >
          <span className="nav-icon">🚪</span>
          <span className="nav-text">Cerrar sesión</span>
        </button>
      </aside>

      {/* CONTENIDO PRINCIPAL */}
      <main className="dashboard-main">
        <header className="dashboard-header">
          <h1>
            {seccion === "inicio"
              ? "Inicio"
              : seccion === "pedidos"
                ? "Pedidos"
                : seccion === "disenos"
                  ? "Diseños"
                  : seccion === "contabilidad"
                    ? "Contabilidad"
                    : "Calculadora"}
          </h1>

          <div className="header-right">
            {["pedidos", "disenos"].includes(seccion) && (
              <BuscarOrdenar key={seccion} tipo={seccion} {...filtro} />
            )}
            {seccion === "pedidos" && (
              <button
                className="btn-nuevo"
                onClick={() => setMostrarModal(true)}
              >
                + Nuevo Pedido
              </button>
            )}
            {seccion === "disenos" && (
              <button
                className="btn-nuevo"
                onClick={() => setMostrarModalDiseno(true)}
              >
                + Subir Diseño
              </button>
            )}

            <div className="topbar-campana-wrap">
              <button
                className="btn-campana"
                onClick={() => setMostrarNotif(!mostrarNotif)}
              >
                🔔
                {notificaciones.length > 0 && (
                  <span className="campana-badge">{notificaciones.length}</span>
                )}
              </button>

              {mostrarNotif && (
                <div className="notif-dropdown">
                  <p className="notif-dropdown-titulo">
                    Entregas próximas (3 días):
                  </p>
                  {notificaciones.length === 0 ? (
                    <p className="notif-vacio">No hay entregas próximas.</p>
                  ) : (
                    notificaciones.map((n) => {
                      const dias = diasRestantes(n.fecha_entrega);
                      return (
                        <div
                          key={n.id}
                          className={`notif-item ${claseUrgencia(n.fecha_entrega)}`}
                          onClick={() => abrirDesdeNotificacion(n)}
                        >
                          <div className="notif-info">
                            <span className="notif-cliente">
                              {n.cliente_nombre || "—"}
                            </span>
                            <span className="notif-fecha">
                              {new Date(
                                n.fecha_entrega + "T00:00:00",
                              ).toLocaleDateString("es-EC", {
                                weekday: "short",
                                day: "numeric",
                                month: "short",
                              })}
                            </span>
                          </div>
                          <span className="notif-dias">
                            {dias <= 0
                              ? "Hoy"
                              : dias === 1
                                ? "Mañana"
                                : `${dias}d`}
                          </span>
                        </div>
                      );
                    })
                  )}
                </div>
              )}
            </div>

            <div
              className="dashboard-avatar"
              onClick={() => setMostrarPerfil(true)}
              title={perfil?.usuario ? `@${perfil.usuario}` : "Perfil"}
            >
              {perfil?.usuario
                ? perfil.usuario.slice(0, 2).toUpperCase()
                : "??"}
            </div>
          </div>
        </header>

        <div className="dashboard-content">
          {/* SECCIÓN PEDIDOS */}

          {seccion === "inicio" && (
            <HomeDashboard usuario={usuario} rol="diseñador" />
          )}

          {seccion === "pedidos" && (
            <div className="seccion">
              {cargando ? (
                <p className="texto-secondary">Cargando pedidos...</p>
              ) : pedidos.length === 0 ? (
                <p className="texto-secondary">
                  No hay pedidos registrados aún.
                </p>
              ) : pedidosVista.length === 0 ? (
                <p className="texto-secondary">
                  No se encontraron pedidos con “{filtro.q}”.
                </p>
              ) : (
                <div className="tabla-wrapper">
                  <table className="tabla">
                    <thead>
                      <tr>
                        <th>Cliente</th>
                        <th>Contacto</th>
                        <th>Estado</th>
                        <th>Prioridad</th>
                        <th>Entrega</th>
                        <th>Acciones</th>
                      </tr>
                    </thead>
                    <tbody>
                      {pedidosVista.map((pedido) => (
                        <tr key={pedido.id}>
                          <td>{pedido.cliente_nombre || "—"}</td>
                          <td>{pedido.cliente_contacto || "—"}</td>
                          <td>
                            <span
                              className="badge"
                              style={{ background: colorEstado(pedido.estado) }}
                            >
                              {pedido.estado}
                            </span>
                            {!pedido.validado && (
                              <span
                                className="badge-ia"
                                title="Creado por chatbot — pendiente de validar"
                              >
                                🤖
                              </span>
                            )}
                          </td>

                          <td>
                            <span
                              className="badge"
                              style={{
                                background: colorPrioridad(pedido.prioridad),
                              }}
                            >
                              {pedido.prioridad}
                            </span>
                          </td>

                          <td>{pedido.fecha_entrega || "—"}</td>
                          <td>
                            <div style={{ display: "flex", gap: "6px" }}>
                              <button
                                className="btn-accion"
                                onClick={() => abrirVerPedido(pedido)}
                              >
                                Ver
                              </button>
                              <button
                                className="btn-accion"
                                onClick={() => abrirEditar(pedido)}
                              >
                                Editar
                              </button>
                              <button
                                className="btn-eliminar"
                                onClick={() => eliminarPedido(pedido)}
                                disabled={procesando}
                              >
                                {procesando ? "..." : "Eliminar"}
                              </button>
                              <button
                                className="btn-finalizar"
                                onClick={() => finalizarPedido(pedido)}
                                disabled={procesando}
                              >
                                {procesando ? "..." : "Fin"}
                              </button>
                              <AccionesPedidoChatbot pedido={pedido} />

{!pedido.validado && (
  <button
    className="btn-accion"
    onClick={() =>
      pedido.origen === "chatbot"
        ? setPedidoValidar(pedido)
        : validarPedido(pedido)
    }
  >
    ✓ Validar
  </button>
)}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* SECCIÓN DISEÑOS */}
          {seccion === "disenos" && (
            <div className="seccion">
              {disenos.length === 0 ? (
                <p className="texto-secondary">No hay diseños subidos aún.</p>
              ) : disenosVista.length === 0 ? (
                <p className="texto-secondary">
                  No se encontraron diseños con “{filtro.q}”.
                </p>
              ) : (
                <div className="tabla-wrapper">
                  <table className="tabla">
                    <thead>
                      <tr>
                        <th>Cliente</th>
                        <th>Estado del pedido</th>
                        <th>Fecha</th>
                        <th>Archivo</th>
                        <th>Acciones</th>
                      </tr>
                    </thead>
                    <tbody>
                      {disenosVista.map((d) => (
                        <tr key={d.id}>
                          <td>{d.pedidos?.cliente_nombre || "—"}</td>
                          <td>
                            <span
                              className="badge"
                              style={{
                                background: colorEstado(d.pedidos?.estado),
                              }}
                            >
                              {d.pedidos?.estado || "—"}
                            </span>
                          </td>
                          <td>
                            {new Date(d.created_at).toLocaleDateString("es-EC")}
                          </td>
                          <td>
                            <a
                              href={d.archivo_url}
                              target="_blank"
                              rel="noreferrer"
                              className="btn-accion"
                            >
                              Ver archivo
                            </a>
                          </td>
                          <td>
                            <div style={{ display: "flex", gap: "8px" }}>
                              {d.pedidos?.estado === "en_diseño" && (
                                <>
                                  <button
                                    className="btn-accion"
                                    onClick={() => aprobarDiseno(d)}
                                  >
                                    Aprobar
                                  </button>
                                  <button
                                    className="btn-eliminar"
                                    onClick={() => rechazarDiseno(d)}
                                  >
                                    Rechazar
                                  </button>
                                </>
                              )}
                              {d.pedidos?.estado === "en_impresion" && (
                                <span
                                  style={{ fontSize: "12px", color: "#8b5cf6" }}
                                >
                                  ✅ En impresión
                                </span>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {seccion === "calculadora" && <Calculadora usuario={usuario} />}
          {seccion === "contabilidad" && <Contabilidad usuario={usuario} />}
        </div>
      </main>

      {/* ── MODAL NUEVO PEDIDO ────────────────────────────────────── */}
      {mostrarModal && (
        <div className="modal-overlay">
          <div className="modal">
            <h3>Nuevo Pedido</h3>
            <div className="modal-grid">
              <div className="modal-field">
                <label>Nombre del cliente</label>
                <input
                  type="text"
                  name="cliente_nombre"
                  placeholder="Ej: Juan Pérez"
                  value={nuevoPedido.cliente_nombre}
                  onChange={handleChangePedido}
                />
              </div>

              <div className="modal-field">
                <label>Contacto</label>
                <input
                  type="text"
                  name="cliente_contacto"
                  placeholder="Teléfono o correo"
                  value={nuevoPedido.cliente_contacto}
                  onChange={handleChangePedido}
                />
              </div>

              <div className="modal-field">
                <label>Cantidad</label>
                <input
                  type="number"
                  name="cantidad"
                  min="1"
                  value={nuevoPedido.cantidad}
                  onChange={handleChangePedido}
                />
                {nuevoPedido.descuento && (
                  <span className="descuento-aviso">
                    ✅ Aplica descuento por volumen
                  </span>
                )}
              </div>

              <div className="modal-field">
                <label>Prioridad</label>
                <select
                  name="prioridad"
                  value={nuevoPedido.prioridad}
                  onChange={handleChangePedido}
                >
                  <option value="baja">Baja</option>
                  <option value="media">Media</option>
                  <option value="alta">Alta</option>
                </select>
              </div>

              <div className="modal-field">
                <label>Precio del pedido ($)</label>
                <input
                  type="number"
                  name="precio_total"
                  min="0"
                  step="0.01"
                  placeholder="0.00"
                  value={nuevoPedido.precio_total}
                  onChange={handleChangePedido}
                />
              </div>

              <div className="modal-field">
                <label>Abono del cliente ($)</label>
                <input
                  type="number"
                  name="abono"
                  min="0"
                  step="0.01"
                  placeholder="0.00"
                  value={nuevoPedido.abono}
                  onChange={handleChangePedido}
                />
                {nuevoPedido.precio_total && (
                  <span
                    style={{
                      fontSize: "12px",
                      color: "#f59e0b",
                      marginTop: "4px",
                      display: "block",
                    }}
                  >
                    Saldo pendiente: $
                    {(
                      parseFloat(nuevoPedido.precio_total || 0) -
                      parseFloat(nuevoPedido.abono || 0)
                    ).toFixed(2)}
                  </span>
                )}
              </div>

              <div className="modal-field modal-field-full">
                <label
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "8px",
                    cursor: "pointer",
                  }}
                >
                  <input
                    type="checkbox"
                    name="esLetrero"
                    checked={nuevoPedido.esLetrero}
                    onChange={handleChangePedido}
                  />
                  ¿Es letrero?
                </label>
              </div>

              {/* ── MATERIAL (si NO es letrero) ── */}
              {!nuevoPedido.esLetrero && (
                <>
                  <div className="modal-field modal-field-full">
                    <label>Material</label>
                    <select
                      name="material_id"
                      value={nuevoPedido.material_id || ""}
                      onChange={handleChangePedido}
                    >
                      <option value="">Seleccionar material...</option>
                      {materiales
                        .filter((m) => tipoMat(m) !== "laminacion")
                        .map((mat) => (
                          <option key={mat.id} value={mat.id}>
                            {mat.nombre} {mat.subtipo ? `(${mat.subtipo})` : ""}{" "}
                            — Disp: {formatoDisponible(mat)}
                          </option>
                        ))}
                    </select>
                    {stockDisponible &&
                      stockDisponible.area_disponible_cm2 > 0 && (
                        <span
                          style={{
                            fontSize: "12px",
                            color: "#22c55e",
                            marginTop: "4px",
                          }}
                        >
                          ✅ Disponible: {formatoDisponible(stockDisponible)}
                        </span>
                      )}
                    {stockDisponible &&
                      !(stockDisponible.area_disponible_cm2 > 0) && (
                        <span
                          style={{
                            fontSize: "12px",
                            color: "#ef4444",
                            marginTop: "4px",
                          }}
                        >
                          ⚠️ Sin material. El pedido se registrará como
                          "sin_material"
                        </span>
                      )}
                  </div>

                  {/* VINIL (obligatorio cuando el material es PVC) */}
                  {esPVCSel && (
                    <div className="modal-field modal-field-full">
                      <label>Vinil (se descuenta junto al PVC)</label>
                      <select
                        name="vinil_id"
                        value={nuevoPedido.vinil_id || ""}
                        onChange={handleChangePedido}
                      >
                        <option value="">Seleccionar vinil...</option>
                        {materiales
                          .filter((m) => tipoMat(m) === "vinil")
                          .map((mat) => (
                            <option key={mat.id} value={mat.id}>
                              {mat.nombre}{" "}
                              {mat.subtipo ? `(${mat.subtipo})` : ""} — Disp:{" "}
                              {formatoDisponible(mat)}
                            </option>
                          ))}
                      </select>
                    </div>
                  )}

                  {nuevoPedido.material_id && (
                    <>
                      <div className="modal-field">
                        <label>Ancho (cm) — a lo ancho del rollo</label>
                        <input
                          type="number"
                          name="ancho"
                          min="1"
                          placeholder="ej: 120"
                          value={nuevoPedido.ancho}
                          onChange={handleChangePedido}
                        />
                      </div>
                      <div className="modal-field">
                        <label>Largo (cm)</label>
                        <input
                          type="number"
                          name="largo"
                          min="1"
                          placeholder="ej: 60"
                          value={nuevoPedido.largo}
                          onChange={handleChangePedido}
                        />
                      </div>
                      {nuevoPedido.ancho && nuevoPedido.largo && consumoSel && (
                        <span
                          className="descuento-aviso"
                          style={{
                            gridColumn: "1 / -1",
                            color: consumoSel.cabe ? "#94a3b8" : "#f59e0b",
                          }}
                        >
                          Se usarán {consumoSel.texto} (incluye 5 cm de borde
                          por lado)
                          {!consumoSel.cabe &&
                            " ⚠️ La pieza es más ancha que el rollo"}
                        </span>
                      )}
                    </>
                  )}

                  {permiteLaminado && (
                    <div className="modal-field modal-field-full">
                      <label
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: "8px",
                          cursor: "pointer",
                        }}
                      >
                        <input
                          type="checkbox"
                          name="conLaminado"
                          checked={nuevoPedido.conLaminado}
                          onChange={handleChangePedido}
                        />
                        ¿Lleva laminado?
                      </label>
                      {nuevoPedido.conLaminado && (
                        <select
                          name="laminado_id"
                          value={nuevoPedido.laminado_id}
                          onChange={handleChangePedido}
                          style={{ marginTop: "8px" }}
                        >
                          <option value="">Seleccionar laminación...</option>
                          {materiales
                            .filter((m) => tipoMat(m) === "laminacion")
                            .map((mat) => (
                              <option key={mat.id} value={mat.id}>
                                {mat.nombre}{" "}
                                {mat.subtipo ? `(${mat.subtipo})` : ""} — Disp:{" "}
                                {formatoDisponible(mat)}
                              </option>
                            ))}
                        </select>
                      )}
                    </div>
                  )}
                </>
              )}

              {/* ── CAMPOS DE LETRERO (si ES letrero) ── */}
              {nuevoPedido.esLetrero && (
                <>
                  <div className="modal-field">
                    <label>Tipo de letrero</label>
                    <select
                      name="letrero_tipo"
                      value={nuevoPedido.letrero_tipo}
                      onChange={handleChangePedido}
                    >
                      <option value="">Seleccionar...</option>
                      <option value="luminoso">Luminoso</option>
                      <option value="no_luminoso">No luminoso</option>
                      <option value="Madera">Madera</option>
                      <option value="Metal">Metal</option>
                      <option value="otro">Otro</option>
                    </select>
                  </div>
                  <div className="modal-field">
                    <label>Alto (cm)</label>
                    <input
                      type="number"
                      name="letrero_alto"
                      min="0"
                      placeholder="ej: 60"
                      value={nuevoPedido.letrero_alto}
                      onChange={handleChangePedido}
                    />
                  </div>
                  <div className="modal-field">
                    <label>Largo (cm)</label>
                    <input
                      type="number"
                      name="letrero_largo"
                      min="0"
                      placeholder="ej: 120"
                      value={nuevoPedido.letrero_largo}
                      onChange={handleChangePedido}
                    />
                  </div>
                </>
              )}

              <div className="modal-field">
                <label>Configuración</label>
                <select
                  name="configuracion"
                  value={nuevoPedido.configuracion}
                  onChange={handleChangePedido}
                >
                  <option value="">Seleccionar...</option>
                  <option value="BIDI">BIDI</option>
                  <option value="ONE WAY">ONE WAY</option>
                  <option value="otra">Otra</option>
                </select>
              </div>

              <div className="modal-field">
                <label>Fecha de entrega</label>
                <input
                  type="date"
                  name="fecha_entrega"
                  value={nuevoPedido.fecha_entrega}
                  onChange={handleChangePedido}
                />
              </div>

              <div className="modal-field modal-field-full">
                <label>Especificaciones</label>
                <textarea
                  name="especificaciones"
                  placeholder="Detalles del trabajo..."
                  value={nuevoPedido.especificaciones}
                  onChange={handleChangePedido}
                  rows={3}
                />
              </div>
            </div>

            <div className="modal-buttons">
              <button onClick={agregarPedido} className="btn-guardar">
                Guardar
              </button>
              <button
                onClick={() => {
                  setMostrarModal(false);
                  setNuevoPedido(pedidoInicial);
                  setStockDisponible(null);
                }}
                className="btn-cancelar"
              >
                Cancelar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── MODAL EDITAR PEDIDO ───────────────────────────────────── */}
      {modalEditar && pedidoEditar && (
        <div className="modal-overlay">
          <div className="modal">
            <h3>Editar Pedido — {pedidoEditar.cliente_nombre}</h3>
            <div className="modal-grid">
              <div className="modal-field">
                <label>Estado</label>
                <select
                  name="estado"
                  value={pedidoEditar.estado}
                  onChange={handleChangeEditar}
                >
                  <option value="pendiente">Pendiente</option>
                  <option value="en_diseño">En diseño</option>
                  <option value="en_impresion">En impresión</option>
                  <option value="terminado">Terminado</option>
                </select>
              </div>

              <div className="modal-field">
                <label>Prioridad</label>
                <select
                  name="prioridad"
                  value={pedidoEditar.prioridad}
                  onChange={handleChangeEditar}
                >
                  <option value="baja">Baja</option>
                  <option value="media">Media</option>
                  <option value="alta">Alta</option>
                </select>
              </div>

              <div className="modal-field">
                <label>Contacto cliente</label>
                <input
                  type="text"
                  name="cliente_contacto"
                  value={pedidoEditar.cliente_contacto || ""}
                  onChange={handleChangeEditar}
                />
              </div>

              <div className="modal-field">
                <label>Cantidad</label>
                <input
                  type="number"
                  name="cantidad"
                  min="1"
                  value={pedidoEditar.cantidad || 1}
                  onChange={handleChangeEditar}
                />
                {parseInt(pedidoEditar.cantidad) > 10 && (
                  <span className="descuento-aviso">
                    ✅ Aplica descuento por volumen
                  </span>
                )}
              </div>

              <div className="modal-field">
                <label>Precio del pedido ($)</label>
                <input
                  type="number"
                  name="precio_total"
                  min="0"
                  step="0.01"
                  value={pedidoEditar.precio_total || ""}
                  onChange={handleChangeEditar}
                />
              </div>

              <div className="modal-field">
                <label>Abono del cliente ($)</label>
                <input
                  type="number"
                  name="abono"
                  min="0"
                  step="0.01"
                  value={pedidoEditar.abono || ""}
                  onChange={handleChangeEditar}
                />
                {pedidoEditar.precio_total && (
                  <span
                    style={{
                      fontSize: "12px",
                      color: "#f59e0b",
                      marginTop: "4px",
                      display: "block",
                    }}
                  >
                    Saldo pendiente: $
                    {(
                      parseFloat(pedidoEditar.precio_total || 0) -
                      parseFloat(pedidoEditar.abono || 0)
                    ).toFixed(2)}
                  </span>
                )}
              </div>

              <div className="modal-field">
                <label>Perfil de impresión</label>
                <input
                  type="text"
                  name="perfil_impresion"
                  value={pedidoEditar.perfil_impresion || ""}
                  onChange={handleChangeEditar}
                />
              </div>

              <div className="modal-field">
                <label>Configuración</label>
                <select
                  name="configuracion"
                  value={pedidoEditar.configuracion || ""}
                  onChange={handleChangeEditar}
                >
                  <option value="">Seleccionar...</option>
                  <option value="BIDI">BIDI</option>
                  <option value="ONE WAY">ONE WAY</option>
                  <option value="otra">Otra</option>
                </select>
              </div>

              <div className="modal-field">
                <label>Fecha de entrega</label>
                <input
                  type="date"
                  name="fecha_entrega"
                  value={pedidoEditar.fecha_entrega || ""}
                  onChange={handleChangeEditar}
                />
              </div>

              <div className="modal-field modal-field-full">
                <label>Especificaciones</label>
                <textarea
                  name="especificaciones"
                  value={pedidoEditar.especificaciones || ""}
                  onChange={handleChangeEditar}
                  rows={3}
                />
              </div>

              {(pedidoEditar.pedido_materiales || []).length > 0 && (
                <div className="modal-field modal-field-full">
                  <label>Materiales del pedido</label>
                  <p>
                    {pedidoEditar.pedido_materiales
                      .map(
                        (pm) =>
                          materiales.find((m) => m.id === pm.material_id)
                            ?.nombre || "—",
                      )
                      .join(" + ")}
                  </p>
                </div>
              )}

              {!esLetreroEditar &&
                (pedidoEditar.pedido_materiales || []).length > 0 &&
                !pedidoEditar.material_descontado && (
                  <>
                    <div className="modal-field">
                      <label>Ancho (cm)</label>
                      <input
                        type="number"
                        name="ancho"
                        min="1"
                        value={pedidoEditar.ancho || ""}
                        onChange={handleChangeEditar}
                      />
                    </div>
                    <div className="modal-field">
                      <label>Largo (cm)</label>
                      <input
                        type="number"
                        name="largo"
                        min="1"
                        value={pedidoEditar.largo || ""}
                        onChange={handleChangeEditar}
                      />
                    </div>
                  </>
                )}

              {pedidoEditar.material_descontado && (
                <p className="descuento-aviso" style={{ gridColumn: "1 / -1" }}>
                  ✅ Material ya descontado del inventario ({pedidoEditar.ancho}{" "}
                  × {pedidoEditar.largo} cm)
                </p>
              )}

              <div className="modal-field modal-field-full">
                <label
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "8px",
                    cursor: "pointer",
                  }}
                >
                  <input
                    type="checkbox"
                    checked={esLetreroEditar}
                    onChange={(e) => {
                      setEsLetreroEditar(e.target.checked);
                      if (!e.target.checked)
                        setPedidoEditar({
                          ...pedidoEditar,
                          letrero_tipo: "",
                          letrero_alto: "",
                          letrero_largo: "",
                        });
                    }}
                  />
                  ¿Es letrero?
                </label>
              </div>

              {esLetreroEditar && (
                <>
                  <div className="modal-field">
                    <label>Tipo de letrero</label>
                    <select
                      name="letrero_tipo"
                      value={pedidoEditar.letrero_tipo || ""}
                      onChange={handleChangeEditar}
                    >
                      <option value="">Seleccionar...</option>
                      <option value="luminoso">Luminoso</option>
                      <option value="no_luminoso">No luminoso</option>
                      <option value="Madera">Madera</option>
                      <option value="Metal">Metal</option>
                      <option value="otro">Otro</option>
                    </select>
                  </div>
                  <div className="modal-field">
                    <label>Alto (cm)</label>
                    <input
                      type="number"
                      name="letrero_alto"
                      min="0"
                      value={pedidoEditar.letrero_alto || ""}
                      onChange={handleChangeEditar}
                    />
                  </div>
                  <div className="modal-field">
                    <label>Largo (cm)</label>
                    <input
                      type="number"
                      name="letrero_largo"
                      min="0"
                      value={pedidoEditar.letrero_largo || ""}
                      onChange={handleChangeEditar}
                    />
                  </div>
                </>
              )}
            </div>
            <div className="modal-buttons">
              <button onClick={guardarEdicion} className="btn-guardar">
                Guardar cambios
              </button>
              <button
                onClick={() => {
                  setModalEditar(false);
                  setPedidoEditar(null);
                  setEsLetreroEditar(false);
                }}
                className="btn-cancelar"
              >
                Cancelar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── MODAL VER PEDIDO ─────────────────────────────────────── */}
      {modalVerPedido && pedidoVer && (
        <div className="modal-overlay" onClick={() => setModalVerPedido(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h3>Pedido — {pedidoVer.cliente_nombre}</h3>
            <div className="modal-grid">
              <div className="modal-field">
                <label>Estado</label>
                <span
                  className="badge"
                  style={{
                    background: colorEstado(pedidoVer.estado),
                    display: "inline-block",
                  }}
                >
                  {pedidoVer.estado}
                </span>
              </div>
              <div className="modal-field">
                <label>Prioridad</label>
                <span
                  className="badge"
                  style={{
                    background: colorPrioridad(pedidoVer.prioridad),
                    display: "inline-block",
                  }}
                >
                  {pedidoVer.prioridad}
                </span>
              </div>
              <div className="modal-field">
                <label>Contacto</label>
                <p>{pedidoVer.cliente_contacto || "—"}</p>
              </div>
              <div className="modal-field">
                <label>Cantidad</label>
                <p>
                  {pedidoVer.cantidad}
                  {pedidoVer.descuento ? " ✅ (con descuento)" : ""}
                </p>
              </div>
              <div className="modal-field">
                <label>Perfil de impresión</label>
                <p>{pedidoVer.perfil_impresion || "—"}</p>
              </div>
              <div className="modal-field">
                <label>Configuración</label>
                <p>{pedidoVer.configuracion || "—"}</p>
              </div>
              <div className="modal-field">
                <label>Fecha de entrega</label>
                <p>{pedidoVer.fecha_entrega || "—"}</p>
              </div>
              <div className="modal-field">
                <label>Fecha de creación</label>
                <p>
                  {new Date(pedidoVer.created_at).toLocaleDateString("es-EC")}
                </p>
              </div>

              {/* PRECIO / ABONO / SALDO */}
              {pedidoVer.precio_total != null && (
                <>
                  <div className="modal-field">
                    <label>Precio total</label>
                    <p
                      style={{
                        color: "#22c55e",
                        fontWeight: 700,
                        fontSize: "16px",
                      }}
                    >
                      {fmt(pedidoVer.precio_total)}
                    </p>
                  </div>
                  <div className="modal-field">
                    <label>Abono</label>
                    <p style={{ color: "#4f6ef7", fontWeight: 600 }}>
                      {fmt(pedidoVer.abono)}
                    </p>
                  </div>
                  <div className="modal-field">
                    <label>Saldo pendiente</label>
                    <p
                      style={{
                        color: pedidoVer.saldo > 0 ? "#f59e0b" : "#22c55e",
                        fontWeight: 700,
                      }}
                    >
                      {fmt(pedidoVer.saldo)}
                      {pedidoVer.saldo <= 0 && " ✅ Pagado"}
                    </p>
                  </div>
                </>
              )}

              {pedidoVer.letrero_tipo && (
                <>
                  <div className="modal-field">
                    <label>Tipo de letrero</label>
                    <p>{pedidoVer.letrero_tipo}</p>
                  </div>
                  <div className="modal-field">
                    <label>Dimensiones</label>
                    <p>
                      {pedidoVer.letrero_alto ?? "?"} ×{" "}
                      {pedidoVer.letrero_largo ?? "?"} cm
                    </p>
                  </div>
                </>
              )}

              {!pedidoVer.letrero_tipo && (
                <div className="modal-field">
                  <label>Medidas (ancho × largo)</label>
                  {pedidoVer.ancho != null && pedidoVer.largo != null ? (
                    <p style={{ fontWeight: 600 }}>
                      {pedidoVer.ancho} × {pedidoVer.largo} cm
                    </p>
                  ) : (
                    <p style={{ color: "#f59e0b" }}>Sin registrar</p>
                  )}
                </div>
              )}

              {(pedidoVer.pedido_materiales || []).length > 0 && (
                <div className="modal-field">
                  <label>Materiales</label>
                  <p>
                    {pedidoVer.pedido_materiales
                      .map(
                        (pm) =>
                          materiales.find((m) => m.id === pm.material_id)
                            ?.nombre || "—",
                      )
                      .join(" + ")}
                  </p>
                </div>
              )}

              {pedidoVer.material_descontado && (
                <div className="modal-field">
                  <label>Inventario</label>
                  <p style={{ color: "#22c55e" }}>✅ Material ya descontado</p>
                </div>
              )}

              <div className="modal-field modal-field-full">
                <label>Especificaciones</label>
                <p>{pedidoVer.especificaciones || "Sin especificaciones"}</p>
              </div>
            </div>
            <div className="modal-buttons">
              <button
                className="btn-cancelar"
                onClick={() => setModalVerPedido(false)}
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── MODAL SUBIR DISEÑO ────────────────────────────────────── */}
      {mostrarModalDiseno && (
        <div className="modal-overlay">
          <div className="modal">
            <h3>Subir Diseño</h3>
            <div className="modal-grid">
              <div className="modal-field modal-field-full">
                <label>Pedido asociado</label>
                <select
                  value={pedidoIdDiseno}
                  onChange={(e) => setPedidoIdDiseno(e.target.value)}
                >
                  <option value="">Seleccionar pedido...</option>
                  {pedidos
                    .filter((p) =>
                      ["pendiente", "en_diseño", "sin_material"].includes(
                        p.estado,
                      ),
                    )
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.cliente_nombre} — {p.estado}
                      </option>
                    ))}
                </select>
              </div>

              <div className="modal-field modal-field-full">
                <label>Archivo del diseño</label>
                <input
                  type="file"
                  accept=".jpg,.jpeg,.png,.pdf,.ai,.psd,.svg"
                  onChange={handleArchivoChange}
                  className="input-file"
                />
                {archivoDis && (
                  <span
                    style={{
                      fontSize: "12px",
                      color: "#22c55e",
                      marginTop: "4px",
                    }}
                  >
                    ✅ {archivoDis.name}
                  </span>
                )}
              </div>
            </div>
            {errorSubida && (
              <p
                style={{
                  fontSize: "12px",
                  color: "#ef4444",
                  marginBottom: "12px",
                }}
              >
                ⚠️ {errorSubida}
              </p>
            )}
            <div className="modal-buttons">
              <button
                onClick={subirDiseno}
                className="btn-guardar"
                disabled={subiendoArchivo || !pedidoIdDiseno || !archivoDis}
              >
                {subiendoArchivo ? "Subiendo..." : "Subir diseño"}
              </button>
              <button
                onClick={() => {
                  setMostrarModalDiseno(false);
                  setPedidoIdDiseno("");
                  setArchivoDis(null);
                  setErrorSubida("");
                }}
                className="btn-cancelar"
              >
                Cancelar
              </button>
            </div>
          </div>
        </div>
      )}

      {pedidoValidar && (
  <ValidarPedidoChatbot
    pedido={pedidoValidar}
    materiales={materiales}
    onCerrar={() => setPedidoValidar(null)}
    onValidado={() => {
      setPedidoValidar(null);
      cargarPedidos();
      cargarMateriales();
      toast.success("Pedido validado y material descontado", {
        position: "bottom-right",
        autoClose: 5000,
        theme: "dark",
        transition: Zoom,
      });
    }}
  />
)}


      <ToastContainer
        position="bottom-right"
        autoClose={5000}
        hideProgressBar={false}
        newestOnTop={false}
        closeOnClick={false}
        rtl={false}
        pauseOnFocusLoss
        draggable
        pauseOnHover
        theme="dark"
        transition={Zoom}
      />
      {mostrarPerfil && (
        <PerfilModal
          usuario={usuario}
          perfil={perfil}
          onClose={() => setMostrarPerfil(false)}
          onUsuarioActualizado={(nuevoUsuario) => {
            setPerfil((prev) => ({ ...prev, usuario: nuevoUsuario }));
          }}
        />
      )}
      <ChatbotWidget usuario={usuario} rol="diseñador" />
    </div>
  );
};

export default DashboardDisenador;
