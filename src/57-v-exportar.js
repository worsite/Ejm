/* ===== 57 · Exportar a Excel (administrador) ===== */
function vExportar(ctx) {
  const ini = hoy().slice(0, 8) + "01";
  ctx.pintar(head("Exportar a Excel", "Descarga un libro con todos los registros del periodo.") + `
  <div class="card" style="max-width:640px;display:grid;gap:16px">
    <div class="grid g2"><label class="f">Desde<input class="in" type="date" id="d1" value="${ini}"></label><label class="f">Hasta<input class="in" type="date" id="d2" value="${hoy()}"></label></div>
    <div class="actions"><button class="btn sm ghost" id="r-mes">Este mes</button><button class="btn sm ghost" id="r-anio">Este año</button><button class="btn sm ghost" id="r-todo">Todo el historial</button></div>
    <fieldset style="border:1px solid var(--line);border-radius:12px;padding:14px;display:grid;gap:8px"><legend class="small muted" style="padding:0 6px">Hojas incluidas</legend>
      ${[["don", "Donaciones y artículos donados"], ["tes", "Tesorería (ingresos y egresos, con saldo acumulado)"], ["inv", "Inventario: existencias y movimientos"]].map(([k, t]) => `<label style="display:flex;gap:10px;align-items:center;min-height:36px"><input type="checkbox" data-s="${k}" checked style="width:18px;height:18px;accent-color:#e0b43a"> ${t}</label>`).join("")}</fieldset>
    <button class="btn gold" id="go">${ic("down")}Descargar Excel</button>
    ${hint("El filtro de fechas aplica a donaciones, tesorería y movimientos de inventario. Las existencias se exportan al día de hoy. Siempre se incluye una hoja de Resumen.")}</div>`);
  const rango = (a, z) => { $("#d1").value = a; $("#d2").value = z; };
  $("#r-mes").onclick = () => rango(ini, hoy());
  $("#r-anio").onclick = () => rango(hoy().slice(0, 4) + "-01-01", hoy());
  $("#r-todo").onclick = () => rango("2000-01-01", hoy());

  $("#go").onclick = e => run(e.currentTarget, async () => {
    if (!window.XLSX) throw new Error("No se pudo cargar la librería de Excel. Revisa tu conexión e inténtalo de nuevo.");
    const d1 = $("#d1").value, d2 = $("#d2").value; if (!d1 || !d2 || d1 > d2) throw new Error("Revisa el rango de fechas");
    const quiere = k => $(`[data-s=${k}]`).checked; if (!["don", "tes", "inv"].some(quiere)) throw new Error("Elige al menos una hoja");
    const wb = XLSX.utils.book_new(), cap = s => s ? s[0].toUpperCase() + s.slice(1) : "";
    const hoja = (nombre, filas, anchos) => { const ws = XLSX.utils.json_to_sheet(filas.length ? filas : [{ "Sin registros": "" }]); ws["!cols"] = anchos.map(w => ({ wch: w })); XLSX.utils.book_append_sheet(wb, ws, nombre); };
    let don = [], tes = [];
    if (quiere("don")) {
      don = (await api.donaciones()).filter(d => d.fecha >= d1 && d.fecha <= d2).reverse();
      hoja("Donaciones", don.map(d => ({ Fecha: d.fecha, Tipo: cap(d.tipo), Estado: cap(d.estado), Donante: d.donante_nombre, Contacto: d.donante_contacto || "", "Monto (COP)": d.monto != null ? +d.monto : "", Método: d.metodo_pago || "", Referencia: d.referencia || "", Notas: d.descripcion || "", "Registrada por": d.registrador?.nombre || "", "Revisada por": d.revisor?.nombre || "", "Fecha revisión": d.revisado_at ? fdt(d.revisado_at) : "", "Motivo rechazo/anulación": d.motivo_rechazo || "" })), [12, 11, 12, 28, 22, 14, 14, 18, 30, 22, 22, 18, 28]);
      hoja("Artículos donados", don.flatMap(d => (d.donacion_items || []).map(i => ({ Fecha: d.fecha, Estado: cap(d.estado), Donante: d.donante_nombre, Artículo: i.nombre, Categoría: i.categoria, Cantidad: +i.cantidad, Unidad: i.unidad, "Valor estimado (COP)": i.valor_estimado != null ? +i.valor_estimado : "" }))), [12, 12, 28, 28, 18, 10, 12, 20]);
    }
    if (quiere("tes")) {
      tes = (await api.tesoreria(d1, d2)).reverse(); let saldo = 0;
      hoja("Tesorería", tes.map(t => { saldo += t.tipo === "ingreso" ? +t.monto : -t.monto; return { Fecha: t.fecha, Tipo: cap(t.tipo), Concepto: t.concepto, Categoría: t.categoria, Método: t.metodo || "", Referencia: t.referencia || "", Ingreso: t.tipo === "ingreso" ? +t.monto : "", Egreso: t.tipo === "egreso" ? +t.monto : "", "Saldo acumulado (del periodo)": saldo }; }), [12, 10, 36, 20, 14, 18, 14, 14, 24]);
    }
    if (quiere("inv")) {
      const [st, mv] = await Promise.all([api.stock(), api.movInv(d1, d2)]);
      hoja("Inventario", st.map(s => ({ Artículo: s.nombre, Categoría: s.categoria, Existencias: +s.stock, Unidad: s.unidad, "Stock mínimo": +s.stock_minimo, Ubicación: s.ubicacion || "" })), [30, 20, 12, 12, 12, 20]);
      hoja("Mov. inventario", mv.reverse().map(m => ({ Fecha: m.fecha, Artículo: m.item?.nombre || "", Tipo: cap(m.tipo), Cantidad: +m.cantidad, Unidad: m.item?.unidad || "", "Entregado a": m.destino || "", Motivo: m.motivo || "" })), [12, 30, 10, 10, 12, 28, 34]);
    }
    const conf = don.filter(d => d.estado === "confirmada"), por = t => suma(tes.filter(x => x.tipo === t), x => x.monto);
    const filas = [["Fundación MT · Red de Apoyo", ""], ["Periodo", `${fdate(d1)} a ${fdate(d2)}`], ["Generado", fdt(new Date())], ["Generado por", me.nombre], ["", ""]];
    if (quiere("don")) filas.push(["Donaciones registradas", don.length], ["  Confirmadas", conf.length], ["  Pendientes", don.filter(d => d.estado === "pendiente").length], ["  Rechazadas", don.filter(d => d.estado === "rechazada").length], ["  Anuladas", don.filter(d => d.estado === "anulada").length], ["Dinero donado y confirmado (COP)", suma(conf.filter(d => d.tipo === "monetaria"), d => d.monto)]);
    if (quiere("tes")) filas.push(["Ingresos (COP)", por("ingreso")], ["Egresos (COP)", por("egreso")], ["Resultado del periodo (COP)", por("ingreso") - por("egreso")]);
    const ws = XLSX.utils.aoa_to_sheet(filas); ws["!cols"] = [{ wch: 42 }, { wch: 28 }]; XLSX.utils.book_append_sheet(wb, ws, "Resumen"); wb.SheetNames.unshift(wb.SheetNames.pop());
    XLSX.writeFile(wb, `Fundacion-MT_${d1}_a_${d2}.xlsx`); toast("Excel descargado");
  });
}
