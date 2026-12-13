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
