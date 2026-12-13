/* Fundación MT · Red de Apoyo — Inventario y Tesorería (archivo generado por build.py: no editar, editar src/) */
(() => {
"use strict";
/* ===== 00 · Utilidades, constantes y configuración ===== */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const cop = n => new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", maximumFractionDigits: 0 }).format(Number(n) || 0);
const num = n => new Intl.NumberFormat("es-CO", { maximumFractionDigits: 2 }).format(Number(n) || 0);
const hoy = () => new Date().toLocaleDateString("en-CA");
const fdate = d => { if (!d) return ""; const [y, m, dd] = String(d).slice(0, 10).split("-"); return `${dd}/${m}/${y}`; };
const fdt = d => d ? new Date(d).toLocaleString("es-CO", { dateStyle: "short", timeStyle: "short" }) : "";
const mesActual = () => hoy().slice(0, 7);
const suma = (a, f) => a.reduce((s, x) => s + (+f(x) || 0), 0);

const CATEGORIAS = ["Alimentos", "Ropa y calzado", "Aseo e higiene", "Medicamentos", "Útiles escolares", "Muebles", "Electrodomésticos", "Juguetes", "Otros"];
const METODOS = ["Transferencia", "Efectivo", "Nequi", "Daviplata", "Consignación", "Tarjeta", "Otro"];
const CAT_TES = ["Donación", "Ayudas entregadas", "Alimentación", "Transporte", "Servicios", "Eventos", "Administrativo", "Otros"];
const ESTADOS = { pendiente: "Pendiente", confirmada: "Confirmada", rechazada: "Rechazada", anulada: "Anulada" };
const UNIDADES = ["unidades", "kg", "libras", "litros", "cajas", "paquetes", "bolsas", "pares", "frascos"];

const ICONS = {
  home: '<path d="M3 11l9-8 9 8"/><path d="M5 10v10h14V10"/>',
  heart: '<path d="M12 21s-8-5.2-8-11a4.5 4.5 0 018-2.8A4.5 4.5 0 0120 10c0 5.8-8 11-8 11z"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  check: '<path d="M4 12l5 5 11-11"/>',
  box: '<path d="M3 7l9-4 9 4-9 4-9-4z"/><path d="M3 7v10l9 4 9-4V7"/><path d="M12 11v10"/>',
  coins: '<circle cx="9" cy="9" r="6"/><path d="M15.5 6.3A6 6 0 0121 12a6 6 0 01-8 5.6"/><path d="M9 7v4M7.5 9h3"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6"/><path d="M16 4.6a3.5 3.5 0 010 6.8M18 14.4c2.2.7 3.5 2.6 3.5 5.6"/>',
  sheet: '<path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5M9 13h7M9 17h7M9 9h2"/>',
  out: '<path d="M10 4H5v16h5M15 8l4 4-4 4M19 12H9"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
  clip: '<path d="M20 11l-8.5 8.5a5 5 0 01-7-7L13 4a3.5 3.5 0 015 5l-8.5 8.5a2 2 0 01-3-3L14 7"/>',
  down: '<path d="M12 4v11M7 11l5 5 5-5M5 20h14"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>',
  history: '<path d="M3 12a9 9 0 109-9 9 9 0 00-6.4 2.7L3 8"/><path d="M3 3v5h5M12 7v5l3 2"/>',
  more: '<circle cx="5" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="19" cy="12" r="1.4"/>',
  alert: '<path d="M12 3l10 18H2z"/><path d="M12 10v5M12 18v.5"/>'
};
const ic = n => `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">${ICONS[n] || ""}</svg>`;

/* Configuración: config.js manda; si está vacío se usa lo guardado en el navegador */
const _MC = window.MT_CONFIG || {};
const _vacio = c => !c.SUPABASE_URL || !c.SUPABASE_ANON_KEY || /TU-PROYECTO|TU-ANON/.test(c.SUPABASE_URL + c.SUPABASE_ANON_KEY);
const CFG = (() => {
  if (!_vacio(_MC)) return _MC;
  try { const l = JSON.parse(localStorage.getItem("mt_cfg") || "null"); if (l && !_vacio(l)) return l; } catch (e) {}
  return _MC;
})();
const configurado = !_vacio(CFG);
const LOCAL = _MC.SIN_USUARIO === true;
const LOGO = window.MT_LOGO || "assets/logo.webp";
const LOCAL_ME = { id: "local-admin", nombre: "Administrador (sin usuario)", email: "", rol: "admin", activo: true, created_at: new Date().toISOString() };

let sb = null, me = null;
const app = $("#app");
const isAdmin = () => !!me && me.rol === "admin";

function errMsg(e) {
  const m = (e && (e.message || e.error_description)) || String(e);
  if (/Invalid login/i.test(m)) return "Correo o contraseña incorrectos.";
  if (/already registered/i.test(m)) return "Ese correo ya tiene una cuenta.";
  if (/row-level security|permission denied/i.test(m)) return "No tienes permiso para esta acción.";
  if (/JWT|expired/i.test(m)) return "Tu sesión venció. Vuelve a ingresar.";
  if (/Failed to fetch|NetworkError|Load failed/i.test(m)) return "Sin conexión con el servidor. Revisa tu internet e inténtalo de nuevo.";
  if (/Could not find the (table|function)|schema cache/i.test(m)) return "Falta actualizar la base de datos: ejecuta de nuevo el archivo schema.sql en Supabase.";
  return m;
}


/* ===== 05 · Componentes de interfaz: avisos, modales, confirmaciones ===== */
function toast(msg, kind = "ok") {
  let box = $(".toasts");
  if (!box) { box = document.createElement("div"); box.className = "toasts"; box.setAttribute("role", "status"); box.setAttribute("aria-live", "polite"); document.body.appendChild(box); }
  const t = document.createElement("div"); t.className = "toast " + kind; t.textContent = msg; box.appendChild(t);
  setTimeout(() => t.remove(), kind === "err" ? 7000 : 3500);
}

/* Ejecuta una acción deshabilitando el botón y mostrando el error si falla */
async function run(btn, fn) {
  if (btn) btn.disabled = true;
  try { return await fn(); }
  catch (e) { console.error(e); toast(errMsg(e), "err"); if (/JWT|expired/i.test(e?.message || "") && sb && !LOCAL) sb.auth.signOut(); }
  finally { if (btn && btn.isConnected) btn.disabled = false; }
}

let _foco = null;
function openModal(title, html, { wide } = {}) {
  closeModal();
  _foco = document.activeElement;
  const o = document.createElement("div"); o.className = "overlay"; o.id = "modal";
  o.innerHTML = `<div class="modal" role="dialog" aria-modal="true" aria-labelledby="mt"${wide ? ' style="width:min(820px,100%)"' : ""}>
    <header><h2 id="mt">${esc(title)}</h2><button class="x" data-close aria-label="Cerrar">${ic("x")}</button></header><div id="mbody">${html}</div></div>`;
  document.body.appendChild(o);
  o.addEventListener("mousedown", e => { if (e.target === o) closeModal(); });
  $("[data-close]", o).onclick = closeModal;
  $$("[data-close2]", o).forEach(b => b.onclick = closeModal);
  const f = $("input:not([type=hidden]),select,textarea", o); (f || $("[data-close]", o)).focus();
  return o;
}
function closeModal() {
  const o = $("#modal"); if (!o) return;
  o.remove(); if (_foco && _foco.isConnected) _foco.focus(); _foco = null;
}
document.addEventListener("keydown", e => {
  if (e.key === "Escape") { if ($("#ask")) $("#ask [data-no]").click(); else closeModal(); }
  if (e.key === "Tab") { // el foco no se escapa del modal abierto
    const o = $("#ask") || $("#modal"); if (!o) return;
    const f = $$("a[href],button:not([disabled]),input:not([disabled]),select,textarea", o).filter(x => x.offsetParent !== null);
    if (!f.length) return; const a = f[0], z = f[f.length - 1];
    if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); }
    else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
  }
});

/* Confirmación propia (reemplaza confirm()). Con `campo` pide además un texto obligatorio. */
function ask({ titulo, msg = "", ok = "Aceptar", peligro = false, campo = null }) {
  return new Promise(res => {
    $("#ask")?.remove();
    const o = document.createElement("div"); o.className = "overlay"; o.id = "ask"; o.style.zIndex = 70;
    o.innerHTML = `<div class="modal" role="alertdialog" aria-modal="true" aria-labelledby="at" style="width:min(460px,100%)">
      <h2 id="at" style="margin-bottom:10px">${esc(titulo)}</h2>${msg ? `<div class="muted" style="margin-bottom:14px">${msg}</div>` : ""}
      ${campo ? `<label class="f">${esc(campo)}<textarea class="in" id="ask-t" maxlength="300"></textarea></label>` : ""}
      <div class="foot"><button class="btn ghost" data-no>Cancelar</button><button class="btn ${peligro ? "bad" : "gold"}" data-si>${esc(ok)}</button></div></div>`;
    document.body.appendChild(o);
    const fin = v => { o.remove(); res(v); };
    $("[data-no]", o).onclick = () => fin(null);
    $("[data-si]", o).onclick = () => {
      if (campo) { const t = $("#ask-t", o).value.trim(); if (!t) { $("#ask-t", o).focus(); return toast("Escribe el motivo", "err"); } return fin(t); }
      fin(true);
    };
    (campo ? $("#ask-t", o) : $("[data-si]", o)).focus();
  });
}

const opts = (arr, sel) => arr.map(o => `<option ${o === sel ? "selected" : ""}>${esc(o)}</option>`).join("");
const chip = e => `<span class="chip ${e}">${ESTADOS[e] || e}</span>`;
const empty = (msg, accion = "") => `<div class="empty"><img src="${LOGO}" alt="">${msg}${accion ? `<div style="margin-top:14px">${accion}</div>` : ""}</div>`;
const aviso = () => LOCAL ? `<div class="note" role="note" style="margin-bottom:16px"><b>Modo sin usuario.</b> Los datos se guardan solo en este navegador (no en Supabase) y los comprobantes no se conservan.</div>` : "";
const top = () => aviso() + `<div class="mtop"><img src="${LOGO}" alt=""><b>FUNDACIÓN MT</b></div>`;
const head = (t, sub, actions = "") => `${top()}<div class="head"><div><h1>${t}</h1>${sub ? `<p>${sub}</p>` : ""}</div><div class="actions">${actions}</div></div>`;
const hint = txt => `<p class="small muted" style="margin-top:6px">${txt}</p>`;

/* Lista larga: muestra por tandas con "Mostrar más" */
function paginar(el, filas, pintarFila, { tam = 50, envolver = h => h } = {}) {
  let n = tam;
  const dib = () => {
    el.innerHTML = envolver(filas.slice(0, n).map(pintarFila).join("")) +
      (filas.length > n ? `<div style="text-align:center;margin-top:14px"><button class="btn" data-mas>Mostrar más (${filas.length - n} restantes)</button></div>` : "");
    const b = $("[data-mas]", el); if (b) b.onclick = () => { n += tam; dib(); };
    el.dispatchEvent(new CustomEvent("pintado", { bubbles: true }));
  };
  dib();
}


/* ===== 10 · Modo sin usuario: base de datos local que imita a Supabase ===== */
function localClient() {
  const KEY = "mt_local_v1";
  let DB = {}; try { DB = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) {}
  ["donaciones", "donacion_items", "items_inventario", "movimientos_inventario", "movimientos_tesoreria"].forEach(t => DB[t] = DB[t] || []);
  DB.profiles = [LOCAL_ME];
  const save = () => localStorage.setItem(KEY, JSON.stringify(DB));
  const uid = () => (crypto.randomUUID ? crypto.randomUUID() : "id" + Date.now() + Math.random().toString(36).slice(2));
  const ahora = () => new Date().toISOString();
  const igual = (a, b) => String(a).toLowerCase() === String(b).toLowerCase();
  const stockDe = id => suma(DB.movimientos_inventario.filter(m => m.item_id === id), m => m.tipo === "entrada" ? m.cantidad : -m.cantidad);
  const base = t => t === "inventario_stock" ? DB.items_inventario.map(i => ({ ...i, stock: stockDe(i.id) })) : (DB[t] || []);
  const embed = (t, r) => {
    r = { ...r };
    if (t === "donaciones") {
      r.registrador = DB.profiles.find(p => p.id === r.registrado_por) || null;
      r.revisor = DB.profiles.find(p => p.id === r.revisado_por) || null;
      r.donacion_items = DB.donacion_items.filter(i => i.donacion_id === r.id);
    }
    if (t === "movimientos_inventario") { const i = DB.items_inventario.find(x => x.id === r.item_id); r.item = i ? { nombre: i.nombre, unidad: i.unidad } : null; }
    return r;
  };
  const nuevo = (t, r) => {
    const o = { id: uid(), created_at: ahora(), ...r };
    if (t === "donaciones") Object.assign(o, { estado: "pendiente", fecha: r.fecha || hoy(), registrado_por: me.id, revisado_por: null, revisado_at: null, motivo_rechazo: null });
    if (t === "items_inventario") {
      o.stock_minimo = r.stock_minimo || 0;
      if (DB.items_inventario.some(i => igual(i.nombre, o.nombre) && igual(i.unidad, o.unidad))) throw new Error("Ya existe ese artículo con esa unidad");
    }
    if (t === "movimientos_inventario") {
      o.fecha = r.fecha || hoy();
      if (o.tipo === "salida" && +o.cantidad > stockDe(o.item_id)) throw new Error(`Stock insuficiente: disponible ${stockDe(o.item_id)}, solicitado ${o.cantidad}`);
    }
    if (t === "movimientos_tesoreria") o.fecha = r.fecha || hoy();
    return o;
  };

  /* Constructor de consultas con la misma forma que supabase-js */
  function q(t) {
    let op = "select", payload = null, filtros = [], orden = [], lim = null, rango = null, head = false, uno = null;
    const b = {
      select(c, o) { if (o && o.head) head = true; return b; },
      insert(p) { op = "insert"; payload = p; return b; }, update(p) { op = "update"; payload = p; return b; }, delete() { op = "delete"; return b; },
      eq(k, v) { filtros.push(r => r[k] === v); return b; }, gte(k, v) { filtros.push(r => r[k] >= v); return b; }, lte(k, v) { filtros.push(r => r[k] <= v); return b; },
      order(k, o) { orden.push([k, o && o.ascending === false ? -1 : 1]); return b; },
      limit(n) { lim = n; return b; }, range(a, z) { rango = [a, z]; return b; },
      single() { uno = "single"; return b; }, maybeSingle() { uno = "maybe"; return b; },
      then(res, rej) { return Promise.resolve().then(exec).then(res, rej); }
    };
    function exec() {
      try {
        let rows;
        if (op === "insert") { rows = (Array.isArray(payload) ? payload : [payload]).map(r => nuevo(t, r)); DB[t].push(...rows); }
        else if (op === "update") { rows = DB[t].filter(r => filtros.every(f => f(r))); rows.forEach(r => Object.assign(r, payload)); }
        else if (op === "delete") {
          rows = DB[t].filter(r => filtros.every(f => f(r)));
          const ids = rows.map(r => r.id);
          if (t === "donaciones" && rows.some(r => r.estado === "confirmada")) throw new Error("Las donaciones confirmadas se anulan, no se eliminan");
          DB[t] = DB[t].filter(r => !ids.includes(r.id));
          if (t === "donaciones") DB.donacion_items = DB.donacion_items.filter(i => !ids.includes(i.donacion_id));
          rows = [];
        } else rows = base(t).filter(r => filtros.every(f => f(r))).map(r => embed(t, r));
        if (op !== "select") save();
        if (orden.length) rows.sort((a, c) => { for (const [k, d] of orden) { if (a[k] > c[k]) return d; if (a[k] < c[k]) return -d; } return 0; });
        const total = rows.length;
        if (rango) rows = rows.slice(rango[0], rango[1] + 1);
        else if (op === "select" && !head) rows = rows.slice(0, 1000); // igual que Supabase: tope de 1000 filas por consulta
        if (lim) rows = rows.slice(0, lim);
        if (head) return { data: null, count: total, error: null };
        if (uno === "single") return rows[0] ? { data: rows[0], error: null } : { data: null, error: new Error("No encontrado") };
        if (uno === "maybe") return { data: rows[0] || null, error: null };
        return { data: rows, count: total, error: null };
      } catch (e) { return { data: null, error: e }; }
    }
    return b;
  }

  /* Funciones del servidor (mismas reglas que schema.sql) */
  const R = {
    guardar_donacion({ p }) {
      if (!String(p.donante_nombre || "").trim()) throw new Error("Escribe el nombre del donante");
      let d = p.id ? DB.donaciones.find(x => x.id === p.id) : null;
      if (p.id && !d) throw new Error("Donación no encontrada");
      if (d && d.estado !== "pendiente") throw new Error("Solo se pueden editar donaciones pendientes");
      const tipo = d ? d.tipo : p.tipo;
      if (tipo === "monetaria" && !(+p.monto > 0)) throw new Error("El monto debe ser mayor a 0");
      if (tipo === "fisica" && !(p.items || []).length) throw new Error("Agrega al menos un artículo");
      if (tipo === "fisica" && p.items.some(i => !String(i.nombre || "").trim() || !(+i.cantidad > 0))) throw new Error("Cada artículo necesita nombre y cantidad mayor a 0");
      const mon = tipo === "monetaria";
      const campos = { fecha: p.fecha || hoy(), donante_nombre: p.donante_nombre.trim(), donante_contacto: p.donante_contacto || null, descripcion: p.descripcion || null,
        monto: mon ? +p.monto : null, metodo_pago: mon ? p.metodo_pago || null : null, referencia: mon ? p.referencia || null : null };
      if (d) { Object.assign(d, campos); DB.donacion_items = DB.donacion_items.filter(i => i.donacion_id !== d.id); }
      else { d = nuevo("donaciones", { tipo, comprobante_path: p.comprobante_path || null, ...campos }); DB.donaciones.push(d); }
      if (!mon) p.items.forEach(i => DB.donacion_items.push({ id: uid(), donacion_id: d.id, nombre: i.nombre.trim(), categoria: i.categoria || "Otros", cantidad: +i.cantidad, unidad: (i.unidad || "unidades").trim(), valor_estimado: i.valor_estimado == null ? null : +i.valor_estimado }));
      return d.id;
    },
    confirmar_donacion({ p_id }) {
      const d = DB.donaciones.find(x => x.id === p_id); if (!d) throw new Error("Donación no encontrada"); if (d.estado !== "pendiente") throw new Error("Esta donación ya fue revisada");
      Object.assign(d, { estado: "confirmada", revisado_por: me.id, revisado_at: ahora(), motivo_rechazo: null });
      if (d.tipo === "monetaria") DB.movimientos_tesoreria.push(nuevo("movimientos_tesoreria", { tipo: "ingreso", fecha: d.fecha, concepto: "Donación de " + d.donante_nombre, categoria: "Donación", monto: d.monto, metodo: d.metodo_pago, referencia: d.referencia, donacion_id: d.id, created_by: me.id }));
      else DB.donacion_items.filter(i => i.donacion_id === d.id).forEach(it => {
        let item = DB.items_inventario.find(i => igual(i.nombre, it.nombre) && igual(i.unidad, it.unidad));
        if (!item) { item = nuevo("items_inventario", { nombre: it.nombre, categoria: it.categoria, unidad: it.unidad }); DB.items_inventario.push(item); }
        DB.movimientos_inventario.push(nuevo("movimientos_inventario", { item_id: item.id, tipo: "entrada", cantidad: +it.cantidad, motivo: "Donación de " + d.donante_nombre, donacion_id: d.id, fecha: d.fecha, created_by: me.id }));
      });
    },
    rechazar_donacion({ p_id, p_motivo }) {
      const d = DB.donaciones.find(x => x.id === p_id); if (!d || d.estado !== "pendiente") throw new Error("La donación no existe o ya fue revisada");
      Object.assign(d, { estado: "rechazada", revisado_por: me.id, revisado_at: ahora(), motivo_rechazo: p_motivo });
    },
    anular_donacion({ p_id, p_motivo }) {
      if (!String(p_motivo || "").trim()) throw new Error("Escribe el motivo de la anulación");
      const d = DB.donaciones.find(x => x.id === p_id); if (!d) throw new Error("Donación no encontrada");
      if (d.estado !== "confirmada") throw new Error("Solo se pueden anular donaciones confirmadas");
      const movs = DB.movimientos_inventario.filter(m => m.donacion_id === p_id);
      for (const id of new Set(movs.map(m => m.item_id))) {
        const quedaria = stockDe(id) - suma(movs.filter(m => m.item_id === id), m => m.cantidad);
        if (quedaria < 0) { const it = DB.items_inventario.find(i => i.id === id); throw new Error(`No se puede anular: parte de "${it.nombre}" ya fue entregada (el stock quedaría en ${quedaria})`); }
      }
      DB.movimientos_inventario = DB.movimientos_inventario.filter(m => m.donacion_id !== p_id);
      DB.movimientos_tesoreria = DB.movimientos_tesoreria.filter(m => m.donacion_id !== p_id);
      Object.assign(d, { estado: "anulada", motivo_rechazo: p_motivo.trim(), revisado_por: me.id, revisado_at: ahora() });
    }
  };
  const rpc = async (fn, a) => { try { const data = R[fn](a); save(); return { data: data ?? null, error: null }; } catch (e) { return { data: null, error: e }; } };

  return {
    auth: { signOut: async () => {}, getSession: async () => ({ data: { session: null } }), onAuthStateChange() {} },
    from: q, rpc,
    storage: { from: () => ({ upload: async () => ({ error: null }), createSignedUrl: async () => ({ data: null }) }) }
  };
}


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


/* ===== 30 · Acceso: configuración, ingreso, registro y cuentas pendientes ===== */
async function cargarPerfil(user) {
  const { data, error } = await sb.from("profiles").select("*").eq("id", user.id).maybeSingle();
  if (error) return pantallaAuth(errMsg(error));
  if (!data) return pantallaAuth("Tu cuenta no tiene perfil. Ejecuta el archivo schema.sql completo en Supabase y vuelve a ingresar.");
  me = data;
  if (!me.activo) return pantallaPendiente();
  shell(); route();
}

function pantallaConfig() {
  app.innerHTML = `<div class="auth"><div class="authbox"><img class="logo" src="${LOGO}" alt="Fundación MT Red de Apoyo">
    <div class="card"><h2>Conectar la base de datos</h2>
    <p class="muted small" style="margin:8px 0 0">Pega los datos de tu proyecto de Supabase (Project Settings → API). Usa solo la clave <b>pública</b> (anon / publishable).</p>
    <form id="fc" class="grid" style="margin-top:14px" novalidate>
      <label class="f">Project URL<input class="in" name="url" placeholder="https://xxxx.supabase.co" required></label>
      <label class="f">Clave pública<input class="in" name="key" placeholder="sb_publishable_… o eyJ…" required></label>
      <button class="btn gold" type="submit">Guardar y continuar</button></form></div></div></div>`;
  $("#fc").onsubmit = e => {
    e.preventDefault(); const f = new FormData(e.target), u = f.get("url").trim().replace(/\/+$/, ""), k = f.get("key").trim();
    if (!/^https:\/\/.+\..+/.test(u) || k.length < 20) return toast("Revisa la URL y la clave", "err");
    if (/service_role|secret/i.test(k)) return toast("Esa es una clave privada. Usa solo la clave pública.", "err");
    localStorage.setItem("mt_cfg", JSON.stringify({ SUPABASE_URL: u, SUPABASE_ANON_KEY: k })); location.reload();
  };
}

function pantallaSinLibreria() {
  app.innerHTML = `<div class="auth"><div class="authbox"><img class="logo" src="${LOGO}" alt="Fundación MT"><div class="card">
    <h2>No se pudo cargar el sistema</h2><p class="muted" style="margin:10px 0 16px">Faltan componentes que se descargan de internet. Revisa tu conexión y vuelve a intentarlo.</p>
    <button class="btn gold" onclick="location.reload()">Reintentar</button></div></div></div>`;
}

function pantallaAuth(aviso) {
  let modo = "in";
  const pintar = (msg, tipo) => {
    app.innerHTML = `<div class="auth"><div class="authbox">
      <img class="logo" src="${LOGO}" alt="Fundación MT Red de Apoyo">
      <h1>Inventario y Tesorería</h1><p class="muted" style="margin-top:6px">Acceso para el equipo de la fundación</p>
      <div class="card">
        <div class="seg" role="group" aria-label="Modo"><button type="button" data-m="in" aria-pressed="${modo === "in"}">Ingresar</button><button type="button" data-m="up" aria-pressed="${modo === "up"}">Crear cuenta</button></div>
        ${msg ? `<div class="note ${tipo === "err" ? "err" : ""}" role="alert" style="margin-top:14px">${esc(msg)}</div>` : ""}
        <form id="fa" novalidate>
          ${modo === "up" ? `<label class="f">Nombre completo<input class="in" name="nombre" autocomplete="name" required></label>` : ""}
          <label class="f">Correo<input class="in" type="email" name="email" autocomplete="email" required></label>
          <label class="f">Contraseña<input class="in" type="password" name="pass" autocomplete="${modo === "in" ? "current-password" : "new-password"}" minlength="6" required></label>
          <button class="btn gold" type="submit">${modo === "in" ? "Ingresar" : "Crear cuenta"}</button>
          ${modo === "up" ? `<p class="muted small">Tu cuenta quedará pendiente hasta que el administrador la apruebe.</p>` : ""}
        </form></div></div></div>`;
    $$("[data-m]").forEach(b => b.onclick = () => { modo = b.dataset.m; pintar(); });
    $("#fa").onsubmit = async e => {
      e.preventDefault();
      const f = new FormData(e.target), email = f.get("email").trim(), pass = f.get("pass"), nombre = (f.get("nombre") || "").trim();
      if (!email || pass.length < 6 || (modo === "up" && !nombre)) return pintar("Completa todos los campos (contraseña de mínimo 6 caracteres).", "err");
      e.target.querySelector("button[type=submit]").disabled = true;
      try {
        if (modo === "in") {
          const { data, error } = await sb.auth.signInWithPassword({ email, password: pass });
          if (error) throw error; await cargarPerfil(data.user);
        } else {
          const { data, error } = await sb.auth.signUp({ email, password: pass, options: { data: { nombre } } });
          if (error) throw error;
          if (data.session) await cargarPerfil(data.user);
          else { modo = "in"; pintar("Cuenta creada. Revisa tu correo para confirmarla y luego ingresa.", "ok"); }
        }
      } catch (er) { pintar(errMsg(er), "err"); }
    };
  };
  pintar(aviso, aviso ? "err" : "ok");
}

function pantallaPendiente() {
  app.innerHTML = `<div class="auth"><div class="authbox"><img class="logo" src="${LOGO}" alt="Fundación MT">
    <div class="card"><h2>Cuenta pendiente de aprobación</h2>
    <p class="muted" style="margin:10px 0 16px">Hola ${esc(me.nombre)}. El administrador debe activar tu cuenta antes de que puedas registrar donaciones.</p>
    <div class="actions"><button class="btn" id="re">Ya me aprobaron, revisar</button><button class="btn ghost" id="lo">Salir</button></div></div></div></div>`;
  $("#lo").onclick = () => sb.auth.signOut();
  $("#re").onclick = async () => { const { data: { user } } = await sb.auth.getUser(); cargarPerfil(user); };
}


/* ===== 40 · Estructura de la app y navegación ===== */
const NAV = [ // [ruta, etiqueta, icono, soloAdmin, enBarraMovil(admin)]
  ["resumen", "Resumen", "home", false, true],
  ["donaciones", "Donaciones", "heart", false, false],
  ["nueva", "Registrar", "plus", false, false],
  ["por-confirmar", "Confirmar", "check", true, true],
  ["inventario", "Inventario", "box", true, true],
  ["tesoreria", "Tesorería", "coins", true, true],
  ["equipo", "Equipo", "users", true, false],
  ["historial", "Historial", "history", true, false],
  ["exportar", "Excel", "sheet", true, false]
];
const navItems = () => NAV.filter(i => (!i[3] || isAdmin()) && !(i[0] === "historial" && LOCAL));

function shell() {
  const items = navItems();
  const link = i => `<a href="#/${i[0]}" data-r="${i[0]}">${ic(i[2])}<span>${i[1]}</span>${i[0] === "por-confirmar" ? `<span class="badge hide" id="bdg">0</span>` : ""}</a>`;
  const movil = isAdmin() ? items.filter(i => i[4]) : items;
  const hayMas = isAdmin();
  app.innerHTML = `<div class="layout">
    <aside class="side"><div class="brand"><img src="${LOGO}" alt=""><div><b>FUNDACIÓN MT</b><span>Red de Apoyo</span></div></div>
      <nav class="nav" aria-label="Principal">${items.map(link).join("")}</nav>
      <div class="me"><b>${esc(me.nombre)}</b><span class="small muted">${isAdmin() ? "Administrador" : "Colaborador"}</span><button class="btn sm ghost" data-act="salir">${ic("out")}${LOCAL ? "Borrar datos" : "Salir"}</button></div></aside>
    <main id="view" tabindex="-1"></main>
    <nav class="bottom" aria-label="Principal">${movil.map(link).join("")}${hayMas ? `<button class="mas" data-act="mas" aria-haspopup="dialog">${ic("more")}<span>Más</span></button>` : `<button class="mas" data-act="salir">${ic("out")}<span>Salir</span></button>`}</nav></div>`;
  actualizarBadge();
}

document.addEventListener("click", async e => {
  const b = e.target.closest("[data-act]"); if (!b) return;
  if (b.dataset.act === "salir") {
    if (!LOCAL) return sb.auth.signOut();
    if (await ask({ titulo: "¿Borrar todos los datos?", msg: "Se eliminarán las donaciones, el inventario y la tesorería guardados en este navegador. No se puede deshacer.", ok: "Borrar todo", peligro: true })) { localStorage.removeItem("mt_local_v1"); location.reload(); }
  }
  if (b.dataset.act === "mas") {
    const extra = navItems().filter(i => !i[4]);
    const o = openModal("Más opciones", `<div class="list">${extra.map(i => `<a class="row" href="#/${i[0]}" style="grid-template-columns:44px 1fr;text-decoration:none;color:inherit"><div class="ico">${ic(i[2])}</div><div class="t">${i[1]}</div></a>`).join("")}
      <button class="row" data-act="salir" style="grid-template-columns:44px 1fr"><div class="ico">${ic("out")}</div><div class="t">${LOCAL ? "Borrar datos" : "Salir"}</div></button></div>`);
    $$("a.row", o).forEach(a => a.addEventListener("click", closeModal));
  }
});

async function actualizarBadge() {
  if (!isAdmin()) return;
  try { const n = await api.pendientes(); $$("#bdg").forEach(x => { x.textContent = n; x.classList.toggle("hide", !n); }); } catch (e) { /* el aviso es opcional */ }
}

/* ---------- Rutas ---------- */
let _ruta = 0;
const go = h => { if (location.hash === "#/" + h) route(); else location.hash = "#/" + h; };
async function route() {
  if (!me || !me.activo) return;
  const raw = (location.hash.replace(/^#\//, "") || "resumen").split("?")[0];
  let [r, arg] = raw.split("/");
  const visible = navItems().some(i => i[0] === r) || r === "editar";
  if (!VISTAS[r] || !visible) { r = "resumen"; arg = null; }
  const activa = r === "editar" ? "donaciones" : r;
  $$("[data-r]").forEach(a => a.setAttribute("aria-current", a.dataset.r === activa ? "page" : "false"));
  const root = $("#view"); if (!root) return;
  const mio = ++_ruta;
  const ctx = { arg, root, viejo: () => mio !== _ruta, pintar(html) { if (mio !== _ruta) return false; root.innerHTML = html; return true; } };
  root.innerHTML = `<p class="muted" role="status">Cargando…</p>`;
  window.scrollTo(0, 0);
  try { await VISTAS[r](ctx); actualizarBadge(); }
  catch (e) { console.error(e); ctx.pintar(`${top()}<div class="note err" role="alert">No se pudo cargar: ${esc(errMsg(e))}<div style="margin-top:10px"><button class="btn sm" onclick="location.reload()">Reintentar</button></div></div>`); }
}
window.addEventListener("hashchange", route);


/* ===== 50 · Resumen ===== */
const pasos = `<ol class="steps" aria-label="Cómo funciona">
  <li><b>1. Registras</b><span>Anota la donación con sus datos y el soporte.</span></li>
  <li><b>2. El administrador revisa</b><span>La confirma o la rechaza con un motivo.</span></li>
  <li><b>3. Queda en los libros</b><span>Al confirmarse suma a tesorería o al inventario.</span></li>
</ol>`;

async function vResumen(ctx) {
  if (!isAdmin()) {
    const ds = await api.donaciones();
    const c = e => ds.filter(d => d.estado === e).length;
    ctx.pintar(head(`Hola, ${esc(me.nombre.split(" ")[0])}`, "Registra las donaciones que recibes. El administrador las revisa y confirma.", `<a class="btn gold" href="#/nueva">${ic("plus")}Registrar donación</a>`) + pasos +
      `<div class="kpis"><div class="kpi"><div class="l">Registradas</div><div class="v">${ds.length}</div></div>
       <div class="kpi"><div class="l">Pendientes</div><div class="v">${c("pendiente")}</div><div class="s">Esperando al administrador</div></div>
       <div class="kpi"><div class="l">Confirmadas</div><div class="v">${c("confirmada")}</div></div>
       <div class="kpi"><div class="l">Rechazadas</div><div class="v">${c("rechazada")}</div><div class="s">${c("rechazada") ? "Abre cada una para ver el motivo" : ""}</div></div></div>
       <h2 style="margin:20px 0 12px">Mis últimas donaciones</h2><div id="lst"></div>`);
    pintarLista($("#lst", ctx.root), ds.slice(0, 6), { vacio: empty("Aún no has registrado donaciones.", `<a class="btn gold" href="#/nueva">${ic("plus")}Registrar la primera</a>`) });
    return;
  }
  const [tes, stock, recientes, pend, cuentas] = await Promise.all([api.tesoreria(), api.stock(), api.donacionesRecientes(6), api.pendientes(), api.cuentasPendientes()]);
  if (ctx.viejo()) return;
  const ing = suma(tes.filter(t => t.tipo === "ingreso"), t => t.monto), egr = suma(tes.filter(t => t.tipo === "egreso"), t => t.monto);
  const mes = mesActual(), delMes = t => t.fecha.startsWith(mes);
  const ingMes = suma(tes.filter(t => t.tipo === "ingreso" && delMes(t)), t => t.monto), egrMes = suma(tes.filter(t => t.tipo === "egreso" && delMes(t)), t => t.monto);
  const bajos = stock.filter(s => +s.stock_minimo > 0 && +s.stock <= +s.stock_minimo);
  const conStock = stock.filter(s => +s.stock > 0).length;

  const meses = []; const d0 = new Date(); d0.setDate(1);
  for (let i = 5; i >= 0; i--) meses.push(new Date(d0.getFullYear(), d0.getMonth() - i, 1).toLocaleDateString("en-CA").slice(0, 7));
  const serie = meses.map(m => ({ m, i: suma(tes.filter(t => t.tipo === "ingreso" && t.fecha.startsWith(m)), t => t.monto), e: suma(tes.filter(t => t.tipo === "egreso" && t.fecha.startsWith(m)), t => t.monto) }));
  const max = Math.max(1, ...serie.flatMap(s => [s.i, s.e]));
  const nm = m => new Date(m + "-15").toLocaleDateString("es-CO", { month: "short" });
  const barras = serie.map((s, k) => { const x = 20 + k * 86, hi = Math.round(s.i / max * 120), he = Math.round(s.e / max * 120);
    return `<g><rect x="${x}" y="${140 - hi}" width="28" height="${hi}" rx="4" fill="#e0b43a"><title>${nm(s.m)} · ingresos ${cop(s.i)}</title></rect><rect x="${x + 32}" y="${140 - he}" width="28" height="${he}" rx="4" fill="#7d93ff"><title>${nm(s.m)} · egresos ${cop(s.e)}</title></rect><text x="${x + 30}" y="160" text-anchor="middle" fill="#b4b9cc" font-size="12">${nm(s.m)}</text></g>`; }).join("");

  const alertas = [
    pend ? `<a class="alerta" href="#/por-confirmar">${ic("check")}<span><b>${pend}</b> donación(es) esperan tu confirmación</span></a>` : "",
    cuentas ? `<a class="alerta" href="#/equipo">${ic("users")}<span><b>${cuentas}</b> cuenta(s) esperan aprobación</span></a>` : "",
    bajos.length ? `<a class="alerta" href="#/inventario">${ic("alert")}<span><b>${bajos.length}</b> artículo(s) con stock bajo</span></a>` : ""
  ].join("");

  ctx.pintar(head("Resumen general", "Estado de la fundación al día de hoy.", `<a class="btn gold" href="#/nueva">${ic("plus")}Registrar donación</a>`) +
    (alertas ? `<div class="alertas" aria-label="Pendientes">${alertas}</div>` : `<div class="note ok" style="margin-bottom:16px">Todo al día: no hay donaciones ni cuentas por revisar.</div>`) +
    `<div class="kpis">
      <div class="kpi gold"><div class="l">Saldo en tesorería</div><div class="v num">${cop(ing - egr)}</div><div class="s">Ingresos ${cop(ing)} · Egresos ${cop(egr)}</div></div>
      <div class="kpi"><div class="l">Ingresos del mes</div><div class="v num">${cop(ingMes)}</div><div class="s">Egresos del mes ${cop(egrMes)}</div></div>
      <div class="kpi"><div class="l">Por confirmar</div><div class="v">${pend}</div><div class="s">${pend ? `<a href="#/por-confirmar">Revisar ahora</a>` : "Nada pendiente"}</div></div>
      <div class="kpi"><div class="l">Artículos en stock</div><div class="v num">${conStock}</div><div class="s">${stock.length} en catálogo · ${bajos.length} con stock bajo</div></div></div>
    <div class="cols">
      <div class="card"><h2>Ingresos y egresos · 6 meses</h2>
        <svg viewBox="0 0 520 172" style="width:100%;margin-top:12px" role="img" aria-label="Ingresos y egresos de los últimos seis meses">${barras}</svg>
        <p class="small muted"><span style="color:#e0b43a">■</span> Ingresos &nbsp; <span style="color:#7d93ff">■</span> Egresos</p></div>
      <div class="card"><h2>Stock bajo</h2><div class="list" style="margin-top:12px">${bajos.length ? bajos.slice(0, 6).map(s => `<div class="row" style="cursor:default;grid-template-columns:1fr auto"><div><div class="t">${esc(s.nombre)}</div><div class="small muted">Mínimo ${num(s.stock_minimo)} ${esc(s.unidad)}</div></div><b class="neg num">${num(s.stock)}</b></div>`).join("") : `<p class="muted">Ningún artículo por debajo del mínimo.</p>`}</div></div></div>
    <h2 style="margin:24px 0 12px">Últimas donaciones registradas</h2><div id="lst"></div>`);
  pintarLista($("#lst", ctx.root), recientes, { vacio: empty("Aún no hay donaciones registradas.", `<a class="btn gold" href="#/nueva">${ic("plus")}Registrar la primera</a>`) });
}


/* ===== 51 · Donaciones: lista, filtros y detalle con acciones ===== */
function filaDon(d) {
  const monetaria = d.tipo === "monetaria", n = (d.donacion_items || []).length;
  return `<button class="row" data-id="${d.id}">
    <div class="ico ${monetaria ? "m" : ""}">${ic(monetaria ? "coins" : "box")}</div>
    <div><div class="t">${esc(d.donante_nombre)}</div><div class="small muted">${fdate(d.fecha)} · ${monetaria ? "Monetaria" : "Física"}${d.registrador?.nombre ? " · por " + esc(d.registrador.nombre) : ""}</div></div>
    <div class="end">${monetaria ? `<b class="num">${cop(d.monto)}</b>` : `<span class="small muted">${n} artículo${n === 1 ? "" : "s"}</span>`}${chip(d.estado)}</div></button>`;
}
function pintarLista(el, ds, { vacio } = {}) {
  if (!ds.length) { el.innerHTML = vacio || empty("No hay donaciones."); return; }
  paginar(el, ds, filaDon, { envolver: h => `<div class="list">${h}</div>` });
  el.onclick = e => { const b = e.target.closest(".row[data-id]"); if (b) detalleDon(b.dataset.id); };
}

async function vDonaciones(ctx, preEstado = "") {
  const ds = await api.donaciones(); if (ctx.viejo()) return;
  const pend = preEstado === "pendiente";
  ctx.pintar(head(pend ? "Por confirmar" : "Donaciones", pend ? "Revisa cada donación y confírmala o recházala con un motivo." : isAdmin() ? "Todas las donaciones registradas." : "Las donaciones que has registrado.", `<a class="btn gold" href="#/nueva">${ic("plus")}Registrar</a>`) + `
    <div class="filters"><label class="sr" for="q">Buscar</label><input class="in grow" id="q" type="search" placeholder="Buscar por donante, notas o referencia">
      <label class="sr" for="fe">Estado</label><select class="in" id="fe"><option value="">Todos los estados</option>${Object.entries(ESTADOS).map(([k, v]) => `<option value="${k}" ${k === preEstado ? "selected" : ""}>${v}</option>`).join("")}</select>
      <label class="sr" for="ft">Tipo</label><select class="in" id="ft"><option value="">Todos los tipos</option><option value="monetaria">Monetarias</option><option value="fisica">Físicas</option></select>
      <label class="sr" for="d1">Desde</label><input class="in" type="date" id="d1" title="Desde"><label class="sr" for="d2">Hasta</label><input class="in" type="date" id="d2" title="Hasta"></div>
    <p class="small muted" id="cnt" role="status" style="margin:-6px 0 12px"></p><div id="lst"></div>`);
  const pintar = () => {
    const q = $("#q").value.trim().toLowerCase(), e = $("#fe").value, t = $("#ft").value, a = $("#d1").value, z = $("#d2").value;
    const f = ds.filter(d => (!e || d.estado === e) && (!t || d.tipo === t) && (!a || d.fecha >= a) && (!z || d.fecha <= z) && (!q || (d.donante_nombre + " " + (d.descripcion || "") + " " + (d.referencia || "")).toLowerCase().includes(q)));
    $("#cnt").textContent = `${f.length} donación(es)${f.length !== ds.length ? ` de ${ds.length}` : ""}`;
    const el = $("#lst");
    if (!f.length) el.innerHTML = !ds.length ? empty("Aún no hay donaciones registradas.", `<a class="btn gold" href="#/nueva">${ic("plus")}Registrar la primera</a>`) : pend && !e && !q && !a && !z && !t ? empty("No hay donaciones esperando confirmación.") : empty("Ninguna donación coincide con los filtros.");
    else { paginar(el, f, filaDon, { envolver: h => `<div class="list">${h}</div>` }); el.onclick = ev => { const b = ev.target.closest(".row[data-id]"); if (b) detalleDon(b.dataset.id); }; }
  };
  const filtros = $(".filters", ctx.root); filtros.addEventListener("input", pintar); filtros.addEventListener("change", pintar);
  pintar();
}

async function detalleDon(id) {
  const d = await api.donacion(id); if (!d) return toast("No se encontró la donación", "err");
  const url = await api.url(d.comprobante_path);
  const items = d.donacion_items || [], total = suma(items, i => i.valor_estimado);
  const soyDueno = d.registrado_por === me.id, pend = d.estado === "pendiente";
  const puedeEditar = pend && (isAdmin() || soyDueno);
  const puedeEliminar = (pend && (isAdmin() || soyDueno)) || (isAdmin() && d.estado === "rechazada");
  const lblMotivo = d.estado === "anulada" ? "Motivo de anulación" : "Motivo de rechazo";
  const ayuda = pend ? (isAdmin() ? "Al confirmar, " + (d.tipo === "monetaria" ? "se registrará un ingreso en tesorería." : "los artículos entrarán al inventario.") : "Está esperando la revisión del administrador. Mientras tanto puedes corregirla.")
    : d.estado === "confirmada" ? (d.tipo === "monetaria" ? "Ya está sumada a tesorería." : "Ya está sumada al inventario.") : "";

  const o = openModal(`Donación de ${d.donante_nombre}`, `
    <p style="margin-bottom:6px">${chip(d.estado)} <span class="chip tipo">${d.tipo === "monetaria" ? "Monetaria" : "Física"}</span></p>${ayuda ? hint(ayuda) : ""}
    <dl class="dl" style="margin-top:14px">
      <dt>Fecha</dt><dd>${fdate(d.fecha)}</dd>
      <dt>Donante</dt><dd>${esc(d.donante_nombre)}${d.donante_contacto ? `<br><span class="muted small">${esc(d.donante_contacto)}</span>` : ""}</dd>
      ${d.tipo === "monetaria" ? `<dt>Monto</dt><dd><b class="num" style="font-size:18px">${cop(d.monto)}</b></dd><dt>Método</dt><dd>${esc(d.metodo_pago || "—")}</dd><dt>Referencia</dt><dd>${esc(d.referencia || "—")}</dd>` : ""}
      ${d.descripcion ? `<dt>Notas</dt><dd>${esc(d.descripcion)}</dd>` : ""}
      <dt>Registrada por</dt><dd>${esc(d.registrador?.nombre || "—")} <span class="muted small">· ${fdt(d.created_at)}</span></dd>
      ${d.revisado_at ? `<dt>Revisada</dt><dd>${esc(d.revisor?.nombre || "")} <span class="muted small">· ${fdt(d.revisado_at)}</span></dd>` : ""}
      ${d.motivo_rechazo ? `<dt>${lblMotivo}</dt><dd>${esc(d.motivo_rechazo)}</dd>` : ""}
      ${url ? `<dt>Soporte</dt><dd><a href="${esc(url)}" target="_blank" rel="noopener">${ic("clip")} Ver comprobante / foto</a></dd>` : ""}
    </dl>
    ${items.length ? `<h3 style="margin:18px 0 10px">Artículos</h3><div class="tablewrap"><table><thead><tr><th>Artículo</th><th>Categoría</th><th class="right">Cantidad</th><th class="right">Valor est.</th></tr></thead><tbody>
      ${items.map(i => `<tr><td>${esc(i.nombre)}</td><td>${esc(i.categoria)}</td><td class="right num">${num(i.cantidad)} ${esc(i.unidad)}</td><td class="right num">${i.valor_estimado != null ? cop(i.valor_estimado) : "—"}</td></tr>`).join("")}</tbody></table></div>
      ${total ? `<p class="small muted right" style="margin-top:8px">Valor estimado total: <b>${cop(total)}</b></p>` : ""}` : ""}
    <div class="foot">
      ${puedeEliminar ? `<button class="btn bad ghost" id="b-del">${ic("trash")}Eliminar</button>` : ""}
      ${isAdmin() && d.estado === "confirmada" ? `<button class="btn bad" id="b-anu">Anular</button>` : ""}
      ${puedeEditar ? `<a class="btn" id="b-edit" href="#/editar/${d.id}">${ic("edit")}Editar</a>` : ""}
      ${pend && isAdmin() ? `<button class="btn bad" id="b-rej">Rechazar</button><button class="btn ok" id="b-ok">${ic("check")}Confirmar</button>` : ""}
      <button class="btn ghost" data-close2>Cerrar</button></div>`, { wide: true });

  const fin = msg => { toast(msg); closeModal(); route(); };
  $("#b-edit", o)?.addEventListener("click", closeModal);
  $("#b-ok", o)?.addEventListener("click", async e => {
    const b = e.currentTarget;
    const destino = d.tipo === "monetaria" ? `Se registrará un <b>ingreso de ${cop(d.monto)}</b> en tesorería.` : `Entrarán al inventario <b>${items.length} artículo(s)</b>.`;
    if (!(await ask({ titulo: "¿Confirmar esta donación?", msg: `${esc(d.donante_nombre)}. ${destino}`, ok: "Confirmar" }))) return;
    run(b, async () => { await api.confirmar(id); fin("Donación confirmada"); });
  });
  $("#b-rej", o)?.addEventListener("click", async e => {
    const m = await ask({ titulo: "Rechazar donación", msg: "La persona que la registró verá este motivo.", campo: "Motivo del rechazo", ok: "Rechazar", peligro: true }); if (!m) return;
    run(e.currentTarget, async () => { await api.rechazar(id, m); fin("Donación rechazada"); });
  });
  $("#b-anu", o)?.addEventListener("click", async e => {
    const aviso = d.tipo === "monetaria" ? "Se quitará el ingreso de tesorería." : "Se quitarán las entradas del inventario (solo si no se ha entregado lo donado).";
    const m = await ask({ titulo: "Anular donación confirmada", msg: aviso, campo: "Motivo de la anulación", ok: "Anular", peligro: true }); if (!m) return;
    run(e.currentTarget, async () => { await api.anular(id, m); fin("Donación anulada"); });
  });
  $("#b-del", o)?.addEventListener("click", async e => {
    if (!(await ask({ titulo: "¿Eliminar esta donación?", msg: "Se borra definitivamente. No se puede deshacer.", ok: "Eliminar", peligro: true }))) return;
    run(e.currentTarget, async () => { await api.eliminar(id); fin("Donación eliminada"); });
  });
}


/* ===== 52 · Registrar o editar una donación ===== */
async function vNueva(ctx) {
  const editId = ctx.arg || null;
  let d = null;
  if (editId) {
    d = await api.donacion(editId); if (ctx.viejo()) return;
    if (!d || d.estado !== "pendiente" || (!isAdmin() && d.registrado_por !== me.id)) {
      ctx.pintar(head("No se puede editar", "") + `<div class="note err">Solo se pueden editar donaciones pendientes${isAdmin() ? "" : " que registraste tú"}. <a href="#/donaciones">Volver a donaciones</a></div>`); return;
    }
  }
  let tipo = d ? d.tipo : "monetaria";
  const mon = tipo === "monetaria";
  ctx.pintar(head(d ? "Editar donación" : "Registrar donación", d ? "Corrige los datos mientras la donación siga pendiente." : isAdmin() ? "Como administrador puedes confirmarla en el mismo paso." : "El administrador la revisará y confirmará.") + (d ? "" : pasos) + `
  <form class="card" id="fd" novalidate style="display:grid;gap:18px">
    <div><span class="muted small" style="font-weight:600">Tipo de donación</span><div style="margin-top:8px"><div class="seg" role="group" aria-label="Tipo de donación">
      <button type="button" data-t="monetaria" aria-pressed="${mon}" ${d ? "disabled" : ""}>${ic("coins")} Monetaria (dinero)</button><button type="button" data-t="fisica" aria-pressed="${!mon}" ${d ? "disabled" : ""}>${ic("box")} Física (objetos)</button></div></div>
      ${d ? hint("El tipo no se puede cambiar al editar. Si te equivocaste, elimina la donación y regístrala de nuevo.") : hint("Si el donante dio dinero y objetos, registra dos donaciones.")}</div>
    <div class="grid g2">
      <label class="f">Nombre del donante *<input class="in" name="donante_nombre" required maxlength="120" autocomplete="off" value="${esc(d?.donante_nombre || "")}"></label>
      <label class="f">Contacto (teléfono o correo)<input class="in" name="donante_contacto" maxlength="120" autocomplete="off" value="${esc(d?.donante_contacto || "")}"></label>
      <label class="f">Fecha de la donación *<input class="in" type="date" name="fecha" value="${d?.fecha || hoy()}" max="${hoy()}" required></label>
    </div>
    <div id="sec-m" class="grid g3 ${mon ? "" : "hide"}">
      <label class="f">Monto (COP) *<input class="in" type="number" name="monto" min="1" step="1" inputmode="numeric" placeholder="50000" value="${d?.monto ?? ""}"></label>
      <label class="f">Método de pago<select class="in" name="metodo_pago">${opts(METODOS, d?.metodo_pago)}</select></label>
      <label class="f">Referencia / n.º de transacción<input class="in" name="referencia" maxlength="80" value="${esc(d?.referencia || "")}"></label>
    </div>
    <div id="sec-f" class="${mon ? "hide" : ""}"><div id="items" class="grid"></div><button type="button" class="btn sm" id="add" style="margin-top:12px">${ic("plus")}Agregar otro artículo</button></div>
    <label class="f">Notas<textarea class="in" name="descripcion" maxlength="500" placeholder="Detalles adicionales (opcional)">${esc(d?.descripcion || "")}</textarea></label>
    <label class="f"><span id="lblf">${mon ? "Comprobante de pago (imagen o PDF)" : "Foto de lo recibido (opcional)"}</span><input class="in" type="file" name="archivo" accept="image/*,application/pdf">${d?.comprobante_path ? hint("Ya tiene un soporte guardado. Si subes otro archivo, lo reemplaza.") : ""}${LOCAL ? hint("En modo sin usuario los archivos no se conservan.") : ""}</label>
    ${!d && isAdmin() ? `<label style="display:flex;gap:10px;align-items:center;min-height:40px"><input type="checkbox" name="confirmar" style="width:18px;height:18px;accent-color:#e0b43a"> <span><b>Confirmar de inmediato</b> <span class="muted small">(pasa directo a tesorería o inventario)</span></span></label>` : ""}
    <div class="foot" style="margin:0"><a class="btn ghost" href="#/donaciones">Cancelar</a><button class="btn gold" type="submit">${d ? "Guardar cambios" : "Registrar donación"}</button></div>
  </form>`);

  const cont = $("#items");
  const anadir = (it = {}) => {
    const fila = document.createElement("div"); fila.className = "itemrow";
    fila.innerHTML = `<label class="f span2">Artículo *<input class="in" data-k="nombre" maxlength="100" placeholder="Arroz, cobijas…" value="${esc(it.nombre || "")}"></label>
      <label class="f">Categoría<select class="in" data-k="categoria">${opts(CATEGORIAS, it.categoria)}</select></label>
      <label class="f">Cantidad *<input class="in" data-k="cantidad" type="number" min="0.01" step="any" inputmode="decimal" value="${it.cantidad ?? ""}"></label>
      <label class="f">Unidad<input class="in" data-k="unidad" list="uni" value="${esc(it.unidad || "unidades")}" maxlength="20"></label>
      <label class="f">Valor est. (COP)<input class="in" data-k="valor" type="number" min="0" step="1" inputmode="numeric" value="${it.valor_estimado ?? ""}"></label>
      <button type="button" class="btn sm bad" aria-label="Quitar este artículo" style="min-height:44px;padding:0">${ic("trash")}</button>`;
    $("button", fila).onclick = () => { if ($$(".itemrow").length > 1) fila.remove(); else toast("Debe haber al menos un artículo", "err"); };
    cont.appendChild(fila); return fila;
  };
  if (!$("#uni")) { const dl = document.createElement("datalist"); dl.id = "uni"; dl.innerHTML = UNIDADES.map(u => `<option>${u}</option>`).join(""); document.body.appendChild(dl); }
  (d?.donacion_items?.length ? d.donacion_items : [{}]).forEach(anadir);
  $("#add").onclick = () => anadir().querySelector("input").focus();

  $$("[data-t]").forEach(b => b.onclick = () => {
    if (d) return; tipo = b.dataset.t; $$("[data-t]").forEach(x => x.setAttribute("aria-pressed", x === b));
    $("#sec-m").classList.toggle("hide", tipo !== "monetaria"); $("#sec-f").classList.toggle("hide", tipo !== "fisica");
    $("#lblf").textContent = tipo === "monetaria" ? "Comprobante de pago (imagen o PDF)" : "Foto de lo recibido (opcional)";
  });

  $("#fd").onsubmit = async e => {
    e.preventDefault();
    const f = new FormData(e.target), btn = e.target.querySelector("button[type=submit]");
    const nombre = f.get("donante_nombre").trim(); if (!nombre) return toast("Escribe el nombre del donante", "err");
    const p = { id: editId, tipo, donante_nombre: nombre, donante_contacto: f.get("donante_contacto").trim() || null, fecha: f.get("fecha") || hoy(), descripcion: f.get("descripcion").trim() || null };
    if (tipo === "monetaria") {
      const m = Number(f.get("monto")); if (!(m > 0)) return toast("Escribe un monto mayor a 0", "err");
      Object.assign(p, { monto: m, metodo_pago: f.get("metodo_pago"), referencia: f.get("referencia").trim() || null });
    } else {
      p.items = $$(".itemrow").map(r => { const g = k => $(`[data-k=${k}]`, r).value.trim(); return { nombre: g("nombre"), categoria: g("categoria"), cantidad: Number(g("cantidad")), unidad: g("unidad") || "unidades", valor_estimado: g("valor") === "" ? null : Number(g("valor")) }; });
      if (p.items.some(i => !i.nombre || !(i.cantidad > 0))) return toast("Cada artículo necesita nombre y una cantidad mayor a 0", "err");
    }
    const file = f.get("archivo");
    if (file && file.size > 8 * 1024 * 1024) return toast("El archivo no puede pesar más de 8 MB", "err");
    run(btn, async () => {
      if (!d && tipo === "monetaria") { // evita registrar dos veces lo mismo
        const dup = await api.duplicada(p.fecha, p.monto, nombre);
        if (dup.length && !(await ask({ titulo: "Posible donación repetida", msg: `Ya hay una donación de <b>${esc(nombre)}</b> por <b>${cop(p.monto)}</b> con esa fecha. ¿Registrarla de todos modos?`, ok: "Sí, registrar" }))) return;
      }
      const ruta = await api.subir(file); if (ruta) p.comprobante_path = ruta;
      const id = await api.guardar(p);
      if (!d && f.get("confirmar")) { await api.confirmar(id); toast("Donación registrada y confirmada"); go("donaciones"); return; }
      toast(d ? "Cambios guardados" : isAdmin() ? "Donación registrada. Quedó pendiente de confirmar." : "Donación registrada. Quedó pendiente de revisión.");
      go(isAdmin() && !d ? "por-confirmar" : "donaciones");
    });
  };
}


/* ===== 53 · Inventario (administrador) ===== */
async function vInventario(ctx) {
  const [stock, movs] = await Promise.all([api.stock(), api.movInv(null, null, 300)]); if (ctx.viejo()) return;
  let tab = "ex";
  ctx.pintar(head("Inventario", "Existencias de lo donado. Las entradas llegan solas al confirmar donaciones físicas.",
    `<button class="btn" id="bn">${ic("plus")}Nuevo artículo</button><button class="btn" id="be">${ic("down")}Registrar entrada</button><button class="btn gold" id="bs">${ic("out")}Registrar salida</button>`) +
    `<div class="tabs" role="tablist"><button role="tab" data-tb="ex" aria-selected="true">Existencias</button><button role="tab" data-tb="mv" aria-selected="false">Movimientos</button></div><div id="tbody"></div>`);

  const pintar = () => {
    $$("[data-tb]").forEach(b => b.setAttribute("aria-selected", b.dataset.tb === tab));
    const cuerpo = $("#tbody");
    if (tab === "ex") {
      cuerpo.innerHTML = `<div class="filters"><label class="sr" for="qi">Buscar</label><input class="in grow" id="qi" type="search" placeholder="Buscar artículo"><label class="sr" for="ci">Categoría</label><select class="in" id="ci"><option value="">Todas las categorías</option>${CATEGORIAS.map(c => `<option>${c}</option>`).join("")}</select>
        <label style="display:flex;gap:8px;align-items:center;font-size:14px"><input type="checkbox" id="cb" style="width:18px;height:18px;accent-color:#e0b43a"> Solo stock bajo</label></div><div id="tx"></div>`;
      const f = () => {
        const q = $("#qi").value.toLowerCase(), c = $("#ci").value, bajo = $("#cb").checked;
        const r = stock.filter(s => (!c || s.categoria === c) && (!q || s.nombre.toLowerCase().includes(q)) && (!bajo || (+s.stock_minimo > 0 && +s.stock <= +s.stock_minimo)));
        const el = $("#tx");
        if (!r.length) { el.innerHTML = stock.length ? empty("Ningún artículo coincide.") : empty("Aún no hay artículos. Se crean solos al confirmar una donación física, o con «Nuevo artículo»."); return; }
        paginar(el, r, s => {
          const b = +s.stock_minimo > 0 && +s.stock <= +s.stock_minimo;
          return `<tr><td><b>${esc(s.nombre)}</b>${s.ubicacion ? `<div class="small muted">${esc(s.ubicacion)}</div>` : ""}</td><td>${esc(s.categoria)}</td><td class="right num"><b>${num(s.stock)}</b></td><td>${esc(s.unidad)}</td><td>${b ? `<span class="chip rechazada">Stock bajo</span>` : +s.stock === 0 ? `<span class="chip pendiente">Agotado</span>` : `<span class="chip confirmada">Disponible</span>`}</td><td class="right nowrap"><button class="btn sm" data-ed="${s.id}">Editar</button></td></tr>`;
        }, { tam: 100, envolver: h => `<div class="tablewrap"><table><thead><tr><th>Artículo</th><th>Categoría</th><th class="right">Stock</th><th>Unidad</th><th>Estado</th><th></th></tr></thead><tbody>${h}</tbody></table></div>` });
        el.onclick = e => { const b = e.target.closest("[data-ed]"); if (b) formItem(stock.find(s => s.id === b.dataset.ed)); };
      };
      const fl = $(".filters", cuerpo); fl.addEventListener("input", f); fl.addEventListener("change", f); f();
    } else {
      if (!movs.length) { cuerpo.innerHTML = empty("Sin movimientos todavía."); return; }
      paginar(cuerpo, movs, m => `<tr><td class="nowrap">${fdate(m.fecha)}</td><td>${esc(m.item?.nombre || "")}</td><td>${m.tipo === "entrada" ? `<span class="chip confirmada">Entrada</span>` : `<span class="chip rechazada">Salida</span>`}</td><td class="right num ${m.tipo === "entrada" ? "pos" : "neg"}">${m.tipo === "entrada" ? "+" : "−"}${num(m.cantidad)} ${esc(m.item?.unidad || "")}</td><td class="small">${esc([m.destino && "Para: " + m.destino, m.motivo].filter(Boolean).join(" · "))}</td></tr>`,
        { tam: 100, envolver: h => `<p class="small muted" style="margin-bottom:8px">Últimos movimientos. Para el historial completo usa «Excel».</p><div class="tablewrap"><table><thead><tr><th>Fecha</th><th>Artículo</th><th>Tipo</th><th class="right">Cantidad</th><th>Detalle</th></tr></thead><tbody>${h}</tbody></table></div>` });
    }
  };
  $$("[data-tb]").forEach(b => b.onclick = () => { tab = b.dataset.tb; pintar(); });
  pintar();

  $("#bn").onclick = () => formItem();
  $("#be").onclick = () => formMov("entrada", stock);
  $("#bs").onclick = () => formMov("salida", stock);
}

/* Entrada (compra, ajuste) o salida (entrega a beneficiarios) de un artículo existente */
function formMov(tipo, stock) {
  const disp = tipo === "salida" ? stock.filter(s => +s.stock > 0) : stock;
  if (!stock.length) return toast("Primero crea un artículo con «Nuevo artículo»", "err");
  if (!disp.length) return toast("No hay artículos con existencias para entregar", "err");
  const sal = tipo === "salida";
  const o = openModal(sal ? "Registrar salida" : "Registrar entrada", `<form id="fm" class="grid" novalidate>
    <label class="f">Artículo<select class="in" name="item">${disp.map(s => `<option value="${s.id}">${esc(s.nombre)} — disponible ${num(s.stock)} ${esc(s.unidad)}</option>`).join("")}</select></label>
    <div class="grid g2"><label class="f">Cantidad *<input class="in" type="number" name="cantidad" min="0.01" step="any" required></label><label class="f">Fecha<input class="in" type="date" name="fecha" value="${hoy()}" max="${hoy()}"></label></div>
    ${sal ? `<label class="f">Entregado a (beneficiario o lugar) *<input class="in" name="destino" maxlength="120" required></label>` : ""}
    <label class="f">${sal ? "Observación" : "Motivo *"}<input class="in" name="motivo" maxlength="160" placeholder="${sal ? "Entrega de mercado, jornada…" : "Compra, ajuste de inventario…"}"></label>
    <div class="foot" style="margin:0"><button type="button" class="btn ghost" data-close2>Cancelar</button><button class="btn gold" type="submit">${sal ? "Registrar salida" : "Registrar entrada"}</button></div></form>`);
  $("#fm", o).onsubmit = e => {
    e.preventDefault(); const f = new FormData(e.target), q = Number(f.get("cantidad")), dest = (f.get("destino") || "").trim(), mot = f.get("motivo").trim();
    if (!(q > 0)) return toast("Escribe una cantidad mayor a 0", "err");
    if (sal && !dest) return toast("Indica a quién se entrega", "err");
    if (!sal && !mot) return toast("Escribe el motivo de la entrada", "err");
    const it = stock.find(s => s.id === f.get("item"));
    if (sal && q > +it.stock) return toast(`Solo hay ${num(it.stock)} ${it.unidad} disponibles`, "err");
    run(e.target.querySelector("button[type=submit]"), async () => {
      await api.nuevoMovInv({ item_id: it.id, tipo, cantidad: q, destino: dest || null, motivo: mot || null, fecha: f.get("fecha") });
      toast(sal ? "Salida registrada" : "Entrada registrada"); closeModal(); route();
    });
  };
}

function formItem(s) {
  const o = openModal(s ? "Editar artículo" : "Nuevo artículo", `<form id="fi" class="grid" novalidate>
    <label class="f">Nombre *<input class="in" name="nombre" value="${esc(s?.nombre || "")}" maxlength="100" required></label>
    <div class="grid g2"><label class="f">Categoría<select class="in" name="categoria">${opts(CATEGORIAS, s?.categoria)}</select></label><label class="f">Unidad<input class="in" name="unidad" list="uni" value="${esc(s?.unidad || "unidades")}" maxlength="20"></label></div>
    <div class="grid g2"><label class="f">Stock mínimo (alerta)<input class="in" type="number" name="minimo" min="0" step="any" value="${s ? s.stock_minimo : 0}"></label><label class="f">Ubicación<input class="in" name="ubicacion" value="${esc(s?.ubicacion || "")}" maxlength="80" placeholder="Bodega, estante…"></label></div>
    ${s ? "" : `<label class="f">Existencias iniciales (opcional)<input class="in" type="number" name="inicial" min="0" step="any" value="0"></label>`}
    <div class="foot" style="margin:0"><button type="button" class="btn ghost" data-close2>Cancelar</button><button class="btn gold" type="submit">Guardar</button></div></form>`);
  $("#fi", o).onsubmit = e => {
    e.preventDefault(); const f = new FormData(e.target), nombre = f.get("nombre").trim(); if (!nombre) return toast("Escribe el nombre", "err");
    const fila = { nombre, categoria: f.get("categoria"), unidad: f.get("unidad").trim() || "unidades", stock_minimo: Number(f.get("minimo")) || 0, ubicacion: f.get("ubicacion").trim() || null };
    run(e.target.querySelector("button[type=submit]"), async () => {
      if (s) await api.editarItem(s.id, fila);
      else { const nuevo = await api.nuevoItem(fila); const ini = Number(f.get("inicial")) || 0; if (ini > 0) await api.nuevoMovInv({ item_id: nuevo.id, tipo: "entrada", cantidad: ini, motivo: "Existencias iniciales" }); }
      toast("Artículo guardado"); closeModal(); route();
    });
  };
}


/* ===== 54 · Tesorería (administrador) ===== */
async function vTesoreria(ctx) {
  const tes = await api.tesoreria(); if (ctx.viejo()) return;
  const total = suma(tes.filter(x => x.tipo === "ingreso"), x => x.monto) - suma(tes.filter(x => x.tipo === "egreso"), x => x.monto);
  ctx.pintar(head("Tesorería", "Los ingresos por donaciones llegan solos al confirmarlas. Aquí registras egresos e ingresos de otro origen.",
    `<button class="btn" data-n="ingreso">${ic("plus")}Otro ingreso</button><button class="btn gold" data-n="egreso">${ic("out")}Registrar egreso</button>`) +
    `<div class="kpis"><div class="kpi gold"><div class="l">Saldo total</div><div class="v num">${cop(total)}</div><div class="s">Todo el historial</div></div>
      <div class="kpi"><div class="l">Ingresos del periodo</div><div class="v num" id="ki">—</div></div><div class="kpi"><div class="l">Egresos del periodo</div><div class="v num" id="ke">—</div></div><div class="kpi"><div class="l">Resultado del periodo</div><div class="v num" id="kr">—</div></div></div>
    <div class="filters"><label class="sr" for="fm">Mes</label><input class="in" type="month" id="fm" value="${mesActual()}"><button class="btn sm ghost" id="fall">Ver todo</button>
      <label class="sr" for="ftp">Tipo</label><select class="in" id="ftp"><option value="">Ingresos y egresos</option><option value="ingreso">Solo ingresos</option><option value="egreso">Solo egresos</option></select></div><div id="tl"></div>`);

  const pintar = () => {
    const m = $("#fm").value, t = $("#ftp").value, r = tes.filter(x => (!m || x.fecha.startsWith(m)) && (!t || x.tipo === t));
    const i = suma(r.filter(x => x.tipo === "ingreso"), x => x.monto), e = suma(r.filter(x => x.tipo === "egreso"), x => x.monto);
    $("#ki").textContent = cop(i); $("#ke").textContent = cop(e); $("#kr").textContent = cop(i - e); $("#kr").className = "v num " + (i - e < 0 ? "neg" : "");
    const el = $("#tl");
    if (!r.length) { el.innerHTML = empty("No hay movimientos en este periodo."); return; }
    paginar(el, r, x => `<tr><td class="nowrap">${fdate(x.fecha)}</td><td>${esc(x.concepto)}${x.referencia ? `<div class="small muted">Ref. ${esc(x.referencia)}</div>` : ""}</td><td>${esc(x.categoria)}</td><td>${esc(x.metodo || "—")}</td><td class="right num ${x.tipo === "ingreso" ? "pos" : "neg"}"><b>${x.tipo === "ingreso" ? "+" : "−"}${cop(x.monto)}</b></td><td class="right nowrap">${x.comprobante_path ? `<button class="btn sm ghost" data-cp="${esc(x.comprobante_path)}" aria-label="Ver soporte">${ic("clip")}</button>` : ""}${x.donacion_id ? `<span class="small muted" title="Para revertirlo, anula la donación">De donación</span>` : `<button class="btn sm ghost bad" data-del="${x.id}" aria-label="Eliminar movimiento">${ic("trash")}</button>`}</td></tr>`,
      { tam: 100, envolver: h => `<div class="tablewrap"><table><thead><tr><th>Fecha</th><th>Concepto</th><th>Categoría</th><th>Método</th><th class="right">Monto</th><th></th></tr></thead><tbody>${h}</tbody></table></div>` });
    el.onclick = async ev => {
      const cp = ev.target.closest("[data-cp]"), del = ev.target.closest("[data-del]");
      if (cp) { const u = await api.url(cp.dataset.cp); if (u) window.open(u, "_blank", "noopener"); else toast("No se pudo abrir el soporte", "err"); }
      if (del && await ask({ titulo: "¿Eliminar este movimiento?", msg: "Se borra definitivamente del libro de tesorería.", ok: "Eliminar", peligro: true })) run(del, async () => { await api.borrarMovTes(del.dataset.del); toast("Movimiento eliminado"); route(); });
    };
  };
  const fl = $(".filters", ctx.root); fl.addEventListener("input", pintar); fl.addEventListener("change", pintar);
  $("#fall").onclick = () => { $("#fm").value = ""; pintar(); };
  pintar();

  $$("[data-n]", ctx.root).forEach(b => b.onclick = () => {
    const tp = b.dataset.n, eg = tp === "egreso";
    const o = openModal(eg ? "Registrar egreso" : "Registrar otro ingreso", `<form id="ft" class="grid" novalidate>
      <label class="f">Concepto *<input class="in" name="concepto" maxlength="140" required placeholder="${eg ? "Compra de mercado, pago de transporte…" : "Aporte, evento, rifa…"}"></label>
      <div class="grid g2"><label class="f">Monto (COP) *<input class="in" type="number" name="monto" min="1" step="1" required inputmode="numeric"></label><label class="f">Fecha<input class="in" type="date" name="fecha" value="${hoy()}" max="${hoy()}"></label></div>
      <div class="grid g2"><label class="f">Categoría<select class="in" name="categoria">${opts(CAT_TES, eg ? "Ayudas entregadas" : "Otros")}</select></label><label class="f">Método<select class="in" name="metodo">${opts(METODOS)}</select></label></div>
      <label class="f">Referencia<input class="in" name="referencia" maxlength="80"></label>
      <label class="f">Soporte (imagen o PDF)<input class="in" type="file" name="archivo" accept="image/*,application/pdf"></label>
      ${!eg ? hint("Las donaciones de dinero NO se registran aquí: regístralas como donación y confírmalas, así queda el donante.") : ""}
      <div class="foot" style="margin:0"><button type="button" class="btn ghost" data-close2>Cancelar</button><button class="btn gold" type="submit">Guardar</button></div></form>`);
    $("#ft", o).onsubmit = e => {
      e.preventDefault(); const f = new FormData(e.target), monto = Number(f.get("monto")), concepto = f.get("concepto").trim();
      if (!concepto || !(monto > 0)) return toast("Indica concepto y un monto mayor a 0", "err");
      const file = f.get("archivo");
      if (file && file.size > 8 * 1024 * 1024) return toast("El archivo no puede pesar más de 8 MB", "err");
      run(e.target.querySelector("button[type=submit]"), async () => {
        const fila = { tipo: tp, fecha: f.get("fecha"), concepto, categoria: f.get("categoria"), monto, metodo: f.get("metodo"), referencia: f.get("referencia").trim() || null };
        const ruta = await api.subir(file); if (ruta) fila.comprobante_path = ruta;
        await api.nuevoMovTes(fila); toast("Movimiento registrado"); closeModal(); route();
      });
    };
  });
}


/* ===== 55 · Equipo (administrador) ===== */
async function vEquipo(ctx) {
  const ps = await api.perfiles(); if (ctx.viejo()) return;
  const pend = ps.filter(p => !p.activo).length;
  ctx.pintar(head("Equipo", "Aprueba las cuentas nuevas y define quién es administrador.") +
    (pend ? `<div class="note" style="margin-bottom:16px"><b>${pend}</b> cuenta(s) esperan tu aprobación: pulsa «Aprobar» para que puedan registrar donaciones.</div>` : "") +
    `<div class="tablewrap"><table><thead><tr><th>Nombre</th><th>Correo</th><th>Rol</th><th>Estado</th><th></th></tr></thead><tbody>${ps.map(p => `<tr><td><b>${esc(p.nombre)}</b>${p.id === me.id ? ` <span class="small muted">(tú)</span>` : ""}</td><td>${esc(p.email || "")}</td>
      <td><label class="sr" for="r${p.id}">Rol de ${esc(p.nombre)}</label><select class="in" id="r${p.id}" data-rol="${p.id}" ${p.id === me.id ? "disabled" : ""} style="min-height:38px"><option value="colaborador" ${p.rol === "colaborador" ? "selected" : ""}>Colaborador</option><option value="admin" ${p.rol === "admin" ? "selected" : ""}>Administrador</option></select></td>
      <td>${p.activo ? `<span class="chip confirmada">Activo</span>` : `<span class="chip pendiente">Pendiente</span>`}</td>
      <td class="right">${p.id === me.id ? "" : `<button class="btn sm ${p.activo ? "bad" : "ok"}" data-act2="${p.id}" data-v="${p.activo ? 0 : 1}">${p.activo ? "Desactivar" : "Aprobar"}</button>`}</td></tr>`).join("")}</tbody></table></div>
    ${hint("Un colaborador solo ve y registra sus propias donaciones. Un administrador ve y gestiona todo. Debe quedar siempre al menos un administrador.")}`);
  $$("[data-act2]", ctx.root).forEach(b => b.onclick = () => run(b, async () => { await api.editarPerfil(b.dataset.act2, { activo: b.dataset.v === "1" }); toast("Cuenta actualizada"); route(); }));
  $$("[data-rol]", ctx.root).forEach(s => s.onchange = () => run(s, async () => {
    try { await api.editarPerfil(s.dataset.rol, { rol: s.value }); toast("Rol actualizado"); } catch (e) { route(); throw e; }
  }));
}

/* ===== 56 · Historial de actividad (administrador) ===== */
async function vHistorial(ctx) {
  const [log, ps] = await Promise.all([api.historial(), api.perfiles()]); if (ctx.viejo()) return;
  const quien = id => ps.find(p => p.id === id)?.nombre || "Sistema";
  const texto = a => {
    const d = a.detalle || {};
    if (a.tabla === "donaciones") {
      if (a.accion === "INSERT") return `Registró la donación de ${d.donante_nombre}${d.tipo === "monetaria" ? ` por ${cop(d.monto)}` : " (física)"}`;
      if (a.accion === "DELETE") return `Eliminó la donación de ${d.donante_nombre}`;
      return { confirmada: "Confirmó", rechazada: "Rechazó", anulada: "Anuló", pendiente: "Editó" }[d.estado] + ` la donación de ${d.donante_nombre}`;
    }
    if (a.tabla === "movimientos_tesoreria") return `${a.accion === "DELETE" ? "Eliminó" : a.accion === "UPDATE" ? "Modificó" : "Registró"} ${d.tipo === "ingreso" ? "un ingreso" : "un egreso"} de ${cop(d.monto)} — ${d.concepto}`;
    if (a.tabla === "movimientos_inventario") return `${a.accion === "DELETE" ? "Eliminó" : "Registró"} ${d.tipo === "entrada" ? "una entrada" : "una salida"} de inventario (${num(d.cantidad)})${d.destino ? ` para ${d.destino}` : ""}`;
    return `${a.accion} en ${a.tabla}`;
  };
  ctx.pintar(head("Historial de actividad", "Quién hizo qué y cuándo. Se registra automáticamente y no se puede editar.") +
    (log.length ? `<div class="tablewrap"><table><thead><tr><th>Fecha</th><th>Persona</th><th>Acción</th></tr></thead><tbody>${log.map(a => `<tr><td class="nowrap">${fdt(a.created_at)}</td><td>${esc(quien(a.usuario))}</td><td>${esc(texto(a))}</td></tr>`).join("")}</tbody></table></div>${hint("Se muestran las últimas 300 acciones.")}` : empty("Aún no hay actividad registrada.")));
}


/* ===== 57 · Exportar a Excel (administrador) ===== */
function vExportar(ctx) {
  const ini = hoy().slice(0, 8) + "01";
  ctx.pintar(head("Exportar a Excel", "Descarga un libro con todos los registros del periodo.") + `
  <div class="card" style="max-width:640px;display:grid;gap:16px">
    <div class="grid g2"><label class="f">Desde<input class="in" type="date" id="d1" value="${ini}"></label><label class="f">Hasta<input class="in" type="date" id="d2" value="${hoy()}"></label></div>
    <div class="actions"><button class="btn sm ghost" id="r-mes">Este mes</button><button class="btn sm ghost" id="r-anio">Este año</button><button class="btn sm ghost" id="r-todo">Todo el historial</button></div>
    <fieldset style="border:1px solid var(--line);border-radius:12px;padding:14px;display:grid;gap:8px"><legend class="small muted" style="padding:0 6px">Hojas incluidas</legend>
      ${[["don", "Donaciones y artículos donados"], ["tes", "Tesorería (ingresos y egresos, con saldo acumulado)"], ["inv", "Inventario: existencias y movimientos"]].map(([k, t]) => `<label style="display:flex;gap:10px;align-items:center;min-height:36px"><input type="checkbox" data-s="${k}" checked style="width:18px;height:18px;accent-color:#e0b43a"> ${t}</label>`).join("")}</fieldset>
    <button class="btn gold" id="go">${ic("down")}Descargar Excel</button>
    ${hint("El filtro de fechas aplica a donaciones, tesorería y movimientos de inventario. Las existencias se exportan al día de hoy. Siempre se incluye una hoja de Resumen.")}</div>`);
  const rango = (a, z) => { $("#d1").value = a; $("#d2").value = z; };
  $("#r-mes").onclick = () => rango(ini, hoy());
  $("#r-anio").onclick = () => rango(hoy().slice(0, 4) + "-01-01", hoy());
  $("#r-todo").onclick = () => rango("2000-01-01", hoy());

  $("#go").onclick = e => run(e.currentTarget, async () => {
    if (!window.XLSX) throw new Error("No se pudo cargar la librería de Excel. Revisa tu conexión e inténtalo de nuevo.");
    const d1 = $("#d1").value, d2 = $("#d2").value; if (!d1 || !d2 || d1 > d2) throw new Error("Revisa el rango de fechas");
    const quiere = k => $(`[data-s=${k}]`).checked; if (!["don", "tes", "inv"].some(quiere)) throw new Error("Elige al menos una hoja");
    const wb = XLSX.utils.book_new(), cap = s => s ? s[0].toUpperCase() + s.slice(1) : "";
    const hoja = (nombre, filas, anchos) => { const ws = XLSX.utils.json_to_sheet(filas.length ? filas : [{ "Sin registros": "" }]); ws["!cols"] = anchos.map(w => ({ wch: w })); XLSX.utils.book_append_sheet(wb, ws, nombre); };
    let don = [], tes = [];
    if (quiere("don")) {
      don = (await api.donaciones()).filter(d => d.fecha >= d1 && d.fecha <= d2).reverse();
      hoja("Donaciones", don.map(d => ({ Fecha: d.fecha, Tipo: cap(d.tipo), Estado: cap(d.estado), Donante: d.donante_nombre, Contacto: d.donante_contacto || "", "Monto (COP)": d.monto != null ? +d.monto : "", Método: d.metodo_pago || "", Referencia: d.referencia || "", Notas: d.descripcion || "", "Registrada por": d.registrador?.nombre || "", "Revisada por": d.revisor?.nombre || "", "Fecha revisión": d.revisado_at ? fdt(d.revisado_at) : "", "Motivo rechazo/anulación": d.motivo_rechazo || "" })), [12, 11, 12, 28, 22, 14, 14, 18, 30, 22, 22, 18, 28]);
      hoja("Artículos donados", don.flatMap(d => (d.donacion_items || []).map(i => ({ Fecha: d.fecha, Estado: cap(d.estado), Donante: d.donante_nombre, Artículo: i.nombre, Categoría: i.categoria, Cantidad: +i.cantidad, Unidad: i.unidad, "Valor estimado (COP)": i.valor_estimado != null ? +i.valor_estimado : "" }))), [12, 12, 28, 28, 18, 10, 12, 20]);
    }
    if (quiere("tes")) {
      tes = (await api.tesoreria(d1, d2)).reverse(); let saldo = 0;
      hoja("Tesorería", tes.map(t => { saldo += t.tipo === "ingreso" ? +t.monto : -t.monto; return { Fecha: t.fecha, Tipo: cap(t.tipo), Concepto: t.concepto, Categoría: t.categoria, Método: t.metodo || "", Referencia: t.referencia || "", Ingreso: t.tipo === "ingreso" ? +t.monto : "", Egreso: t.tipo === "egreso" ? +t.monto : "", "Saldo acumulado (del periodo)": saldo }; }), [12, 10, 36, 20, 14, 18, 14, 14, 24]);
    }
    if (quiere("inv")) {
      const [st, mv] = await Promise.all([api.stock(), api.movInv(d1, d2)]);
      hoja("Inventario", st.map(s => ({ Artículo: s.nombre, Categoría: s.categoria, Existencias: +s.stock, Unidad: s.unidad, "Stock mínimo": +s.stock_minimo, Ubicación: s.ubicacion || "" })), [30, 20, 12, 12, 12, 20]);
      hoja("Mov. inventario", mv.reverse().map(m => ({ Fecha: m.fecha, Artículo: m.item?.nombre || "", Tipo: cap(m.tipo), Cantidad: +m.cantidad, Unidad: m.item?.unidad || "", "Entregado a": m.destino || "", Motivo: m.motivo || "" })), [12, 30, 10, 10, 12, 28, 34]);
    }
    const conf = don.filter(d => d.estado === "confirmada"), por = t => suma(tes.filter(x => x.tipo === t), x => x.monto);
    const filas = [["Fundación MT · Red de Apoyo", ""], ["Periodo", `${fdate(d1)} a ${fdate(d2)}`], ["Generado", fdt(new Date())], ["Generado por", me.nombre], ["", ""]];
    if (quiere("don")) filas.push(["Donaciones registradas", don.length], ["  Confirmadas", conf.length], ["  Pendientes", don.filter(d => d.estado === "pendiente").length], ["  Rechazadas", don.filter(d => d.estado === "rechazada").length], ["  Anuladas", don.filter(d => d.estado === "anulada").length], ["Dinero donado y confirmado (COP)", suma(conf.filter(d => d.tipo === "monetaria"), d => d.monto)]);
    if (quiere("tes")) filas.push(["Ingresos (COP)", por("ingreso")], ["Egresos (COP)", por("egreso")], ["Resultado del periodo (COP)", por("ingreso") - por("egreso")]);
    const ws = XLSX.utils.aoa_to_sheet(filas); ws["!cols"] = [{ wch: 42 }, { wch: 28 }]; XLSX.utils.book_append_sheet(wb, ws, "Resumen"); wb.SheetNames.unshift(wb.SheetNames.pop());
    XLSX.writeFile(wb, `Fundacion-MT_${d1}_a_${d2}.xlsx`); toast("Excel descargado");
  });
}


/* ===== 90 · Mapa de vistas y arranque ===== */
const VISTAS = {
  resumen: vResumen, donaciones: ctx => vDonaciones(ctx), "por-confirmar": ctx => vDonaciones(ctx, "pendiente"),
  nueva: vNueva, editar: vNueva, inventario: vInventario, tesoreria: vTesoreria, equipo: vEquipo, historial: vHistorial, exportar: vExportar
};

async function boot() {
  if (LOCAL) { sb = localClient(); me = LOCAL_ME; shell(); route(); return; }
  if (!configurado) return pantallaConfig();
  if (!window.supabase) return pantallaSinLibreria();
  sb = window.supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_ANON_KEY);
  sb.auth.onAuthStateChange(ev => { if (ev === "SIGNED_OUT") { me = null; pantallaAuth(); } });
  const { data: { session } } = await sb.auth.getSession();
  if (!session) return pantallaAuth();
  await cargarPerfil(session.user);
}
boot();

})();
