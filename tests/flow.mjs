// Pruebas de extremo a extremo (modo sin usuario). Uso: node tests/flow.mjs   (requiere playwright)
import { createRequire } from "module"; const { chromium } = createRequire(import.meta.url)("playwright");
import path from "path"; import { fileURLToPath } from "url";
const FILE = "file://" + path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../dist/Fundacion-MT.html");
let ok = 0, mal = 0; const t = (n, c) => { c ? ok++ : (mal++, console.log("FALLA:", n)); };
const b = await chromium.launch();

async function pagina(vp = { width: 1280, height: 800 }, seed) {
  const p = await b.newPage({ viewport: vp }); p.errs = [];
  p.on("pageerror", e => p.errs.push(e.message));
  await p.route("**/*", r => { const u = r.request().url(); if (u.startsWith("file:")) return r.continue();
    if (u.includes("supabase-js")) return r.fulfill({ contentType: "text/javascript", body: "window.supabase={}" });
    if (u.includes("xlsx")) return r.fulfill({ contentType: "text/javascript", body: "window.XLSX={}" }); return r.abort(); });
  if (seed) await p.addInitScript(s => { if (!localStorage.getItem("mt_local_v1")) localStorage.setItem("mt_local_v1", JSON.stringify(s)); }, seed);
  await p.goto(FILE); await p.waitForSelector("h1"); return p;
}
const ir = async (p, h) => { await p.evaluate(h => location.hash = "#/" + h, h); await p.waitForTimeout(250); };
const txt = async (p, s) => (await p.textContent(s)).replace(/\s+/g, " ");
const toast = async p => (await p.locator(".toast").last().textContent());
const si = p => p.click("#ask [data-si]");

/* ---------- Flujo principal ---------- */
let p = await pagina();
t("entra directo como administrador", (await txt(p, ".me")).includes("Administrador"));
// monetaria
await ir(p, "nueva"); await p.fill("[name=donante_nombre]", "Carlos Ruiz"); await p.fill("[name=monto]", "150000"); await p.click("button[type=submit]");
await p.waitForSelector(".row[data-id]"); t("queda pendiente en 'Por confirmar'", (await txt(p, "#lst")).includes("Pendiente"));
// duplicada
await ir(p, "nueva"); await p.fill("[name=donante_nombre]", "Carlos Ruiz"); await p.fill("[name=monto]", "150000"); await p.click("button[type=submit]");
await p.waitForSelector("#ask"); t("avisa de donación repetida", (await txt(p, "#ask")).includes("repetida")); await p.click("#ask [data-no]");
// editar
await ir(p, "por-confirmar"); await p.click(".row[data-id]"); await p.click("#b-edit"); await p.waitForSelector("[name=monto]");
await p.fill("[name=monto]", "160000"); await p.click("button[type=submit]"); await p.waitForSelector(".row[data-id]");
t("editar guarda el cambio", (await txt(p, "#lst")).includes("160.000"));
// rechazar exige motivo
await p.click(".row[data-id]"); await p.click("#b-rej"); await p.click("#ask [data-si]"); t("rechazar sin motivo no procede", await p.locator("#ask").count() === 1);
await p.click("#ask [data-no]");
// confirmar
await p.click("#b-ok"); await si(p); await p.waitForTimeout(300);
await ir(p, "tesoreria"); await p.waitForSelector("td"); t("ingreso en tesorería = 160.000", (await txt(p, "#tl")).includes("160.000"));
// física
await ir(p, "nueva"); await p.click("[data-t=fisica]"); await p.fill("[name=donante_nombre]", "Tienda La 14");
await p.fill("[data-k=nombre]", "Arroz"); await p.fill("[data-k=cantidad]", "40"); await p.fill("[data-k=unidad]", "kg");
await p.click("#add"); const filas = p.locator(".itemrow"); await filas.nth(1).locator("[data-k=nombre]").fill("Aceite"); await filas.nth(1).locator("[data-k=cantidad]").fill("10");
await p.check("[name=confirmar]"); await p.click("button[type=submit]"); await p.waitForTimeout(400);
t("confirmar de inmediato", (await toast(p)).includes("confirmada"));
await ir(p, "inventario"); await p.waitForSelector("#tx td"); let inv = await txt(p, "#tx"); t("inventario con arroz 40 y aceite 10", /Arroz.*40.*Aceite.*10|Aceite.*10.*Arroz.*40/.test(inv));
// salida
await p.click("#bs"); const arrozId = await p.$eval("#fm [name=item]", s => [...s.options].find(o => o.textContent.includes("Arroz")).value); await p.selectOption("#fm [name=item]", arrozId);
await p.fill("#fm [name=cantidad]", "99"); await p.fill("#fm [name=destino]", "X"); await p.click("#fm button[type=submit]"); await p.waitForTimeout(250);
t("salida mayor al stock es rechazada", (await toast(p)).includes("Solo hay"));
await p.fill("#fm [name=cantidad]", "15"); await p.fill("#fm [name=destino]", "Familia Pérez"); await p.click("#fm button[type=submit]"); await p.waitForTimeout(400);
t("salida válida descuenta (25)", (await txt(p, "#tx")).includes("25"));
// entrada manual
await p.click("#be"); await p.selectOption("#fm [name=item]", await p.$eval("#fm [name=item]", s => [...s.options].find(o => o.textContent.includes("Arroz")).value)); await p.fill("#fm [name=cantidad]", "5"); await p.fill("#fm [name=motivo]", "Compra"); await p.click("#fm button[type=submit]"); await p.waitForTimeout(400);
t("entrada manual suma (arroz 30)", /Arroz\S* ?Alimentos ?30/.test(await txt(p, "#tx")));
// anular física con entrega -> bloqueada
await ir(p, "donaciones"); await p.waitForSelector(".row[data-id]");
await p.locator(".row[data-id]", { hasText: "Tienda La 14" }).click(); await p.click("#b-anu"); await p.fill("#ask-t", "Error"); await si(p); await p.waitForTimeout(300);
t("no se anula física ya entregada", (await toast(p)).includes("ya fue entregada")); await p.keyboard.press("Escape");
// anular monetaria
await ir(p, "donaciones"); await p.locator(".row[data-id]", { hasText: "Carlos Ruiz" }).click(); await p.click("#b-anu"); await p.fill("#ask-t", "Duplicada"); await si(p); await p.waitForTimeout(400);
await ir(p, "tesoreria"); await p.waitForSelector(".kpi");
t("anular revierte el ingreso (saldo 0)", (await txt(p, ".kpi.gold .v")).includes("0") && !(await txt(p, ".kpi.gold .v")).includes("160"));
// resumen
await ir(p, "resumen"); await p.waitForSelector(".kpis"); t("resumen sin errores y con alertas/estado", (await txt(p, "#view")).length > 200);
t("sin errores de JavaScript (flujo)", p.errs.length === 0 || (console.log(p.errs), false));
await p.close();

/* ---------- Más de 1000 filas (límite de Supabase) ---------- */
const filasTes = Array.from({ length: 1250 }, (_, i) => ({ id: "t" + i, tipo: "ingreso", fecha: "2026-12-01", concepto: "Aporte " + i, categoria: "Otros", monto: 1000, created_at: "2026-12-01T00:00:00Z" }));
p = await pagina(undefined, { movimientos_tesoreria: filasTes });
await ir(p, "tesoreria"); await p.waitForSelector(".kpi"); await p.waitForTimeout(300);
t("saldo correcto con 1250 movimientos (1.250.000)", (await txt(p, ".kpi.gold .v")).includes("1.250.000"));
t("la tabla muestra por tandas", (await p.locator("#tl [data-mas]").count()) === 1);
await p.close();

/* ---------- Móvil ---------- */
p = await pagina({ width: 390, height: 800 });
t("móvil: barra inferior con 'Más'", await p.locator(".bottom .mas").isVisible());
await p.click(".bottom .mas"); const mas = await txt(p, "#modal");
t("móvil: 'Más' da acceso a Equipo, Excel y Registrar", ["Equipo", "Excel", "Registrar", "Donaciones"].every(x => mas.includes(x)));
await p.click("#modal a[href='#/equipo']"); await p.waitForSelector("table"); t("móvil: abre Equipo", (await txt(p, "h1")).includes("Equipo"));
const ancho = await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1); t("móvil: sin desborde horizontal", ancho);
// navegación rápida (condición de carrera)
await p.evaluate(() => { location.hash = "#/tesoreria"; location.hash = "#/inventario"; location.hash = "#/equipo"; }); await p.waitForTimeout(600);
t("navegación rápida termina en la última vista", (await txt(p, "h1")).includes("Equipo"));
t("sin errores de JavaScript (móvil)", p.errs.length === 0 || (console.log(p.errs), false));
await p.close();

/* ---------- Teclado y accesibilidad básica ---------- */
p = await pagina(); await ir(p, "nueva"); await p.click("#fd [name=donante_nombre]");
await p.click("[data-t=fisica]"); await p.fill("[name=donante_nombre]", "Z"); await p.fill("[data-k=nombre]", "A"); await p.fill("[data-k=cantidad]", "0"); await p.click("button[type=submit]"); await p.waitForTimeout(200);
t("cantidad 0 muestra aviso", (await toast(p)).includes("cantidad"));
await p.click("#view .btn.ghost[href='#/donaciones']"); await p.waitForTimeout(200);
await ir(p, "donaciones"); t("lista vacía con mensaje", (await txt(p, "#lst")).includes("Aún no hay") || (await txt(p, "#lst")).includes("No hay"));
await p.close(); await b.close();
console.log(`\n${ok} correctas, ${mal} fallas`); process.exit(mal ? 1 : 0);
