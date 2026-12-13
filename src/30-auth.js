/* ===== 30 · Acceso: configuración, ingreso, registro y cuentas pendientes ===== */
async function cargarPerfil(user) {
  const { data, error } = await sb.from("profiles").select("*").eq("id", user.id).maybeSingle();
  if (error) return pantallaAuth(errMsg(error));
  if (!data) return pantallaAuth("Tu cuenta no tiene perfil. Ejecuta el archivo schema.sql completo en Supabase y vuelve a ingresar.");
  me = data;
  if (!me.activo) return pantallaPendiente();
  shell(); route();
}

function pantallaConfig() {
  app.innerHTML = `<div class="auth"><div class="authbox"><img class="logo" src="${LOGO}" alt="Fundación MT Red de Apoyo">
    <div class="card"><h2>Conectar la base de datos</h2>
    <p class="muted small" style="margin:8px 0 0">Pega los datos de tu proyecto de Supabase (Project Settings → API). Usa solo la clave <b>pública</b> (anon / publishable).</p>
    <form id="fc" class="grid" style="margin-top:14px" novalidate>
      <label class="f">Project URL<input class="in" name="url" placeholder="https://xxxx.supabase.co" required></label>
      <label class="f">Clave pública<input class="in" name="key" placeholder="sb_publishable_… o eyJ…" required></label>
      <button class="btn gold" type="submit">Guardar y continuar</button></form></div></div></div>`;
  $("#fc").onsubmit = e => {
    e.preventDefault(); const f = new FormData(e.target), u = f.get("url").trim().replace(/\/+$/, ""), k = f.get("key").trim();
    if (!/^https:\/\/.+\..+/.test(u) || k.length < 20) return toast("Revisa la URL y la clave", "err");
    if (/service_role|secret/i.test(k)) return toast("Esa es una clave privada. Usa solo la clave pública.", "err");
    localStorage.setItem("mt_cfg", JSON.stringify({ SUPABASE_URL: u, SUPABASE_ANON_KEY: k })); location.reload();
  };
}

function pantallaSinLibreria() {
  app.innerHTML = `<div class="auth"><div class="authbox"><img class="logo" src="${LOGO}" alt="Fundación MT"><div class="card">
    <h2>No se pudo cargar el sistema</h2><p class="muted" style="margin:10px 0 16px">Faltan componentes que se descargan de internet. Revisa tu conexión y vuelve a intentarlo.</p>
    <button class="btn gold" onclick="location.reload()">Reintentar</button></div></div></div>`;
}

function pantallaAuth(aviso) {
  let modo = "in";
  const pintar = (msg, tipo) => {
    app.innerHTML = `<div class="auth"><div class="authbox">
      <img class="logo" src="${LOGO}" alt="Fundación MT Red de Apoyo">
      <h1>Inventario y Tesorería</h1><p class="muted" style="margin-top:6px">Acceso para el equipo de la fundación</p>
      <div class="card">
        <div class="seg" role="group" aria-label="Modo"><button type="button" data-m="in" aria-pressed="${modo === "in"}">Ingresar</button><button type="button" data-m="up" aria-pressed="${modo === "up"}">Crear cuenta</button></div>
        ${msg ? `<div class="note ${tipo === "err" ? "err" : ""}" role="alert" style="margin-top:14px">${esc(msg)}</div>` : ""}
        <form id="fa" novalidate>
          ${modo === "up" ? `<label class="f">Nombre completo<input class="in" name="nombre" autocomplete="name" required></label>` : ""}
          <label class="f">Correo<input class="in" type="email" name="email" autocomplete="email" required></label>
          <label class="f">Contraseña<input class="in" type="password" name="pass" autocomplete="${modo === "in" ? "current-password" : "new-password"}" minlength="6" required></label>
          <button class="btn gold" type="submit">${modo === "in" ? "Ingresar" : "Crear cuenta"}</button>
          ${modo === "up" ? `<p class="muted small">Tu cuenta quedará pendiente hasta que el administrador la apruebe.</p>` : ""}
        </form></div></div></div>`;
    $$("[data-m]").forEach(b => b.onclick = () => { modo = b.dataset.m; pintar(); });
    $("#fa").onsubmit = async e => {
      e.preventDefault();
      const f = new FormData(e.target), email = f.get("email").trim(), pass = f.get("pass"), nombre = (f.get("nombre") || "").trim();
      if (!email || pass.length < 6 || (modo === "up" && !nombre)) return pintar("Completa todos los campos (contraseña de mínimo 6 caracteres).", "err");
      e.target.querySelector("button[type=submit]").disabled = true;
      try {
        if (modo === "in") {
          const { data, error } = await sb.auth.signInWithPassword({ email, password: pass });
          if (error) throw error; await cargarPerfil(data.user);
        } else {
          const { data, error } = await sb.auth.signUp({ email, password: pass, options: { data: { nombre } } });
          if (error) throw error;
          if (data.session) await cargarPerfil(data.user);
          else { modo = "in"; pintar("Cuenta creada. Revisa tu correo para confirmarla y luego ingresa.", "ok"); }
        }
      } catch (er) { pintar(errMsg(er), "err"); }
    };
  };
  pintar(aviso, aviso ? "err" : "ok");
}

function pantallaPendiente() {
  app.innerHTML = `<div class="auth"><div class="authbox"><img class="logo" src="${LOGO}" alt="Fundación MT">
    <div class="card"><h2>Cuenta pendiente de aprobación</h2>
    <p class="muted" style="margin:10px 0 16px">Hola ${esc(me.nombre)}. El administrador debe activar tu cuenta antes de que puedas registrar donaciones.</p>
    <div class="actions"><button class="btn" id="re">Ya me aprobaron, revisar</button><button class="btn ghost" id="lo">Salir</button></div></div></div></div>`;
  $("#lo").onclick = () => sb.auth.signOut();
  $("#re").onclick = async () => { const { data: { user } } = await sb.auth.getUser(); cargarPerfil(user); };
}
