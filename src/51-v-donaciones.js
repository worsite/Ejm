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
