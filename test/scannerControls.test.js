import test from 'node:test';
import assert from 'node:assert/strict';
import { stopScannerControls } from '../src/lib/scannerControls.js';

test('arrête le scanner immédiatement même si la torche échoue ensuite', async () => {
  let stops = 0;
  const controls = {
    stop() {
      stops++;
      return Promise.reject(new DOMException('Piste arrêtée', 'InvalidAccessError'));
    },
  };

  const cleanup = stopScannerControls(controls);
  assert.equal(stops, 1);
  await assert.doesNotReject(cleanup);
});

test('accepte un arrêt synchrone, une exception synchrone ou des contrôles absents', async () => {
  await stopScannerControls({ stop() {} });
  await stopScannerControls({ stop() { throw new Error('Déjà arrêté'); } });
  await stopScannerControls(null);
});
