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
