/* ===== 90 · Mapa de vistas y arranque ===== */
const VISTAS = {
  resumen: vResumen, donaciones: ctx => vDonaciones(ctx), "por-confirmar": ctx => vDonaciones(ctx, "pendiente"),
  nueva: vNueva, editar: vNueva, inventario: vInventario, tesoreria: vTesoreria, equipo: vEquipo, historial: vHistorial, exportar: vExportar
};

async function boot() {
  if (LOCAL) { sb = localClient(); me = LOCAL_ME; shell(); route(); return; }
  if (!configurado) return pantallaConfig();
  if (!window.supabase) return pantallaSinLibreria();
  sb = window.supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_ANON_KEY);
  sb.auth.onAuthStateChange(ev => { if (ev === "SIGNED_OUT") { me = null; pantallaAuth(); } });
  const { data: { session } } = await sb.auth.getSession();
  if (!session) return pantallaAuth();
  await cargarPerfil(session.user);
}
boot();
