// 플레이어 몸: 걷기, 점프, 부딪힘, 시선. 검과 규칙은 모른다. 각도 0은 -Z를 본다.
window.Player = (function () {
  'use strict';
  const EYE = 1.62, BODY = 0.3, SPEED = 4.2, JUMP = 5.4, GRAVITY = 17;

  // solid: world.js가 정한 부딪히는 범위
  function create({ areas, forge, circles, boxes, crowd }, onStep, onLand) {
    const P = { x: 0, y: 0, z: 9.4, vx: 0, vy: 0, vz: 0, yaw: 0, pitch: 0, bob: 0, ground: true };
    let stride = 0;

    // 대장간은 비스듬히 차려져 있다. 네모난 물건은 대장간의 방향으로 돌려서 잰다
    const inForge = () => { const x = P.x - forge.x, z = P.z - forge.z; return [x * forge.cos - z * forge.sin, x * forge.sin + z * forge.cos]; };
    function collide() {
      for (let n = 0; n < 3; n++) {
        for (const set of [circles, crowd]) for (const [x, z, r] of set) { const dx = P.x - x, dz = P.z - z, d = Math.hypot(dx, dz), m = r + BODY; if (d < m) { const k = d > 1e-4 ? m / d : 0; P.x = k ? x + dx * k : x + m; P.z = z + dz * k; } }
        for (const [x0, x1, z0, z1] of boxes) {
          let [x, z] = inForge(); const cx = Math.min(x1, Math.max(x0, x)), cz = Math.min(z1, Math.max(z0, z)), dx = x - cx, dz = z - cz, d = Math.hypot(dx, dz);
          if (d >= BODY) continue;
          if (d > 1e-4) { x = cx + (dx / d) * BODY; z = cz + (dz / d) * BODY; } else if (x1 - x0 < z1 - z0) x = x > (x0 + x1) / 2 ? x1 + BODY : x0 - BODY; else z = z > (z0 + z1) / 2 ? z1 + BODY : z0 - BODY;
          P.x = forge.x + x * forge.cos + z * forge.sin; P.z = forge.z + z * forge.cos - x * forge.sin;
        }
        bound();
      }
    }
    // 걸어 다닐 수 있는 곳 가운데 어디에도 들지 않으면 가장 가까운 곳의 가장자리로 돌려보낸다
    function bound() {
      let best = Infinity, x = P.x, z = P.z;
      for (const a of areas) {
        let nx = P.x, nz = P.z; if (a.r) { const dx = P.x - a.x, dz = P.z - a.z, d = Math.hypot(dx, dz); if (d > a.r) { nx = a.x + (dx / d) * a.r; nz = a.z + (dz / d) * a.r; } } else { nx = Math.min(a.x1, Math.max(a.x0, P.x)); nz = Math.min(a.z1, Math.max(a.z0, P.z)); }
        const d = Math.hypot(nx - P.x, nz - P.z); if (d < best) { best = d; x = nx; z = nz; if (!d) return; }
      }
      P.x = x; P.z = z;
    }

    // fwd, side: -1..1
    function update(dt, fwd, side, jump, haste = 1) { // haste: 걷는 빠르기의 배율
      const pace = SPEED * haste, len = Math.max(1, Math.hypot(fwd, side)), s = Math.sin(P.yaw), c = Math.cos(P.yaw);
      const gx = ((-s * fwd + c * side) / len) * pace, gz = ((-c * fwd - s * side) / len) * pace, k = 1 - Math.exp(-dt * (P.ground ? 13 : 3));
      P.vx += (gx - P.vx) * k; P.vz += (gz - P.vz) * k;
      const x = P.x, z = P.z;
      P.x += P.vx * dt; P.z += P.vz * dt; collide();
      if (jump && P.ground) { P.vy = JUMP; P.ground = false; }
      if (!P.ground) {
        P.vy -= GRAVITY * dt; P.y += P.vy * dt;
        if (P.y <= 0) { P.y = 0; P.vy = 0; P.ground = true; onLand(); }
      } else {
        const d = Math.hypot(P.x - x, P.z - z); stride += d; P.bob += d * 3.4;
        if (stride > 1.75) { stride = 0; onStep(); }
      }
    }

    const turn = (a) => Math.atan2(Math.sin(a), Math.cos(a));
    function place(to) { Object.assign(P, { y: 0, vx: 0, vy: 0, vz: 0, ground: true, ...to }); }
    // 걷지 않고 그만큼 미끄러진다. 허수아비는 뚫고 지나가고, 물건과 마당 끝에서는 막힌다. 실제로 간 거리를 돌려준다
    function slide(dx, dz) { const x = P.x, z = P.z, keep = crowd.splice(0); P.x += dx; P.z += dz; collide(); crowd.push(...keep); return Math.max(0, ((P.x - x) * dx + (P.z - z) * dz) / (Math.hypot(dx, dz) || 1)); }
    function warp(x, z, y = 0) { Object.assign(P, { x, z, y, vx: 0, vy: 0, vz: 0, ground: y <= 0 }); collide(); } // 순간이동. y: 나타나는 높이. 공중이면 거기서 떨어진다
    const stop = () => { P.vx = P.vy = P.vz = 0; }; // 공중이면 그 자리에 뜬 채로 멈춘다
    function look(dx, dy) { P.yaw = turn(P.yaw - dx); P.pitch = Math.max(-1.45, Math.min(1.45, P.pitch - dy)); }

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
    return { P, EYE, update, place, slide, warp, stop, look, ray, hit };
  }

  return { create };
})();
