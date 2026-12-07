// src/config/precios.js
// ─────────────────────────────────────────────────────────────
// ÚNICO lugar para cambiar precios y descuentos del formulario
// "Nuevo pedido". Precios en USD por m².
//   sin: precio sin laminado
//   con: precio con laminado (solo si el material admite laminado)
// Las claves deben coincidir con materiales.tipo_material.
// ─────────────────────────────────────────────────────────────
export const PRECIOS_M2 = {
  lona:             { label: "Lona",             sin: 12 },
  lona_translucida: { label: "Lona translúcida", sin: 15 },
  vinil:            { label: "Vinil",            sin: 12, con: 15 },
  pvc:              { label: "PVC",              sin: 15, con: 18 },
  acrilico:         { label: "Acrílico",         sin: 18 },
}

// Porcentajes que el diseñador puede aplicar sobre el precio total
export const DESCUENTOS = [5, 10, 15]

export const precioM2 = (tipo, conLaminado) => {
  const p = PRECIOS_M2[tipo]
  if (!p) return 0
  return conLaminado && p.con != null ? p.con : p.sin
}
