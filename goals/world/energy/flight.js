const movementKeys = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE', 'ShiftLeft', 'ShiftRight']);
const viewpoints = ['solar', 'bridge', 'campus', 'walkway', 'bots', 'grid'];
const clampFlight = (value, min, max) => Math.max(min, Math.min(max, value));

export function createFlightControls(canvas, {onManual, onChange, onStats, onSelect, spawn = [0, 2.2, 11],
  canOccupy = () => true, bounds = [[-33, 33], [-4.8, 28], [-28, 30]]}) {
  const events = new AbortController();
  const listen = (target, name, handler) => target.addEventListener(name, handler, {signal: events.signal});
  const keys = new Set();
  const touches = new Map();
  const eye = [...spawn];
  const target = [eye[0], eye[1], eye[2]-1];
  let yaw = 0, pitch = 0, active = false, locked = false, stats = false;
  let activeBounds=bounds, pace=1;
  let elapsed = 0, frames = 0;

  function stop() {
    if (!active) return;
    active = locked = false;
    keys.clear();
    touches.clear();
    if (document.pointerLockElement === canvas) document.exitPointerLock();
    stats=false;
    onStats('');
    onChange(false);
  }

  function toggle(entry) {
    if (active) return stop();
    activeBounds=entry?.bounds ?? bounds;
    pace=entry?.pace ?? 1;
    if(entry){
      eye.splice(0,3,...entry.eye);
      const [dx,dy,dz]=entry.target.map((v,i)=>v-eye[i]);
      yaw=Math.atan2(dx,-dz);
      pitch=Math.atan2(dy,Math.hypot(dx,dz));
    }
    active = true;
    onManual();
    onChange(true);
    canvas.focus({preventScroll: true});
    if (matchMedia('(pointer: fine)').matches && canvas.requestPointerLock) {
      try {
        // Drag-to-look remains available if the browser denies pointer lock.
        canvas.requestPointerLock()?.catch(() => {});
      } catch { /* Older browsers may throw synchronously. */ }
    }
  }

  function look(dx, dy) {
    yaw += dx * .004;
    pitch = clampFlight(pitch - dy * .004, -1.5, 1.5);
  }

  function move(forward, right, up) {
    const sin = Math.sin(yaw), cos = Math.cos(yaw);
    const delta=[forward*sin+right*cos,up,-forward*cos+right*sin];
    // Substeps prevent a long frame or touch swipe from tunneling through a thin deck.
    const steps=Math.max(1,Math.ceil(Math.hypot(...delta)/.12));
    for(let step=0;step<steps;step++)for(let axis=0;axis<3;axis++) {
      if(!delta[axis])continue;
      const previous=eye[axis];
      eye[axis]=clampFlight(previous+delta[axis]/steps,...activeBounds[axis]);
      if(!canOccupy(eye))eye[axis]=previous;
    }
  }

  listen(document, 'pointerlockchange', () => {
    if (document.pointerLockElement === canvas) {
      if (active) locked = true;
      else document.exitPointerLock();
    } else if (locked) stop();
  });
  listen(document, 'mousemove', event => {
    if (active && locked) look(event.movementX, event.movementY);
  });
  listen(window, 'keydown', event => {
    const focused = canvas === document.activeElement;
    if ((!active && !focused) || (event.target !== canvas && event.target.matches?.('input,textarea,select,[contenteditable]'))) return;
    if (/^Digit[1-6]$/.test(event.code)) {
      event.preventDefault();
      onSelect(viewpoints[Number(event.code.at(-1)) - 1]);
    } else if (event.code === 'KeyH' && !event.repeat) {
      stats = !stats;
      elapsed = frames = 0;
      onStats(stats ? 'Measuring frame rate…' : '');
    } else if (active && event.code === 'Escape') {
      stop();
    } else if (active && movementKeys.has(event.code)) {
      event.preventDefault();
      keys.add(event.code);
    }
  });
  listen(window, 'keyup', event => keys.delete(event.code));
  listen(window, 'blur', () => { keys.clear(); touches.clear(); });
  listen(document, 'visibilitychange', () => {
    if (document.hidden) stop();
  });

  listen(canvas, 'pointerdown', event => {
    if (!active || locked) return;
    canvas.setPointerCapture(event.pointerId);
    touches.set(event.pointerId, [event.clientX, event.clientY]);
  });
  listen(canvas, 'pointermove', event => {
    const point = touches.get(event.pointerId);
    if (!active || locked || !point) return;
    const dx = event.clientX - point[0], dy = event.clientY - point[1];
    point[0] = event.clientX;
    point[1] = event.clientY;
    if (touches.size === 1) look(dx, dy);
    else if (touches.size === 2) move(clampFlight(-dy,-100,100)*.018*pace, clampFlight(dx,-100,100)*.018*pace, 0);
  });
  for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    listen(canvas, event, pointer => touches.delete(pointer.pointerId));
  }

  return {
    eye, target, toggle, stop,
    get active() { return active; },
    get yaw() { return yaw; },
    update(dt) {
      if (stats && dt > 0) {
        elapsed += dt;
        frames++;
        if (elapsed >= .5) {
          onStats(`${Math.round(frames / elapsed)} FPS · frame cadence`);
          elapsed = frames = 0;
        }
      }
      if (!active) return;
      const forward = Number(keys.has('KeyW')) - Number(keys.has('KeyS'));
      const right = Number(keys.has('KeyD')) - Number(keys.has('KeyA'));
      const up = Number(keys.has('KeyE')) - Number(keys.has('KeyQ'));
      const speed = (keys.has('ShiftLeft') || keys.has('ShiftRight') ? 16 : 7) * dt * pace;
      const step = speed / Math.max(1, Math.hypot(forward, right, up));
      if (forward || right || up) move(forward * step, right * step, up * step);
      const horizontal = Math.cos(pitch);
      target[0] = eye[0] + Math.sin(yaw) * horizontal;
      target[1] = eye[1] + Math.sin(pitch);
      target[2] = eye[2] - Math.cos(yaw) * horizontal;
    },
    destroy() { stop(); events.abort(); },
  };
}
