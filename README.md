# Fundación MT · Red de Apoyo — Inventario y Tesorería

App estática (HTML/CSS/JS) + Supabase.

1. Supabase > SQL Editor: ejecutar `supabase/schema.sql`.
2. Supabase > Authentication > Providers > Email: desactivar "Confirm email" (opcional, agiliza el alta del equipo).
3. Editar `config.js` con la URL y la `anon public key` del proyecto.
4. Abrir `index.html` (o publicar la carpeta en Netlify / GitHub Pages). La primera cuenta registrada es el administrador.

Roles: el administrador confirma/rechaza donaciones, maneja inventario, tesorería, equipo y exporta a Excel; los colaboradores solo registran y ven sus donaciones.
