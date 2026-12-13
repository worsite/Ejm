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
