import assert from 'node:assert/strict';
import test from 'node:test';
import { createFlightControls } from './flight.js';

test('flight moves, switches viewpoints, releases input, and supports touch', () => {
  const canvas = new EventTarget();
  const doc = new EventTarget();
  const win = new EventTarget();
  const changes = [], stops = [];
  let lockRequests = 0;
  canvas.focus = () => { doc.activeElement = canvas; };
  canvas.setPointerCapture = () => {};
  canvas.requestPointerLock = () => { lockRequests++; };
  doc.exitPointerLock = () => { doc.pointerLockElement = null; };
  globalThis.document = doc;
  globalThis.window = win;
  globalThis.matchMedia = () => ({matches: true});
  const controls = createFlightControls(canvas, {
    onManual() {}, onChange: value => changes.push(value), onStats() {}, onSelect: stop => stops.push(stop),
  });
  const emit = (target, type, fields = {}) => target.dispatchEvent(Object.assign(new Event(type), fields));
  const down = code => emit(win, 'keydown', {code});
  const up = code => emit(win, 'keyup', {code});
  try {
    controls.toggle();
    assert.equal(lockRequests, 1);
    down('KeyW');
    controls.update(.1);
    assert.ok(Math.abs(controls.eye[2] - 10.3) < 1e-8);
    down('ShiftLeft');
    controls.update(.1);
    assert.ok(Math.abs(controls.eye[2] - 8.7) < 1e-8);
    up('KeyW');
    up('ShiftLeft');
    down('KeyE');
    controls.update(.1);
    assert.ok(controls.eye[1] > 2.2);
    down('Digit6');
    assert.deepEqual(stops, ['grid']);
    down('Escape');
    assert.deepEqual(changes, [true, false]);

    controls.toggle();
    emit(canvas, 'pointerdown', {pointerId: 1, clientX: 10, clientY: 10});
    emit(canvas, 'pointermove', {pointerId: 1, clientX: 35, clientY: 10});
    assert.ok(controls.yaw > 0);
    emit(canvas, 'pointerdown', {pointerId: 2, clientX: 50, clientY: 10});
    const before = [...controls.eye];
    emit(canvas, 'pointermove', {pointerId: 2, clientX: 50, clientY: 35});
    assert.notDeepEqual(controls.eye, before);
    doc.pointerLockElement = canvas;
    emit(doc, 'pointerlockchange');
    doc.pointerLockElement = null;
    emit(doc, 'pointerlockchange');
    assert.equal(controls.active, false);
  } finally {
    controls.destroy();
    delete globalThis.document;
    delete globalThis.window;
    delete globalThis.matchMedia;
  }
});
