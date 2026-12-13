/* ===== 10 · Modo sin usuario: base de datos local que imita a Supabase ===== */
function localClient() {
  const KEY = "mt_local_v1";
  let DB = {}; try { DB = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) {}
  ["donaciones", "donacion_items", "items_inventario", "movimientos_inventario", "movimientos_tesoreria"].forEach(t => DB[t] = DB[t] || []);
  DB.profiles = [LOCAL_ME];
  const save = () => localStorage.setItem(KEY, JSON.stringify(DB));
  const uid = () => (crypto.randomUUID ? crypto.randomUUID() : "id" + Date.now() + Math.random().toString(36).slice(2));
  const ahora = () => new Date().toISOString();
  const igual = (a, b) => String(a).toLowerCase() === String(b).toLowerCase();
  const stockDe = id => suma(DB.movimientos_inventario.filter(m => m.item_id === id), m => m.tipo === "entrada" ? m.cantidad : -m.cantidad);
  const base = t => t === "inventario_stock" ? DB.items_inventario.map(i => ({ ...i, stock: stockDe(i.id) })) : (DB[t] || []);
  const embed = (t, r) => {
    r = { ...r };
    if (t === "donaciones") {
      r.registrador = DB.profiles.find(p => p.id === r.registrado_por) || null;
      r.revisor = DB.profiles.find(p => p.id === r.revisado_por) || null;
      r.donacion_items = DB.donacion_items.filter(i => i.donacion_id === r.id);
    }
    if (t === "movimientos_inventario") { const i = DB.items_inventario.find(x => x.id === r.item_id); r.item = i ? { nombre: i.nombre, unidad: i.unidad } : null; }
    return r;
  };
  const nuevo = (t, r) => {
    const o = { id: uid(), created_at: ahora(), ...r };
    if (t === "donaciones") Object.assign(o, { estado: "pendiente", fecha: r.fecha || hoy(), registrado_por: me.id, revisado_por: null, revisado_at: null, motivo_rechazo: null });
    if (t === "items_inventario") {
      o.stock_minimo = r.stock_minimo || 0;
      if (DB.items_inventario.some(i => igual(i.nombre, o.nombre) && igual(i.unidad, o.unidad))) throw new Error("Ya existe ese artículo con esa unidad");
    }
    if (t === "movimientos_inventario") {
      o.fecha = r.fecha || hoy();
      if (o.tipo === "salida" && +o.cantidad > stockDe(o.item_id)) throw new Error(`Stock insuficiente: disponible ${stockDe(o.item_id)}, solicitado ${o.cantidad}`);
    }
    if (t === "movimientos_tesoreria") o.fecha = r.fecha || hoy();
    return o;
  };

  /* Constructor de consultas con la misma forma que supabase-js */
  function q(t) {
    let op = "select", payload = null, filtros = [], orden = [], lim = null, rango = null, head = false, uno = null;
    const b = {
      select(c, o) { if (o && o.head) head = true; return b; },
      insert(p) { op = "insert"; payload = p; return b; }, update(p) { op = "update"; payload = p; return b; }, delete() { op = "delete"; return b; },
      eq(k, v) { filtros.push(r => r[k] === v); return b; }, gte(k, v) { filtros.push(r => r[k] >= v); return b; }, lte(k, v) { filtros.push(r => r[k] <= v); return b; },
      order(k, o) { orden.push([k, o && o.ascending === false ? -1 : 1]); return b; },
      limit(n) { lim = n; return b; }, range(a, z) { rango = [a, z]; return b; },
      single() { uno = "single"; return b; }, maybeSingle() { uno = "maybe"; return b; },
      then(res, rej) { return Promise.resolve().then(exec).then(res, rej); }
    };
    function exec() {
      try {
        let rows;
        if (op === "insert") { rows = (Array.isArray(payload) ? payload : [payload]).map(r => nuevo(t, r)); DB[t].push(...rows); }
        else if (op === "update") { rows = DB[t].filter(r => filtros.every(f => f(r))); rows.forEach(r => Object.assign(r, payload)); }
        else if (op === "delete") {
          rows = DB[t].filter(r => filtros.every(f => f(r)));
          const ids = rows.map(r => r.id);
          if (t === "donaciones" && rows.some(r => r.estado === "confirmada")) throw new Error("Las donaciones confirmadas se anulan, no se eliminan");
          DB[t] = DB[t].filter(r => !ids.includes(r.id));
          if (t === "donaciones") DB.donacion_items = DB.donacion_items.filter(i => !ids.includes(i.donacion_id));
          rows = [];
        } else rows = base(t).filter(r => filtros.every(f => f(r))).map(r => embed(t, r));
        if (op !== "select") save();
        if (orden.length) rows.sort((a, c) => { for (const [k, d] of orden) { if (a[k] > c[k]) return d; if (a[k] < c[k]) return -d; } return 0; });
        const total = rows.length;
        if (rango) rows = rows.slice(rango[0], rango[1] + 1);
        else if (op === "select" && !head) rows = rows.slice(0, 1000); // igual que Supabase: tope de 1000 filas por consulta
        if (lim) rows = rows.slice(0, lim);
        if (head) return { data: null, count: total, error: null };
        if (uno === "single") return rows[0] ? { data: rows[0], error: null } : { data: null, error: new Error("No encontrado") };
        if (uno === "maybe") return { data: rows[0] || null, error: null };
        return { data: rows, count: total, error: null };
      } catch (e) { return { data: null, error: e }; }
    }
    return b;
  }

  /* Funciones del servidor (mismas reglas que schema.sql) */
  const R = {
    guardar_donacion({ p }) {
      if (!String(p.donante_nombre || "").trim()) throw new Error("Escribe el nombre del donante");
      let d = p.id ? DB.donaciones.find(x => x.id === p.id) : null;
      if (p.id && !d) throw new Error("Donación no encontrada");
      if (d && d.estado !== "pendiente") throw new Error("Solo se pueden editar donaciones pendientes");
      const tipo = d ? d.tipo : p.tipo;
      if (tipo === "monetaria" && !(+p.monto > 0)) throw new Error("El monto debe ser mayor a 0");
      if (tipo === "fisica" && !(p.items || []).length) throw new Error("Agrega al menos un artículo");
      if (tipo === "fisica" && p.items.some(i => !String(i.nombre || "").trim() || !(+i.cantidad > 0))) throw new Error("Cada artículo necesita nombre y cantidad mayor a 0");
      const mon = tipo === "monetaria";
      const campos = { fecha: p.fecha || hoy(), donante_nombre: p.donante_nombre.trim(), donante_contacto: p.donante_contacto || null, descripcion: p.descripcion || null,
        monto: mon ? +p.monto : null, metodo_pago: mon ? p.metodo_pago || null : null, referencia: mon ? p.referencia || null : null };
      if (d) { Object.assign(d, campos); DB.donacion_items = DB.donacion_items.filter(i => i.donacion_id !== d.id); }
      else { d = nuevo("donaciones", { tipo, comprobante_path: p.comprobante_path || null, ...campos }); DB.donaciones.push(d); }
      if (!mon) p.items.forEach(i => DB.donacion_items.push({ id: uid(), donacion_id: d.id, nombre: i.nombre.trim(), categoria: i.categoria || "Otros", cantidad: +i.cantidad, unidad: (i.unidad || "unidades").trim(), valor_estimado: i.valor_estimado == null ? null : +i.valor_estimado }));
      return d.id;
    },
    confirmar_donacion({ p_id }) {
      const d = DB.donaciones.find(x => x.id === p_id); if (!d) throw new Error("Donación no encontrada"); if (d.estado !== "pendiente") throw new Error("Esta donación ya fue revisada");
      Object.assign(d, { estado: "confirmada", revisado_por: me.id, revisado_at: ahora(), motivo_rechazo: null });
      if (d.tipo === "monetaria") DB.movimientos_tesoreria.push(nuevo("movimientos_tesoreria", { tipo: "ingreso", fecha: d.fecha, concepto: "Donación de " + d.donante_nombre, categoria: "Donación", monto: d.monto, metodo: d.metodo_pago, referencia: d.referencia, donacion_id: d.id, created_by: me.id }));
      else DB.donacion_items.filter(i => i.donacion_id === d.id).forEach(it => {
        let item = DB.items_inventario.find(i => igual(i.nombre, it.nombre) && igual(i.unidad, it.unidad));
        if (!item) { item = nuevo("items_inventario", { nombre: it.nombre, categoria: it.categoria, unidad: it.unidad }); DB.items_inventario.push(item); }
        DB.movimientos_inventario.push(nuevo("movimientos_inventario", { item_id: item.id, tipo: "entrada", cantidad: +it.cantidad, motivo: "Donación de " + d.donante_nombre, donacion_id: d.id, fecha: d.fecha, created_by: me.id }));
      });
    },
    rechazar_donacion({ p_id, p_motivo }) {
      const d = DB.donaciones.find(x => x.id === p_id); if (!d || d.estado !== "pendiente") throw new Error("La donación no existe o ya fue revisada");
      Object.assign(d, { estado: "rechazada", revisado_por: me.id, revisado_at: ahora(), motivo_rechazo: p_motivo });
    },
    anular_donacion({ p_id, p_motivo }) {
      if (!String(p_motivo || "").trim()) throw new Error("Escribe el motivo de la anulación");
      const d = DB.donaciones.find(x => x.id === p_id); if (!d) throw new Error("Donación no encontrada");
      if (d.estado !== "confirmada") throw new Error("Solo se pueden anular donaciones confirmadas");
      const movs = DB.movimientos_inventario.filter(m => m.donacion_id === p_id);
      for (const id of new Set(movs.map(m => m.item_id))) {
        const quedaria = stockDe(id) - suma(movs.filter(m => m.item_id === id), m => m.cantidad);
        if (quedaria < 0) { const it = DB.items_inventario.find(i => i.id === id); throw new Error(`No se puede anular: parte de "${it.nombre}" ya fue entregada (el stock quedaría en ${quedaria})`); }
      }
      DB.movimientos_inventario = DB.movimientos_inventario.filter(m => m.donacion_id !== p_id);
      DB.movimientos_tesoreria = DB.movimientos_tesoreria.filter(m => m.donacion_id !== p_id);
      Object.assign(d, { estado: "anulada", motivo_rechazo: p_motivo.trim(), revisado_por: me.id, revisado_at: ahora() });
    }
  };
  const rpc = async (fn, a) => { try { const data = R[fn](a); save(); return { data: data ?? null, error: null }; } catch (e) { return { data: null, error: e }; } };

  return {
    auth: { signOut: async () => {}, getSession: async () => ({ data: { session: null } }), onAuthStateChange() {} },
    from: q, rpc,
    storage: { from: () => ({ upload: async () => ({ error: null }), createSignedUrl: async () => ({ data: null }) }) }
  };
}
