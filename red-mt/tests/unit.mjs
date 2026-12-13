import test from 'node:test';
import assert from 'node:assert/strict';
import { haversineKm, formatDistance, timeAgo } from '../src/lib/geo.js';
import { normalizePhone, emergencyNumberFor, phoneToAuthEmail, authEmailToPhone, prettyPhone } from '../src/lib/phone.js';
import { heardChannels } from '../src/lib/constants.js';

test('haversine: ~0.98 km por 0.0088° de latitud y 0 en el mismo punto', () => {
  assert.ok(Math.abs(haversineKm(6.2442, -75.5812, 6.2530, -75.5812) - 0.978) < 0.01);
  assert.equal(haversineKm(1, 1, 1, 1), 0);
});
test('formatDistance', () => {
  assert.equal(formatDistance(0.01), 'Aquí mismo');
  assert.equal(formatDistance(0.43), '430 m');
  assert.equal(formatDistance(0.9996), '1.0 km');
  assert.equal(formatDistance(2.34), '2.3 km');
  assert.equal(formatDistance(14.2), '14 km');
});
test('timeAgo', () => {
  const now = Date.now();
  assert.equal(timeAgo(new Date(now - 3000).toISOString(), now), 'Ahora mismo');
  assert.equal(timeAgo(new Date(now - 5 * 60000).toISOString(), now), 'Hace 5 min');
  assert.equal(timeAgo(new Date(now - 3 * 3600000).toISOString(), now), 'Hace 3 h');
});
test('normalizePhone', () => {
  assert.equal(normalizePhone('57', '300 123 4567'), '+573001234567');
  assert.equal(normalizePhone('57', '(300) 123-4567'), '+573001234567');
  assert.equal(normalizePhone('57', '0300 123 4567'), '+573001234567');
  assert.equal(normalizePhone('57', '123'), null);
  assert.equal(normalizePhone('57', ''), null);
  assert.equal(normalizePhone('57', '1'.repeat(20)), null);
});
test('número de emergencias por país y correo técnico', () => {
  assert.equal(emergencyNumberFor('+573001234567'), '123');
  assert.equal(emergencyNumberFor('+5939912345678'), '911');
  assert.equal(emergencyNumberFor('+14155550123'), '911');
  assert.equal(phoneToAuthEmail('+573001234567'), '573001234567@redmt.app');
});
test('canal general escucha todo; los demás solo el suyo', () => {
  assert.deepEqual(heardChannels('general'), ['movilidad', 'emergencias', 'general']);
  assert.deepEqual(heardChannels('movilidad'), ['movilidad']);
  assert.deepEqual(heardChannels('emergencias'), ['emergencias']);
});
test('prettyPhone', () => {
  assert.equal(prettyPhone('+573001234567'), '+57 300 123 4567');
  assert.equal(prettyPhone('+14155550123'), '+1 415 555 0123');
});
test('correo técnico: dominio y buzón con subdirección, y vuelta al teléfono', () => {
  assert.equal(phoneToAuthEmail('+573114055230', 'redmtapp@gmail.com'), 'redmtapp+573114055230@gmail.com');
  assert.equal(authEmailToPhone('redmtapp+573114055230@gmail.com'), '+573114055230');
  assert.equal(authEmailToPhone('573114055230@redmt.app'), '+573114055230');
});
