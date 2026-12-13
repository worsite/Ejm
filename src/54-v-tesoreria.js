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
