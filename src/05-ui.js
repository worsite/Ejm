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
