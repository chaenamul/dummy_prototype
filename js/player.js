// 플레이어 몸: 걷기, 점프, 부딪힘, 시선. 검과 규칙은 모른다. 각도 0은 -Z를 본다.
window.Player = (function () {
  'use strict';
  const EYE = 1.62, BODY = 0.3, SPEED = 4.2, JUMP = 5.4, GRAVITY = 17;

  // solid: world.js가 정한 부딪히는 범위
  function create({ yard, hut, roof, circles, boxes }, onStep, onLand) {
    const P = { x: 0, y: 0, z: 3.55, vx: 0, vy: 0, vz: 0, yaw: 0, pitch: 0, bob: 0, ground: true };
    let trip = null, stride = 0;

    // 대장간은 비스듬히 서 있다. 벽과 지붕은 대장간의 방향으로 돌려서 잰다
    const inHut = () => { const x = P.x - hut.x, z = P.z - hut.z; return [x * hut.cos - z * hut.sin, x * hut.sin + z * hut.cos]; };
    function collide() {
      for (let n = 0; n < 3; n++) {
        for (const [x, z, r] of circles) { const dx = P.x - x, dz = P.z - z, d = Math.hypot(dx, dz), m = r + BODY; if (d < m) { const k = d > 1e-4 ? m / d : 0; P.x = k ? x + dx * k : x + m; P.z = z + dz * k; } }
        for (const [x0, x1, z0, z1] of boxes) {
          let [x, z] = inHut(); const cx = Math.min(x1, Math.max(x0, x)), cz = Math.min(z1, Math.max(z0, z)), dx = x - cx, dz = z - cz, d = Math.hypot(dx, dz);
          if (d >= BODY) continue;
          if (d > 1e-4) { x = cx + (dx / d) * BODY; z = cz + (dz / d) * BODY; } else if (x1 - x0 < z1 - z0) x = x > (x0 + x1) / 2 ? x1 + BODY : x0 - BODY; else z = z > (z0 + z1) / 2 ? z1 + BODY : z0 - BODY;
          P.x = hut.x + x * hut.cos + z * hut.sin; P.z = hut.z + z * hut.cos - x * hut.sin;
        }
        const dx = P.x - yard.x, dz = P.z - yard.z, d = Math.hypot(dx, dz);
        if (d > yard.r) { P.x = yard.x + (dx / d) * yard.r; P.z = yard.z + (dz / d) * yard.r; }
      }
    }
    const underRoof = () => { const [x, z] = inHut(); return x > roof[0] && x < roof[1] && z > roof[2] && z < roof[3]; };

    // fwd, side: -1..1
    function update(dt, fwd, side, jump) {
      if (trip) return travelStep(dt);
      const len = Math.max(1, Math.hypot(fwd, side)), s = Math.sin(P.yaw), c = Math.cos(P.yaw);
      const gx = ((-s * fwd + c * side) / len) * SPEED, gz = ((-c * fwd - s * side) / len) * SPEED, k = 1 - Math.exp(-dt * (P.ground ? 13 : 3));
      P.vx += (gx - P.vx) * k; P.vz += (gz - P.vz) * k;
      const x = P.x, z = P.z;
      P.x += P.vx * dt; P.z += P.vz * dt; collide();
      if (jump && P.ground) { P.vy = JUMP; P.ground = false; }
      if (!P.ground) {
        P.vy -= GRAVITY * dt; P.y += P.vy * dt;
        if (P.y > 0.55 && underRoof()) { P.y = 0.55; P.vy = Math.min(0, P.vy); }
        if (P.y <= 0) { P.y = 0; P.vy = 0; P.ground = true; onLand(); }
      } else {
        const d = Math.hypot(P.x - x, P.z - z); stride += d; P.bob += d * 3.4;
        if (stride > 1.75) { stride = 0; onStep(); }
      }
    }

    const turn = (a) => Math.atan2(Math.sin(a), Math.cos(a));
    // 허수아비를 뚫고 지나가지 않게, 허수아비를 가운데 두고 돌아서 간다
    function travel(to, dur, done) {
      const a = Math.atan2(P.x, P.z), r = Math.hypot(P.x, P.z);
      trip = { t: 0, dur, done, r, a, dr: Math.hypot(to.x, to.z) - r, da: turn(Math.atan2(to.x, to.z) - a), y: P.y, yaw: P.yaw, dyaw: turn(to.yaw - P.yaw), pitch: P.pitch, to };
      P.vx = P.vy = P.vz = 0;
    }
    function travelStep(dt) {
      const q = trip; q.t = Math.min(1, q.t + dt / q.dur); const k = q.t * q.t * (3 - 2 * q.t), r = q.r + q.dr * k, a = q.a + q.da * k;
      P.x = Math.sin(a) * r; P.z = Math.cos(a) * r; P.y = q.y * (1 - k); P.yaw = q.yaw + q.dyaw * k; P.pitch = q.pitch + (q.to.pitch - q.pitch) * k;
      if (q.t >= 1) { trip = null; Object.assign(P, { x: q.to.x, z: q.to.z, y: 0, yaw: q.to.yaw, pitch: q.to.pitch, ground: true }); q.done?.(); }
    }
    function place(to) { trip = null; Object.assign(P, { y: 0, vx: 0, vy: 0, vz: 0, ground: true, ...to }); }
    const stop = () => { P.vx = P.vy = P.vz = 0; }; // 공중이면 그 자리에 뜬 채로 멈춘다
    function look(dx, dy) { if (trip) return; P.yaw = turn(P.yaw - dx); P.pitch = Math.max(-1.45, Math.min(1.45, P.pitch - dy)); }

    // ── 시선 ──
    const o = new THREE.Vector3(), d = new THREE.Vector3(), eye = { o, d };
    function ray() {
      const c = Math.cos(P.pitch);
      o.set(P.x, P.y + EYE, P.z); d.set(-Math.sin(P.yaw) * c, Math.sin(P.pitch), -Math.cos(P.yaw) * c);
      return eye;
    }
    // 시선이 상자에 닿는 거리 (안 닿으면 Infinity). 다른 좌표로 옮긴 시선을 넘길 수도 있다
    function hit([x0, y0, z0, x1, y1, z1], { o, d } = eye) {
      let near = 0, far = Infinity;
      for (const [p, v, a, b] of [[o.x, d.x, x0, x1], [o.y, d.y, y0, y1], [o.z, d.z, z0, z1]]) {
        if (Math.abs(v) < 1e-9) { if (p < a || p > b) return Infinity; continue; }
        const t0 = (a - p) / v, t1 = (b - p) / v; near = Math.max(near, Math.min(t0, t1)); far = Math.min(far, Math.max(t0, t1));
      }
      return near <= far ? near : Infinity;
    }
    return { P, EYE, update, travel, place, stop, look, ray, hit, get moving() { return !!trip; } };
  }

  return { create };
})();
