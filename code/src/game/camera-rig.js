import * as THREE from 'three';
import { CAMERA_STATES, TRAUMA, damp } from './rig-camera.config.js';

const noise = (t, seed) => Math.sin(t * 1.7 + seed * 12.3) * 0.55 + Math.sin(t * 3.1 + seed * 7.1) * 0.3 + Math.sin(t * 5.7 + seed * 3.3) * 0.15;

export function createCameraRig(cam) {
  const look = new THREE.Vector3();
  const desired = new THREE.Vector3();
  const bossLook = new THREE.Vector3();
  let trauma = 0;
  let fov = 62;
  let bombT = 0;
  let bombYaw = 0;
  const api = {
    trauma: 0,
    add(kind) { trauma = Math.min(1, trauma + (TRAUMA.add[kind] || 0)); api.trauma = trauma; },
    beginBomb() { bombT = 2.5; bombYaw = 0; api.add('bomb'); },
    update(dt, t, P, dir, state) {
      const phase = state.phase || 0;
      const focus = !!(state.focus || state.charging);
      const spec = phase === 3 ? CAMERA_STATES.bossP3
        : state.bombing ? CAMERA_STATES.bomb
        : state.melee ? CAMERA_STATES.melee
        : focus ? CAMERA_STATES.focus
        : phase ? CAMERA_STATES.bossP1P2
        : CAMERA_STATES.cruise;
      const off = spec.offset || CAMERA_STATES.cruise.offset;
      let distMul = 1;
      if (state.bombing) {
        bombT = Math.max(0, bombT - dt);
        bombYaw += dt * (CAMERA_STATES.bomb.orbitDeg * Math.PI / 180) / 1.8;
        distMul = CAMERA_STATES.bomb.pullback[P.hero] || 1.12;
      }
      if (phase === 3) {
        const orbit = t * CAMERA_STATES.bossP3.orbitDegPerSec * Math.PI / 180;
        desired.set(
          P.pos.x + off[0] + Math.sin(orbit) * 2.4,
          P.pos.y + off[1],
          P.pos.z + off[2],
        );
      } else {
        desired.set(P.pos.x + off[0], P.pos.y + off[1], P.pos.z + off[2] * distMul);
        if (state.bombing) {
          desired.x += Math.sin(bombYaw) * 4;
          desired.y += 3 + Math.min(1, (2.5 - bombT) / 2) * 3;
        }
      }
      desired.x = THREE.MathUtils.clamp(desired.x, -68, 68);
      desired.y = THREE.MathUtils.clamp(desired.y, phase === 3 ? -48 : -42, 48);
      const dist = desired.distanceTo(P.pos);
      if (dist < 4.5) desired.sub(P.pos).setLength(4.5).add(P.pos);
      const maxDist = phase && phase < 3 ? 48 : 28;
      if (dist > maxDist && phase !== 3) desired.sub(P.pos).setLength(maxDist).add(P.pos);
      const lambda = spec.posLambda || 8;
      if (cam.position.distanceTo(desired) > 22) cam.position.copy(desired);
      else {
        cam.position.x = damp(cam.position.x, desired.x, lambda, dt);
        cam.position.y = damp(cam.position.y, desired.y, lambda, dt);
        cam.position.z = damp(cam.position.z, desired.z, lambda, dt);
      }

      if (phase === 3 && state.bossPos) look.copy(state.bossPos).add(new THREE.Vector3(0, 12.4, 6.5)).lerp(P.pos, 0.18);
      else if (phase && state.bossPos) look.copy(P.pos).lerp(bossLook.copy(state.bossPos).add(new THREE.Vector3(0, 12.6, 3.4)), 1 - CAMERA_STATES.bossP1P2.lookHero).addScaledVector(dir, 2);
      else if (focus) look.copy(P.pos).addScaledVector(dir, CAMERA_STATES.focus.leadAim);
      else {
        const spd = P.vel.length();
        if (spd > 0.2) look.copy(P.pos).addScaledVector(P.vel, CAMERA_STATES.cruise.leadSpeed / spd);
        else look.copy(P.pos);
        look.addScaledVector(dir, CAMERA_STATES.cruise.leadAim);
      }
      cam.lookAt(look);

      const speedRatio = Math.min(1, P.vel.length() / Math.max(1, state.maxSpeed || 38));
      let fovT = CAMERA_STATES.cruise.fov + (speedRatio - 0.5) * 12;
      fovT = THREE.MathUtils.clamp(fovT, 58, 68);
      if (state.sprint) fovT = CAMERA_STATES.sprintFov;
      if (focus && !state.charging) fovT = CAMERA_STATES.focus.fov;
      if (state.charging) fovT = CAMERA_STATES.charge.fov;
      if (state.melee) fovT = CAMERA_STATES.melee.fov;
      if (state.bombing) fovT = CAMERA_STATES.bomb.fov;
      if (phase && phase < 3) fovT = CAMERA_STATES.bossP1P2.fov;
      if (phase === 3) fovT = CAMERA_STATES.bossP3.fov;
      const fovLambda = state.charging ? 60 / CAMERA_STATES.charge.enterFrames : (spec.fovLambda || 6);
      fov = damp(fov, fovT, fovLambda, dt);
      cam.fov = fov;

      trauma = Math.max(0, trauma - TRAUMA.decayPerSec * dt);
      api.trauma = trauma;
      const shake = trauma * trauma;
      cam.position.x += TRAUMA.maxOffset * shake * noise(t * TRAUMA.frequency, 0);
      cam.position.y += TRAUMA.maxOffset * shake * noise(t * TRAUMA.frequency, 1);
      cam.rotateZ(TRAUMA.maxRollDeg * Math.PI / 180 * shake * noise(t * TRAUMA.frequency, 2));
    },
  };
  return api;
}
