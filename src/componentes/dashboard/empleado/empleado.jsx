import { useState, useEffect } from "react";
import { supabase } from "../../../supabase/supabaseClient";
import { useNavigate } from "react-router-dom";
import BotonReactivarBot from "../comunes/botonreactivar";
import Calculadora from "../diseñador/calculadora/calculadora";
import Contabilidad from "../contabilidad/contabilidad";
import "./empleado.css";
import "react-toastify/dist/ReactToastify.css";
import { ToastContainer, toast, Zoom } from "react-toastify";
import HomeDashboard from "../inicio/HomeDashboard";
import PerfilModal from "../perfil/PerfilModal";
import "../perfil/PerfilModal.css";
import ChatbotWidget from "../../chatbot/ChatbotWidget";
import BuscarOrdenar from "../comunes/BuscarOrdenar";
import AgregarPedido from "../comunes/AgregarPedido";
import { useFiltroLista, filtrarYOrdenar } from "../comunes/listaUtils";
import {
  tipoMat,
  formatoDisponible,
  consumoMaterial,
} from "../../../utils/materiales.js";
const validarTelefono = (valor) =>
  /^[0-9+\-\s]{7,15}$/.test((valor || "").trim());

const DashboardEmpleado = () => {
  const [seccion, setSeccion] = useState("inicio");
  const filtro = useFiltroLista(seccion);
  const [pedidos, setPedidos] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [mostrarModal, setMostrarModal] = useState(false);
  const navigate = useNavigate();
  const [materiales, setMateriales] = useState([]);
  const [mostrarModalMaterial, setMostrarModalMaterial] = useState(false);
  const [materialReportar, setMaterialReportar] = useState(null);
  const [descripcionReporte, setDescripcionReporte] = useState("");
  const [stockDisponible, setStockDisponible] = useState(null);
  const [usuario, setUsuario] = useState(null);
  const [modalVerPedido, setModalVerPedido] = useState(false);
  const [pedidoVer, setPedidoVer] = useState(null);
  const [procesando, setProcesando] = useState(false);
  const [mostrarPerfil, setMostrarPerfil] = useState(false);
  const [perfil, setPerfil] = useState(null);
  const [sidebarColapsado, setSidebarColapsado] = useState(false);
  const [nombreUsuario, setNombreUsuario] = useState("");
  const [notificaciones, setNotificaciones] = useState([]);
  const [mostrarNotif, setMostrarNotif] = useState(false);

  const materialInicial = {
    nombre: "",
    tipo_material: "",
    subtipo: "",
    ancho: "",
    largo: "",
    grosor: "",
    stock: "",
    unidad: "metros",
    estado: "disponible",
    conLaminado: false,
    laminado_id: "",
  };

  const [nuevoMaterial, setNuevoMaterial] = useState(materialInicial);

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
    estado: "pendiente",
    material_id: "",
    esLetrero: false,
    letrero_tipo: "",
    letrero_alto: "",
    letrero_largo: "",
    precio_total: "",
    abono: "",
    ancho: "",
    largo: "",
    conLaminado: false,
    laminado_id: "",
    vinil_id: "",
  };

  const [nuevoPedido, setNuevoPedido] = useState(pedidoInicial);

  useEffect(() => {
    cargarPedidos();
    cargarMateriales();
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

  // ─── CARGA ───────────────────────────────────────────────────────────

  const cargarPedidos = async () => {
    setCargando(true);
    const { data, error } = await supabase
      .from("pedidos")
      .select("*, disenos(*), pedido_materiales(material_id, cantidad)")
      .neq("estado", "terminado")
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

  const cambiarsesion = async () => {
    await supabase.auth.signOut();
    navigate("/login");
  };

  const cerrarSesion = async () => {
    await supabase.auth.signOut();
    navigate("/");
  };

  // ─── HELPERS ─────────────────────────────────────────────────────────

  const fmt = (n) => `$${Number(n || 0).toFixed(2)}`;

  const descargarDiseno = async (diseno, pedido = pedidoVer) => {
    if (!diseno.hash_archivo) {
      return alert("No se encontró el archivo para descargar.");
    }

    const { data, error } = await supabase.storage
      .from("disenos")
      .download(diseno.hash_archivo);
    if (error) return alert("No se pudo descargar: " + error.message);

    const ext = diseno.hash_archivo.split(".").pop();
    const nombre = (pedido?.cliente_nombre || "diseno").replace(
      /[^\w-]+/g,
      "_",
    );
    const url = URL.createObjectURL(data);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${nombre}.${ext}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const colorEstado = (estado) => {
    const colores = {
      pendiente: "#f59e0b",
      en_diseño: "#4f6ef7",
      aprobado: "#22c55e",
      en_impresion: "#f97316",
      sin_material: "#ef4444",
      terminado: "#64748b",
    };
    return colores[estado] || "#ffffff";
  };

  const colorPrioridad = (prioridad) => {
    const colores = { alta: "#ef4444", media: "#f59e0b", baja: "#22c55e" };
    return colores[prioridad] || "#ffffff";
  };

  // ─── PEDIDOS ─────────────────────────────────────────────────────────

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

    if (nuevoPedido.descuento_pct > 0 && pedidoCreado) {
      await supabase.from("historial").insert({
        entidad: "pedido",
        entidad_id: pedidoCreado.id,
        accion: "descuento_aplicado",
        usuario_id: userData.user.id,
        datos: JSON.stringify({
          porcentaje: nuevoPedido.descuento_pct,
          motivo: nuevoPedido.descuento_motivo,
          subtotal: nuevoPedido.descuento_subtotal,
          total: nuevoPedido.precio_total,
        }),
      });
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

const finalizarPedido = async (pedido) => {
  if (!pedido.validado) {
    alert("Este pedido no puede finalizarse: aún no ha sido validado.");
    return;
  }
  const confirmar = window.confirm(
    `¿Finalizar el pedido de "${pedido.cliente_nombre}"?\n\nEsto eliminará el archivo de diseño del storage y ocultará el pedido de esta vista.`,
  );
  if (!confirmar) return;

  setProcesando(true);
  try {
    // 1. Primero finalizar. Si falla, no se borra nada.
    const { error: errPedido } = await supabase.rpc("finalizar_pedido", {
      p_pedido_id: pedido.id,
    });
    if (errPedido) throw errPedido;

    // 2. Después limpiar los archivos
    const rutas = (pedido.disenos || [])
      .map((d) => d.hash_archivo)
      .filter(Boolean);

    if (rutas.length > 0) {
      const { error: errStorage } = await supabase.storage
        .from("disenos")
        .remove(rutas);

      if (errStorage) {
        console.warn("No se pudo eliminar del bucket:", errStorage.message);
      } else {
        const { error: errDiseno } = await supabase
          .from("disenos")
          .update({ archivo_url: null })
          .eq("pedido_id", pedido.id);
        if (errDiseno) console.warn("disenos:", errDiseno.message);
      }
    }

    // 3. Historial
    const { error: errHistorial } = await supabase.from("historial").insert({
      entidad: "pedido",
      entidad_id: pedido.id,
      accion: "terminado",
      usuario_id: usuario?.id,
      datos: JSON.stringify({
        cliente_nombre: pedido.cliente_nombre,
        nota: "Pedido terminado por empleado.",
      }),
    });
    if (errHistorial) console.error("Historial:", errHistorial.message);

    toast.success("Pedido finalizado", { position: "bottom-right", theme: "dark" });
    cargarPedidos();
    cargarNotificaciones();
  } catch (e) {
    console.error("Error al finalizar pedido:", e);
    alert("No se pudo finalizar: " + e.message);
  } finally {
    setProcesando(false);
  }
};

  const verificarStock = async (materialId) => {
    if (!materialId) {
      setStockDisponible(null);
      return;
    }
    const { data } = await supabase
      .from("materiales")
      .select(
        "stock, nombre, unidad, estado, area_disponible_cm2, ancho, largo, tipo_material",
      )
      .eq("id", materialId)
      .single();
    if (data) setStockDisponible(data);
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

  // ─── MATERIALES ──────────────────────────────────────────────────────

  const handleChangeMaterial = (e) => {
    const { name, value } = e.target;
    if (name === "tipo_material") {
      let defaults = {};
      if (value === "lona" || value === "vinil" || value === "laminacion") {
        defaults = { largo: 50, unidad: "metros" };
      } else if (value === "pvc" || value === "acrilico") {
        defaults = { largo: 200, ancho: 150, unidad: "cm" };
      }
      setNuevoMaterial({ ...nuevoMaterial, [name]: value, ...defaults });
      return;
    }
    setNuevoMaterial({ ...nuevoMaterial, [name]: value });
  };

  const agregarMaterial = async () => {
    if (
      !nuevoMaterial.nombre ||
      !nuevoMaterial.tipo_material ||
      !nuevoMaterial.stock
    )
      return;

    const { error } = await supabase.from("materiales").insert({
      nombre: nuevoMaterial.nombre.toUpperCase(),
      tipo_material: nuevoMaterial.tipo_material.toUpperCase(),
      subtipo: nuevoMaterial.subtipo
        ? nuevoMaterial.subtipo.toUpperCase()
        : null,
      ancho: nuevoMaterial.ancho ? parseFloat(nuevoMaterial.ancho) : null,
      largo: nuevoMaterial.largo ? parseFloat(nuevoMaterial.largo) : null,
      grosor: nuevoMaterial.grosor ? parseFloat(nuevoMaterial.grosor) : null,
      stock: parseFloat(nuevoMaterial.stock),
      unidad: nuevoMaterial.unidad,
      estado: nuevoMaterial.estado,
    });

    if (!error) {
      setMostrarModalMaterial(false);
      setNuevoMaterial(materialInicial);
      cargarMateriales();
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

  const guardarReporteMaterial = async () => {
    const descripcion = descripcionReporte.trim();
    if (!descripcion) {
      alert("Describe el error del material.");
      return;
    }
    if (!usuario?.id) {
      alert("No se pudo identificar al usuario. Vuelve a iniciar sesión.");
      return;
    }

    const { error } = await supabase.from("reportes_material").insert({
      material_id: materialReportar.id,
      usuario_id: usuario.id,
      descripcion,
    });
    if (error) {
      console.error("Error al reportar material:", error.message);
      alert("No se pudo guardar el reporte: " + error.message);
      return;
    }

    setMaterialReportar(null);
    setDescripcionReporte("");
    toast.success("Reporte enviado.", { position: "bottom-right", theme: "dark" });
  };

  const validarPedido = async (pedido) => {
    const { error } = await supabase.rpc("validar_pedido", {
      p_pedido_id: pedido.id,
    });
    if (error) {
      console.error("Error al validar pedido:", error.message);
      alert("No se pudo validar el pedido: " + error.message);
      return;
    }
    cargarPedidos();
  };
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

  const abrirVerPedido = (pedido) => {
    setPedidoVer(pedido);
    setModalVerPedido(true);
  };

  const abrirDesdeNotificacion = async (notif) => {
    setMostrarNotif(false);
    const { data, error } = await supabase
      .from("pedidos")
      .select("*, disenos(*)")
      .eq("id", notif.id)
      .single();

    if (!error && data) {
      setPedidoVer(data);
      setModalVerPedido(true);
    }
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
  const materialesVista = filtrarYOrdenar(
    materiales,
    "materiales",
    filtro.q,
    filtro.orden,
  );

  // ─── RENDER ──────────────────────────────────────────────────────────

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
          <span>Taller</span>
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
            className={`nav-item ${seccion === "materiales" ? "active" : ""}`}
            onClick={() => setSeccion("materiales")}
            title="Materiales"
          >
            <img src="/iconos/materiales.svg" alt="" className="nav-icon" />
            <span className="nav-text">Materiales</span>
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
                ? "Pedidos en Producción"
                : seccion === "materiales"
                  ? "Materiales"
                  : seccion === "contabilidad"
                    ? "Contabilidad"
                    : "Calculadora"}
          </h1>
          <div className="header-right">
            {["pedidos", "materiales"].includes(seccion) && (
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
            {seccion === "materiales" && (
              <button
                className="btn-nuevo"
                onClick={() => setMostrarModalMaterial(true)}
              >
                + Nuevo Material
              </button>
            )}

            <div className="topbar-campana-wrap">
              <button
                className="btn-campana"
                onClick={() => setMostrarNotif(!mostrarNotif)}
              >
                <img src="/iconos/campasna.svg" alt="" className="nav-icon" />

                {notificaciones.length > 0 && (
                  <span className="campana-badge">{notificaciones.length}</span>
                )}
              </button>

              {mostrarNotif && (
                <div className="notif-dropdown">
                  <p className="notif-dropdown-titulo">
                    Entregas próximas (3 días)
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
          {seccion === "inicio" && (
            <HomeDashboard usuario={usuario} rol="empleado" />
          )}
          {seccion === "pedidos" && (
            <div className="seccion">
              {cargando ? (
                <p className="texto-secondary">Cargando pedidos...</p>
              ) : pedidos.length === 0 ? (
                <p className="texto-secondary">No hay pedidos activos.</p>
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
                        <th>Cantidad</th>
                        <th>Perfil</th>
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
                          <td>{pedido.cantidad}</td>
                          <td>{pedido.perfil_impresion || "—"}</td>
                          <td>{pedido.fecha_entrega || "—"}</td>
                          <td>
                            <div
                              style={{
                                display: "flex",
                                gap: "6px",
                                flexWrap: "wrap",
                              }}
                            >
                              <button
                                className="btn-accion"
                                onClick={() => {
                                  setPedidoVer(pedido);
                                  setModalVerPedido(true);
                                }}
                              >
                                Ver
                              </button>
                              {(pedido.disenos || [])
                                .filter((diseno) => diseno.hash_archivo)
                                .map((diseno, index, disenos) => (
                                  <button
                                    key={diseno.id}
                                    type="button"
                                    className="btn-accion"
                                    onClick={() =>
                                      descargarDiseno(diseno, pedido)
                                    }
                                  >
                                    {disenos.length > 1
                                      ? `Descargar ${index + 1}`
                                      : "Descargar"}
                                  </button>
                                ))}
                              <button
                                className="btn-finalizar"
                                disabled={procesando}
                                onClick={() => finalizarPedido(pedido)}
                              >
                                ✓ Finalizar
                              </button>

                              {!pedido.validado && (
                                <button
                                  className="btn-accion"
                                  onClick={() => validarPedido(pedido)}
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

          {/* SECCIÓN MATERIALES */}
          {seccion === "materiales" && (
            <div className="seccion">
              {materiales.length === 0 ? (
                <p className="texto-secondary">
                  No hay materiales registrados aún.
                </p>
              ) : materialesVista.length === 0 ? (
                <p className="texto-secondary">
                  No se encontraron materiales con “{filtro.q}”.
                </p>
              ) : (
                <div className="tabla-wrapper">
                  <table className="tabla">
                    <thead>
                      <tr>
                        <th>Marca del Material</th>
                        <th>Tipo</th>
                        <th>Ancho</th>
                        <th>Largo</th>
                        <th>Grosor</th>
                        <th>Stock</th>
                        <th>Disponible</th>
                        <th>Subtipo</th>
                        <th>Estado</th>
                        <th>Acciones</th>
                      </tr>
                    </thead>
                    <tbody>
                      {materialesVista.map((mat) => (
                        <tr key={mat.id}>
                          <td>{mat.nombre}</td>
                          <td>{mat.tipo_material}</td>
                          <td>{mat.ancho ? `${mat.ancho} cm` : "—"}</td>
                          <td>{mat.largo ? `${mat.largo} m` : "—"}</td>
                          <td>{mat.grosor ? `${mat.grosor} mm` : "—"}</td>
                          <td>{mat.stock}</td>
                          <td style={{ fontWeight: 600 }}>
                            {formatoDisponible(mat)}
                          </td>
                          <td>{mat.subtipo || "—"}</td>
                          <td>
                            <span
                              className="badge"
                              style={{
                                background:
                                  mat.estado === "disponible"
                                    ? "#22c55e"
                                    : mat.estado === "bajo_stock"
                                      ? "#f59e0b"
                                      : "#ef4444",
                              }}
                            >
                              {mat.estado}
                            </span>
                          </td>
                          <td>
                            <div style={{ display: "flex", gap: "8px" }}>
                              <button
                                className="btn-accion"
                                onClick={() => {
                                  setMaterialReportar(mat);
                                  setDescripcionReporte("");
                                }}
                              >
                                Reportar error
                              </button>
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

      {/* ── MODAL VER PEDIDO ─────────────────────────────────────────── */}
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
              {pedidoVer.especificaciones && (
                <div className="modal-field modal-field-full">
                  <label>Especificaciones</label>
                  <p style={{ whiteSpace: "pre-wrap" }}>
                    {pedidoVer.especificaciones}
                  </p>
                </div>
              )}

              {pedidoVer.disenos && pedidoVer.disenos.length > 0 && (
                <div className="modal-field modal-field-full">
                  <label>Diseño</label>
                  {pedidoVer.disenos.map((d) => (
                    <div
                      key={d.id}
                      style={{
                        marginTop: "6px",
                        display: "flex",
                        alignItems: "center",
                        gap: "8px",
                      }}
                    >
                      {d.archivo_url ? (
                        <a
                          href={d.archivo_url}
                          target="_blank"
                          rel="noreferrer"
                          style={{ color: "#4f6ef7", fontSize: "13px" }}
                        >
                          Ver archivo ↗
                        </a>
                      ) : !d.hash_archivo ? (
                        <span style={{ color: "#64748b", fontSize: "13px" }}>
                          Sin archivo / ya eliminado
                        </span>
                      ) : null}
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div className="modal-buttons">
              <button
                onClick={() => setModalVerPedido(false)}
                className="btn-cancelar"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── MODAL NUEVO PEDIDO ───────────────────────────────────────── */}
      {mostrarModal && (
        <AgregarPedido
          nuevoPedido={nuevoPedido}
          setNuevoPedido={setNuevoPedido}
          materiales={materiales}
          puedeDescontar={true}
          onGuardar={agregarPedido}
          onCancelar={() => {
            setMostrarModal(false);
            setNuevoPedido(pedidoInicial);
            setStockDisponible(null);
          }}
        />
      )}

      {/* ── MODAL NUEVO MATERIAL ─────────────────────────────────────── */}
      {mostrarModalMaterial && (
        <div className="modal-overlay">
          <div className="modal">
            <h3>Nuevo Material</h3>
            <div className="modal-grid">
              <div className="modal-field">
                <label>Nombre</label>
                <input
                  type="text"
                  name="nombre"
                  placeholder="Ej: Lona front"
                  value={nuevoMaterial.nombre}
                  onChange={handleChangeMaterial}
                />
              </div>

              <div className="modal-field">
                <label>Tipo de material</label>
                <select
                  name="tipo_material"
                  value={nuevoMaterial.tipo_material}
                  onChange={handleChangeMaterial}
                >
                  <option value="">Seleccionar...</option>
                  <option value="lona">Lona</option>
                  <option value="lona_translucida">Lona Translúcida</option>
                  <option value="vinil">Vinil</option>
                  <option value="pvc">PVC</option>
                  <option value="acrilico">Acrílico</option>
                  <option value="laminacion">Laminación</option>
                </select>
              </div>

              {(nuevoMaterial.tipo_material === "lona" ||
                nuevoMaterial.tipo_material === "lona_translucida" ||
                nuevoMaterial.tipo_material === "vinil" ||
                nuevoMaterial.tipo_material === "laminacion") && (
                <div className="modal-field">
                  <label>Ancho (cm)</label>
                  <select
                    name="ancho"
                    value={nuevoMaterial.ancho}
                    onChange={handleChangeMaterial}
                  >
                    <option value="">Seleccionar...</option>
                    {nuevoMaterial.tipo_material === "vinil" ||
                    nuevoMaterial.tipo_material === "laminacion" ? (
                      <>
                        <option value="127">127 cm</option>
                        <option value="152">152 cm</option>
                        <option value="165">165 cm</option>
                      </>
                    ) : (
                      <>
                        <option value="85">85 cm</option>
                        <option value="110">110 cm</option>
                        <option value="160">160 cm</option>
                      </>
                    )}
                  </select>
                </div>
              )}

              {(nuevoMaterial.tipo_material === "pvc" ||
                nuevoMaterial.tipo_material === "acrilico") && (
                <div className="modal-field">
                  <label>Grosor (mm)</label>
                  <select
                    name="grosor"
                    value={nuevoMaterial.grosor}
                    onChange={handleChangeMaterial}
                  >
                    <option value="">Seleccionar...</option>
                    <option value="2">2 mm</option>
                    <option value="3">3 mm</option>
                    {nuevoMaterial.tipo_material === "pvc" && (
                      <option value="4">4 mm</option>
                    )}
                  </select>
                </div>
              )}

              {(nuevoMaterial.tipo_material === "lona" ||
                nuevoMaterial.tipo_material === "lona_translucida" ||
                nuevoMaterial.tipo_material === "vinil" ||
                nuevoMaterial.tipo_material === "laminacion") && (
                <div className="modal-field">
                  <label>Rollos disponibles</label>
                  <input
                    type="number"
                    name="stock"
                    min="0"
                    placeholder="Cantidad"
                    value={nuevoMaterial.stock}
                    onChange={handleChangeMaterial}
                  />
                </div>
              )}

              {(nuevoMaterial.tipo_material === "pvc" ||
                nuevoMaterial.tipo_material === "acrilico") && (
                <div className="modal-field">
                  <label>Planchas disponibles</label>
                  <input
                    type="number"
                    name="stock"
                    min="0"
                    placeholder="Cantidad"
                    value={nuevoMaterial.stock}
                    onChange={handleChangeMaterial}
                  />
                </div>
              )}

              {(nuevoMaterial.tipo_material === "vinil" ||
                nuevoMaterial.tipo_material === "laminacion") && (
                <div className="modal-field">
                  <label>Subtipo</label>
                  <select
                    name="subtipo"
                    value={nuevoMaterial.subtipo || ""}
                    onChange={handleChangeMaterial}
                  >
                    <option value="">Seleccionar...</option>
                    <option value="brillo">Brillo</option>
                    <option value="mate">Mate</option>
                  </select>
                </div>
              )}

              <div className="modal-field">
                <label>Estado</label>
                <select
                  name="estado"
                  value={nuevoMaterial.estado}
                  onChange={handleChangeMaterial}
                >
                  <option value="disponible">Disponible</option>
                  <option value="bajo_stock">Bajo stock</option>
                  <option value="agotado">Agotado</option>
                </select>
              </div>
            </div>
            <div className="modal-buttons">
              <button onClick={agregarMaterial} className="btn-guardar">
                Guardar
              </button>

              <button
                onClick={() => {
                  setMostrarModalMaterial(false);
                  setNuevoMaterial(materialInicial);
                }}
                className="btn-cancelar"
              >
                Cancelar
              </button>
            </div>
          </div>
        </div>
      )}

      {materialReportar && (
        <div
          className="modal-overlay"
          onClick={() => setMaterialReportar(null)}
        >
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h3>Reportar error — {materialReportar.nombre}</h3>
            <div className="modal-field">
              <label htmlFor="descripcion-reporte">Descripción</label>
              <textarea
                id="descripcion-reporte"
                value={descripcionReporte}
                onChange={(e) => setDescripcionReporte(e.target.value)}
                rows={4}
                maxLength={2000}
                required
              />
            </div>
            <div className="modal-buttons">
              <button onClick={guardarReporteMaterial} className="btn-guardar">
                Enviar reporte
              </button>
              <button
                onClick={() => setMaterialReportar(null)}
                className="btn-cancelar"
              >
                Cancelar
              </button>
            </div>
          </div>
        </div>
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
      <ChatbotWidget usuario={usuario} rol="empleado" />
    </div>
  );
};

export default DashboardEmpleado;
