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
