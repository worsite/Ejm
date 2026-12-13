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
