import test from 'node:test';
import assert from 'node:assert/strict';
import { isTelemetryUrl, installNoTelemetry } from '../web-app/js/noTelemetry.js';

test('seule la télémétrie de Google est reconnue', () => {
  assert.equal(isTelemetryUrl('https://odml.pa.googleapis.com/v1/log'), true);
  assert.equal(isTelemetryUrl(new URL('https://odml.pa.googleapis.com/v1/log')), true);
  assert.equal(isTelemetryUrl('https://storage.googleapis.com/mediapipe-models/x.task'), false);
  assert.equal(isTelemetryUrl('https://cdn.jsdelivr.net/npm/a.mjs'), false);
  assert.equal(isTelemetryUrl('/relatif'), false);
});

test('le filtre répond 204 sans réseau pour la télémétrie et laisse passer le reste', async () => {
  const calls = [];
  const target = { fetch: async (u) => { calls.push(u); return new Response('ok'); } };
  assert.equal(installNoTelemetry(target), true);
  assert.equal(installNoTelemetry(target), false);
  const r = await target.fetch('https://odml.pa.googleapis.com/v1/log', { method: 'POST' });
  assert.equal(r.status, 204);
  assert.deepEqual(calls, []);
  await target.fetch('https://cdn.jsdelivr.net/x');
  assert.deepEqual(calls, ['https://cdn.jsdelivr.net/x']);
});
