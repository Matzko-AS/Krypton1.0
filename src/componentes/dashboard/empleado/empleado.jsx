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
  const [modalEditar, setModalEditar] = useState(false);
  const [pedidoEditar, setPedidoEditar] = useState(null);
  const navigate = useNavigate();
  const [materiales, setMateriales] = useState([]);
  const [mostrarModalMaterial, setMostrarModalMaterial] = useState(false);
  const [modalEditarMaterial, setModalEditarMaterial] = useState(false);
  const [materialEditar, setMaterialEditar] = useState(null);
  const [stockDisponible, setStockDisponible] = useState(null);
  const [usuario, setUsuario] = useState(null);
  const [modalVerPedido, setModalVerPedido] = useState(false);
  const [pedidoVer, setPedidoVer] = useState(null);
  const [procesando, setProcesando] = useState(false);
  const [esLetreroEditar, setEsLetreroEditar] = useState(false);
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
      .in("estado", ["en_impresion"])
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
      ? "pendiente"
      : todoAlcanza
        ? "pendiente"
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
        "El número de teléfono del cliente es obligatorio y debe ser válido (10 dígitos).",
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

  const eliminarPedido = async (pedido) => {
    const confirmar = window.confirm(
      "¿Estás seguro de que quieres eliminar este pedido?",
    );
    if (!confirmar) return;

    setProcesando(true);
    try {
      const disenos = pedido.disenos || [];
      for (const diseno of disenos) {
        if (diseno.hash_archivo) {
          await supabase.storage.from("disenos").remove([diseno.hash_archivo]);
        }
      }
      if (disenos.length > 0) {
        await supabase.from("disenos").delete().eq("pedido_id", pedido.id);
      }
      const { error } = await supabase
        .from("pedidos")
        .delete()
        .eq("id", pedido.id);
      if (error) throw error;
      cargarPedidos();
    } catch (e) {
      console.error("Error al eliminar pedido:", e.message);
      alert("Ocurrió un error al eliminar el pedido.");
    } finally {
      setProcesando(false);
    }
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
      const disenos = pedido.disenos || [];
      for (const diseno of disenos) {
        if (diseno.hash_archivo) {
          const { error: errStorage } = await supabase.storage
            .from("disenos")
            .remove([diseno.hash_archivo]);
          if (errStorage)
            console.warn(
              "No se pudo eliminar archivo del bucket:",
              errStorage.message,
            );
        }
      }
      if (disenos.length > 0) {
        const { error: errDiseno } = await supabase
          .from("disenos")
          .update({ archivo_url: null })
          .eq("pedido_id", pedido.id);
        if (errDiseno) throw errDiseno;
      }
      const { error: errPedido } = await supabase
        .from("pedidos")
        .update({ estado: "terminado" })
        .eq("id", pedido.id);
      if (errPedido) throw errPedido;

      // 4. Registrar en historial
      const { error: errHistorial } = await supabase.from("historial").insert({
        entidad: "pedido",
        entidad_id: pedido.id,
        accion: "terminado",
        usuario_id: usuario?.id,
        datos: JSON.stringify({
          cliente_nombre: pedido.cliente_nombre,
          nota: "Pedido terminado por empleado. Archivos de diseño eliminados del bucket.",
        }),
      });
      if (errHistorial)
        console.error("Error guardando historial:", errHistorial.message);
      cargarPedidos();
    } catch (e) {
      console.error("Error al finalizar pedido:", e.message);
      alert("Ocurrió un error al finalizar el pedido.");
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

  const abrirEditarMaterial = (material) => {
    setMaterialEditar({ ...material });
    setModalEditarMaterial(true);
  };

  const handleChangeEditarMaterial = (e) => {
    const { name, value } = e.target;
    setMaterialEditar({ ...materialEditar, [name]: value });
  };

  const guardarEdicionMaterial = async () => {
    const { error } = await supabase
      .from("materiales")
      .update({
        nombre: materialEditar.nombre.toUpperCase(),
        tipo_material: materialEditar.tipo_material.toUpperCase(),
        subtipo: materialEditar.subtipo
          ? materialEditar.subtipo.toUpperCase()
          : null,
        ancho: materialEditar.ancho ? parseFloat(materialEditar.ancho) : null,
        largo: materialEditar.largo ? parseFloat(materialEditar.largo) : null,
        grosor: materialEditar.grosor
          ? parseFloat(materialEditar.grosor)
          : null,
        stock: parseFloat(materialEditar.stock),
        unidad: materialEditar.unidad,
        estado: materialEditar.estado,
      })
      .eq("id", materialEditar.id);

    if (!error) {
      setModalEditarMaterial(false);
      setMaterialEditar(null);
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
      cargarMateriales();
    } else {
      console.error(error.message);
    }
  };

  const eliminarMaterial = async (id) => {
    const confirmar = window.confirm(
      "¿Estás seguro de que quieres eliminar este material?",
    );
    if (!confirmar) return;

    // Verificar si tiene pedidos asociados
    const { data: pedidosAsociados } = await supabase
      .from("pedido_materiales")
      .select("id")
      .eq("material_id", id)
      .limit(1);

    if (pedidosAsociados && pedidosAsociados.length > 0) {
      // Tiene pedidos vinculados — marcar como agotado en vez de eliminar
      const { error: errUpdate } = await supabase
        .from("materiales")
        .update({ estado: "agotado" })
        .eq("id", id);

      if (!errUpdate) {
        cargarMateriales();
      } else {
        console.error("Error al marcar agotado:", errUpdate.message);
        alert("No se pudo actualizar el material.");
      }
      return;
    }

    // Sin pedidos asociados — eliminar normalmente
    const { error: errDelete } = await supabase
      .from("materiales")
      .delete()
      .eq("id", id);

    if (!errDelete) {
      cargarMateriales();
    } else {
      console.error("Error al eliminar:", errDelete.message);
      alert("No se pudo eliminar el material.");
    }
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
                <p className="texto-secondary">No hay pedidos en producción.</p>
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
                              <button
                                className="btn-accion"
                                onClick={() => abrirEditar(pedido)}
                              >
                                Editar
                              </button>
                              <button
                                className="btn-eliminar"
                                disabled={procesando}
                                onClick={() => eliminarPedido(pedido)}
                              >
                                Eliminar
                              </button>
                              <button
                                className="btn-finalizar"
                                disabled={procesando}
                                onClick={() => finalizarPedido(pedido)}
                              >
                                ✓ Finalizar
                              </button>
                              {pedido.whatsapp_jid && (
                                <BotonReactivarBot jid={pedido.whatsapp_jid} />
                              )}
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
                        <th>Opciones</th>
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
                                onClick={() => abrirEditarMaterial(mat)}
                              >
                                Editar
                              </button>
                              <button
                                className="btn-eliminar"
                                onClick={() => eliminarMaterial(mat.id)}
                              >
                                Eliminar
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
                      ) : (
                        <span style={{ color: "#64748b", fontSize: "13px" }}>
                          Sin archivo / ya eliminado
                        </span>
                      )}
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

      {/* ── MODAL EDITAR PEDIDO ──────────────────────────────────────── */}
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
                  <option value="sin_material">Sin material</option>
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

              <div className="modal-field modal-field-full">
                <label
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "8px",
                    cursor: "pointer",
                  }}
                >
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
                    <p
                      className="descuento-aviso"
                      style={{ gridColumn: "1 / -1" }}
                    >
                      ✅ Material ya descontado del inventario (
                      {pedidoEditar.ancho} × {pedidoEditar.largo} cm)
                    </p>
                  )}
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

      {/* ── MODAL EDITAR MATERIAL ────────────────────────────────────── */}
      {modalEditarMaterial && materialEditar && (
        <div className="modal-overlay">
          <div className="modal">
            <h3>Editar Material — {materialEditar.nombre}</h3>
            <div className="modal-grid">
              <div className="modal-field">
                <label>Nombre</label>
                <input
                  type="text"
                  name="nombre"
                  value={materialEditar.nombre}
                  onChange={handleChangeEditarMaterial}
                />
              </div>

              <div className="modal-field">
                <label>Tipo de material</label>
                <select
                  name="tipo_material"
                  value={materialEditar.tipo_material}
                  onChange={handleChangeEditarMaterial}
                >
                  <option value="lona">Lona</option>
                  <option value="lona_translucida">Lona Translúcida</option>
                  <option value="vinil">Vinil</option>
                  <option value="pvc">PVC</option>
                  <option value="acrilico">Acrílico</option>
                  <option value="laminacion">Laminación</option>
                </select>
              </div>

              <div className="modal-field">
                <label>Ancho (cm)</label>
                <input
                  type="number"
                  name="ancho"
                  value={materialEditar.ancho || ""}
                  onChange={handleChangeEditarMaterial}
                />
              </div>

              <div className="modal-field">
                <label>Largo</label>
                <input
                  type="number"
                  name="largo"
                  value={materialEditar.largo || ""}
                  onChange={handleChangeEditarMaterial}
                />
              </div>

              <div className="modal-field">
                <label>Grosor (mm)</label>
                <input
                  type="number"
                  name="grosor"
                  value={materialEditar.grosor || ""}
                  onChange={handleChangeEditarMaterial}
                />
              </div>

              <div className="modal-field">
                <label>Stock</label>
                <input
                  type="number"
                  name="stock"
                  min="0"
                  value={materialEditar.stock}
                  onChange={handleChangeEditarMaterial}
                />
              </div>

              <div className="modal-field">
                <label>Estado</label>
                <select
                  name="estado"
                  value={materialEditar.estado}
                  onChange={handleChangeEditarMaterial}
                >
                  <option value="disponible">Disponible</option>
                  <option value="bajo_stock">Bajo stock</option>
                  <option value="agotado">Agotado</option>
                </select>
              </div>

              {(materialEditar.tipo_material === "vinil" ||
                materialEditar.tipo_material === "laminacion") && (
                <div className="modal-field">
                  <label>Subtipo</label>
                  <select
                    name="subtipo"
                    value={materialEditar.subtipo || ""}
                    onChange={handleChangeEditarMaterial}
                  >
                    <option value="">Seleccionar...</option>
                    <option value="brillo">Brillo</option>
                    <option value="mate">Mate</option>
                  </select>
                </div>
              )}
            </div>
            <div className="modal-buttons">
              <button onClick={guardarEdicionMaterial} className="btn-guardar">
                Guardar cambios
              </button>
              <button
                onClick={() => {
                  setModalEditarMaterial(false);
                  setMaterialEditar(null);
                }}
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
