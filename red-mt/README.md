# Red MT (beta)

App móvil (PWA) para **reportar emergencias con botón de pánico**, avisar a las personas cercanas y escuchar una **radio por canales** (Movilidad · Emergencias · General).

Estado: **beta funcional**. Frontend en Vite + JavaScript, backend en Supabase (Auth, Postgres con RLS, Realtime, Storage).

---

## Qué hace

| Función | Cómo funciona |
|---|---|
| **Registro / ingreso** | Celular + contraseña. Luego, datos obligatorios: contacto de emergencia, tipo de sangre y edad. |
| **Ubicación obligatoria** | Sin permiso de ubicación no se entra a la app. La posición se envía a Supabase mientras la app está abierta. |
| **Botón de pánico** | Toque → elegir tipo (ayuda, accidente, robo, salud, incendio, otro) → cuenta atrás de 5 s con *Cancelar* → alerta con ubicación. Siempre ofrece llamar al número oficial. |
| **Alertas cercanas** | Quien esté dentro de su radio (1–25 km, por defecto 5) ve la alerta en lista y mapa, con distancia, **"Voy en camino"** y **"Cómo llegar"**. Suena y vibra al llegar una nueva. |
| **Conexión y diagnóstico** | Chip En línea / Reconectando / Sin conexión. *Perfil → Estado del sistema* revisa HTTPS, ubicación, micrófono, sonido y avisos. |
| **Radio** | Mantener pulsado para hablar (máx. 30 s). Canales: **Movilidad**, **Emergencias** y **General** (quien escucha *General* oye todos). "Escuchar en vivo" reproduce los mensajes nuevos automáticamente. |

La privacidad se aplica **en la base de datos** (RLS): aunque alguien llame a la API directamente, solo ve alertas cercanas a su última ubicación.

---

> **Guía paso a paso para publicar y probar con dos celulares: [`GUIA-NETLIFY.md`](./GUIA-NETLIFY.md).**

## 1. Poner la base de datos en Supabase

1. Crea un proyecto en [supabase.com](https://supabase.com).
2. **SQL Editor → New query**, pega todo `supabase/schema.sql` y pulsa **Run**. (Se puede ejecutar varias veces sin problema.)
3. **Authentication → Providers → Email**: desactiva **"Confirm email"**.
   > La app convierte el celular en un correo técnico (por ejemplo `redmtapp+573001234567@gmail.com`, ver `GUIA-NETLIFY.md`) para usar el login con contraseña de Supabase sin pagar SMS. Ese correo no recibe mensajes. Ver "Pendientes".
4. **Project Settings → API**: copia *Project URL* y la clave **anon**.

## 2. Correr la app

```bash
cd red-mt
npm install
cp .env.example .env.local     # pega tu URL y tu clave anon
npm run dev                    # http://localhost:5173
```

- **Sin `.env.local`** la app arranca en **modo demo** (banner amarillo): todo se guarda solo en el navegador y sirve para ver la interfaz. En *Perfil → Simular alerta cercana* puedes ver cómo llega una alerta.
- La **ubicación y el micrófono** requieren HTTPS (o `localhost`). Para probar en tu celular usa el despliegue de Netlify.

## 3. Publicar en Netlify

1. Sube el repositorio a Netlify (*Add new site → Import from Git*).
2. **Base directory:** `red-mt` · Build command y Publish directory ya vienen en `netlify.toml`.
3. **Site settings → Environment variables:** `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY`.
4. En el celular, abre la URL y usa *Añadir a pantalla de inicio* (es instalable).

> Nunca pongas la clave `service_role` en el frontend. La app solo usa la clave `anon`; la seguridad real está en las políticas RLS del SQL.

## Pruebas

```bash
npm test          # unitarias + build + E2E con Chromium (modo demo)
```

La E2E recorre: registro, validaciones, datos de emergencia, ubicación (concedida y bloqueada), pánico con cancelación, cerrar alerta, alerta cercana + "voy en camino", mapa, radio (grabar, canales, pulsación corta) y sesión.

El SQL se probó en PostgreSQL 16 simulando `auth`/`storage`: dos usuarios cercanos y uno lejano, RLS, permisos de columnas, límites y `anon` bloqueado.

---

## Límites conocidos de la beta (importante)

1. **Solo recibe alertas con la app abierta.** Una web no puede avisar en segundo plano de forma fiable (menos aún en iPhone). Para avisos con la app cerrada hace falta **notificaciones push** (Web Push o app nativa con FCM/APNs). Es el siguiente paso recomendado.
2. **La radio es "mensajes de voz en vivo", no una llamada continua.** Se graba mientras pulsas y se entrega al soltar (1–2 s de retraso). Una transmisión en tiempo real real necesita WebRTC/LiveKit.
3. **Teléfono sin verificar.** No se envía SMS de verificación; cualquiera puede registrar un número ajeno. Antes de abrir al público: activar verificación por SMS (Supabase Phone Auth + proveedor) o WhatsApp.
4. **Sin moderación todavía.** Falta bloquear/reportar usuarios y un panel de administración. Hay límites anti-spam (5 alertas/hora, 6 audios/30 s) pero no es suficiente para un lanzamiento masivo.
5. **Limpieza de audios.** `purge_old_radio_messages()` borra las filas de más de 24 h; los archivos de Storage hay que borrarlos con una Edge Function programada.
6. **Números de emergencia** por país están en `src/lib/phone.js` (Colombia 123, México 911, etc.). Revísalos para tu ciudad.
7. **Mapa:** usa los mosaicos públicos de OpenStreetMap, válidos para la beta. Con mucho tráfico, usa un proveedor propio.
8. Esta beta **no reemplaza a los servicios oficiales de emergencia**; la app lo indica al usuario.
9. El backend Supabase real **no pudo probarse de punta a punta aquí** (no hay proyecto conectado); se verificó el SQL, el arranque en modo Supabase y el manejo de errores. La primera prueba con dos celulares reales debe hacerse en tu proyecto.

## Estructura

```
red-mt/
├── supabase/schema.sql      ← tablas, RLS, funciones RPC, Storage, Realtime
├── src/
│   ├── main.js              ← flujo: sesión → datos → ubicación → app
│   ├── lib/backend/         ← supabase.js (real) y demo.js (sin servidor)
│   ├── lib/{alerts,radio,recorder,geo,phone,constants,dom}.js
│   ├── views/               ← auth, onboarding, locationGate, alerts, radio, profile
│   └── styles.css           ← tokens y componentes (claro/oscuro)
├── public/                  ← manifest PWA, icono, service worker
└── tests/                   ← unit.mjs y e2e.mjs
```
