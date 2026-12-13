/* Fundación MT · Red de Apoyo — Inventario y Tesorería (Supabase) */
(() => {
"use strict";

/* ---------- Utilidades ---------- */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const cop = n => new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", maximumFractionDigits: 0 }).format(Number(n) || 0);
const num = n => new Intl.NumberFormat("es-CO", { maximumFractionDigits: 2 }).format(Number(n) || 0);
const hoy = () => new Date().toLocaleDateString("en-CA");
const fdate = d => { if (!d) return ""; const [y, m, dd] = String(d).slice(0, 10).split("-"); return `${dd}/${m}/${y}`; };
const fdt = d => d ? new Date(d).toLocaleString("es-CO", { dateStyle: "short", timeStyle: "short" }) : "";
const mesActual = () => hoy().slice(0, 7);
const CATEGORIAS = ["Alimentos", "Ropa y calzado", "Aseo e higiene", "Medicamentos", "Útiles escolares", "Muebles", "Electrodomésticos", "Juguetes", "Otros"];
const METODOS = ["Transferencia", "Efectivo", "Nequi", "Daviplata", "Consignación", "Tarjeta", "Otro"];
const CAT_TES = ["Donación", "Ayudas entregadas", "Alimentación", "Transporte", "Servicios", "Eventos", "Administrativo", "Otros"];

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
  search: '<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.2-4.2"/>',
  down: '<path d="M12 4v11M7 11l5 5 5-5M5 20h14"/>'
};
const ic = n => `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">${ICONS[n] || ""}</svg>`;

function toast(msg, kind = "ok") {
  let box = $(".toasts"); if (!box) { box = document.createElement("div"); box.className = "toasts"; box.setAttribute("role", "status"); document.body.appendChild(box); }
  const t = document.createElement("div"); t.className = "toast " + kind; t.textContent = msg; box.appendChild(t);
  setTimeout(() => t.remove(), kind === "err" ? 6500 : 3500);
}
const errMsg = e => {
  const m = (e && (e.message || e.error_description)) || String(e);
  if (/Invalid login/i.test(m)) return "Correo o contraseña incorrectos.";
  if (/already registered/i.test(m)) return "Ese correo ya tiene una cuenta.";
  if (/row-level security/i.test(m)) return "No tienes permiso para esta acción.";
  if (/Stock insuficiente/i.test(m)) return m.replace(/^.*?(Stock insuficiente)/, "$1");
  return m;
};
async function run(btn, fn) {
  if (btn) btn.disabled = true;
  try { return await fn(); } catch (e) { console.error(e); toast(errMsg(e), "err"); } finally { if (btn) btn.disabled = false; }
}

function openModal(title, html, { wide } = {}) {
  closeModal();
  const o = document.createElement("div"); o.className = "overlay"; o.id = "modal";
  o.innerHTML = `<div class="modal" role="dialog" aria-modal="true" aria-labelledby="mt" ${wide ? 'style="width:min(820px,100%)"' : ""}>
    <header><h2 id="mt">${esc(title)}</h2><button class="x" data-close aria-label="Cerrar">${ic("x")}</button></header><div id="mbody">${html}</div></div>`;
  document.body.appendChild(o);
  o.addEventListener("mousedown", e => { if (e.target === o) closeModal(); });
  o.querySelector("[data-close]").onclick = closeModal;
  const f = o.querySelector("input,select,textarea"); if (f) f.focus(); else o.querySelector("[data-close]").focus();
  return o;
}
function closeModal() { const o = $("#modal"); if (o) o.remove(); }
document.addEventListener("keydown", e => { if (e.key === "Escape") closeModal(); });

const opts = (arr, sel) => arr.map(o => `<option ${o === sel ? "selected" : ""}>${esc(o)}</option>`).join("");

/* ---------- Supabase ---------- */
const CFG = (() => { try { const l = JSON.parse(localStorage.getItem("mt_cfg") || "null"); if (l && l.SUPABASE_URL && l.SUPABASE_ANON_KEY) return l; } catch (e) {} return window.MT_CONFIG || {}; })();
const configurado = CFG.SUPABASE_URL && CFG.SUPABASE_ANON_KEY && !/TU-PROYECTO|TU-ANON/.test(CFG.SUPABASE_URL + CFG.SUPABASE_ANON_KEY);
let sb = null, me = null;
const app = $("#app");


/* ---------- Modo sin usuario: base de datos local en el navegador ---------- */
const LOCAL = !!(window.MT_CONFIG && window.MT_CONFIG.SIN_USUARIO);
const LOCAL_ME = { id: "local-admin", nombre: "Administrador (sin usuario)", email: "", rol: "admin", activo: true, created_at: new Date().toISOString() };
function localClient() {
  const KEY = "mt_local_v1";
  let DB = {}; try { DB = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) {}
  ["donaciones", "donacion_items", "items_inventario", "movimientos_inventario", "movimientos_tesoreria"].forEach(t => DB[t] = DB[t] || []);
  DB.profiles = [LOCAL_ME];
  const save = () => localStorage.setItem(KEY, JSON.stringify(DB));
  const uid = () => (crypto.randomUUID ? crypto.randomUUID() : "id" + Date.now() + Math.random().toString(36).slice(2));
  const stockOf = id => DB.movimientos_inventario.filter(m => m.item_id === id).reduce((s, m) => s + (m.tipo === "entrada" ? +m.cantidad : -m.cantidad), 0);
  const base = t => t === "inventario_stock" ? DB.items_inventario.map(i => ({ ...i, stock: stockOf(i.id) })) : (DB[t] || []);
  const embed = (t, r) => { r = { ...r };
    if (t === "donaciones") { r.registrador = DB.profiles.find(p => p.id === r.registrado_por) || null; r.revisor = DB.profiles.find(p => p.id === r.revisado_por) || null; r.donacion_items = DB.donacion_items.filter(i => i.donacion_id === r.id); }
    if (t === "movimientos_inventario") { const i = DB.items_inventario.find(x => x.id === r.item_id); r.item = i ? { nombre: i.nombre, unidad: i.unidad } : null; }
    return r; };
  const nuevo = (t, r) => {
    const o = { id: uid(), created_at: new Date().toISOString(), ...r };
    if (t === "donaciones") Object.assign(o, { estado: "pendiente", fecha: r.fecha || hoy(), registrado_por: me.id, revisado_por: null, revisado_at: null, motivo_rechazo: null });
    if (t === "items_inventario") { o.stock_minimo = r.stock_minimo || 0; if (DB.items_inventario.some(i => i.nombre.toLowerCase() === o.nombre.toLowerCase() && i.unidad.toLowerCase() === o.unidad.toLowerCase())) throw new Error("Ya existe ese artículo con esa unidad"); }
    if (t === "movimientos_inventario") { o.fecha = r.fecha || hoy(); if (o.tipo === "salida" && +o.cantidad > stockOf(o.item_id)) throw new Error(`Stock insuficiente: disponible ${stockOf(o.item_id)}, solicitado ${o.cantidad}`); }
    if (t === "movimientos_tesoreria") o.fecha = r.fecha || hoy();
    return o; };
  function q(t) {
    let op = "select", payload = null, filters = [], ord = [], lim = null, head = false, one = null;
    const b = {
      select(c, o) { if (o && o.head) head = true; return b; },
      insert(p) { op = "insert"; payload = p; return b; }, update(p) { op = "update"; payload = p; return b; }, delete() { op = "delete"; return b; },
      eq(k, v) { filters.push(r => r[k] === v); return b; }, gte(k, v) { filters.push(r => r[k] >= v); return b; }, lte(k, v) { filters.push(r => r[k] <= v); return b; },
      order(k, o) { ord.push([k, o && o.ascending === false ? -1 : 1]); return b; }, limit(n) { lim = n; return b; },
      single() { one = "single"; return b; }, maybeSingle() { one = "maybe"; return b; },
      then(res, rej) { return Promise.resolve().then(exec).then(res, rej); } };
    function exec() {
      try {
        let rows;
        if (op === "insert") { rows = (Array.isArray(payload) ? payload : [payload]).map(r => nuevo(t, r)); DB[t].push(...rows); }
        else if (op === "update") { rows = DB[t].filter(r => filters.every(f => f(r))); rows.forEach(r => Object.assign(r, payload)); }
        else if (op === "delete") { rows = DB[t].filter(r => filters.every(f => f(r))); const ids = rows.map(r => r.id); DB[t] = DB[t].filter(r => !ids.includes(r.id)); if (t === "donaciones") DB.donacion_items = DB.donacion_items.filter(i => !ids.includes(i.donacion_id)); rows = []; }
        else { rows = base(t).filter(r => filters.every(f => f(r))).map(r => embed(t, r)); }
        if (op !== "select") save();
        ord.length && rows.sort((a, c) => { for (const [k, d] of ord) { if (a[k] > c[k]) return d; if (a[k] < c[k]) return -d; } return 0; });
        if (lim) rows = rows.slice(0, lim);
        if (head) return { data: null, count: rows.length, error: null };
        if (one === "single") return rows[0] ? { data: rows[0], error: null } : { data: null, error: new Error("No encontrado") };
        if (one === "maybe") return { data: rows[0] || null, error: null };
        return { data: rows, count: rows.length, error: null };
      } catch (e) { return { data: null, error: e }; }
    }
    return b;
  }
  const rpc = async (fn, a) => {
    try {
      const d = DB.donaciones.find(x => x.id === a.p_id); if (!d) throw new Error("Donación no encontrada"); if (d.estado !== "pendiente") throw new Error("Esta donación ya fue revisada");
      if (fn === "rechazar_donacion") { Object.assign(d, { estado: "rechazada", revisado_por: me.id, revisado_at: new Date().toISOString(), motivo_rechazo: a.p_motivo }); }
      else {
        Object.assign(d, { estado: "confirmada", revisado_por: me.id, revisado_at: new Date().toISOString() });
        if (d.tipo === "monetaria") DB.movimientos_tesoreria.push(nuevo("movimientos_tesoreria", { tipo: "ingreso", fecha: d.fecha, concepto: "Donación de " + d.donante_nombre, categoria: "Donación", monto: d.monto, metodo: d.metodo_pago, referencia: d.referencia, donacion_id: d.id, created_by: me.id }));
        else DB.donacion_items.filter(i => i.donacion_id === d.id).forEach(it => {
          let item = DB.items_inventario.find(i => i.nombre.toLowerCase() === it.nombre.toLowerCase() && i.unidad.toLowerCase() === it.unidad.toLowerCase());
          if (!item) { item = nuevo("items_inventario", { nombre: it.nombre, categoria: it.categoria, unidad: it.unidad }); DB.items_inventario.push(item); }
          DB.movimientos_inventario.push(nuevo("movimientos_inventario", { item_id: item.id, tipo: "entrada", cantidad: +it.cantidad, motivo: "Donación de " + d.donante_nombre, donacion_id: d.id, fecha: d.fecha, created_by: me.id }));
        });
      }
      save(); return { error: null };
    } catch (e) { return { error: e }; }
  };
  return { auth: { signOut: async () => {}, getSession: async () => ({ data: { session: null } }), onAuthStateChange() {} },
    from: q, rpc, storage: { from: () => ({ upload: async () => ({ error: null }), createSignedUrl: async () => ({ data: null }) }) } };
}

const LOGO = window.MT_LOGO || "assets/logo.webp";
const isAdmin = () => me && me.rol === "admin";

/* ---------- Arranque ---------- */
async function boot() {
  if (LOCAL) { sb = localClient(); me = LOCAL_ME; shell(); route(); return; }
  if (!configurado || !window.supabase) return pantallaConfig();
  sb = window.supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_ANON_KEY);
  sb.auth.onAuthStateChange((ev) => { if (ev === "SIGNED_OUT") { me = null; pantallaAuth(); } });
  const { data: { session } } = await sb.auth.getSession();
  if (!session) return pantallaAuth();
  await cargarPerfil(session.user);
}

async function cargarPerfil(user) {
  const { data, error } = await sb.from("profiles").select("*").eq("id", user.id).maybeSingle();
  if (error || !data) { return pantallaAuth("No se encontró tu perfil. Verifica que el SQL de la base de datos se ejecutó completo."); }
  me = data;
  if (!me.activo) return pantallaPendiente();
  shell();
  route();
}

function pantallaConfig() {
  app.innerHTML = `<div class="auth"><div class="authbox"><img class="logo" src="${LOGO}" alt="Fundación MT Red de Apoyo">
    <div class="card"><h2>Conectar la base de datos</h2>
    <p class="muted small" style="margin:8px 0 0">Pega los datos de tu proyecto de Supabase (Project Settings → API). Usa solo la <b>anon public key</b>.</p>
    <form id="fc" class="grid" style="margin-top:14px" novalidate>
      <label class="f">Project URL<input class="in" name="url" placeholder="https://xxxx.supabase.co" required></label>
      <label class="f">anon public key<input class="in" name="key" placeholder="eyJ..." required></label>
      <button class="btn gold" type="submit">Guardar y continuar</button></form>
    ${window.supabase ? "" : `<div class="note err" style="margin-top:14px">No se pudo cargar Supabase. Revisa tu conexión a internet.</div>`}</div></div></div>`;
  $("#fc").onsubmit = e => { e.preventDefault(); const f = new FormData(e.target), u = f.get("url").trim().replace(/\/+$/, ""), k = f.get("key").trim();
    if (!/^https:\/\/.+\..+/.test(u) || k.length < 20) return toast("Revisa la URL y la clave", "err");
    localStorage.setItem("mt_cfg", JSON.stringify({ SUPABASE_URL: u, SUPABASE_ANON_KEY: k })); location.reload(); };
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
      const btn = e.target.querySelector("button[type=submit]"); btn.disabled = true;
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

/* ---------- Estructura y rutas ---------- */
let pendientes = 0;
function shell() {
  const items = [
    ["resumen", "Resumen", "home", false],
    ["donaciones", "Donaciones", "heart", false],
    ["nueva", "Registrar", "plus", false],
    ["por-confirmar", "Confirmar", "check", true],
    ["inventario", "Inventario", "box", true],
    ["tesoreria", "Tesorería", "coins", true],
    ["equipo", "Equipo", "users", true],
    ["exportar", "Excel", "sheet", true]
  ].filter(i => !i[3] || isAdmin());
  const link = i => `<a href="#/${i[0]}" data-r="${i[0]}">${ic(i[2])}<span>${i[1]}</span>${i[0] === "por-confirmar" ? `<span class="badge hide" id="bdg">0</span>` : ""}</a>`;
  // En móvil: se muestran las más usadas; el resto sigue en el menú lateral de escritorio
  const movil = items.filter(i => isAdmin() ? ["resumen", "donaciones", "por-confirmar", "inventario", "tesoreria"].includes(i[0]) : true);
  app.innerHTML = `<div class="layout">
    <aside class="side"><div class="brand"><img src="${LOGO}" alt=""><div><b>FUNDACIÓN MT</b><span>Red de Apoyo</span></div></div>
      <nav class="nav" aria-label="Principal">${items.map(link).join("")}</nav>
      <div class="me"><b>${esc(me.nombre)}</b><span class="small muted">${isAdmin() ? "Administrador" : "Colaborador"}</span><button class="btn sm ghost" id="out">${ic("out")}${LOCAL ? "Borrar datos" : "Salir"}</button></div></aside>
    <main id="view" tabindex="-1"></main>
    <nav class="bottom" aria-label="Principal">${movil.map(link).join("")}</nav></div>`;
  $("#out").onclick = () => { if (!LOCAL) return sb.auth.signOut(); if (confirm("¿Borrar TODOS los datos guardados en este navegador?")) { localStorage.removeItem("mt_local_v1"); location.reload(); } };
  actualizarBadge();
}
async function actualizarBadge() {
  if (!isAdmin()) return;
  const { count } = await sb.from("donaciones").select("id", { count: "exact", head: true }).eq("estado", "pendiente");
  pendientes = count || 0;
  $$("#bdg").forEach(b => { b.textContent = pendientes; b.classList.toggle("hide", !pendientes); });
}

const VISTAS = { resumen: vResumen, donaciones: vDonaciones, nueva: vNueva, "por-confirmar": () => vDonaciones("pendiente"), inventario: vInventario, tesoreria: vTesoreria, equipo: vEquipo, exportar: vExportar };
const SOLO_ADMIN = ["por-confirmar", "inventario", "tesoreria", "equipo", "exportar"];
async function route() {
  if (!me || !me.activo) return;
  let r = (location.hash.replace(/^#\//, "") || "resumen").split("?")[0];
  if (!VISTAS[r] || (SOLO_ADMIN.includes(r) && !isAdmin())) r = "resumen";
  $$("[data-r]").forEach(a => a.setAttribute("aria-current", a.dataset.r === r ? "page" : "false"));
  const v = $("#view"); if (!v) return;
  v.innerHTML = `<p class="muted">Cargando…</p>`;
  try { await VISTAS[r](); actualizarBadge(); } catch (e) { console.error(e); v.innerHTML = `<div class="note err" role="alert">No se pudo cargar: ${esc(errMsg(e))}</div>`; }
  window.scrollTo(0, 0);
}
window.addEventListener("hashchange", route);
const go = h => { if (location.hash === "#/" + h) route(); else location.hash = "#/" + h; };
const aviso = () => LOCAL ? `<div class="note" role="note" style="margin-bottom:16px"><b>Modo sin usuario.</b> Los datos se guardan solo en este navegador (no en Supabase) y los comprobantes no se conservan.</div>` : "";
const top = () => aviso() + `<div class="mtop"><img src="${LOGO}" alt=""><b>FUNDACIÓN MT</b><button class="btn sm ghost" onclick="document.getElementById('out')?.click()" aria-label="Salir">${ic("out")}</button></div>`;
const head = (t, sub, actions = "") => `${top()}<div class="head"><div><h1>${t}</h1>${sub ? `<p>${sub}</p>` : ""}</div><div class="actions">${actions}</div></div>`;
const empty = (msg) => `<div class="empty"><img src="${LOGO}" alt="">${msg}</div>`;

/* ---------- Resumen ---------- */
async function vResumen() {
  const v = $("#view");
  if (!isAdmin()) {
    const { data: ds = [] } = await sb.from("donaciones").select("*").order("fecha", { ascending: false });
    const c = e => ds.filter(d => d.estado === e).length;
    v.innerHTML = head(`Hola, ${esc(me.nombre.split(" ")[0])}`, "Registra las donaciones que recibes. El administrador las confirma.",
      `<a class="btn gold" href="#/nueva">${ic("plus")}Registrar donación</a>`) +
      `<div class="kpis"><div class="kpi"><div class="l">Registradas</div><div class="v">${ds.length}</div></div>
       <div class="kpi"><div class="l">Pendientes</div><div class="v">${c("pendiente")}</div></div>
       <div class="kpi"><div class="l">Confirmadas</div><div class="v">${c("confirmada")}</div></div>
       <div class="kpi"><div class="l">Rechazadas</div><div class="v">${c("rechazada")}</div></div></div>
       <h2 style="margin:20px 0 12px">Mis últimas donaciones</h2>${listaDon(ds.slice(0, 6))}`;
    bindLista(ds);
    return;
  }
  const [{ data: ds = [] }, { data: tes = [] }, { data: stock = [] }] = await Promise.all([
    sb.from("donaciones").select("*").order("fecha", { ascending: false }),
    sb.from("movimientos_tesoreria").select("*"),
    sb.from("inventario_stock").select("*")
  ]);
  const ing = tes.filter(t => t.tipo === "ingreso").reduce((s, t) => s + +t.monto, 0);
  const egr = tes.filter(t => t.tipo === "egreso").reduce((s, t) => s + +t.monto, 0);
  const mes = mesActual();
  const ingMes = tes.filter(t => t.tipo === "ingreso" && t.fecha.startsWith(mes)).reduce((s, t) => s + +t.monto, 0);
  const egrMes = tes.filter(t => t.tipo === "egreso" && t.fecha.startsWith(mes)).reduce((s, t) => s + +t.monto, 0);
  const pend = ds.filter(d => d.estado === "pendiente");
  const bajos = stock.filter(s => +s.stock <= +s.stock_minimo && +s.stock_minimo > 0);
  const unidades = stock.reduce((s, i) => s + (+i.stock || 0), 0);

  // últimos 6 meses
  const meses = []; const d0 = new Date(); d0.setDate(1);
  for (let i = 5; i >= 0; i--) { const d = new Date(d0.getFullYear(), d0.getMonth() - i, 1); meses.push(d.toLocaleDateString("en-CA").slice(0, 7)); }
  const serie = meses.map(m => ({ m, i: tes.filter(t => t.tipo === "ingreso" && t.fecha.startsWith(m)).reduce((s, t) => s + +t.monto, 0), e: tes.filter(t => t.tipo === "egreso" && t.fecha.startsWith(m)).reduce((s, t) => s + +t.monto, 0) }));
  const max = Math.max(1, ...serie.flatMap(s => [s.i, s.e]));
  const nm = m => new Date(m + "-15").toLocaleDateString("es-CO", { month: "short" });
  const bars = serie.map((s, k) => { const x = 20 + k * 86, hi = Math.round(s.i / max * 120), he = Math.round(s.e / max * 120);
    return `<g><rect x="${x}" y="${140 - hi}" width="28" height="${hi}" rx="4" fill="#e0b43a"><title>${nm(s.m)} ingresos ${cop(s.i)}</title></rect>
      <rect x="${x + 32}" y="${140 - he}" width="28" height="${he}" rx="4" fill="#5d78ff"><title>${nm(s.m)} egresos ${cop(s.e)}</title></rect>
      <text x="${x + 30}" y="160" text-anchor="middle" fill="#b4b9cc" font-size="12">${nm(s.m)}</text></g>`; }).join("");

  v.innerHTML = head("Resumen general", "Estado de la fundación al día de hoy.",
    `<a class="btn gold" href="#/nueva">${ic("plus")}Registrar donación</a>`) +
    `<div class="kpis">
      <div class="kpi gold"><div class="l">Saldo en tesorería</div><div class="v num">${cop(ing - egr)}</div><div class="s">Ingresos ${cop(ing)} · Egresos ${cop(egr)}</div></div>
      <div class="kpi"><div class="l">Ingresos del mes</div><div class="v num">${cop(ingMes)}</div><div class="s">Egresos ${cop(egrMes)}</div></div>
      <div class="kpi"><div class="l">Por confirmar</div><div class="v">${pend.length}</div><div class="s">${pend.length ? `<a href="#/por-confirmar">Revisar ahora</a>` : "Todo al día"}</div></div>
      <div class="kpi"><div class="l">Existencias</div><div class="v num">${num(unidades)}</div><div class="s">${stock.length} artículos · ${bajos.length} con stock bajo</div></div></div>
    <div class="cols">
      <div class="card"><h2>Ingresos y egresos · 6 meses</h2>
        <svg viewBox="0 0 520 172" style="width:100%;margin-top:12px" role="img" aria-label="Gráfico de ingresos y egresos de los últimos seis meses">${bars}</svg>
        <p class="small muted"><span style="color:#e0b43a">■</span> Ingresos &nbsp; <span style="color:#7d93ff">■</span> Egresos</p></div>
      <div class="card"><h2>Stock bajo</h2><div class="list" style="margin-top:12px">${bajos.length ? bajos.slice(0, 6).map(s => `<div class="row" style="cursor:default;grid-template-columns:1fr auto"><div><div class="t">${esc(s.nombre)}</div><div class="small muted">Mínimo ${num(s.stock_minimo)} ${esc(s.unidad)}</div></div><b class="neg num">${num(s.stock)}</b></div>`).join("") : `<p class="muted">Ningún artículo por debajo del mínimo.</p>`}</div></div></div>
    <h2 style="margin:24px 0 12px">Donaciones recientes</h2>${listaDon(ds.slice(0, 6))}`;
  bindLista(ds);
}

/* ---------- Donaciones ---------- */
let donCache = [];
const listaDon = ds => ds.length ? `<div class="list">${ds.map(d => `<button class="row" data-id="${d.id}">
  <div class="ico ${d.tipo === "monetaria" ? "m" : ""}">${ic(d.tipo === "monetaria" ? "coins" : "box")}</div>
  <div><div class="t">${esc(d.donante_nombre)}</div><div class="small muted">${fdate(d.fecha)} · ${d.tipo === "monetaria" ? "Monetaria" : "Física"}${d.registrador?.nombre ? " · por " + esc(d.registrador.nombre) : ""}</div></div>
  <div class="end">${d.tipo === "monetaria" ? `<b class="num">${cop(d.monto)}</b>` : `<span class="small muted">${(d.donacion_items || []).length} artículo(s)</span>`}<span class="chip ${d.estado}">${d.estado[0].toUpperCase() + d.estado.slice(1)}</span></div></button>`).join("")}</div>`
  : empty("Aún no hay donaciones registradas.");
function bindLista(ds) { donCache = ds; $$(".row[data-id]").forEach(b => b.onclick = () => detalleDon(b.dataset.id)); }

async function cargarDon() {
  const { data, error } = await sb.from("donaciones").select("*, registrador:profiles!donaciones_registrado_por_fkey(nombre), donacion_items(*)").order("fecha", { ascending: false }).order("created_at", { ascending: false });
  if (error) throw error; return data || [];
}

async function vDonaciones(estadoInicial) {
  const v = $("#view"); const ds = await cargarDon();
  const pre = typeof estadoInicial === "string" ? estadoInicial : "";
  v.innerHTML = head(pre === "pendiente" ? "Por confirmar" : "Donaciones", pre === "pendiente" ? "Revisa y confirma lo que registró tu equipo." : isAdmin() ? "Todas las donaciones registradas." : "Las donaciones que has registrado.",
    `<a class="btn gold" href="#/nueva">${ic("plus")}Registrar</a>`) +
    `<div class="filters"><label class="sr" for="q">Buscar</label><input class="in grow" id="q" type="search" placeholder="Buscar por donante o descripción">
      <label class="sr" for="fe">Estado</label><select class="in" id="fe"><option value="">Todos los estados</option>${["pendiente", "confirmada", "rechazada"].map(e => `<option value="${e}" ${e === pre ? "selected" : ""}>${e[0].toUpperCase() + e.slice(1)}</option>`).join("")}</select>
      <label class="sr" for="ft">Tipo</label><select class="in" id="ft"><option value="">Todos los tipos</option><option value="monetaria">Monetarias</option><option value="fisica">Físicas</option></select></div>
    <div id="lst"></div>`;
  const pintar = () => {
    const q = $("#q").value.trim().toLowerCase(), e = $("#fe").value, t = $("#ft").value;
    const f = ds.filter(d => (!e || d.estado === e) && (!t || d.tipo === t) && (!q || (d.donante_nombre + " " + (d.descripcion || "") + " " + (d.referencia || "")).toLowerCase().includes(q)));
    $("#lst").innerHTML = pre === "pendiente" && !f.length ? empty("No hay donaciones esperando confirmación.") : listaDon(f);
    bindLista(ds);
  };
  ["input", "change"].forEach(ev => v.addEventListener(ev, e => { if (e.target.matches("#q,#fe,#ft")) pintar(); }));
  pintar();
}

async function urlArchivo(path) {
  if (!path) return null;
  const { data } = await sb.storage.from("comprobantes").createSignedUrl(path, 300);
  return data ? data.signedUrl : null;
}

async function detalleDon(id) {
  const d = donCache.find(x => x.id === id) || (await cargarDon()).find(x => x.id === id); if (!d) return;
  const url = await urlArchivo(d.comprobante_path);
  const items = (d.donacion_items || []);
  const total = items.reduce((s, i) => s + (+i.valor_estimado || 0), 0);
  const o = openModal(`Donación de ${d.donante_nombre}`, `
    <p style="margin-bottom:16px"><span class="chip ${d.estado}">${d.estado[0].toUpperCase() + d.estado.slice(1)}</span> <span class="chip tipo">${d.tipo === "monetaria" ? "Monetaria" : "Física"}</span></p>
    <dl class="dl">
      <dt>Fecha</dt><dd>${fdate(d.fecha)}</dd>
      <dt>Donante</dt><dd>${esc(d.donante_nombre)}${d.donante_contacto ? `<br><span class="muted small">${esc(d.donante_contacto)}</span>` : ""}</dd>
      ${d.tipo === "monetaria" ? `<dt>Monto</dt><dd><b class="num" style="font-size:18px">${cop(d.monto)}</b></dd><dt>Método</dt><dd>${esc(d.metodo_pago || "—")}</dd><dt>Referencia</dt><dd>${esc(d.referencia || "—")}</dd>` : ""}
      ${d.descripcion ? `<dt>Notas</dt><dd>${esc(d.descripcion)}</dd>` : ""}
      <dt>Registrada por</dt><dd>${esc(d.registrador?.nombre || "—")} <span class="muted small">· ${fdt(d.created_at)}</span></dd>
      ${d.revisado_at ? `<dt>Revisión</dt><dd>${fdt(d.revisado_at)}</dd>` : ""}
      ${d.motivo_rechazo ? `<dt>Motivo rechazo</dt><dd>${esc(d.motivo_rechazo)}</dd>` : ""}
      ${url ? `<dt>Soporte</dt><dd><a href="${esc(url)}" target="_blank" rel="noopener">${ic("clip")} Ver comprobante / foto</a></dd>` : ""}
    </dl>
    ${items.length ? `<h3 style="margin:18px 0 10px">Artículos</h3><div class="tablewrap"><table><thead><tr><th>Artículo</th><th>Categoría</th><th class="right">Cantidad</th><th class="right">Valor est.</th></tr></thead><tbody>
      ${items.map(i => `<tr><td>${esc(i.nombre)}</td><td>${esc(i.categoria)}</td><td class="right num">${num(i.cantidad)} ${esc(i.unidad)}</td><td class="right num">${i.valor_estimado != null ? cop(i.valor_estimado) : "—"}</td></tr>`).join("")}</tbody></table></div>
      ${total ? `<p class="small muted right" style="margin-top:8px">Valor estimado total: <b>${cop(total)}</b></p>` : ""}` : ""}
    <div id="rej" class="hide" style="margin-top:16px"><label class="f">Motivo del rechazo<textarea class="in" id="motivo" placeholder="Explica por qué se rechaza"></textarea></label></div>
    <div class="foot">
      ${d.estado === "pendiente" && isAdmin() ? `<button class="btn bad" id="brj">Rechazar</button><button class="btn ok" id="bok">${ic("check")}Confirmar donación</button>` : ""}
      ${d.estado === "pendiente" && !isAdmin() && d.registrado_por === me.id ? `<button class="btn bad" id="bdel">${ic("trash")}Eliminar</button>` : ""}
      ${isAdmin() && d.estado !== "pendiente" ? `<button class="btn bad ghost sm" id="bdel">${ic("trash")}Eliminar registro</button>` : ""}
      <button class="btn ghost" data-close2>Cerrar</button></div>`, { wide: true });
  $("[data-close2]", o).onclick = closeModal;
  const bok = $("#bok", o), brj = $("#brj", o), bdel = $("#bdel", o);
  if (bok) bok.onclick = () => run(bok, async () => { const { error } = await sb.rpc("confirmar_donacion", { p_id: id }); if (error) throw error; toast("Donación confirmada y registrada en " + (d.tipo === "monetaria" ? "tesorería" : "inventario")); closeModal(); route(); });
  if (brj) brj.onclick = () => {
    const box = $("#rej", o);
    if (box.classList.contains("hide")) { box.classList.remove("hide"); $("#motivo", o).focus(); brj.textContent = "Confirmar rechazo"; return; }
    const m = $("#motivo", o).value.trim(); if (!m) return toast("Escribe el motivo del rechazo", "err");
    run(brj, async () => { const { error } = await sb.rpc("rechazar_donacion", { p_id: id, p_motivo: m }); if (error) throw error; toast("Donación rechazada"); closeModal(); route(); });
  };
  if (bdel) bdel.onclick = () => { if (!confirm("¿Eliminar esta donación? No se puede deshacer." + (d.estado === "confirmada" ? " Los movimientos ya generados en tesorería e inventario NO se borran." : ""))) return;
    run(bdel, async () => { const { error } = await sb.from("donaciones").delete().eq("id", id); if (error) throw error; toast("Donación eliminada"); closeModal(); route(); }); };
}

/* ---------- Registrar donación ---------- */
function vNueva() {
  const v = $("#view"); let tipo = "monetaria", fila = 0;
  v.innerHTML = head("Registrar donación", isAdmin() ? "Como administrador, también puedes confirmarla de inmediato." : "El administrador la revisará y confirmará.") + `
  <form class="card" id="fd" novalidate style="display:grid;gap:18px">
    <div><span class="muted small" style="font-weight:600">Tipo de donación</span><div style="margin-top:8px"><div class="seg" role="group" aria-label="Tipo de donación"><button type="button" data-t="monetaria" aria-pressed="true">${ic("coins")} Monetaria</button><button type="button" data-t="fisica" aria-pressed="false">${ic("box")} Física</button></div></div></div>
    <div class="grid g2">
      <label class="f">Nombre del donante *<input class="in" name="donante_nombre" required maxlength="120" autocomplete="off"></label>
      <label class="f">Contacto (teléfono o correo)<input class="in" name="donante_contacto" maxlength="120" autocomplete="off"></label>
      <label class="f">Fecha de la donación *<input class="in" type="date" name="fecha" value="${hoy()}" max="${hoy()}" required></label>
    </div>
    <div id="sec-m" class="grid g3">
      <label class="f">Monto (COP) *<input class="in" type="number" name="monto" min="1" step="1" inputmode="numeric" placeholder="50000"></label>
      <label class="f">Método de pago<select class="in" name="metodo_pago">${opts(METODOS)}</select></label>
      <label class="f">Referencia / n.º de transacción<input class="in" name="referencia" maxlength="80"></label>
    </div>
    <div id="sec-f" class="hide"><div id="items" class="grid"></div><button type="button" class="btn sm" id="add" style="margin-top:12px">${ic("plus")}Agregar artículo</button></div>
    <label class="f">Notas<textarea class="in" name="descripcion" maxlength="500" placeholder="Detalles adicionales (opcional)"></textarea></label>
    <label class="f"><span id="lblf">Comprobante de pago (imagen o PDF)</span><input class="in" type="file" name="archivo" accept="image/*,application/pdf"></label>
    <div class="foot" style="margin:0"><a class="btn ghost" href="#/donaciones">Cancelar</a><button class="btn gold" type="submit">Registrar donación</button></div>
  </form>`;
  const itemsBox = $("#items");
  const addItem = () => {
    const n = ++fila; const d = document.createElement("div"); d.className = "itemrow";
    d.innerHTML = `<label class="f span2">Artículo *<input class="in" data-k="nombre" maxlength="100" placeholder="Arroz, cobijas…"></label>
      <label class="f">Categoría<select class="in" data-k="categoria">${opts(CATEGORIAS)}</select></label>
      <label class="f">Cantidad *<input class="in" data-k="cantidad" type="number" min="0.01" step="any" inputmode="decimal"></label>
      <label class="f">Unidad<input class="in" data-k="unidad" list="uni" value="unidades" maxlength="20"></label>
      <label class="f">Valor est. (COP)<input class="in" data-k="valor" type="number" min="0" step="1" inputmode="numeric"></label>
      <button type="button" class="btn sm bad" aria-label="Quitar artículo ${n}" style="min-height:44px;padding:0">${ic("trash")}</button>`;
    $("button", d).onclick = () => { if ($$(".itemrow").length > 1) d.remove(); };
    itemsBox.appendChild(d);
  };
  if (!$("#uni")) { const dl = document.createElement("datalist"); dl.id = "uni"; dl.innerHTML = ["unidades", "kg", "libras", "litros", "cajas", "paquetes", "bolsas", "pares", "frascos"].map(u => `<option>${u}</option>`).join(""); document.body.appendChild(dl); }
  addItem(); $("#add").onclick = addItem;
  $$("[data-t]").forEach(b => b.onclick = () => {
    tipo = b.dataset.t; $$("[data-t]").forEach(x => x.setAttribute("aria-pressed", x === b));
    $("#sec-m").classList.toggle("hide", tipo !== "monetaria"); $("#sec-f").classList.toggle("hide", tipo !== "fisica");
    $("#lblf").textContent = tipo === "monetaria" ? "Comprobante de pago (imagen o PDF)" : "Foto de lo recibido (opcional)";
  });
  $("#fd").onsubmit = async e => {
    e.preventDefault(); const f = new FormData(e.target); const btn = e.target.querySelector("button[type=submit]");
    const nombre = f.get("donante_nombre").trim(); if (!nombre) return toast("Escribe el nombre del donante", "err");
    const reg = { tipo, donante_nombre: nombre, donante_contacto: f.get("donante_contacto").trim() || null, fecha: f.get("fecha"), descripcion: f.get("descripcion").trim() || null };
    let items = [];
    if (tipo === "monetaria") {
      const m = Number(f.get("monto")); if (!(m > 0)) return toast("Escribe un monto válido", "err");
      Object.assign(reg, { monto: m, metodo_pago: f.get("metodo_pago"), referencia: f.get("referencia").trim() || null });
    } else {
      items = $$(".itemrow").map(r => { const g = k => $(`[data-k=${k}]`, r).value.trim(); return { nombre: g("nombre"), categoria: g("categoria"), cantidad: Number(g("cantidad")), unidad: g("unidad") || "unidades", valor_estimado: g("valor") === "" ? null : Number(g("valor")) }; }).filter(i => i.nombre || i.cantidad);
      if (!items.length || items.some(i => !i.nombre || !(i.cantidad > 0))) return toast("Cada artículo necesita nombre y cantidad mayor a 0", "err");
    }
    const file = f.get("archivo");
    if (file && file.size > 8 * 1024 * 1024) return toast("El archivo no puede pesar más de 8 MB", "err");
    run(btn, async () => {
      if (file && file.size) {
        const path = `${me.id}/${Date.now()}-${file.name.replace(/[^\w.\-]+/g, "_")}`;
        const { error } = await sb.storage.from("comprobantes").upload(path, file, { contentType: file.type }); if (error) throw error; reg.comprobante_path = path;
      }
      const { data, error } = await sb.from("donaciones").insert(reg).select("id").single(); if (error) throw error;
      if (items.length) {
        const { error: e2 } = await sb.from("donacion_items").insert(items.map(i => ({ ...i, donacion_id: data.id })));
        if (e2) { await sb.from("donaciones").delete().eq("id", data.id); throw e2; }
      }
      toast("Donación registrada" + (isAdmin() ? "" : ". Quedó pendiente de confirmación."));
      go(isAdmin() ? "por-confirmar" : "donaciones");
    });
  };
}

/* ---------- Inventario (admin) ---------- */
async function vInventario() {
  const v = $("#view");
  const [{ data: stock = [], error }, { data: movs = [] }] = await Promise.all([
    sb.from("inventario_stock").select("*").order("nombre"),
    sb.from("movimientos_inventario").select("*, item:items_inventario(nombre,unidad)").order("fecha", { ascending: false }).order("created_at", { ascending: false }).limit(200)
  ]);
  if (error) throw error;
  let tab = "ex";
  v.innerHTML = head("Inventario", "Existencias de donaciones físicas. Las entradas se generan al confirmar donaciones.",
    `<button class="btn" id="bn">${ic("plus")}Nuevo artículo</button><button class="btn gold" id="bs">${ic("out")}Registrar salida</button>`) +
    `<div class="tabs" role="tablist"><button role="tab" data-tb="ex" aria-selected="true">Existencias</button><button role="tab" data-tb="mv" aria-selected="false">Movimientos</button></div><div id="tbody"></div>`;
  const pintar = () => {
    $$("[data-tb]").forEach(b => b.setAttribute("aria-selected", b.dataset.tb === tab));
    if (tab === "ex") {
      $("#tbody").innerHTML = `<div class="filters"><label class="sr" for="qi">Buscar</label><input class="in grow" id="qi" type="search" placeholder="Buscar artículo"><label class="sr" for="ci">Categoría</label><select class="in" id="ci"><option value="">Todas las categorías</option>${CATEGORIAS.map(c => `<option>${c}</option>`).join("")}</select></div><div id="tx"></div>`;
      const f = () => { const q = $("#qi").value.toLowerCase(), c = $("#ci").value; const r = stock.filter(s => (!c || s.categoria === c) && (!q || s.nombre.toLowerCase().includes(q)));
        $("#tx").innerHTML = r.length ? `<div class="tablewrap"><table><thead><tr><th>Artículo</th><th>Categoría</th><th class="right">Stock</th><th>Unidad</th><th>Estado</th><th></th></tr></thead><tbody>${r.map(s => { const bajo = +s.stock_minimo > 0 && +s.stock <= +s.stock_minimo;
          return `<tr><td><b>${esc(s.nombre)}</b>${s.ubicacion ? `<div class="small muted">${esc(s.ubicacion)}</div>` : ""}</td><td>${esc(s.categoria)}</td><td class="right num"><b>${num(s.stock)}</b></td><td>${esc(s.unidad)}</td><td>${bajo ? `<span class="chip rechazada">Stock bajo</span>` : +s.stock === 0 ? `<span class="chip pendiente">Agotado</span>` : `<span class="chip confirmada">Disponible</span>`}</td><td class="right nowrap"><button class="btn sm" data-ed="${s.id}">Editar</button></td></tr>`; }).join("")}</tbody></table></div>` : empty("No hay artículos en el inventario todavía. Se crean solos al confirmar una donación física.");
        $$("[data-ed]").forEach(b => b.onclick = () => editarItem(stock.find(s => s.id === b.dataset.ed))); };
      $("#qi").oninput = f; $("#ci").onchange = f; f();
    } else {
      $("#tbody").innerHTML = movs.length ? `<div class="tablewrap"><table><thead><tr><th>Fecha</th><th>Artículo</th><th>Tipo</th><th class="right">Cantidad</th><th>Detalle</th></tr></thead><tbody>${movs.map(m => `<tr><td class="nowrap">${fdate(m.fecha)}</td><td>${esc(m.item?.nombre || "")}</td><td>${m.tipo === "entrada" ? `<span class="chip confirmada">Entrada</span>` : `<span class="chip rechazada">Salida</span>`}</td><td class="right num ${m.tipo === "entrada" ? "pos" : "neg"}">${m.tipo === "entrada" ? "+" : "−"}${num(m.cantidad)} ${esc(m.item?.unidad || "")}</td><td class="small">${esc([m.destino && "Para: " + m.destino, m.motivo].filter(Boolean).join(" · "))}</td></tr>`).join("")}</tbody></table></div>` : empty("Sin movimientos todavía.");
    }
  };
  $$("[data-tb]").forEach(b => b.onclick = () => { tab = b.dataset.tb; pintar(); });
  pintar();

  $("#bn").onclick = () => formItem();
  $("#bs").onclick = () => {
    if (!stock.some(s => +s.stock > 0)) return toast("No hay artículos con existencias para entregar", "err");
    const o = openModal("Registrar salida de inventario", `<form id="fs" class="grid" novalidate>
      <label class="f">Artículo<select class="in" name="item">${stock.filter(s => +s.stock > 0).map(s => `<option value="${s.id}">${esc(s.nombre)} — disponible ${num(s.stock)} ${esc(s.unidad)}</option>`).join("")}</select></label>
      <div class="grid g2"><label class="f">Cantidad *<input class="in" type="number" name="cantidad" min="0.01" step="any" required></label><label class="f">Fecha<input class="in" type="date" name="fecha" value="${hoy()}" max="${hoy()}"></label></div>
      <label class="f">Entregado a (beneficiario / lugar) *<input class="in" name="destino" maxlength="120" required></label>
      <label class="f">Motivo / observación<input class="in" name="motivo" maxlength="160" placeholder="Entrega de mercado, jornada, ajuste…"></label>
      <div class="foot" style="margin:0"><button type="button" class="btn ghost" data-close2>Cancelar</button><button class="btn gold" type="submit">Registrar salida</button></div></form>`);
    $("[data-close2]", o).onclick = closeModal;
    $("#fs", o).onsubmit = e => { e.preventDefault(); const f = new FormData(e.target), q = Number(f.get("cantidad")), dest = f.get("destino").trim();
      if (!(q > 0) || !dest) return toast("Indica cantidad y a quién se entrega", "err");
      run(e.target.querySelector("button[type=submit]"), async () => { const { error } = await sb.from("movimientos_inventario").insert({ item_id: f.get("item"), tipo: "salida", cantidad: q, destino: dest, motivo: f.get("motivo").trim() || null, fecha: f.get("fecha") }); if (error) throw error; toast("Salida registrada"); closeModal(); route(); }); };
  };
}
function editarItem(s) { formItem(s); }
function formItem(s) {
  const o = openModal(s ? "Editar artículo" : "Nuevo artículo", `<form id="fi" class="grid" novalidate>
    <label class="f">Nombre *<input class="in" name="nombre" value="${esc(s?.nombre || "")}" maxlength="100" required></label>
    <div class="grid g2"><label class="f">Categoría<select class="in" name="categoria">${opts(CATEGORIAS, s?.categoria)}</select></label><label class="f">Unidad<input class="in" name="unidad" list="uni" value="${esc(s?.unidad || "unidades")}" maxlength="20"></label></div>
    <div class="grid g2"><label class="f">Stock mínimo (alerta)<input class="in" type="number" name="minimo" min="0" step="any" value="${s ? s.stock_minimo : 0}"></label><label class="f">Ubicación<input class="in" name="ubicacion" value="${esc(s?.ubicacion || "")}" maxlength="80" placeholder="Bodega, estante…"></label></div>
    ${s ? "" : `<label class="f">Existencias iniciales (opcional)<input class="in" type="number" name="inicial" min="0" step="any" value="0"></label>`}
    <div class="foot" style="margin:0"><button type="button" class="btn ghost" data-close2>Cancelar</button><button class="btn gold" type="submit">Guardar</button></div></form>`);
  $("[data-close2]", o).onclick = closeModal;
  $("#fi", o).onsubmit = e => { e.preventDefault(); const f = new FormData(e.target), nombre = f.get("nombre").trim(); if (!nombre) return toast("Escribe el nombre", "err");
    const row = { nombre, categoria: f.get("categoria"), unidad: f.get("unidad").trim() || "unidades", stock_minimo: Number(f.get("minimo")) || 0, ubicacion: f.get("ubicacion").trim() || null };
    run(e.target.querySelector("button[type=submit]"), async () => {
      if (s) { const { error } = await sb.from("items_inventario").update(row).eq("id", s.id); if (error) throw error; }
      else { const { data, error } = await sb.from("items_inventario").insert(row).select("id").single(); if (error) throw error; const ini = Number(f.get("inicial")) || 0;
        if (ini > 0) { const { error: e2 } = await sb.from("movimientos_inventario").insert({ item_id: data.id, tipo: "entrada", cantidad: ini, motivo: "Existencias iniciales" }); if (e2) throw e2; } }
      toast("Artículo guardado"); closeModal(); route(); }); };
}

/* ---------- Tesorería (admin) ---------- */
async function vTesoreria() {
  const v = $("#view");
  const { data: tes = [], error } = await sb.from("movimientos_tesoreria").select("*").order("fecha", { ascending: false }).order("created_at", { ascending: false });
  if (error) throw error;
  const sum = (a, t) => a.filter(x => x.tipo === t).reduce((s, x) => s + +x.monto, 0);
  v.innerHTML = head("Tesorería", "Ingresos por donaciones confirmadas y egresos de la fundación.",
    `<button class="btn" data-n="ingreso">${ic("plus")}Ingreso manual</button><button class="btn gold" data-n="egreso">${ic("out")}Registrar egreso</button>`) +
    `<div class="kpis"><div class="kpi gold"><div class="l">Saldo total</div><div class="v num">${cop(sum(tes, "ingreso") - sum(tes, "egreso"))}</div></div><div class="kpi"><div class="l">Ingresos</div><div class="v num" id="ki">—</div></div><div class="kpi"><div class="l">Egresos</div><div class="v num" id="ke">—</div></div><div class="kpi"><div class="l">Resultado del periodo</div><div class="v num" id="kr">—</div></div></div>
    <div class="filters"><label class="sr" for="fm">Periodo</label><input class="in" type="month" id="fm" value="${mesActual()}"><button class="btn sm ghost" id="fall">Ver todo</button>
      <label class="sr" for="ftp">Tipo</label><select class="in" id="ftp"><option value="">Ingresos y egresos</option><option value="ingreso">Solo ingresos</option><option value="egreso">Solo egresos</option></select></div><div id="tl"></div>`;
  const pintar = () => {
    const m = $("#fm").value, t = $("#ftp").value; const r = tes.filter(x => (!m || x.fecha.startsWith(m)) && (!t || x.tipo === t));
    const i = sum(r, "ingreso"), e = sum(r, "egreso"); $("#ki").textContent = cop(i); $("#ke").textContent = cop(e); $("#kr").textContent = cop(i - e); $("#kr").className = "v num " + (i - e < 0 ? "neg" : "");
    $("#tl").innerHTML = r.length ? `<div class="tablewrap"><table><thead><tr><th>Fecha</th><th>Concepto</th><th>Categoría</th><th>Método</th><th class="right">Monto</th><th></th></tr></thead><tbody>${r.map(x => `<tr><td class="nowrap">${fdate(x.fecha)}</td><td>${esc(x.concepto)}${x.referencia ? `<div class="small muted">Ref. ${esc(x.referencia)}</div>` : ""}</td><td>${esc(x.categoria)}</td><td>${esc(x.metodo || "—")}</td><td class="right num ${x.tipo === "ingreso" ? "pos" : "neg"}"><b>${x.tipo === "ingreso" ? "+" : "−"}${cop(x.monto)}</b></td><td class="right nowrap">${x.comprobante_path ? `<button class="btn sm ghost" data-cp="${esc(x.comprobante_path)}" aria-label="Ver soporte">${ic("clip")}</button>` : ""}${x.donacion_id ? `<span class="small muted">Donación</span>` : `<button class="btn sm ghost bad" data-del="${x.id}" aria-label="Eliminar movimiento">${ic("trash")}</button>`}</td></tr>`).join("")}</tbody></table></div>` : empty("No hay movimientos en este periodo.");
    $$("[data-cp]").forEach(b => b.onclick = async () => { const u = await urlArchivo(b.dataset.cp); if (u) window.open(u, "_blank", "noopener"); else toast("No se pudo abrir el soporte", "err"); });
    $$("[data-del]").forEach(b => b.onclick = () => { if (confirm("¿Eliminar este movimiento?")) run(b, async () => { const { error } = await sb.from("movimientos_tesoreria").delete().eq("id", b.dataset.del); if (error) throw error; toast("Movimiento eliminado"); route(); }); });
  };
  $("#fm").onchange = pintar; $("#ftp").onchange = pintar; $("#fall").onclick = () => { $("#fm").value = ""; pintar(); }; pintar();
  $$("[data-n]").forEach(b => b.onclick = () => {
    const tp = b.dataset.n;
    const o = openModal(tp === "egreso" ? "Registrar egreso" : "Registrar ingreso manual", `<form id="ft" class="grid" novalidate>
      <label class="f">Concepto *<input class="in" name="concepto" maxlength="140" required></label>
      <div class="grid g2"><label class="f">Monto (COP) *<input class="in" type="number" name="monto" min="1" step="1" required inputmode="numeric"></label><label class="f">Fecha<input class="in" type="date" name="fecha" value="${hoy()}"></label></div>
      <div class="grid g2"><label class="f">Categoría<select class="in" name="categoria">${opts(CAT_TES, tp === "egreso" ? "Ayudas entregadas" : "Donación")}</select></label><label class="f">Método<select class="in" name="metodo">${opts(METODOS)}</select></label></div>
      <label class="f">Referencia<input class="in" name="referencia" maxlength="80"></label>
      <label class="f">Soporte (imagen o PDF)<input class="in" type="file" name="archivo" accept="image/*,application/pdf"></label>
      <div class="foot" style="margin:0"><button type="button" class="btn ghost" data-close2>Cancelar</button><button class="btn gold" type="submit">Guardar</button></div></form>`);
    $("[data-close2]", o).onclick = closeModal;
    $("#ft", o).onsubmit = e => { e.preventDefault(); const f = new FormData(e.target), monto = Number(f.get("monto")), concepto = f.get("concepto").trim();
      if (!concepto || !(monto > 0)) return toast("Indica concepto y un monto válido", "err");
      const file = f.get("archivo");
      run(e.target.querySelector("button[type=submit]"), async () => {
        const row = { tipo: tp, fecha: f.get("fecha"), concepto, categoria: f.get("categoria"), monto, metodo: f.get("metodo"), referencia: f.get("referencia").trim() || null };
        if (file && file.size) { const path = `${me.id}/${Date.now()}-${file.name.replace(/[^\w.\-]+/g, "_")}`; const { error } = await sb.storage.from("comprobantes").upload(path, file, { contentType: file.type }); if (error) throw error; row.comprobante_path = path; }
        const { error } = await sb.from("movimientos_tesoreria").insert(row); if (error) throw error; toast("Movimiento registrado"); closeModal(); route(); }); };
  });
}

/* ---------- Equipo (admin) ---------- */
async function vEquipo() {
  const v = $("#view");
  const { data: ps = [], error } = await sb.from("profiles").select("*").order("created_at"); if (error) throw error;
  v.innerHTML = head("Equipo", "Aprueba cuentas nuevas y define quién es administrador.") +
    `<div class="tablewrap"><table><thead><tr><th>Nombre</th><th>Correo</th><th>Rol</th><th>Estado</th><th></th></tr></thead><tbody>${ps.map(p => `<tr><td><b>${esc(p.nombre)}</b>${p.id === me.id ? ` <span class="small muted">(tú)</span>` : ""}</td><td>${esc(p.email || "")}</td>
      <td><label class="sr" for="r${p.id}">Rol de ${esc(p.nombre)}</label><select class="in" id="r${p.id}" data-rol="${p.id}" ${p.id === me.id ? "disabled" : ""} style="min-height:38px"><option value="colaborador" ${p.rol === "colaborador" ? "selected" : ""}>Colaborador</option><option value="admin" ${p.rol === "admin" ? "selected" : ""}>Administrador</option></select></td>
      <td>${p.activo ? `<span class="chip confirmada">Activo</span>` : `<span class="chip pendiente">Pendiente</span>`}</td>
      <td class="right">${p.id === me.id ? "" : `<button class="btn sm ${p.activo ? "bad" : "ok"}" data-act="${p.id}" data-v="${p.activo ? 0 : 1}">${p.activo ? "Desactivar" : "Aprobar"}</button>`}</td></tr>`).join("")}</tbody></table></div>`;
  $$("[data-act]").forEach(b => b.onclick = () => run(b, async () => { const { error } = await sb.from("profiles").update({ activo: b.dataset.v === "1" }).eq("id", b.dataset.act); if (error) throw error; toast("Actualizado"); route(); }));
  $$("[data-rol]").forEach(s => s.onchange = () => run(s, async () => { const { error } = await sb.from("profiles").update({ rol: s.value }).eq("id", s.dataset.rol); if (error) throw error; toast("Rol actualizado"); }));
}

/* ---------- Exportar a Excel (admin) ---------- */
function vExportar() {
  const v = $("#view"); const ini = hoy().slice(0, 8) + "01";
  v.innerHTML = head("Exportar a Excel", "Descarga un libro con todos los registros del periodo.") + `
  <div class="card" style="max-width:640px;display:grid;gap:16px">
    <div class="grid g2"><label class="f">Desde<input class="in" type="date" id="d1" value="${ini}"></label><label class="f">Hasta<input class="in" type="date" id="d2" value="${hoy()}"></label></div>
    <button class="btn sm ghost" id="todo" style="justify-self:start">Incluir todo el historial</button>
    <fieldset style="border:1px solid var(--line);border-radius:12px;padding:14px;display:grid;gap:8px"><legend class="small muted" style="padding:0 6px">Hojas incluidas</legend>
      ${[["don", "Donaciones y sus artículos"], ["tes", "Tesorería (ingresos y egresos)"], ["inv", "Inventario: existencias y movimientos"]].map(([k, t]) => `<label style="display:flex;gap:10px;align-items:center;min-height:36px"><input type="checkbox" data-s="${k}" checked style="width:18px;height:18px;accent-color:#e0b43a"> ${t}</label>`).join("")}</fieldset>
    <button class="btn gold" id="go">${ic("down")}Descargar Excel</button>
    <p class="small muted">El filtro de fechas aplica a donaciones, tesorería y movimientos de inventario. Las existencias se exportan al día de hoy.</p></div>`;
  $("#todo").onclick = () => { $("#d1").value = "2000-01-01"; $("#d2").value = hoy(); };
  $("#go").onclick = e => run(e.currentTarget, async () => {
    if (!window.XLSX) throw new Error("No se pudo cargar la librería de Excel. Revisa tu conexión.");
    const d1 = $("#d1").value, d2 = $("#d2").value; if (!d1 || !d2 || d1 > d2) throw new Error("Revisa el rango de fechas");
    const want = k => $(`[data-s=${k}]`).checked; const wb = XLSX.utils.book_new();
    const add = (name, rows, widths) => { const ws = XLSX.utils.json_to_sheet(rows.length ? rows : [{ "Sin registros": "" }]); if (widths) ws["!cols"] = widths.map(w => ({ wch: w })); XLSX.utils.book_append_sheet(wb, ws, name); };
    const cap = s => s ? s[0].toUpperCase() + s.slice(1) : "";
    let rDon = [], rTes = [];
    if (want("don")) {
      const { data = [] } = await sb.from("donaciones").select("*, registrador:profiles!donaciones_registrado_por_fkey(nombre), revisor:profiles!donaciones_revisado_por_fkey(nombre), donacion_items(*)").gte("fecha", d1).lte("fecha", d2).order("fecha");
      rDon = data;
      add("Donaciones", data.map(d => ({ Fecha: d.fecha, Tipo: cap(d.tipo), Estado: cap(d.estado), Donante: d.donante_nombre, Contacto: d.donante_contacto || "", "Monto (COP)": d.monto != null ? +d.monto : "", Método: d.metodo_pago || "", Referencia: d.referencia || "", Notas: d.descripcion || "", "Registrada por": d.registrador?.nombre || "", "Revisada por": d.revisor?.nombre || "", "Fecha revisión": d.revisado_at ? fdt(d.revisado_at) : "", "Motivo rechazo": d.motivo_rechazo || "" })), [12, 11, 12, 28, 22, 14, 14, 18, 30, 22, 22, 18, 26]);
      add("Artículos donados", data.flatMap(d => (d.donacion_items || []).map(i => ({ Fecha: d.fecha, Estado: cap(d.estado), Donante: d.donante_nombre, Artículo: i.nombre, Categoría: i.categoria, Cantidad: +i.cantidad, Unidad: i.unidad, "Valor estimado (COP)": i.valor_estimado != null ? +i.valor_estimado : "" }))), [12, 12, 28, 28, 18, 10, 12, 20]);
    }
    if (want("tes")) {
      const { data = [] } = await sb.from("movimientos_tesoreria").select("*").gte("fecha", d1).lte("fecha", d2).order("fecha");
      rTes = data; let saldo = 0;
      add("Tesorería", data.map(t => { saldo += t.tipo === "ingreso" ? +t.monto : -+t.monto; return { Fecha: t.fecha, Tipo: cap(t.tipo), Concepto: t.concepto, Categoría: t.categoria, Método: t.metodo || "", Referencia: t.referencia || "", Ingreso: t.tipo === "ingreso" ? +t.monto : "", Egreso: t.tipo === "egreso" ? +t.monto : "", "Saldo acumulado": saldo }; }), [12, 10, 36, 20, 14, 18, 14, 14, 16]);
    }
    if (want("inv")) {
      const [{ data: st = [] }, { data: mv = [] }] = await Promise.all([sb.from("inventario_stock").select("*").order("nombre"), sb.from("movimientos_inventario").select("*, item:items_inventario(nombre,unidad)").gte("fecha", d1).lte("fecha", d2).order("fecha")]);
      add("Inventario", st.map(s => ({ Artículo: s.nombre, Categoría: s.categoria, Existencias: +s.stock, Unidad: s.unidad, "Stock mínimo": +s.stock_minimo, Ubicación: s.ubicacion || "" })), [30, 20, 12, 12, 12, 20]);
      add("Mov. inventario", mv.map(m => ({ Fecha: m.fecha, Artículo: m.item?.nombre || "", Tipo: cap(m.tipo), Cantidad: +m.cantidad, Unidad: m.item?.unidad || "", "Entregado a": m.destino || "", Motivo: m.motivo || "" })), [12, 30, 10, 10, 12, 28, 34]);
    }
    const conf = rDon.filter(d => d.estado === "confirmada"), sum = (a, t) => a.filter(x => x.tipo === t).reduce((s, x) => s + +x.monto, 0);
    const resumen = [["Fundación MT · Red de Apoyo", ""], ["Periodo", `${fdate(d1)} a ${fdate(d2)}`], ["Generado", fdt(new Date())], ["Generado por", me.nombre], ["", ""]];
    if (want("don")) resumen.push(["Donaciones registradas", rDon.length], ["  Confirmadas", conf.length], ["  Pendientes", rDon.filter(d => d.estado === "pendiente").length], ["  Rechazadas", rDon.filter(d => d.estado === "rechazada").length], ["Donaciones monetarias confirmadas (COP)", conf.filter(d => d.tipo === "monetaria").reduce((s, d) => s + +d.monto, 0)]);
    if (want("tes")) resumen.push(["Ingresos (COP)", sum(rTes, "ingreso")], ["Egresos (COP)", sum(rTes, "egreso")], ["Resultado del periodo (COP)", sum(rTes, "ingreso") - sum(rTes, "egreso")]);
    const wsr = XLSX.utils.aoa_to_sheet(resumen); wsr["!cols"] = [{ wch: 42 }, { wch: 28 }]; XLSX.utils.book_append_sheet(wb, wsr, "Resumen"); wb.SheetNames.unshift(wb.SheetNames.pop());
    XLSX.writeFile(wb, `Fundacion-MT_${d1}_a_${d2}.xlsx`); toast("Excel descargado");
  });
}

boot();
})();
