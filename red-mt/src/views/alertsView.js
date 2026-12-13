import L from 'leaflet';
import { h, icon, toast, openSheet, clear, setChildren } from '../lib/dom.js';
import { backend } from '../lib/backend/index.js';
import { alerts, voiceItem } from '../lib/alerts.js';
import { radio } from '../lib/radio.js';
import { startRecording } from '../lib/recorder.js';
import { ALERT_TYPES, QUICK_TYPES, AUTO_SEND_SECONDS, VOICE_MAX_MS } from '../lib/constants.js';
import { formatDistance, timeAgo, mapsDirectionsUrl, haversineKm } from '../lib/geo.js';
import { emergencyNumberFor, prettyPhone } from '../lib/phone.js';

export function alertsView({ getProfile, loc }) {
  let map = null;
  let layer = null;
  let fitted = false;         // el encuadre automático solo ocurre la primera vez
  let ticker = null;
  const mapEl = h('div', { class: 'map', role: 'region', 'aria-label': 'Mapa con tu ubicación y las alertas cercanas' });
  const locLine = h('p', { class: 'small muted' });

  const root = h('div', { class: 'stack-lg' });
  const profile = () => getProfile();
  const emergencyNumber = () => emergencyNumberFor(profile().phone);

  // ---------- Botón de pánico: tipo → confirmar ubicación en mapa → mensaje de voz ----------
  function openPanic() {
    const pos = loc.state.pos;
    if (!pos) { toast('Aún no tenemos tu ubicación. Espera unos segundos.', 'danger'); return; }
    let ctl = null;
    let autoTimer = null;
    let voiceTimer = null;
    let voice = null;
    let pickMap = null;

    const cleanup = () => {
      clearInterval(autoTimer); clearInterval(voiceTimer);
      voice && voice.cancel(); voice = null;
      pickMap && pickMap.remove(); pickMap = null;
    };

    ctl = openSheet((closeSheet) => {
      const body = h('div', { class: 'sheet-body stack' });

      // ---- Paso 1: qué pasa (4 opciones grandes, lo más común) ----
      const chooser = () => {
        cleanup(); ctl && ctl.setTall(false);
        setChildren(body,
          h('div', null,
            h('h2', { class: 'h1', style: 'font-size:22px' }, '¿Qué está pasando?'),
            h('p', { class: 'muted small' }, 'Toca una opción. Luego confirmas en el mapa dónde estás.')),
          h('div', { class: 'types' },
            QUICK_TYPES.map((key) => {
              const t = ALERT_TYPES[key];
              return h('button', { type: 'button', class: `type-btn ${key === 'panico' ? 'primary' : ''}`, 'data-type': key, onClick: () => locate(key) },
                icon(t.icon, 30), h('span', null, t.label), h('small', { class: 'type-hint' }, t.hint));
            })),
          h('button', { type: 'button', class: 'btn ghost block', 'data-type': 'otro', onClick: () => locate('otro') }, icon('more', 20), 'Otra emergencia'),
          h('a', { class: 'btn ghost block', href: `tel:${emergencyNumber()}` }, icon('phone', 20), `Llamar al ${emergencyNumber()}`),
          h('button', { type: 'button', class: 'btn ghost block', onClick: closeSheet }, 'Cerrar'));
      };

      // ---- Paso 2: mapa ampliado para confirmar o mover la ubicación ----
      const locate = (key) => {
        cleanup(); ctl.setTall(true);
        const point = { lat: pos.lat, lng: pos.lng };
        let adjusted = false;
        let sending = false;
        let n = AUTO_SEND_SECONDS;

        const mapDiv = h('div', { class: 'pick-map', id: 'pick-map', role: 'application', 'aria-label': 'Mapa para confirmar la ubicación de la emergencia' });
        const info = h('p', { class: 'small', id: 'pick-info' });
        const auto = h('p', { class: 'small muted', role: 'status', id: 'pick-auto' });
        const errBox = h('div', { class: 'error', role: 'alert', hidden: true });
        const sendBtn = h('button', { type: 'button', class: 'btn danger block', id: 'send-alert', onClick: () => send() }, icon('alert', 22), 'Enviar alerta aquí');

        const paintInfo = () => {
          const off = Math.round(haversineKm(pos.lat, pos.lng, point.lat, point.lng) * 1000);
          info.textContent = adjusted
            ? `Ubicación ajustada por ti${off > 0 ? ` (a ${off} m de tu GPS)` : ''}.`
            : `Tu GPS indica que estás aquí${pos.accuracy ? ` (±${Math.round(pos.accuracy)} m)` : ''}.`;
        };
        const stopAuto = () => {
          if (autoTimer) { clearInterval(autoTimer); autoTimer = null; auto.textContent = 'Revisa que el pin esté en el lugar exacto y pulsa Enviar.'; }
        };

        const send = async () => {
          if (sending) return;
          sending = true; stopAuto(); errBox.hidden = true;
          sendBtn.disabled = true; sendBtn.textContent = 'Enviando…';
          try {
            const id = await backend.alerts.create({ type: key, lat: point.lat, lng: point.lng, accuracy: adjusted ? null : pos.accuracy, adjusted });
            navigator.vibrate?.([120, 60, 120]);
            alerts.refresh();
            voiceStage(id, key);
          } catch (err) {
            sending = false;
            errBox.hidden = false; errBox.textContent = `No se pudo enviar la alerta: ${err.message}. Llama a emergencias si es grave.`;
            sendBtn.disabled = false; sendBtn.replaceChildren(icon('alert', 22), 'Reintentar enviar');
          }
        };

        setChildren(body,
          h('div', { class: 'row between' },
            h('div', null, h('h2', { class: 'h2' }, `¿Es aquí? · ${ALERT_TYPES[key].label}`), info),
            h('button', { type: 'button', class: 'btn ghost sm', onClick: chooser }, 'Atrás')),
          mapDiv,
          auto, errBox,
          sendBtn,
          h('div', { class: 'row' },
            h('button', { type: 'button', class: 'btn ghost sm grow', id: 'use-gps', onClick: () => {
              stopAuto(); adjusted = false; point.lat = pos.lat; point.lng = pos.lng;
              marker && marker.setLatLng([pos.lat, pos.lng]); pickMap && pickMap.setView([pos.lat, pos.lng], 17, { animate: false }); paintInfo();
            } }, icon('pin', 18), 'Usar mi GPS'),
            h('a', { class: 'btn ghost sm grow', href: `tel:${emergencyNumber()}` }, icon('phone', 18), `Llamar ${emergencyNumber()}`)));
        paintInfo();

        let marker = null;
        setTimeout(() => {   // el mapa se crea cuando el contenedor ya está en pantalla
          if (!mapDiv.isConnected) return;
          pickMap = L.map(mapDiv, { zoomAnimation: false, fadeAnimation: false, markerZoomAnimation: false }).setView([pos.lat, pos.lng], 17);
          L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(pickMap);
          if (pos.accuracy > 5) L.circle([pos.lat, pos.lng], { radius: pos.accuracy, color: '#2563eb', weight: 0, fillOpacity: 0.15, interactive: false }).addTo(pickMap);
          marker = L.marker([pos.lat, pos.lng], {
            draggable: true, title: 'Ubicación de la emergencia: arrástrala para ajustarla',
            icon: L.divIcon({ className: '', html: '<div class="pin"></div>', iconSize: [28, 28], iconAnchor: [14, 28] }),
          }).addTo(pickMap);
          const moved = (ll) => { adjusted = true; point.lat = ll.lat; point.lng = ll.lng; paintInfo(); };
          marker.on('dragstart', stopAuto);
          marker.on('dragend', () => moved(marker.getLatLng()));
          pickMap.on('click', (e) => { stopAuto(); marker.setLatLng(e.latlng); moved(e.latlng); });
          mapDiv.addEventListener('pointerdown', stopAuto);   // tocar el mapa = estoy revisando: no enviar solo
          pickMap.invalidateSize({ animate: false });
        }, 0);

        auto.textContent = `Se enviará sola en ${n} s. Toca el mapa o mueve el pin para ajustar.`;
        autoTimer = setInterval(() => {
          n -= 1;
          if (n <= 0) { clearInterval(autoTimer); autoTimer = null; send(); return; }
          auto.textContent = `Se enviará sola en ${n} s. Toca el mapa o mueve el pin para ajustar.`;
        }, 1000);
      };

      // ---- Paso 3: se abre el micrófono para contar qué pasa ----
      const voiceStage = async (alertId, key) => {
        cleanup(); pickMap = null; ctl.setTall(false);
        const status = h('p', { class: 'muted', role: 'status', id: 'voice-status' }, 'Abriendo micrófono…');
        const bar = h('div', { class: 'meter', 'aria-hidden': 'true' }, h('i'));
        const sendVoice = h('button', { type: 'button', class: 'btn danger block', id: 'send-voice', disabled: true }, icon('mic', 22), 'Enviar mensaje de voz');
        const skip = h('button', { type: 'button', class: 'btn ghost block', id: 'skip-voice', onClick: closeSheet }, 'Omitir');

        setChildren(body, h('div', { class: 'stack', style: 'text-align:center' },
          h('div', { class: 'chip ok', style: 'margin:0 auto' }, icon('check', 16), 'Alerta enviada a las personas cercanas'),
          h('h2', { class: 'h1', style: 'font-size:22px' }, 'Cuéntales qué pasa'),
          h('p', { class: 'muted small' }, 'Tu voz sonará automáticamente en los celulares de quienes vean tu alerta. Habla claro: ¿qué ocurre y dónde exactamente?'),
          bar, status, sendVoice, skip,
          h('a', { class: 'btn ghost block', href: `tel:${emergencyNumber()}` }, icon('phone', 20), `Llamar al ${emergencyNumber()}`)));

        let finishing = false;
        const finish = async () => {
          if (finishing || !voice) return;
          finishing = true; clearInterval(voiceTimer);
          sendVoice.disabled = true; sendVoice.textContent = 'Enviando audio…';
          try {
            const { blob, durationMs } = await voice.stop(); voice = null;
            if (durationMs < 600) { toast('No se grabó audio. La alerta sigue activa.'); closeSheet(); return; }
            await backend.alerts.attachAudio({ alertId, blob, durationMs: Math.min(durationMs, VOICE_MAX_MS) });
            toast('Mensaje de voz enviado.', 'ok'); alerts.refresh();
          } catch (err) { toast(`No se pudo enviar el audio: ${err.message}`, 'danger'); }
          closeSheet();
        };
        sendVoice.addEventListener('click', finish);

        try {
          voice = await startRecording({ onLevel: (l) => { bar.firstChild.style.width = `${Math.round(l * 100)}%`; } });
        } catch (e) {
          status.textContent = e.code === 'denied'
            ? 'El micrófono está bloqueado, así que no podemos grabar. Tu alerta ya fue enviada.'
            : 'No se pudo abrir el micrófono. Tu alerta ya fue enviada.';
          skip.textContent = 'Listo';
          return;
        }
        const t0 = performance.now();
        sendVoice.disabled = false;
        voiceTimer = setInterval(() => {
          const ms = performance.now() - t0;
          status.textContent = `Grabando… ${Math.floor(ms / 1000)} s (máx. ${VOICE_MAX_MS / 1000} s)`;
          if (ms >= VOICE_MAX_MS) finish();
        }, 200);
        status.textContent = 'Grabando…';
      };

      chooser();
      return body;
    }, { label: 'Reportar emergencia', onClose: cleanup });
  }

  // ---------- Mi alerta activa ----------
  function myAlertCard(a) {
    const t = ALERT_TYPES[a.type] || ALERT_TYPES.otro;
    const contact = profile().emergency_contact_phone;
    return h('article', { class: 'card mine alert-card', 'aria-label': 'Tu alerta activa' },
      h('div', { class: 'alert-head' },
        h('div', { class: `alert-ico t-${a.type}` }, icon(t.icon, 24)),
        h('div', { class: 'grow' },
          h('p', { class: 'section-title', style: 'color:var(--danger)' }, 'Tu alerta activa'),
          h('p', { class: 'alert-title' }, t.label),
          h('div', { class: 'who' }, h('strong', null, 'Tú'), a.reporter_blood_type && h('span', { class: 'blood-chip' }, `Sangre ${a.reporter_blood_type}`), a.audio_path && h('span', { class: 'chip ok' }, icon('volume', 14), 'Con audio')),
          h('p', { class: 'small muted' }, `${timeAgo(a.created_at)} · ${a.responders ? `${a.responders} ${a.responders === 1 ? 'persona va' : 'personas van'} en camino` : 'Esperando respuesta de personas cercanas'}`))),
      h('div', { class: 'alert-actions' },
        contact && h('a', { class: 'btn danger sm', href: `tel:${contact}` }, icon('phone', 18), 'Mi contacto'),
        h('a', { class: 'btn ghost sm', href: `tel:${emergencyNumber()}` }, icon('phone', 18), `Llamar ${emergencyNumber()}`),
        h('button', { type: 'button', class: 'btn ok sm', onClick: () => closeAlert(a, 'resolved') }, icon('check', 18), 'Ya estoy a salvo'),
        h('button', { type: 'button', class: 'btn ghost sm', onClick: () => closeAlert(a, 'false_alarm') }, 'Fue un error')));
  }
  async function closeAlert(a, status) {
    try { await backend.alerts.close(a.id, status); toast(status === 'resolved' ? 'Qué bueno que estás bien. Alerta cerrada.' : 'Alerta cancelada.', 'ok'); alerts.refresh(); }
    catch (e) { toast(e.message, 'danger'); }
  }

  // ---------- Alerta de otra persona ----------
  function alertCard(a) {
    const t = ALERT_TYPES[a.type] || ALERT_TYPES.otro;
    const going = a.i_responded;
    return h('article', { class: 'card alert-card' },
      h('div', { class: 'alert-head' },
        h('div', { class: `alert-ico t-${a.type}` }, icon(t.icon, 24)),
        h('div', { class: 'grow' },
          h('p', { class: 'alert-title' }, t.label),
          h('div', { class: 'who' },
            h('strong', null, a.reporter_name),
            a.reporter_blood_type && h('span', { class: 'blood-chip', title: 'Tipo de sangre' }, `Sangre ${a.reporter_blood_type}`)),
          h('p', { class: 'small muted' }, `${formatDistance(a.dist_km)} · ${timeAgo(a.created_at)}`),
          h('p', { class: 'small', style: 'margin-top:4px' }, a.responders ? `${a.responders} ${a.responders === 1 ? 'persona va' : 'personas van'} en camino` : 'Aún nadie va en camino'))),
      h('div', { class: 'alert-actions' },
        a.audio_path && h('button', { type: 'button', class: 'btn ghost sm full listen', style: 'grid-column:1/-1', onClick: () => radio.playPriority(voiceItem(a)) }, icon('volume', 18), 'Escuchar mensaje de voz'),
        h('button', {
          type: 'button', class: `btn sm ${going ? 'ghost' : 'danger'}`, 'aria-pressed': String(going),
          onClick: async () => {
            try { await backend.alerts.respond(a.id, going ? 'cancelled' : 'on_the_way'); toast(going ? 'Ya no vas en camino.' : 'Avisamos que vas en camino. Gracias.', going ? '' : 'ok'); alerts.refresh(); }
            catch (e) { toast(e.message, 'danger'); alerts.refresh(); }
          },
        }, going ? icon('x', 18) : icon('nav', 18), going ? 'Ya no voy' : 'Voy en camino'),
        h('a', { class: 'btn ghost sm', href: mapsDirectionsUrl(a.lat, a.lng), target: '_blank', rel: 'noopener noreferrer' }, icon('map', 18), 'Cómo llegar'),
        h('a', { class: 'btn ghost sm full', href: `tel:${emergencyNumber()}`, style: 'grid-column:1/-1' }, icon('phone', 18), `Llamar a emergencias (${emergencyNumber()})`)));
  }

  // ---------- Mapa (una sola instancia, se mueve entre renders) ----------
  function initMap() {
    if (map || !mapEl.isConnected || !loc.state.pos) return;
    map = L.map(mapEl, { zoomControl: true, zoomAnimation: false, fadeAnimation: false, markerZoomAnimation: false })
      .setView([loc.state.pos.lat, loc.state.pos.lng], 15);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(map);
    layer = L.layerGroup().addTo(map);
  }
  function recenter() {
    if (!map || !loc.state.pos) return;
    const pts = [[loc.state.pos.lat, loc.state.pos.lng], ...alerts.state.items.map((a) => [a.lat, a.lng])];
    if (pts.length > 1) map.fitBounds(pts, { padding: [48, 48], maxZoom: 16, animate: false });
    else map.setView(pts[0], 16, { animate: false });
  }
  function paintMap() {
    initMap();
    if (!map) return;
    layer.clearLayers();
    const pos = loc.state.pos;
    if (pos) {
      const me = [pos.lat, pos.lng];
      L.circle(me, { radius: profile().alert_radius_km * 1000, color: '#2563eb', weight: 1, dashArray: '6 6', fillOpacity: 0.04, interactive: false }).addTo(layer);
      if (pos.accuracy > 5) L.circle(me, { radius: pos.accuracy, color: '#2563eb', weight: 0, fillOpacity: 0.15, interactive: false }).addTo(layer);
      L.marker(me, { icon: L.divIcon({ className: '', html: '<div class="pin me"></div>', iconSize: [18, 18], iconAnchor: [9, 9] }), title: 'Tú estás aquí', keyboard: false }).addTo(layer);
    }
    alerts.state.items.forEach((a) => {
      const label = ALERT_TYPES[a.type]?.label || 'Alerta';
      const who = a.is_mine ? 'Tú' : a.reporter_name;
      const tag = h('span', { class: 'map-tag' }, h('strong', null, who), a.reporter_blood_type && ` · ${a.reporter_blood_type}`, h('br'), `${label}${a.is_mine ? '' : ` · ${formatDistance(a.dist_km)}`}`);
      const pop = h('div', null, h('strong', null, label), h('br'), `${who}${a.reporter_blood_type ? ` · Sangre ${a.reporter_blood_type}` : ''}`, h('br'), `${a.is_mine ? 'Tu alerta' : formatDistance(a.dist_km)} · ${timeAgo(a.created_at)}`);
      L.marker([a.lat, a.lng], { icon: L.divIcon({ className: '', html: '<div class="pin"></div>', iconSize: [28, 28], iconAnchor: [14, 28] }), title: `${label} · ${who}` })
        .bindTooltip(tag, { permanent: true, direction: 'top', offset: [0, -30], className: 'alert-tip' })
        .bindPopup(pop).addTo(layer);
    });
    if (!fitted && pos) { fitted = true; recenter(); }
    map.invalidateSize({ animate: false });
  }
  function paintLocLine() {
    const pos = loc.state.pos;
    locLine.textContent = pos ? `Ubicación activa${pos.accuracy ? ` · precisión ±${Math.round(pos.accuracy)} m` : ''}` : 'Buscando tu ubicación…';
  }

  // ---------- Render ----------
  function render() {
    const s = alerts.state;
    const mine = alerts.mine();
    const others = alerts.others();
    const radius = profile().alert_radius_km;
    paintLocLine();

    const listNode = !s.loaded
      ? h('div', { class: 'empty' }, h('div', { class: 'spinner', style: 'margin:0 auto' }))
      : others.length
        ? h('div', { class: 'stack', id: 'alert-list' }, others.map(alertCard))
        : h('div', { class: 'card empty' }, icon('shieldcheck', 40), h('p', { class: 'h2', style: 'color:var(--fg)' }, 'Todo tranquilo por aquí'), h('p', { class: 'small' }, `No hay alertas activas en ${radius} km a tu alrededor.`));

    setChildren(root,
      h('section', { class: 'hero' },
        h('div', { class: 'panic-wrap' },
          h('button', { type: 'button', class: 'panic', id: 'panic', 'aria-label': 'Botón de pánico: reportar una emergencia', onClick: openPanic },
            icon('alert', 44), 'EMERGENCIA', h('small', null, 'Toca para pedir ayuda'))),
        locLine),
      mine.map(myAlertCard),
      h('section', { class: 'stack' },
        h('div', { class: 'row between' },
          h('h2', { class: 'section-title' }, `Mapa · radio ${radius} km`),
          h('button', { type: 'button', class: 'btn ghost sm', id: 'recenter', onClick: recenter }, icon('pin', 18), 'Centrar')),
        mapEl,
        s.error && h('div', { class: 'error', role: 'alert' }, `No pudimos actualizar las alertas: ${s.error}`),
        h('h2', { class: 'section-title' }, 'Cerca de ti'),
        listNode),
    );
    // El mapa solo se dibuja cuando su contenedor ya está en el documento.
    setTimeout(paintMap, 0);
  }

  const offAlerts = alerts.subscribe(render);
  const offLoc = loc.subscribe(() => { paintLocLine(); paintMap(); });
  ticker = setInterval(render, 30_000); // refresca "hace X min"
  render();

  return {
    el: root,
    destroy() { offAlerts(); offLoc(); clearInterval(ticker); if (map) { map.remove(); map = null; } },
  };
}
