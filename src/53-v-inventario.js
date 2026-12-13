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
