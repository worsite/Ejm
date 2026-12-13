import L from 'leaflet';
import { h, icon, toast, openSheet, clear, setChildren } from '../lib/dom.js';
import { backend } from '../lib/backend/index.js';
import { alerts } from '../lib/alerts.js';
import { ALERT_TYPES, COUNTDOWN_SECONDS } from '../lib/constants.js';
import { formatDistance, timeAgo, mapsDirectionsUrl } from '../lib/geo.js';
import { emergencyNumberFor, prettyPhone } from '../lib/phone.js';

export function alertsView({ getProfile, loc }) {
  let tab = 'list';           // 'list' | 'map'
  let map = null;
  let markers = null;
  let meMarker = null;
  let ticker = null;
  let mapTimer = null;
  let sizeTimer = null;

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

  // ---------- Mapa ----------
  function ensureMap(host) {
    map = L.map(host, { zoomControl: true, attributionControl: true, zoomAnimation: false, fadeAnimation: false, markerZoomAnimation: false }).setView([loc.state.pos?.lat ?? 0, loc.state.pos?.lng ?? 0], 15);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(map);
    markers = L.layerGroup().addTo(map);
  }
  function paintMap(list) {
    if (!map) return;
    markers.clearLayers();
    const pts = [];
    if (loc.state.pos) {
      const p = [loc.state.pos.lat, loc.state.pos.lng]; pts.push(p);
      meMarker = L.marker(p, { icon: L.divIcon({ className: '', html: '<div class="pin me"></div>', iconSize: [18, 18], iconAnchor: [9, 9] }), title: 'Tú estás aquí' }).addTo(markers);
    }
    list.forEach((a) => {
      const p = [a.lat, a.lng]; pts.push(p);
      L.marker(p, { icon: L.divIcon({ className: '', html: '<div class="pin"></div>', iconSize: [28, 28], iconAnchor: [4, 28] }), title: `${ALERT_TYPES[a.type]?.label || 'Alerta'} · ${formatDistance(a.dist_km)}`, keyboard: true })
        .bindPopup(`<strong>${ALERT_TYPES[a.type]?.label || 'Alerta'}</strong><br>${formatDistance(a.dist_km)} · ${timeAgo(a.created_at)}`).addTo(markers);
    });
    if (pts.length > 1) map.fitBounds(pts, { padding: [40, 40], maxZoom: 16, animate: false }); else if (pts.length) map.setView(pts[0], 16, { animate: false });
    const m = map;
    clearTimeout(sizeTimer);
    sizeTimer = setTimeout(() => { if (map === m) m.invalidateSize({ animate: false }); }, 80);
  }

  // ---------- Render ----------
  function render() {
    clearTimeout(mapTimer);
    if (map) { map.remove(); map = null; }
    const s = alerts.state;
    const mine = alerts.mine();
    const others = alerts.others();
    const pos = loc.state.pos;
    const radius = profile().alert_radius_km;

    const listNode = !s.loaded
      ? h('div', { class: 'empty' }, h('div', { class: 'spinner', style: 'margin:0 auto' }))
      : others.length
        ? h('div', { class: 'stack', id: 'alert-list' }, others.map(alertCard))
        : h('div', { class: 'card empty' }, icon('shieldcheck', 40), h('p', { class: 'h2', style: 'color:var(--fg)' }, 'Todo tranquilo por aquí'), h('p', { class: 'small' }, `No hay alertas activas en ${radius} km a tu alrededor.`));

    let mapHost = null;
    if (tab === 'map') mapHost = h('div', { class: 'map', role: 'region', 'aria-label': 'Mapa de alertas cercanas' });

    setChildren(root, 
      h('section', { class: 'hero' },
        h('div', { class: 'panic-wrap' },
          h('button', { type: 'button', class: 'panic', id: 'panic', 'aria-label': 'Botón de pánico: reportar una emergencia', onClick: openPanic },
            icon('alert', 44), 'EMERGENCIA', h('small', null, 'Toca para pedir ayuda'))),
        h('p', { class: 'small muted' }, pos ? `Ubicación activa${pos.accuracy ? ` · precisión ±${Math.round(pos.accuracy)} m` : ''}` : 'Buscando tu ubicación…')),
      mine.map(myAlertCard),
      h('section', { class: 'stack' },
        h('div', { class: 'row between' },
          h('h2', { class: 'section-title' }, `Cerca de ti · ${radius} km`),
          h('div', { class: 'seg', style: 'width:170px' },
            h('button', { type: 'button', 'aria-pressed': String(tab === 'list'), onClick: () => { tab = 'list'; render(); } }, icon('list', 18), 'Lista'),
            h('button', { type: 'button', 'aria-pressed': String(tab === 'map'), onClick: () => { tab = 'map'; render(); } }, icon('map', 18), 'Mapa'))),
        s.error && h('div', { class: 'error', role: 'alert' }, `No pudimos actualizar las alertas: ${s.error}`),
        tab === 'list' ? listNode : [mapHost, others.length ? listNode : listNode]),
    );

    // El mapa se crea cuando el contenedor ya está en el documento.
    if (mapHost) {
      mapTimer = setTimeout(() => {
        if (!mapHost.isConnected) return;
        ensureMap(mapHost);
        paintMap(others.concat(mine));
      }, 0);
    }
  }

  const offAlerts = alerts.subscribe(render);
  const offLoc = loc.subscribe(() => { if (tab === 'list' || !map) render(); else paintMap(alerts.state.items); });
  ticker = setInterval(() => { if (tab === 'list') render(); }, 30_000); // refresca "hace X min"
  render();

  return {
    el: root,
    destroy() { offAlerts(); offLoc(); clearInterval(ticker); clearTimeout(mapTimer); clearTimeout(sizeTimer); if (map) { map.remove(); map = null; } },
  };
}
