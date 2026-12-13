# Fundación MT · Red de Apoyo — Inventario y Tesorería

App estática (HTML/CSS/JS, sin build de dependencias) + Supabase.

## Puesta en marcha
1. Supabase > SQL Editor: ejecutar `supabase/schema.sql` completo (se puede volver a ejecutar sin perder datos).
2. Supabase > Authentication > Providers > Email: desactivar "Confirm email" (opcional).
3. `config.js`: URL y clave pública del proyecto. `SIN_USUARIO: true` entra sin login con datos locales; ponerlo en `false` para usar Supabase.
4. Abrir `dist/Fundacion-MT.html` (archivo único) o publicar la carpeta en Netlify / GitHub Pages. La primera cuenta registrada es el administrador.

## Estructura
- `src/` módulos de la app (util, UI, base local, API, acceso, navegación, una vista por archivo).
- `build.py` genera `dist/app.js` y `dist/Fundacion-MT.html` (un solo archivo con logo y estilos). Ejecutar tras editar `src/`, `styles.css` o `config.js`.
- `supabase/schema.sql` tablas, reglas de seguridad (RLS), funciones atómicas (guardar, confirmar, rechazar, anular).
- `tests/flow.mjs` pruebas de la interfaz (Playwright); `tests/sql.mjs` pruebas del SQL (pglite).

## Reglas de negocio
- Colaborador: registra, edita (mientras esté pendiente) y elimina sus donaciones pendientes; solo ve las suyas.
- Administrador: confirma, rechaza (con motivo) o anula (con motivo) donaciones; maneja inventario, tesorería, equipo e historial; exporta a Excel.
- Confirmar una donación monetaria crea el ingreso en tesorería; una física da entrada al inventario. Anular lo revierte (no si lo donado ya se entregó).
- Siempre queda al menos un administrador activo.
