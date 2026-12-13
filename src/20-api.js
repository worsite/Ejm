/* ===== 20 · Capa de datos: toda consulta a Supabase pasa por aquí ===== */
const PAGINA = 1000; // Supabase devuelve como máximo 1000 filas por consulta: se pide por tandas
async function todos(hacer) {
  const out = [];
  for (let i = 0; ; i += PAGINA) {
    const { data, error } = await hacer(i, i + PAGINA - 1);
    if (error) throw error;
    out.push(...data);
    if (data.length < PAGINA) return out;
  }
}
const ok = ({ data, error }) => { if (error) throw error; return data; };
const DON_SEL = "*, registrador:profiles!donaciones_registrado_por_fkey(nombre), revisor:profiles!donaciones_revisado_por_fkey(nombre), donacion_items(*)";

const api = {
  donaciones: () => todos((a, z) => sb.from("donaciones").select(DON_SEL).order("fecha", { ascending: false }).order("created_at", { ascending: false }).order("id").range(a, z)),
  donacionesRecientes: n => sb.from("donaciones").select(DON_SEL).order("created_at", { ascending: false }).limit(n).then(ok),
  donacion: id => sb.from("donaciones").select(DON_SEL).eq("id", id).maybeSingle().then(ok),
  duplicada: (f, monto, nombre) => sb.from("donaciones").select("id").eq("fecha", f).eq("monto", monto).eq("donante_nombre", nombre).limit(1).then(ok),
  guardar: p => sb.rpc("guardar_donacion", { p }).then(ok),
  confirmar: id => sb.rpc("confirmar_donacion", { p_id: id }).then(ok),
  rechazar: (id, m) => sb.rpc("rechazar_donacion", { p_id: id, p_motivo: m }).then(ok),
  anular: (id, m) => sb.rpc("anular_donacion", { p_id: id, p_motivo: m }).then(ok),
  eliminar: id => sb.from("donaciones").delete().eq("id", id).then(ok),
  pendientes: () => sb.from("donaciones").select("id", { count: "exact", head: true }).eq("estado", "pendiente").then(r => { if (r.error) throw r.error; return r.count || 0; }),
  cuentasPendientes: () => sb.from("profiles").select("id", { count: "exact", head: true }).eq("activo", false).then(r => r.count || 0),

  tesoreria: (d1, d2) => todos((a, z) => { let q = sb.from("movimientos_tesoreria").select("*"); if (d1) q = q.gte("fecha", d1); if (d2) q = q.lte("fecha", d2); return q.order("fecha", { ascending: false }).order("created_at", { ascending: false }).order("id").range(a, z); }),
  nuevoMovTes: row => sb.from("movimientos_tesoreria").insert(row).then(ok),
  borrarMovTes: id => sb.from("movimientos_tesoreria").delete().eq("id", id).then(ok),

  stock: () => todos((a, z) => sb.from("inventario_stock").select("*").order("nombre").order("id").range(a, z)),
  movInv: (d1, d2, limite) => todos((a, z) => { let q = sb.from("movimientos_inventario").select("*, item:items_inventario(nombre,unidad)"); if (d1) q = q.gte("fecha", d1); if (d2) q = q.lte("fecha", d2); q = q.order("fecha", { ascending: false }).order("created_at", { ascending: false }).order("id"); return limite ? q.limit(limite) : q.range(a, z); }),
  nuevoItem: row => sb.from("items_inventario").insert(row).select("id").single().then(ok),
  editarItem: (id, row) => sb.from("items_inventario").update(row).eq("id", id).then(ok),
  nuevoMovInv: row => sb.from("movimientos_inventario").insert(row).then(ok),

  perfiles: () => sb.from("profiles").select("*").order("created_at").then(ok),
  editarPerfil: (id, cambios) => sb.from("profiles").update(cambios).eq("id", id).then(ok),
  historial: () => sb.from("auditoria").select("*").order("created_at", { ascending: false }).limit(300).then(ok),

  async subir(file) {
    if (!file || !file.size || LOCAL) return null;
    const path = `${me.id}/${Date.now()}-${file.name.replace(/[^\w.\-]+/g, "_")}`;
    const { error } = await sb.storage.from("comprobantes").upload(path, file, { contentType: file.type });
    if (error) throw error; return path;
  },
  async url(path) { if (!path) return null; const { data } = await sb.storage.from("comprobantes").createSignedUrl(path, 300); return data ? data.signedUrl : null; }
};
