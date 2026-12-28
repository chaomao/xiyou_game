import { clamp } from './kit.js';

export function createInput(dom) {
  const K = {}, edge = {};
  const I = {
    dx: 0, dy: 0, fwd: 0, side: 0, up: 0,
    fire: false, firePressed: false, fireReleased: false,
    melee: false, bomb: false, dodge: false, pause: false, any: false,
    confirm: false, cancel: false, left: false, right: false, menuUp: false, menuDown: false, restart: false, resultY: false,
    focus: false,
    sens: 1, inv: false, on: false, menu: true, pad: false, usingPad: false,
  };
  let mx = 0, my = 0, mb = 0, prevFire = false;
  const hit = c => { edge[c] = true; edge.any = true; };
  I.clear = () => { for (const k in K) K[k] = 0; for (const k in edge) edge[k] = false; mx = my = mb = 0; };
  addEventListener('keydown', e => {
    if (e.repeat) return;
    const k = e.code;
    if (['Space', 'Tab', 'KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(k)) e.preventDefault();
    K[k] = 1; hit(k); I.usingPad = false;
  });
  addEventListener('keyup', e => { K[e.code] = 0; });
  addEventListener('blur', I.clear);
  addEventListener('contextmenu', e => e.preventDefault());
  addEventListener('mousedown', e => { if (e.button > 2) return; mb |= 1 << e.button; edge.any = true; I.usingPad = false; });
  addEventListener('mouseup', e => { mb &= ~(1 << e.button); });
  addEventListener('mousemove', e => {
    if (!I.menu) { mx += clamp(e.movementX, -240, 240); my += clamp(e.movementY, -240, 240); }
    else {
      I.mouseX = e.clientX; I.mouseY = e.clientY;
      if (Math.hypot(e.movementX, e.movementY) > 4) I.usingPad = false;
    }
  });
  I.lock = async () => { try { await dom.requestPointerLock(); } catch { /* free cursor fallback */ } };
  I.unlock = () => document.exitPointerLock?.();

  const padPrev = [];
  I.poll = dt => {
    const s = 0.0022 * I.sens;
    I.dx = mx * s; I.dy = my * s * (I.inv ? -1 : 1); mx = my = 0;
    I.fwd = (K.KeyW || K.ArrowUp ? 1 : 0) - (K.KeyS || K.ArrowDown ? 1 : 0);
    I.side = (K.KeyD || K.ArrowRight ? 1 : 0) - (K.KeyA || K.ArrowLeft ? 1 : 0);
    I.up = (K.KeyE && I.menu ? 0 : 0) + (K.Space && I.menu ? 0 : 0);
    I.lift = (K.KeyR || K.KeyQ && I.menu ? 0 : 0);
    const fireNow = !!(mb & 1) || !!K.KeyJ || !!K.KeyZ;
    I.firePressed = fireNow && !prevFire;
    I.fireReleased = !fireNow && prevFire;
    I.fire = fireNow; prevFire = fireNow;
    I.melee = !!edge.Mouse2 || !!(mb & 4) || !!edge.KeyY || !!edge.KeyK;
    // melee is edge-triggered below after pad
    I.bomb = !!edge.KeyQ || !!edge.KeyE || !!edge.KeyU || !!edge.KeyX;
    I.dodge = !!edge.ShiftLeft || !!edge.ShiftRight || !!edge.Space;
    I.focus = false;
    I.pause = !!edge.Escape || !!edge.KeyP;
    I.confirm = !!edge.Enter || !!edge.Space || !!edge.KeyJ;
    I.cancel = !!edge.Escape || !!edge.Backspace;
    I.left = !!edge.ArrowLeft || !!edge.KeyA || !!edge.KeyQ;
    I.right = !!edge.ArrowRight || !!edge.KeyD || !!edge.KeyE;
    I.menuUp = !!edge.ArrowUp || !!edge.KeyW;
    I.menuDown = !!edge.ArrowDown || !!edge.KeyS;
    I.restart = !!edge.KeyR;
    I.resultY = !!edge.KeyY || !!edge.KeyK;
    I.any = !!edge.any;
    I.up = (K.KeyR ? 1 : 0) - (K.KeyF ? 1 : 0);

    const g = navigator.getGamepads?.()[0];
    if (g) {
      const ax = i => { const v = g.axes[i] || 0; return Math.abs(v) < 0.16 ? 0 : v; };
      const b = i => !!g.buttons[i]?.pressed;
      const e = i => { const n = b(i), o = padPrev[i]; padPrev[i] = n; return n && !o; };
      if (g.axes.some(a => Math.abs(a) > 0.3) || g.buttons.some(x => x.pressed)) { I.pad = true; I.usingPad = true; }
      if (I.pad) {
        I.side = ax(0) || I.side;
        I.fwd = -ax(1) || I.fwd;
        I.dx += ax(2) * dt * 2.4 * I.sens;
        I.dy += ax(3) * dt * 1.8 * I.sens * (I.inv ? -1 : 1);
        const rt = (g.buttons[7]?.value || 0) > 0.3 || b(2);
        I.firePressed = I.firePressed || (rt && !I._rt);
        I.fireReleased = I.fireReleased || (!rt && I._rt);
        I._rt = rt; I.fire = I.fire || rt;
        if (e(5) || e(3)) I.melee = true; // RB / Y
        if (e(1) || e(2) || e(6)) I.bomb = true; // B / X / LT
        if (e(0) || e(4)) I.dodge = true; // A / LB
        if (e(9)) I.pause = true;
        if (e(0) || e(2)) I.confirm = true;
        if (e(1)) I.cancel = true;
        if (e(3) || e(5)) I.resultY = true;
        if (e(14) || ax(0) < -0.6) I.left = true;
        if (e(15) || ax(0) > 0.6) I.right = true;
        if (e(12) || ax(1) < -0.6) I.menuUp = true;
        if (e(13) || ax(1) > 0.6) I.menuDown = true;
        if (e(4)) I.left = true;
        if (e(5)) I.right = true;
        if (b(12)) I.fwd = 1; if (b(13)) I.fwd = -1;
        I.any = I.any || e(0) || e(1) || e(2) || e(3);
      }
    }
    // mouse right click edge
    if (edge.mouse2) I.melee = true;
    for (const k in edge) edge[k] = false;
    return I;
  };
  addEventListener('mousedown', e => { if (e.button === 2) edge.mouse2 = true; });
  return I;
}
