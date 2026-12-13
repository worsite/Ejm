import L from 'leaflet';
import { h, icon, toast, openSheet, clear, setChildren } from '../lib/dom.js';
import { backend } from '../lib/backend/index.js';
import { alerts } from '../lib/alerts.js';
import { ALERT_TYPES, COUNTDOWN_SECONDS } from '../lib/constants.js';
import { formatDistance, timeAgo, mapsDirectionsUrl } from '../lib/geo.js';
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

  // ---------- Botón de pánico y hoja de envío ----------
  function openPanic() {
    if (!loc.state.pos) { toast('Aún no tenemos tu ubicación. Espera unos segundos.', 'danger'); return; }
    let timer = null;
    let sending = false;

    const { close } = openSheet((closeSheet) => {
      const body = h('div', { class: 'stack' });

      const chooser = () => {
        setChildren(body, 
          h('div', null,
            h('h2', { class: 'h1', style: 'font-size:22px' }, '¿Qué está pasando?'),
            h('p', { class: 'muted small' }, `Avisaremos a las personas a ${profile().alert_radius_km} km o menos. Tendrás ${COUNTDOWN_SECONDS} segundos para cancelar.`)),
          h('div', { class: 'types' },
            Object.entries(ALERT_TYPES).map(([key, t]) => h('button', {
              type: 'button', class: `type-btn ${key === 'panico' ? 'primary' : ''}`, 'data-type': key,
              onClick: () => countdown(key),
            }, icon(t.icon, key === 'panico' ? 30 : 28), t.label))),
          h('a', { class: 'btn ghost block', href: `tel:${emergencyNumber()}` }, icon('phone', 20), `Llamar al ${emergencyNumber()}`),
          h('button', { type: 'button', class: 'btn ghost block', onClick: closeSheet }, 'Cerrar'));
      };

      const countdown = (key) => {
        let n = COUNTDOWN_SECONDS;
        const num = h('div', { class: 'num', 'aria-hidden': 'true' }, String(n));
        const live = h('p', { class: 'sr-only', role: 'status', 'aria-live': 'assertive' }, `Enviando en ${n}`);
        setChildren(body, h('div', { class: 'countdown stack' },
          h('p', { class: 'h2' }, `Enviando alerta: ${ALERT_TYPES[key].label}`),
          num, live,
          h('p', { class: 'muted small' }, 'Se enviará tu ubicación actual a quienes estén cerca.'),
          h('button', { type: 'button', class: 'btn ghost block', id: 'cancel-send', onClick: () => { clearInterval(timer); chooser(); } }, 'Cancelar')));
        document.getElementById('cancel-send')?.focus();
        navigator.vibrate?.(60);
        timer = setInterval(async () => {
          n -= 1;
          if (n > 0) { num.textContent = String(n); live.textContent = `Enviando en ${n}`; return; }
          clearInterval(timer);
          if (sending) return;
          sending = true;
          setChildren(body, h('div', { class: 'countdown stack' }, h('div', { class: 'spinner', style: 'margin:0 auto' }), h('p', { class: 'h2' }, 'Enviando alerta…')));
          try {
            const pos = loc.state.pos;
            await backend.alerts.create({ type: key, lat: pos.lat, lng: pos.lng, accuracy: pos.accuracy });
            navigator.vibrate?.([120, 60, 120]);
            toast('Alerta enviada. Las personas cercanas ya pueden verla.', 'ok');
            closeSheet();
            alerts.refresh();
          } catch (err) {
            sending = false;
            setChildren(body, h('div', { class: 'stack' },
              h('div', { class: 'error', role: 'alert' }, `No se pudo enviar la alerta: ${err.message}`),
              h('a', { class: 'btn danger block', href: `tel:${emergencyNumber()}` }, icon('phone', 20), `Llamar al ${emergencyNumber()} ahora`),
              h('button', { type: 'button', class: 'btn block', onClick: () => countdown(key) }, 'Reintentar'),
              h('button', { type: 'button', class: 'btn ghost block', onClick: closeSheet }, 'Cerrar')));
          }
        }, 1000);
      };

      chooser();
      return body;
    }, { label: 'Reportar emergencia', onClose: () => clearInterval(timer) });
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
          h('p', { class: 'small muted' }, `${formatDistance(a.dist_km)} · ${timeAgo(a.created_at)} · ${a.reporter_name}`),
          h('p', { class: 'small', style: 'margin-top:4px' }, a.responders ? `${a.responders} ${a.responders === 1 ? 'persona va' : 'personas van'} en camino` : 'Aún nadie va en camino'))),
      h('div', { class: 'alert-actions' },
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
      L.marker([a.lat, a.lng], { icon: L.divIcon({ className: '', html: '<div class="pin"></div>', iconSize: [28, 28], iconAnchor: [4, 28] }), title: `${label} · ${formatDistance(a.dist_km)}` })
        .bindPopup(`<strong>${label}</strong><br>${a.is_mine ? 'Tu alerta' : formatDistance(a.dist_km)} · ${timeAgo(a.created_at)}`).addTo(layer);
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
