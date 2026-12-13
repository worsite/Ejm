# Guía: de cero a probar Red MT con dos celulares

Tiempo estimado: 20–30 minutos. Necesitas: cuenta de GitHub (ya la tienes), y cuentas gratis en Supabase y Netlify.

## Paso 1 · Supabase (la base de datos)

1. Entra a <https://supabase.com> → **New project**. Ponle nombre `red-mt`, elige una contraseña de base de datos (guárdala) y la región más cercana a tu ciudad.
2. Espera 1–2 min a que termine de crearse.
3. Menú izquierdo **SQL Editor → New query**. Abre `red-mt/supabase/schema.sql`, copia TODO, pégalo y pulsa **Run**. Debe decir *Success*.
4. **Authentication → Sign In / Providers → Email**: apaga **Confirm email** y guarda.
5. **Limpia intentos fallidos:** si ya intentaste registrarte, ve a **Authentication → Users** y borra esos usuarios (si no, dirá "ya registrado"). Si viste *email rate limit exceeded*, espera ~1 hora o usa otro número.
6. **Project Settings → API**. Copia dos valores (los usarás en el paso 3):
   - **Project URL** (`https://xxxx.supabase.co`)
   - **anon public** key  ← esta sí. **Nunca** uses la `service_role`.
7. Verifica el tiempo real: **Database → Publications → supabase_realtime** debe listar `emergency_alerts`, `alert_responses` y `radio_messages` (el SQL ya los agrega).

### Correo técnico de las cuentas (importante)

La app convierte el celular en un correo para el login con contraseña de Supabase. Supabase **rechaza correos de dominios inventados** (error *Email address "…" is invalid*), así que usamos un buzón real con subdirecciones:

1. Crea un **Gmail nuevo solo para la app** (ejemplo `redmtapp@gmail.com`). No uses el tuyo personal: el valor queda visible en el código de la web.
2. Ese buzón nunca recibe nada si "Confirm email" está apagado; es solo un identificador válido. Cada celular queda como `redmtapp+57300…@gmail.com`.
3. Lo configuras en Netlify (paso 2.3) como `VITE_AUTH_EMAIL_BASE`.

> Si ya ejecutaste el SQL antes, **vuelve a ejecutar `schema.sql` completo** (es seguro): se actualizaron las funciones de alertas, se agregaron columnas para nombre/sangre y audio, y se añadió la recuperación de contraseña.

### Correo para recuperar contraseñas (Brevo, gratis)

Al registrarse se pide un **correo real**. Si alguien olvida su contraseña, recibe un código de 6 dígitos en ese correo. Supabase no envía bien correos propios en el plan gratis, así que el envío lo hace **Brevo** (300 correos/día gratis, sin dominio propio), llamado desde la base de datos. Se configura una sola vez:

1. Crea una cuenta en <https://www.brevo.com> (gratis).
2. **Senders, Domains & Dedicated IPs → Senders → Add a sender**: usa un Gmail (puede ser el de la app) y confírmalo con el enlace que te llega. Ese será el remitente.
3. **SMTP & API → API Keys → Generate a new API key** y cópiala.
4. En Supabase: **Database → Extensions** → activa **pg_net** (el SQL también lo intenta).
5. En el **SQL Editor** ejecuta esto con TUS datos (la clave queda guardada en una tabla que la app no puede leer; **no la pegues en chats ni en el código**):
   ```sql
   insert into public.app_secrets (key, value) values
     ('brevo_api_key', 'PEGA-AQUI-TU-CLAVE'),
     ('sender_email',  'tu-remitente-verificado@gmail.com'),
     ('sender_name',   'Red MT')
   on conflict (key) do update set value = excluded.value;
   ```
6. Prueba: en la app, *¿Olvidaste tu contraseña?* con un celular y correo registrados. Si no llega en 1 minuto, revisa spam y **Brevo → Transactional → Logs**.

Las cuentas creadas antes de este cambio no tienen correo: al entrar, la app les pide agregarlo.

### Alertas con la app cerrada (notificaciones push)

Con esto, quien activó la opción recibe un aviso en el celular **aunque la app esté cerrada o la pantalla apagada**. Se hace una sola vez:

1. **Claves:** abre en tu computador el archivo `red-mt/herramientas/generar-claves-push.html` y pulsa *Generar claves*. Se crean en tu navegador. Guarda las dos: la **pública** y la **privada** (la privada no la compartas con nadie).
2. **Edge Function:** en Supabase → **Edge Functions → Deploy a new function → Via Editor**. Ponle de nombre exactamente `send-alert-push`, pega el contenido de `red-mt/supabase/functions/send-alert-push/index.ts` y despliega. En los ajustes de esa función **desactiva "Verify JWT"** (la protege un secreto propio).
3. **Secrets:** en **Edge Functions → Secrets** agrega:
   | Nombre | Valor |
   |---|---|
   | `VAPID_PUBLIC_KEY` | la clave pública |
   | `VAPID_PRIVATE_KEY` | la clave privada |
   | `VAPID_SUBJECT` | `mailto:` + tu correo, por ejemplo `mailto:tucorreo@gmail.com` |
   | `PUSH_WEBHOOK_SECRET` | una clave larga inventada por ti |
4. **SQL Editor** (con tus datos; ejecuta `schema.sql` completo antes, si no lo has hecho):
   ```sql
   insert into public.app_secrets (key, value) values
     ('push_function_url',  'https://TU-PROYECTO.supabase.co/functions/v1/send-alert-push'),
     ('push_webhook_secret','LA-MISMA-CLAVE-QUE-PUSH_WEBHOOK_SECRET')
   on conflict (key) do update set value = excluded.value;
   ```
5. **Netlify:** agrega la variable `VITE_VAPID_PUBLIC_KEY` con la clave **pública** y vuelve a desplegar.
6. **En cada celular:** abre la app, instálala (Perfil → *Instalar en el celular*) y en **Perfil → Estado del sistema → "Alertas con la app cerrada"** pulsa **Activar** y acepta el permiso.

Importante:
- **iPhone:** solo funciona con la app instalada en la pantalla de inicio (iOS 16.4 o superior). En Android funciona con Chrome, instalada o no.
- **El sonido de 10 segundos solo suena con la app abierta.** Con la app cerrada, el sistema operativo reproduce su propio sonido de notificación (los navegadores no permiten elegir otro) y el celular vibra fuerte; la notificación queda fija hasta que la toquen. Al tocarla, la app se abre y suena la alerta de 10 s. Para que suene tu audio con la app cerrada haría falta una app nativa (Android/iOS), que es otro proyecto.
- No recibirá el aviso quien no haya compartido su ubicación en los últimos 30 minutos ni quien esté fuera del radio.
- Si el celular tiene "No molestar" o ahorro de batería extremo, Android puede retrasar los avisos.

## Paso 2 · Netlify (publicar la app)

1. Entra a <https://app.netlify.com> → **Add new site → Import an existing project → GitHub** y autoriza el repositorio `worsite/ejm`.
2. Configura:
   | Campo | Valor |
   |---|---|
   | Branch to deploy | `claude/amazing-keller-t9j5vb` (o `main` si ya lo uniste) |
   | **Base directory** | `red-mt` |
   | Build command | `npm run build` |
   | Publish directory | `dist` (si usas Base directory, Netlify lo toma como `red-mt/dist`) |
3. Antes de desplegar, abre **Add environment variables** y crea:
   - `VITE_SUPABASE_URL` = tu Project URL
   - `VITE_SUPABASE_ANON_KEY` = tu clave anon
   - `VITE_AUTH_EMAIL_BASE` = el Gmail nuevo (ej. `redmtapp@gmail.com`)
4. **Deploy**. Al terminar te da una URL `https://algo.netlify.app` (con HTTPS, imprescindible para ubicación y micrófono).

> Si cambias las variables después, hay que ir a **Deploys → Trigger deploy → Clear cache and deploy site**: Vite las incrusta al compilar.

## Paso 3 · Instalar en los celulares

- Abre la URL en **Chrome (Android)** o **Safari (iPhone)**.
- Android: menú ⋮ → *Instalar app*. iPhone: botón Compartir → *Añadir a pantalla de inicio*.
- Usa **dos celulares** (o un celular + un computador) con **cuentas distintas**.

## Paso 4 · Plan de pruebas (en este orden)

Antes de nada, en cada celular: **Perfil → Estado del sistema** debe mostrar todo en verde (Servidor, HTTPS, Ubicación, Micrófono, Sonido). Pulsa *Probar* en sonido: debe sonar tu sonido de alerta (10 segundos).

| # | Prueba | Resultado esperado |
|---|---|---|
| 1 | Celular A: crear cuenta, llenar datos, permitir ubicación | Entra a la app y ve el mapa con su punto azul |
| 2 | Celular B: igual, con otro número | Igual |
| 3 | Ambos físicamente cerca (< 5 km), con la app abierta | Chip arriba dice **En línea** |
| 4 | A: botón EMERGENCIA → *Robo* → en el mapa arrastra el pin → *Enviar alerta aquí* → habla cuando se abra el micrófono → *Enviar mensaje de voz* | B oye la sirena, ve la alerta en lista y mapa con **el nombre y la sangre de A**, y **oye su voz solo** |
| 5 | B: **Voy en camino** | A ve "1 persona va en camino" |
| 6 | A: **Ya estoy a salvo** | La alerta desaparece en B |
| 7 | Radio: ambos en **General**, activar *Escuchar en vivo*. A mantiene pulsado y habla | B oye la voz sola, sin tocar nada |
| 8 | B cambia a **Emergencias**; A habla en **Movilidad** | B **no** lo oye. Con B en **General**, sí |
| 9 | Cerrar sesión → *¿Olvidaste tu contraseña?* → celular + correo → llega un código de 6 dígitos al correo → código + contraseña nueva | Entra con la nueva. El código sirve una sola vez; con datos que no coinciden no llega nada |
| 10 | Cerrar la app por completo y abrirla otra vez | Entra directo, **sin pedir contraseña** |
| 12 | Con la alerta push configurada: B activa *Alertas con la app cerrada* y cierra la app por completo. A envía una alerta | A B le llega la notificación con el tipo y la distancia; al tocarla se abre la app y suena la alerta |
| 11 | Subir el radio en *Perfil* a 1 km y alejar a B | B deja de recibir alertas de A |

### Si algo falla

| Síntoma | Causa probable |
|---|---|
| "Tu proyecto exige confirmar el correo" o *email rate limit exceeded* | Falta apagar *Confirm email* (Paso 1.4). Borra los usuarios fallidos y espera si el límite sigue |
| *Email address … is invalid* | Falta `VITE_AUTH_EMAIL_BASE` con un Gmail real (y redesplegar con *Clear cache*) |
| Chip "Reconectando…" permanente | Realtime sin tablas (Paso 1.6) o URL/clave mal copiadas |
| No pide ubicación / micrófono | Estás en `http://` o en un archivo local; usa la URL de Netlify |
| Sin sonido en iPhone | Toca la pantalla una vez; quita el modo silencio; sube el volumen |
| B no recibe la alerta de A | Alguno no tiene la app abierta, o están fuera del radio, o la ubicación tiene más de 30 min |
| La voz no se oye en B | B no activó *Escuchar en vivo*, o está en otro canal |

## Sesión guardada

Una vez que entras, el dispositivo recuerda tu sesión y no pide la contraseña, salvo que pulses *Cerrar sesión*. En iPhone, Safari puede borrar datos de sitios que no abres en ~7 días; **instalar la app en la pantalla de inicio** evita eso.

## Importante sobre las alertas con la pantalla apagada

Esta beta **solo avisa con la app abierta** (puede estar en segundo plano en Android, pero iOS suele suspenderla). Mientras escuchas en vivo se mantiene la pantalla encendida. El siguiente paso del producto son las **notificaciones push**.
