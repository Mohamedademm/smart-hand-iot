import test from 'node:test';
import assert from 'node:assert/strict';
import { BAD_PAYLOADS as web, EXPECTED_REASON } from '../web-app/js/testPayloads.js';
import { BAD_PAYLOADS as cli } from '../tools/mqtt-cli.mjs';
import { validateGestureMessage } from '../web-app/js/messages.js';

test('catalogue de messages invalides identique entre l’interface et l’outil mqtt-cli', () => assert.deepEqual(web, cli));
test('raison de rejet annoncée par l’interface = raison réelle du validateur', () => {
  for (const [name, reason] of Object.entries(EXPECTED_REASON)) assert.equal(validateGestureMessage(web[name]).reason, reason, name);
});
