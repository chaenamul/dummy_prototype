// 불꽃, 지푸라기, 연기, 칼빛, 흔들림, 그리고 전부 즉석에서 합성하는 소리.
window.FX = (function () {
  'use strict';
  const T = THREE, rnd = (a, b) => a + Math.random() * (b - a);

  function create(world) {
    const { scene, rig } = world, off = new T.Vector3();
    let face = 0, fs = 0, fc = 1; // 허수아비에서 본 플레이어 방향. 조각과 벤 선을 이쪽에 맞춘다
    const setFace = (a) => { face = a; fs = Math.sin(a); fc = Math.cos(a); };

    // ── 빛나는 점 (불꽃·기운) + 연기 ──
    function points(max, additive) {
      const g = new T.BufferGeometry(), pos = new Float32Array(max * 3), col = new Float32Array(max * 4), size = new Float32Array(max);
      g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('col', new T.BufferAttribute(col, 4)); g.setAttribute('size', new T.BufferAttribute(size, 1));
      const m = new T.ShaderMaterial({
        transparent: true, depthWrite: false, blending: additive ? T.AdditiveBlending : T.NormalBlending, uniforms: { px: { value: 1 } },
        vertexShader: 'attribute vec4 col; attribute float size; varying vec4 c; uniform float px; void main(){ c = col; vec4 v = modelViewMatrix*vec4(position,1.); gl_PointSize = size*px/max(.1,-v.z); gl_Position = projectionMatrix*v; }',
        fragmentShader: `varying vec4 c; void main(){ float r = length(gl_PointCoord-.5)*2.; float a = ${additive ? 'pow(max(0.,1.-r),1.6)*1.8' : 'smoothstep(1.,.2,r)'}; gl_FragColor = vec4(c.rgb, c.a*a);
          #include <colorspace_fragment>
        }`,
      });
      const o = new T.Points(g, m); o.frustumCulled = false; o.renderOrder = 6; scene.add(o);
      const list = Array.from({ length: max }, () => ({ life: 0 })); let head = 0, left = 0; o.visible = false; // left: 마지막 점이 사라질 때까지 남은 시간
      return {
        o, m,
        add(p) { const s = list[head]; head = (head + 1) % max; Object.assign(s, { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, g: 0, drag: 0, life: 1, size: 0.05, grow: 0, a: 1, r: 1, gg: 1, b: 1, floor: false }, p); s.max = s.life; left = Math.max(left, s.life + 0.05); },
        update(dt) {
          o.visible = left > 0; if (!o.visible) return; left -= dt;
          for (let i = 0; i < max; i++) {
            const s = list[i];
            if (s.life <= 0) { size[i] = 0; col[i * 4 + 3] = 0; continue; }
            s.life -= dt; const k = Math.max(0, s.life / s.max), dr = Math.exp(-s.drag * dt);
            s.vy -= s.g * dt; s.vx *= dr; s.vy *= dr; s.vz *= dr; s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt; s.size += s.grow * dt;
            if (s.floor && s.y < 0.02) { s.y = 0.02; s.vy *= -0.35; s.vx *= 0.6; s.vz *= 0.6; }
            pos[i * 3] = s.x; pos[i * 3 + 1] = s.y; pos[i * 3 + 2] = s.z; size[i] = s.size * (additive ? 0.35 + 0.65 * k : 1);
            col[i * 4] = s.r; col[i * 4 + 1] = s.gg; col[i * 4 + 2] = s.b; col[i * 4 + 3] = s.a * (additive ? Math.min(1, k * 2) : k);
          }
          g.attributes.position.needsUpdate = g.attributes.col.needsUpdate = g.attributes.size.needsUpdate = true;
        },
      };
    }
    const sparksP = points(world.small ? 360 : 700, true), smokeP = points(90, false);
    const C = new T.Color();
    const rgb = (hex, k = 1) => { C.set(hex); return { r: C.r * k, gg: C.g * k, b: C.b * k }; };

    // ── 튀는 조각 (지푸라기·파편) ──
    const N = world.small ? 170 : 320;
    const chips = new T.InstancedMesh(new T.BoxGeometry(0.012, 0.13, 0.012), new T.MeshLambertMaterial(), N);
    chips.frustumCulled = false; chips.castShadow = true; scene.add(chips);
    const cl = Array.from({ length: N }, () => ({ life: 0, p: new T.Vector3(0, -9, 0), v: new T.Vector3(), r: new T.Euler(), w: new T.Vector3(), s: 1 }));
    const mx = new T.Matrix4(), qq = new T.Quaternion(), sc = new T.Vector3(), eye = new T.Vector3(); let ch = 0;
    const clearOf = (p) => Math.min(1, Math.max(0, (p.distanceTo(eye) - 0.55) / 0.75)); // 눈앞까지 날아온 조각과 동전이 화면을 가리지 않게 줄인다
    for (let i = 0; i < N; i++) { chips.setMatrixAt(i, mx.makeScale(0, 0, 0)); chips.setColorAt(i, C.set('#fff')); }
    function chip(at, n, color, power, dir) {
      for (let i = 0; i < n; i++) {
        const c = cl[ch]; c.life = rnd(1.2, 2.6); c.max = c.life; c.s = rnd(0.6, 1.4);
        c.p.set(at.x + rnd(-0.18, 0.18), at.y + rnd(-0.22, 0.22), at.z + rnd(-0.1, 0.18));
        c.v.set(rnd(-1, 1) + (dir?.x || 0), rnd(0.2, 1.5) + (dir?.y || 0), rnd(-0.3, 1.1)).multiplyScalar(power * rnd(0.5, 1.2));
        if (dir) c.v.set(c.v.x * fc + c.v.z * fs, c.v.y, c.v.z * fc - c.v.x * fs);
        c.r.set(rnd(0, 6), rnd(0, 6), rnd(0, 6)); c.w.set(rnd(-14, 14), rnd(-14, 14), rnd(-14, 14));
        chips.setColorAt(ch, C.set(color).multiplyScalar(rnd(0.75, 1.15))); ch = (ch + 1) % N;
      }
      chips.instanceColor.needsUpdate = true;
    }
    function updateChips(dt) {
      let any = false; for (let i = 0; i < N; i++) {
        const c = cl[i]; if (c.life <= 0) continue; c.life -= dt; any = true;
        c.v.y -= 6.5 * dt; c.v.multiplyScalar(Math.exp(-1.1 * dt)); c.p.addScaledVector(c.v, dt);
        if (c.p.y < 0.02) { c.p.y = 0.02; c.v.set(0, 0, 0); c.w.set(0, 0, 0); c.r.x = Math.PI / 2; } else { c.r.x += c.w.x * dt; c.r.y += c.w.y * dt; c.r.z += c.w.z * dt; }
        const k = c.life <= 0 ? 0 : c.s * Math.min(1, c.life * 2.5) * clearOf(c.p);
        chips.setMatrixAt(i, mx.compose(c.p, qq.setFromEuler(c.r), sc.set(k, k, k)));
      }
      chips.visible = any; if (any) chips.instanceMatrix.needsUpdate = true;
    }

    // ── 동전: 맞은 자리에서 쏟아져 땅에 튀고, 눕고, 사라진다 ──
    const M = world.small ? 70 : 150, R = 0.05, H = 0.007;
    const coinGeo = new T.LatheGeometry([[0, -H * 0.6], [R * 0.7, -H * 0.6], [R * 0.78, -H], [R, -H], [R, H], [R * 0.78, H], [R * 0.7, H * 0.6], [0, H * 0.6]].map(([x, y]) => new T.Vector2(x, y)), 16).toNonIndexed();
    coinGeo.computeVertexNormals();
    const coins = new T.InstancedMesh(coinGeo, new T.MeshPhongMaterial({ color: '#ffc02e', specular: '#7a5a1c', shininess: 40, emissive: '#6b3d00' }), M);
    coins.frustumCulled = false; coins.castShadow = true; coins.visible = false; scene.add(coins);
    const co = Array.from({ length: M }, () => ({ life: 0, p: new T.Vector3(), v: new T.Vector3(), r: new T.Euler(), w: new T.Vector3(), hits: 0 })); let coinAt = 0;
    for (let i = 0; i < M; i++) coins.setMatrixAt(i, mx.makeScale(0, 0, 0));
    function coin(at, n, power = 1) {
      for (let i = 0; i < (world.small ? n * 0.6 : n); i++) {
        const c = co[coinAt]; coinAt = (coinAt + 1) % M; c.life = rnd(1.5, 2.3); c.hits = 0;
        const x = rnd(-1.5, 1.5) * power, z = rnd(-0.5, 0.95) * power, a = rnd(-0.12, 0.12), b = rnd(0.05, 0.2);
        c.p.set(at.x + a * fc + b * fs, at.y + rnd(-0.12, 0.12), at.z + b * fc - a * fs);
        c.v.set(x * fc + z * fs, rnd(1.3, 3.3) * Math.sqrt(power), z * fc - x * fs);
        c.r.set(rnd(0, 6), rnd(0, 6), rnd(0, 6)); c.w.set(rnd(-16, 16), rnd(-6, 6), rnd(-16, 16));
      }
      coins.visible = true;
    }
    function updateCoins(dt) {
      if (!coins.visible) return; let any = false;
      for (let i = 0; i < M; i++) {
        const c = co[i]; if (c.life <= 0) continue; c.life -= dt; any = true;
        c.v.y -= 9.8 * dt; c.p.addScaledVector(c.v, dt); c.r.x += c.w.x * dt; c.r.y += c.w.y * dt; c.r.z += c.w.z * dt;
        if (c.p.y < H + 0.004) {
          c.p.y = H + 0.004; if (!c.hits++) Sound.clink();
          if (c.v.y < -0.7) { c.v.y *= -0.38; c.v.x *= 0.6; c.v.z *= 0.6; c.w.multiplyScalar(0.6); } else { c.v.set(0, 0, 0); c.w.set(0, 0, 0); }
        }
        if (c.hits && !c.w.x) { const k = 1 - Math.exp(-18 * dt); c.r.x += (Math.round(c.r.x / Math.PI) * Math.PI - c.r.x) * k; c.r.z += (Math.round(c.r.z / Math.PI) * Math.PI - c.r.z) * k; } // 천천히 눕는다
        const k = c.life <= 0 ? 0 : Math.min(1, c.life * 4) * clearOf(c.p);
        coins.setMatrixAt(i, mx.compose(c.p, qq.setFromEuler(c.r), sc.set(k, k, k)));
      }
      coins.instanceMatrix.needsUpdate = true; coins.visible = any;
    }

    function sparks(at, n, color, power, o = {}) {
      for (let i = 0; i < n; i++) { const a = rnd(0, 6.283), e = rnd(-0.2, 1), h = Math.sqrt(1 - Math.min(1, e * e)), v = power * rnd(0.3, 1.1); sparksP.add({ x: at.x, y: at.y, z: at.z, vx: Math.cos(a) * h * v, vy: e * v + (o.up || 0), vz: Math.sin(a) * h * v, g: o.g ?? 6, drag: o.drag ?? 1.5, life: rnd(0.25, 0.8) * (o.life || 1), size: rnd(0.03, 0.09) * (o.size || 1), floor: true, ...rgb(color, 2.2) }); }
    }
    function smoke(at, n, color, power, size = 0.5) { for (let i = 0; i < n; i++) { const a = rnd(0, 6.283); smokeP.add({ x: at.x + Math.cos(a) * 0.15, y: at.y, z: at.z + Math.sin(a) * 0.15, vx: Math.cos(a) * power * rnd(0.4, 1), vy: rnd(0.15, 0.7) * power, vz: Math.sin(a) * power * rnd(0.4, 1), drag: 1.8, life: rnd(0.6, 1.4), size: size * rnd(0.6, 1.2), grow: size * 0.9, a: 0.42, ...rgb(color) }); } }

    // ── 칼빛: 카메라 앞 초승달 ──
    // 칼이 지나간 자취: 휘두르는 동안 날의 밑(a)과 끝(b)이 지나온 점들을 이은 띠. 손과 같은 좌표에 있어서 언제나 칼날에 붙어 다닌다. 바깥 테두리가 가장 밝고, 오래된 쪽부터 옅어진다
    const TRAIL = 0.17, LINKS = 64; // TRAIL: 자취가 남는 시간(초)
    function trail() {
      const g = new T.BufferGeometry(), at = new Float32Array(LINKS * 6), uv = new Float32Array(LINKS * 4), ix = new Uint16Array((LINKS - 1) * 6), pts = [];
      g.setAttribute('position', new T.BufferAttribute(at, 3).setUsage(T.DynamicDrawUsage)); g.setAttribute('uv', new T.BufferAttribute(uv, 2).setUsage(T.DynamicDrawUsage)); g.setIndex(new T.BufferAttribute(ix, 1).setUsage(T.DynamicDrawUsage));
      const m = new T.Mesh(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, uniforms: { c: { value: new T.Color() } }, vertexShader: 'varying vec2 q; void main(){ q = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
        fragmentShader: `varying vec2 q; uniform vec3 c; void main(){ float rim = smoothstep(.86,.97,q.y)*smoothstep(1.,.985,q.y), a = pow(q.x,1.4)*min(1., pow(q.y,1.3)*.85 + rim*.6); if (a < .004) discard; gl_FragColor = vec4(mix(c, vec3(1.), clamp(rim*.9 + pow(q.y,7.)*.5, 0., 1.)), a);
          #include <colorspace_fragment>
        }` })); m.frustumCulled = false; m.renderOrder = 9; m.visible = false; rig.add(m); let fresh = true;
      return {
        mesh: m, lift() { fresh = true; }, // lift: 다음 점부터는 앞의 자취와 잇지 않는다
        push(a, b, color, ago = 0) { if (pts.length >= LINKS) pts.shift(); pts.push({ a: a.clone(), b: b.clone(), t: ago, cut: fresh }); fresh = false; m.material.uniforms.c.value.set(color); },
        update(dt) {
          for (const p of pts) p.t += dt; while (pts.length && pts[0].t > TRAIL) pts.shift(); m.visible = pts.length > 1; if (!m.visible) return; let n = 0;
          pts.forEach((p, i) => { p.a.toArray(at, i * 6); p.b.toArray(at, i * 6 + 3); const k = 1 - p.t / TRAIL; uv.set([k, 0, k, 1], i * 4); if (i && !p.cut) { ix.set([i * 2 - 2, i * 2 - 1, i * 2, i * 2, i * 2 - 1, i * 2 + 1], n); n += 6; } });
          g.setDrawRange(0, n); g.attributes.position.needsUpdate = g.attributes.uv.needsUpdate = g.index.needsUpdate = true;
        },
        clear() { pts.length = 0; m.visible = false; fresh = true; },
      };
    }

    // 벤 자리의 하얀 선. 한꺼번에 여럿이 썰리므로 여러 개를 돌려 쓴다
    const cuts = Array.from({ length: 10 }, () => { const m = new T.Mesh(new T.PlaneGeometry(1, 1), new T.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, blending: T.AdditiveBlending, uniforms: { k: { value: 1 } }, vertexShader: 'varying vec2 q; void main(){ q = uv*2.-1.; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying vec2 q; uniform float k; void main(){ float w = (1.-abs(q.x)); float a = smoothstep(w*(1.-k), 0., abs(q.y)); gl_FragColor = vec4(1.,.96,.86, a*(1.-k)*1.6); }' })); m.visible = false; m.renderOrder = 10; scene.add(m); return m; }); let cutAt = 0;
    function cutLine(at, angle, len = 0.4, dir = face) { const o = cuts[cutAt++ % cuts.length]; o.visible = true; o.userData.len = len; o.material.uniforms.k.value = 0; o.position.copy(at); o.rotation.set(0, dir, angle, 'YXZ'); o.scale.set(len > 0.45 ? 3.6 : 2.6, 0.11, 1); }

    // 여럿을 한 번에 벤 자리: 벤 것들을 이어 지나는 한 줄(path, 왼쪽에서 오른쪽으로). 칼이 지나간 쪽으로 그어지고, 먼저 그은 쪽부터 옅어진다
    const sweeps = []; let sweepAt = 0;
    function newSweep(n) {
      const g = new T.BufferGeometry(), ix = [], uv = []; for (let i = 0; i < n; i++) { uv.push(i / (n - 1), -1, i / (n - 1), 1); if (i) ix.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2, i * 2 - 1, i * 2 + 1); } g.setAttribute('position', new T.BufferAttribute(new Float32Array(n * 6), 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(ix);
      const m = new T.Mesh(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, side: T.DoubleSide, blending: T.AdditiveBlending, uniforms: { k: { value: 1 }, way: { value: 1 } }, vertexShader: 'varying vec2 q; void main(){ q = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
        fragmentShader: 'varying vec2 q; uniform float k, way; void main(){ float x = way > 0. ? 1.-q.x : q.x, head = min(1., k*4.), old = clamp((k - x*.25)/.75, 0., 1.), w = pow(sin(3.1416*q.x), .45)*(1.-old), a = smoothstep(w, w*.25, abs(q.y))*step(x, head)*(1.-old) + .35*pow(max(0., 1.-abs(q.y)), 2.)*step(x, head)*(1.-old); gl_FragColor = vec4(1.,.96,.86, a*1.5); }' }));
      m.frustumCulled = false; m.visible = false; m.renderOrder = 10; scene.add(m); return m;
    }
    sweeps.push(newSweep(40));
    function sweep(path, way) {
      const o = (sweeps[sweepAt] ??= newSweep(path.length)), p = o.geometry.attributes.position; sweepAt = (sweepAt + 1) % 6; path.forEach((v, i) => { const h = 0.022 + 0.022 * v.distanceTo(eye); p.setXYZ(i * 2, v.x, v.y - h, v.z); p.setXYZ(i * 2 + 1, v.x, v.y + h, v.z); });
      p.needsUpdate = true; o.visible = true; o.material.uniforms.k.value = 0; o.material.uniforms.way.value = way;
    }

    // 검흔: 그은 자리에 빛나는 금이 남아 떨다가(in), 하나씩 차례로 벌어지며 터진다(out)
    const flat = (frag, uniforms) => { const m = new T.Mesh(new T.PlaneGeometry(1, 1), new T.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, blending: T.AdditiveBlending, uniforms, vertexShader: 'varying vec2 q; void main(){ q = uv*2.-1.; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying vec2 q; ' + frag })); m.visible = false; m.renderOrder = 10; scene.add(m); return m; };
    const scars = Array.from({ length: 12 }, () => flat(`uniform float a, b, t; uniform vec3 c; void main(){ float x = q.x*.5+.5, w = 1.-q.x*q.x, y = abs(q.y);
      float core = smoothstep(w*mix(.16,1.,b), 0., y), halo = pow(max(0.,1.-y/max(.02,w)), 3.)*(.55+.25*sin(t*50.+q.x*9.));
      gl_FragColor = vec4(mix(c, vec3(1.,.98,.92), core)*1.7, (core + halo)*step(x, a)*pow(1.-b, 1.4)); }`, { a: { value: 0 }, b: { value: 0 }, t: { value: 0 }, c: { value: new T.Color() } }));
    function scar(at, angle, color, i, wide = 1.75) { const o = scars[i % scars.length], u = o.material.uniforms; o.visible = true; o.burst = false; u.a.value = u.b.value = 0; u.c.value.set(color); o.position.copy(at).addScaledVector(off.set(fs, 0, fc), 0.12); o.rotation.set(0, face, angle + Math.PI, 'YXZ'); o.userData.wide = wide; o.scale.set(wide, 0.2, 1); }
    const scarBurst = (i) => { scars[i % scars.length].burst = true; };
    // 꿰뚫은 자리: 고리와 네 갈래 빛
    const hole = flat('uniform float k; void main(){ float r = length(q), e = 1.-k; float ring = smoothstep(.16*e+.02, 0., abs(r-.15-.75*k)); float ray = max(smoothstep(.07*e,0.,abs(q.x)), smoothstep(.07*e,0.,abs(q.y)))*max(0.,1.-r); gl_FragColor = vec4(1.,.95,.8, (ring*.8+ray*1.4)*e*e*1.6); }', { k: { value: 0 } });
    function pierce(at, big) { hole.visible = true; hole.material.uniforms.k.value = 0; hole.position.copy(at); hole.scale.setScalar(big); }
    function clear() { for (const o of [hole, ...cuts, ...scars, ...sweeps]) o.visible = false; }

    let trauma = 0;
    const shake = (k) => { trauma = Math.min(1, trauma + k); };
    function update(dt, time) {
      eye.setFromMatrixPosition(world.camera.matrixWorld);
      sparksP.m.uniforms.px.value = smokeP.m.uniforms.px.value = world.view.h * world.renderer.getPixelRatio() * 0.9;
      sparksP.update(dt); smokeP.update(dt); updateChips(dt); updateCoins(dt);
      for (const o of cuts) if (o.visible && (o.material.uniforms.k.value += dt / o.userData.len) >= 1) o.visible = false;
      for (const o of sweeps) if (o.visible && (o.material.uniforms.k.value += dt / 0.36) >= 1) o.visible = false;
      for (const o of scars) if (o.visible) { const u = o.material.uniforms; u.t.value = time; u.a.value = Math.min(1, u.a.value + dt / 0.05); if (o.burst) { u.b.value += dt / 0.28; o.scale.set(o.userData.wide + 0.9 * u.b.value, 0.2 + 0.5 * u.b.value, 1); if (u.b.value >= 1) o.visible = false; } }
      if (hole.visible) { hole.quaternion.copy(world.camera.quaternion); if ((hole.material.uniforms.k.value += dt / 0.3) >= 1) hole.visible = false; }
      trauma = Math.max(0, trauma - dt * 1.9);
      const k = calm ? 0 : trauma * trauma;
      off.set(Math.sin(time * 71) * 0.07 * k, Math.sin(time * 83 + 2) * 0.07 * k, Math.sin(time * 59) * 0.02 * k);
      return off;
    }
    return { sparks, smoke, chip, coin, trail, cutLine, sweep, scar, scarBurst, pierce, clear, setFace, shake, update };
  }
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ── 소리 ──
  const Sound = (function () {
    const loud = () => (mute ? 0 : 0.55 * vol);
    let ac = null, out = null, noise = null, slash = null, mute = false, vol = 1, coinT = 0, mint = [], clash = [];
    function wake() {
      if (!ac) {
        const A = window.AudioContext || window.webkitAudioContext; if (!A) return;
        ac = new A(); const comp = ac.createDynamicsCompressor(); out = ac.createGain(); out.gain.value = loud(); out.connect(comp).connect(ac.destination);
        noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
        ac.decodeAudioData(Uint8Array.from(atob(window.SOUNDS.perfect), (c) => c.charCodeAt(0)).buffer, (b) => { slash = b; });
        for (let i = 0; i < 10; i++) setTimeout(() => { if (i % 2 === 0) clash.push(struck(i, false)); mint.push(struck(i, true)); }, i * 25); // 한꺼번에 만들면 첫 클릭이 멈칫한다
      }
      if (ac.state === 'suspended') ac.resume().catch(() => {});
    }
    const on = () => ac && ac.state === 'running' && !mute;
    // 진짜 동전을 단단한 바닥에 쏟은 소리를 흉내 낸다. 작은 원판이라 바탕음이 4~8kHz로 높고, 울림은 짧다
    // drop: 바닥에 떨어져 점점 잦게 튀다가 차르르 눕는다. 아니면 동전 두 닢이 허공에서 짧게 부딪는다
    function struck(i, drop) {
      const sr = ac.sampleRate, b = ac.createBuffer(1, Math.round(sr * (drop ? 0.7 : 0.25)), sr), d = b.getChannelData(0), f0 = 3900 * Math.pow(1.075, i);
      function knock(at, k, f) {
        const from = Math.round(at * sr); if (from > d.length - 200) return;
        // [배음, 크기, 잦아드는 시간]. 부딪는 자리가 매번 달라 배음의 크기도 매번 다르다. 마지막은 바닥이 '톡' 하는 소리
        for (const [m, v, len] of [[1, 1, 0.042], [1.007, 0.5, 0.036], [1.73, 0.7, 0.026], [2.33, 0.8, 0.02], [0, drop ? 0.45 : 0, 0.0035]]) {
          const w = (2 * Math.PI * (m ? f * m : 2100)) / sr; if (!v || w > 2.7) continue;
          const r = Math.exp(-1 / (len * sr)), c = 2 * r * Math.cos(w), end = Math.min(d.length, from + Math.round(len * sr * 6)); let y1 = v * k * rnd(0.45, 1) * r * Math.sin(w), y2 = 0; // 잦아드는 사인파
          for (let n = from + 1; n < end; n++) { d[n] += y1; const y = c * y1 - r * r * y2; y2 = y1; y1 = y; }
        }
        let was = 0; for (let n = 0; n < 60; n++) { const x = Math.random() - 0.5; d[from + n] += (x - was) * 0.9 * k * Math.exp(-n / 14); was = x; } // 부딪는 순간의 날카로운 '칙'
      }
      if (!drop) { knock(0, 1, f0); knock(rnd(0.012, 0.035), 0.75, f0 * rnd(1.12, 1.4)); }
      else for (let at = 0, k = 1, gap = rnd(0.075, 0.13), n = 0; n < 18 && k > 0.03; n++) { knock(at, k, f0); at += gap; gap = Math.max(0.011, gap * rnd(0.56, 0.7)); k *= gap > 0.012 ? rnd(0.62, 0.76) : 0.82; }
      let top = 0; for (const x of d) top = Math.max(top, Math.abs(x)); for (let n = 0; n < d.length; n++) d[n] *= (0.4 / top) * Math.min(1, (d.length - n) / (sr * 0.04));
      return b;
    }
    function ting(set, v, at = 0) {
      if (!set.length) return;
      const t = ac.currentTime + at, s = ac.createBufferSource(), g = ac.createGain(); s.buffer = set[Math.floor(Math.random() * set.length)]; s.playbackRate.value = rnd(0.93, 1.09); g.gain.value = v * rnd(0.4, 1);
      const pan = ac.createStereoPanner && ac.createStereoPanner(); if (pan) { pan.pan.value = rnd(-0.7, 0.7); s.connect(g).connect(pan).connect(out); } else s.connect(g).connect(out);
      s.start(t);
    }
    function env(g, t, a, peak, d) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); }
    function tone(f, d, v, type = 'sine', to = f, at = 0, a = 0.004) { if (!on()) return; const t = ac.currentTime + at, o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + d); env(g, t, a, v, d); o.connect(g).connect(out); o.start(t); o.stop(t + d + a + 0.05); }
    function hiss(d, v, f, to = f, q = 1, type = 'bandpass', at = 0, a = 0.004) { if (!on()) return; const t = ac.currentTime + at, s = ac.createBufferSource(), b = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = noise; s.loop = true; b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f, t); b.frequency.exponentialRampToValueAtTime(to, t + d); env(g, t, a, v, d); s.connect(b).connect(g).connect(out); s.start(t, Math.random()); s.stop(t + d + a + 0.05); }
    const ring = (f, v, d) => [1, 2.76, 5.4, 8.93].forEach((k, i) => tone(f * k, d / (1 + i * 0.7), v / (1 + i * 1.3)));
    // 크고 무거운 검이 공기를 미는 소리: 낮은 바람이 부풀었다 꺼지면서 붕붕 떨린다. 0.2초쯤 뒤가 가장 크다
    function whoom() {
      if (!on()) return; const t = ac.currentTime, sum = ac.createGain(), am = ac.createGain(), lfo = ac.createOscillator(), dep = ac.createGain();
      const swell = (p, a, b, c) => { p.setValueAtTime(a, t); p.exponentialRampToValueAtTime(b, t + 0.2); p.exponentialRampToValueAtTime(c, t + 0.62); };
      swell(sum.gain, 0.0001, 1, 0.0001); am.gain.value = 0.72; dep.gain.value = 0.28; lfo.frequency.setValueAtTime(17, t); lfo.frequency.linearRampToValueAtTime(10, t + 0.6); lfo.connect(dep).connect(am.gain); lfo.start(t); lfo.stop(t + 0.65); am.connect(sum).connect(out);
      for (const [v, q, a, b, c] of [[0.7, 1.8, 110, 270, 100], [0.3, 0.9, 240, 620, 210]]) { const n = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); n.buffer = noise; n.loop = true; f.type = 'bandpass'; f.Q.value = q; swell(f.frequency, a, b, c); g.gain.value = v; n.connect(f).connect(g).connect(am); n.start(t, Math.random() * 0.5); n.stop(t + 0.65); }
      const o = ac.createOscillator(), g = ac.createGain(); o.type = 'triangle'; swell(o.frequency, 74, 132, 62); g.gain.value = 0.13; o.connect(g).connect(am); o.start(t); o.stop(t + 0.65);
    }
    return {
      wake, setMute(m) { mute = m; if (out) out.gain.value = loud(); }, setVolume(v) { vol = v; if (out) out.gain.value = loud(); },
      // 휘두르는 소리: 가벼운 칼일수록 높고 짧다
      swing(kind = 'dagger') { if (kind === 'great') return whoom(); if (kind === 'light') return this.vroom(); const [d, v, f, to] = { dagger: [0.2, 0.5, 900, 3200], rapier: [0.16, 0.5, 1300, 4200], saber: [0.2, 0.5, 780, 2700], light: [0.34, 0.4, 1500, 5200], long: [0.25, 0.55, 560, 1900], hammer: [0.2, 0.5, 500, 1500] }[kind] || [0.25, 0.55, 560, 1900]; hiss(d, v, f, to, 1.4, 'bandpass', 0, 0.05); },
      hit(k, metal) { tone(150, 0.16, 0.5 + k * 0.3, 'triangle', 55); hiss(0.12, 0.6, 1400, 300, 0.7); if (metal) ring(rnd(620, 720), 0.09, 0.5); },
      heal: () => { tone(420, 0.22, 0.07, 'sine', 840, 0.12); },
      // 녹음된 칼 소리를 2배속으로. 맞는 순간에 부르므로 앞부분(휘두르는 소리)은 건너뛰고 본체 바로 앞부터 튼다
      shing() { if (!on() || !slash) return; const t = ac.currentTime, s = ac.createBufferSource(), g = ac.createGain(); s.buffer = slash; s.playbackRate.value = 2; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(1.1, t + 0.004); s.connect(g).connect(out); s.start(t, 0.09); },
      scar: () => { tone(2900, 0.12, 0.09, 'sine', 3400, 0, 0.002); hiss(0.07, 0.3, 6200, 3000, 1.2); },
      // 동전이 튀어나오며 서로 부딪는 소리. 한 닢이면 한 번 짤랑이고, 많을수록 촘촘하게 쏟아진다
      jingle(n) { if (!on()) return; const m = Math.min(22, Math.ceil(n * 0.8)); for (let i = 0; i < m; i++) ting(clash, (0.6 / Math.pow(m, 0.2)) * (1 - (0.55 * i) / m), 0.01 + 0.55 * Math.min(1, m / 14) * Math.pow(i / m, 1.3) + rnd(0, 0.012)); },
      // 동전 한 닢이 땅에 떨어져 튀다 눕는 소리. 거의 같은 순간에 떨어진 것은 하나로 친다
      clink() { if (!on() || ac.currentTime < coinT) return; coinT = ac.currentTime + rnd(0.005, 0.016); ting(mint, 0.5); },
      // 동전 그림 없이 한 줌이 쏟아지는 소리
      pour(n) { if (!on()) return; this.jingle(n); for (let i = 0; i < n; i++) ting(mint, 0.45, 0.12 + 0.55 * Math.pow(Math.random(), 1.3)); },
      crit: () => { hiss(0.3, 0.5, 5000, 900, 0.8); tone(90, 0.4, 0.7, 'sine', 36); },
      kill() { tone(1700, 0.9, 0.12, 'sine', 1650); tone(2560, 0.7, 0.07); hiss(0.5, 0.35, 7000, 2500, 2, 'bandpass', 0, 0.02); tone(80, 0.6, 0.85, 'sine', 30, 0.34); hiss(0.4, 0.5, 500, 120, 0.6, 'lowpass', 0.34); },
      // 연습용이 썰리는 소리. 여럿일수록 묵직하다
      slice(n, up = 0) { const k = Math.min(1, 0.55 + n * 0.09); hiss(0.16, 0.5 * k, 5200, 1500, 1.1); tone(1500 * 2 ** (up / 6), 0.22, up ? 0.1 : 0.07, 'sine', 1250 * 2 ** (up / 6)); tone(120, 0.24, 0.5 * k, 'triangle', 44, 0.03); },
      step: (k = 1) => hiss(0.07 * Math.sqrt(k), 0.09 * k, rnd(500, 800), 260, 0.7),
      hang: () => { tone(210, 0.07, 0.3, 'triangle', 130); ring(1180, 0.05, 0.35); },
      land: (k = 1) => { tone(95, 0.3, 0.8 * k, 'sine', 38); hiss(0.25, 0.35 * k, 420, 130, 0.6, 'lowpass'); },
      // 허수아비가 떨어져 서는 소리: 나무 기둥이 흙에 박히는 '쿵'과 볏짚이 털리는 '푸석'. 작은 스피커에서도 들리게 가운데 음을 섞는다
      thump(k = 1, at = 0) { const f = rnd(0.88, 1.14); tone(210 * f, 0.15, 0.75 * k, 'triangle', 62, at); tone(520 * f, 0.055, 0.3 * k, 'triangle', 240, at, 0.002); hiss(0.13, 0.7 * k, 1100, 240, 0.7, 'lowpass', at); hiss(0.2, 0.2 * k, 3600, 1700, 0.8, 'bandpass', at + 0.012, 0.01); },
      hammer(q) { ring(780 + q * 420, 0.2 + q * 0.16, 0.6 + q * 0.7); hiss(0.05, 0.5, 4200, 2000); tone(140, 0.1, 0.5, 'triangle', 70); },
      whirl: () => hiss(0.32, 0.22, 700, 1700, 1.6, 'bandpass', 0, 0.12),
      quench: () => hiss(1.3, 0.5, 5200, 1800, 0.5, 'highpass', 0, 0.03),
      up(lv) { [0, 4, 7, 12].forEach((s, i) => tone(440 * Math.pow(2, (s + Math.min(lv, 20) * 0.6) / 12), 0.28, 0.14, 'triangle', undefined, i * 0.055)); },
      // ── 검마다 다른 공격의 소리 ──
      fling: () => hiss(0.17, 0.45, 2300, 6000, 1.3, 'bandpass', 0, 0.02), // 던진다
      stick: (k = 1) => { tone(420, 0.09, 0.4 * k, 'triangle', 170); hiss(0.05, 0.4 * k, 3800, 1600); },
      grind: () => { hiss(0.12, 0.45, 2600, 1500, 3); tone(190, 0.1, 0.12, 'sawtooth', 150); },
      rattle: () => { for (let i = 0; i < 7; i++) tone(rnd(2100, 3300), 0.12, 0.05, 'triangle', undefined, i * 0.018 + rnd(0, 0.01)); }, // 아홉 고리
      wind: () => { hiss(0.55, 0.5, 320, 1300, 0.7, 'bandpass', 0, 0.14); hiss(0.4, 0.2, 1500, 3600, 1, 'bandpass', 0.05, 0.1); },
      boom: (k = 1) => { tone(110, 0.5, 0.9 * Math.min(1.1, k), 'sine', 30); tone(230, 0.2, 0.35 * k, 'triangle', 60); hiss(0.45, 0.6 * Math.min(1.2, k), 900, 90, 0.5, 'lowpass'); },
      zap(k = 1) { for (let i = 0; i < 4; i++) hiss(0.035, 0.4 * k, rnd(2600, 7000), rnd(1200, 5000), 2.5, 'bandpass', i * 0.035 + rnd(0, 0.015), 0.002); tone(1300, 0.12, 0.06 * k, 'sawtooth', 160); },
      thunder: () => { hiss(0.09, 0.8, 5200, 900, 0.6); tone(95, 0.6, 0.8, 'sine', 32, 0.02); hiss(0.6, 0.5, 600, 90, 0.5, 'lowpass', 0.03); },
      chime(n) { for (let i = 0; i < n; i++) tone(1320 * Math.pow(2, [0, 4, 7, 11, 14][i % 5] / 12), 0.5, 0.07, 'sine', undefined, i * 0.035); },
      ghost: () => { tone(520, 0.42, 0.09, 'sine', 210, 0, 0.05); tone(527, 0.42, 0.08, 'triangle', 205, 0.02, 0.05); hiss(0.35, 0.1, 900, 420, 4, 'bandpass', 0, 0.08); },
      freeze: () => { hiss(0.3, 0.24, 6500, 3800, 2.5, 'bandpass', 0, 0.05); [2300, 2900, 3700].forEach((f, i) => tone(f, 0.24, 0.045, 'sine', f * 1.12, i * 0.05)); },
      shatter(k = 1) { hiss(0.16, 0.5 * k, 7500, 3000, 0.8); for (let i = 0; i < 9; i++) tone(rnd(1900, 5200), 0.16, 0.07 * k, 'triangle', undefined, rnd(0, 0.16)); },
      flutter: (k = 1) => { for (let i = 0; i < 5; i++) hiss(0.06, 0.16 * k, rnd(2400, 4200), 1800, 1.2, 'bandpass', i * 0.045, 0.015); },
      fire: () => { hiss(0.6, 0.6, 260, 1100, 0.6, 'lowpass', 0, 0.09); hiss(0.4, 0.2, 2400, 900, 0.8, 'bandpass', 0.06, 0.05); },
      roar: () => { tone(150, 0.75, 0.3, 'sawtooth', 62, 0, 0.12); tone(157, 0.75, 0.26, 'sawtooth', 58, 0.02, 0.12); hiss(0.7, 0.4, 480, 200, 1.4, 'bandpass', 0, 0.12); },
      bite: () => { tone(260, 0.08, 0.6, 'square', 90); hiss(0.07, 0.6, 2200, 700); },
      spike: () => { hiss(0.09, 0.4, 1500, 4200, 1.6); tone(170, 0.12, 0.35, 'triangle', 70); },
      hum: (k = 1) => { tone(190, 0.5, 0.1 * k, 'sawtooth', 330, 0, 0.05); tone(760, 0.45, 0.06 * k, 'sine', 1180, 0, 0.04); },
      blink: (k = 1) => { tone(320, 0.16, 0.22 * k, 'sine', 1900); hiss(0.14, 0.22 * k, 1200, 5200, 1.2); }, // 순간이동
      rise: () => { tone(220, 0.55, 0.13, 'triangle', 880, 0, 0.2); hiss(0.5, 0.14, 700, 3200, 1.4, 'bandpass', 0, 0.25); },
      star: (i = 0) => tone(1046 * Math.pow(2, [0, 2, 4, 7, 9, 12, 14, 16, 19, 21][i % 10] / 12), 0.4, 0.08, 'sine'),
      hole: () => { tone(48, 1, 0.7, 'sine', 105, 0, 0.3); hiss(0.95, 0.4, 240, 1500, 1.2, 'bandpass', 0, 0.6); },
      // 광검: 낮은 톱니파 셋이 스치듯 부풀었다 꺼지며 '붕-' 하고 울린다
      vroom(k = 1) {
        if (!on()) return; const t = ac.currentTime, f = ac.createBiquadFilter(), g = ac.createGain(), am = ac.createGain(), lfo = ac.createOscillator(), dep = ac.createGain(), D = 0.62; f.type = 'lowpass'; f.Q.value = 3; f.frequency.setValueAtTime(260, t); f.frequency.exponentialRampToValueAtTime(1500, t + 0.17); f.frequency.exponentialRampToValueAtTime(240, t + D); env(g, t, 0.13, 0.42 * k, D - 0.13); am.gain.value = 0.8; dep.gain.value = 0.2; lfo.frequency.value = 27; lfo.connect(dep).connect(am.gain); lfo.start(t); lfo.stop(t + D + 0.05); f.connect(am).connect(g).connect(out);
        for (const [hz, v, type] of [[92, 0.6, 'sawtooth'], [93.7, 0.6, 'sawtooth'], [184.6, 0.35, 'square']]) { const o = ac.createOscillator(), w = ac.createGain(); o.type = type; w.gain.value = v; o.frequency.setValueAtTime(hz * 0.92, t); o.frequency.exponentialRampToValueAtTime(hz * 1.42, t + 0.17); o.frequency.exponentialRampToValueAtTime(hz * 0.84, t + D); o.connect(w).connect(f); o.start(t); o.stop(t + D + 0.05); }
      },
      // 용뼈: 목구멍이 떨리는 긴 포효. 떨림이 점점 느려진다
      dragon() {
        if (!on()) return; const t = ac.currentTime, D = 1.35, f = ac.createBiquadFilter(), g = ac.createGain(), am = ac.createGain(), lfo = ac.createOscillator(), dep = ac.createGain(); f.type = 'bandpass'; f.Q.value = 1.1; f.frequency.setValueAtTime(320, t); f.frequency.exponentialRampToValueAtTime(950, t + 0.3); f.frequency.exponentialRampToValueAtTime(260, t + D); env(g, t, 0.16, 1.5, D - 0.16); am.gain.value = 0.55; dep.gain.value = 0.45; lfo.type = 'sawtooth'; lfo.frequency.setValueAtTime(34, t); lfo.frequency.exponentialRampToValueAtTime(15, t + D); lfo.connect(dep).connect(am.gain); lfo.start(t); lfo.stop(t + D + 0.05); f.connect(am).connect(g).connect(out);
        for (const [a, b, c, v] of [[74, 118, 52, 0.5], [77, 125, 55, 0.5], [148, 243, 101, 0.25]]) { const o = ac.createOscillator(), w = ac.createGain(); o.type = 'sawtooth'; w.gain.value = v; o.frequency.setValueAtTime(a, t); o.frequency.exponentialRampToValueAtTime(b, t + 0.3); o.frequency.exponentialRampToValueAtTime(c, t + D); o.connect(w).connect(f); o.start(t); o.stop(t + D + 0.05); }
        const n = ac.createBufferSource(), w = ac.createGain(); n.buffer = noise; n.loop = true; w.gain.value = 0.5; n.connect(w).connect(f); n.start(t); n.stop(t + D + 0.05); tone(58, 1, 0.4, 'sine', 34, 0.05, 0.15);
      },
      chomp: () => { tone(960, 0.035, 0.35, 'triangle', 420); tone(1430, 0.03, 0.22, 'triangle', 700, 0.012); tone(210, 0.13, 0.7, 'triangle', 62); hiss(0.08, 0.7, 2600, 600, 0.8); hiss(0.2, 0.25, 700, 200, 0.7, 'lowpass', 0.03); }, // 뼈와 뼈가 맞부딪는 '딱'
      // 뇌전 쿠나이: 날에 전기가 차오르며 지직거린다
      volt() { for (let i = 0; i < 16; i++) hiss(0.022, 0.16 + 0.018 * i, rnd(2800, 8000), rnd(1500, 5000), 3, 'bandpass', i * 0.021 + rnd(0, 0.012), 0.001); tone(118, 0.36, 0.13, 'sawtooth', 470, 0, 0.12); tone(121, 0.36, 0.1, 'square', 485, 0, 0.12); },
      // 벼락: 하늘이 찢어지는 소리 뒤로 우르릉이 길게 굴러간다
      smite(k = 1) { hiss(0.05, 1 * k, 9000, 3000, 0.5, 'highpass', 0, 0.001); hiss(0.16, 0.9 * k, 5200, 700, 0.5, 'bandpass', 0.015, 0.002); tone(88, 0.8, 0.95 * k, 'sine', 27, 0.02); tone(190, 0.25, 0.4 * k, 'triangle', 48, 0.01); for (let i = 0; i < 5; i++) hiss(0.34, (0.5 - i * 0.075) * k, rnd(300, 560), rnd(70, 120), 0.5, 'lowpass', 0.12 + i * 0.19 + rnd(0, 0.07), 0.07); },
      // 블로섬 소드: 가야금 줄을 훑어 내리는 소리와 산들바람. petal은 꽃잎이 스칠 때마다 한두 줄만 퉁긴다
      blossom() { [19, 16, 14, 12, 9, 7, 4, 2].forEach((s, i) => this.pluck(s, 0.13, i * 0.052)); hiss(0.9, 0.16, 900, 2900, 0.9, 'bandpass', 0, 0.35); },
      pluck(s, v = 0.12, at = 0) { const f = 392 * Math.pow(2, s / 12); tone(f * 1.012, 0.75, v, 'triangle', f, at, 0.002); tone(f * 2, 0.4, v * 0.45, 'sine', f * 2, at, 0.002); hiss(0.018, v * 1.5, f * 4, f * 3, 2, 'bandpass', at, 0.001); },
      petal() { const l = [0, 2, 4, 7, 9, 12, 14]; for (let i = 0; i < 2; i++) this.pluck(l[(Math.random() * l.length) | 0], 0.09, i * 0.09); hiss(0.35, 0.1, 1500, 3200, 1, 'bandpass', 0, 0.12); },
      // 월광검: 유리잔을 문지르는 듯한 울림. orbit은 검기가 돌며 우웅우웅 멀어졌다 돌아온다
      lunar() { [523, 659, 988, 1318].forEach((f, i) => { tone(f, 1.25, 0.075, 'sine', f * 1.004, i * 0.05, 0.16); tone(f * 1.006, 1.25, 0.05, 'sine', f * 0.998, i * 0.05, 0.22); }); hiss(0.5, 0.12, 5200, 8200, 3, 'bandpass', 0, 0.2); },
      orbit(dur = 1.4) { const N = Math.round(dur / 0.13); for (let i = 0; i < N; i++) { const u = i / (N - 1), far = Math.sin(u * Math.PI), f = 420 - 170 * far; hiss(0.11, 0.3 * (1 - 0.65 * far), f * 1.6, f * 2.6, 2.4, 'bandpass', i * 0.13, 0.05); tone(f, 0.11, 0.075 * (1 - 0.5 * far), 'sine', f * 1.12, i * 0.13, 0.05); } },
      // ── 후반 검들의 무게 ──
      drone: (f = 55, d = 1.8) => { tone(f, d, 0.4, 'sine', f * 0.94, 0, d * 0.35); tone(f * 1.5, d, 0.13, 'triangle', f * 1.47, 0, d * 0.4); hiss(d, 0.16, 210, 110, 0.7, 'lowpass', 0, d * 0.4); }, // 하늘빛이 바뀐다
      choir: (f = 196, d = 1.5) => { [1, 1.26, 1.5, 2].forEach((k, i) => { tone(f * k, d, 0.09, 'triangle', f * k * 1.003, i * 0.07, d * 0.4); tone(f * k * 1.007, d, 0.05, 'sine', f * k, i * 0.07, d * 0.5); }); },
      falling: (d = 0.8) => { hiss(d, 0.42, 160, 900, 0.8, 'lowpass', 0, d * 0.85); tone(620, d, 0.05, 'sawtooth', 150, 0, d * 0.7); tone(52, d, 0.35, 'sine', 84, 0, d * 0.8); }, // 큰 것이 떨어져 온다
      quake: (k = 1) => { tone(74, 1.15, 1 * Math.min(1.1, k), 'sine', 24); tone(150, 0.32, 0.55 * k, 'triangle', 42); hiss(0.9, 0.75 * Math.min(1.2, k), 620, 60, 0.5, 'lowpass'); hiss(0.14, 0.35 * k, 2600, 500, 0.6); }, // 땅이 꺼지는 '쿠웅'
      erupt: (i = 0) => { const f = 1 + i * 0.07; tone(125 * f, 0.36, 0.85, 'sine', 34); tone(260 * f, 0.12, 0.4, 'triangle', 70); hiss(0.42, 0.6, 1500 * f, 160, 0.5, 'lowpass'); hiss(0.3, 0.16, 3200, 1100, 0.8, 'bandpass', 0.05, 0.03); }, // 화산이 '펑'
      sand: () => { hiss(0.95, 0.4, 700, 2400, 1.3, 'bandpass', 0, 0.3); hiss(0.8, 0.14, 4200, 6400, 0.9, 'bandpass', 0.08, 0.3); },
      hook: () => { hiss(0.32, 0.4, 3000, 700, 2, 'bandpass', 0, 0.1); tone(700, 0.3, 0.08, 'sawtooth', 190, 0, 0.05); },
      hoop: (k = 1) => ring(rnd(1500, 2350), 0.085 * k, 0.34),
      slither: () => { for (let i = 0; i < 9; i++) tone(rnd(1700, 2600), 0.05, 0.05, 'triangle', undefined, i * 0.04); hiss(0.45, 0.25, 1700, 4200, 2, 'bandpass', 0, 0.12); },
      gather: () => { for (let i = 0; i < 9; i++) ring(900 * Math.pow(1.09, i), 0.022 + i * 0.004, 0.16); hiss(0.5, 0.3, 900, 5200, 1.5, 'bandpass', 0, 0.42); },
      drip: () => { tone(230, 0.18, 0.28, 'sine', 90); hiss(0.2, 0.22, 900, 300, 1, 'bandpass', 0, 0.04); },
      // ── 정비 공간과 도전 공간 ──
      block: () => { ring(rnd(1450, 1600), 0.11, 0.3); hiss(0.04, 0.35, 5200, 2600); }, // 무적인 것을 쳤다
      beep: (i = 0) => tone(620 * Math.pow(2, i / 12), 0.07, 0.09, 'square', undefined),
      lever: () => { ring(420, 0.06, 0.2); hiss(0.22, 0.25, 700, 1500, 1.5, 'bandpass', 0.03, 0.05); },
      reel: () => { tone(1250, 0.025, 0.05, 'square', 900); hiss(0.02, 0.12, 3600, 2400); },
      reelStop: (i) => { tone(190, 0.1, 0.45, 'triangle', 90); ring(880 * Math.pow(2, (i * 4) / 12), 0.07, 0.3); },
      lose: () => { tone(330, 0.16, 0.1, 'triangle', 300); tone(247, 0.28, 0.1, 'triangle', 215, 0.15); },
      win(k) { const n = 6 + k * 5, up = [0, 4, 7, 12, 16, 19, 24]; for (let i = 0; i < n; i++) tone(523 * Math.pow(2, (up[i % 7] + (k > 2 ? 5 * (Math.floor(i / 7) % 2) : 0)) / 12), 0.26, 0.11, 'triangle', undefined, i * 0.075); for (let i = 0; i < n; i++) if (i % 2 === 0) tone(2093, 0.12, 0.04, 'square', undefined, i * 0.075); },
      gong: () => { [98, 147, 233, 311].forEach((f, i) => tone(f, 2.6 - i * 0.45, 0.2 / (1 + i * 0.6), 'sine', f * 0.985, 0, 0.02)); tone(62, 1.1, 0.5, 'sine', 48); hiss(1.4, 0.1, 420, 160, 0.8, 'lowpass', 0, 0.05); }, // 도전 공간에 들어섰다
      reborn: () => { tone(110, 1.4, 0.3, 'sine', 440, 0, 0.4); hiss(1.3, 0.25, 400, 5200, 0.9, 'bandpass', 0, 0.6); [0, 7, 12, 16, 19, 24].forEach((k, i) => tone(330 * Math.pow(2, k / 12), 1.3, 0.09, 'sine', undefined, 0.75 + i * 0.09)); },
      click: () => tone(680, 0.05, 0.08, 'triangle', 480),
      fanfare: () => [0, 4, 7, 12, 16].forEach((s, i) => { tone(392 * Math.pow(2, s / 12), 0.7, 0.16, 'triangle', undefined, i * 0.12); tone(196 * Math.pow(2, s / 12), 0.8, 0.1, 'sine', undefined, i * 0.12); }),
    };
  })();
  return { create, Sound, calm };
})();
