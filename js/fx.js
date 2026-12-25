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
      const list = Array.from({ length: max }, () => ({ life: 0 })); let head = 0;
      return {
        o, m,
        add(p) { const s = list[head]; head = (head + 1) % max; Object.assign(s, { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, g: 0, drag: 0, life: 1, size: 0.05, grow: 0, a: 1, r: 1, gg: 1, b: 1, floor: false }, p); s.max = s.life; },
        update(dt) {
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
    const mx = new T.Matrix4(), qq = new T.Quaternion(), sc = new T.Vector3(); let ch = 0;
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
      for (let i = 0; i < N; i++) {
        const c = cl[i]; if (c.life <= 0) continue; c.life -= dt;
        c.v.y -= 6.5 * dt; c.v.multiplyScalar(Math.exp(-1.1 * dt)); c.p.addScaledVector(c.v, dt);
        if (c.p.y < 0.02) { c.p.y = 0.02; c.v.set(0, 0, 0); c.w.set(0, 0, 0); c.r.x = Math.PI / 2; } else { c.r.x += c.w.x * dt; c.r.y += c.w.y * dt; c.r.z += c.w.z * dt; }
        const k = c.life <= 0 ? 0 : c.s * Math.min(1, c.life * 2.5);
        chips.setMatrixAt(i, mx.compose(c.p, qq.setFromEuler(c.r), sc.set(k, k, k)));
      }
      chips.instanceMatrix.needsUpdate = true;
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
        const x = rnd(-1.5, 1.5) * power, z = rnd(0.25, 1.5) * power, a = rnd(-0.12, 0.12), b = rnd(0.05, 0.2);
        c.p.set(at.x + a * fc + b * fs, at.y + rnd(-0.12, 0.12), at.z + b * fc - a * fs);
        c.v.set(x * fc + z * fs, rnd(1.3, 3.3) * Math.sqrt(power), z * fc - x * fs);
        c.r.set(rnd(0, 6), rnd(0, 6), rnd(0, 6)); c.w.set(rnd(-16, 16), rnd(-6, 6), rnd(-16, 16));
      }
      coins.visible = true; Sound.jingle(n);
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
        const k = c.life <= 0 ? 0 : Math.min(1, c.life * 4);
        coins.setMatrixAt(i, mx.compose(c.p, qq.setFromEuler(c.r), sc.set(k, k, k)));
      }
      coins.instanceMatrix.needsUpdate = true; coins.visible = any;
    }

    function sparks(at, n, color, power, o = {}) {
      for (let i = 0; i < n; i++) { const a = rnd(0, 6.283), e = rnd(-0.2, 1), h = Math.sqrt(1 - Math.min(1, e * e)), v = power * rnd(0.3, 1.1); sparksP.add({ x: at.x, y: at.y, z: at.z, vx: Math.cos(a) * h * v, vy: e * v + (o.up || 0), vz: Math.sin(a) * h * v, g: o.g ?? 6, drag: o.drag ?? 1.5, life: rnd(0.25, 0.8) * (o.life || 1), size: rnd(0.03, 0.09) * (o.size || 1), floor: true, ...rgb(color, 2.2) }); }
    }
    function smoke(at, n, color, power, size = 0.5) { for (let i = 0; i < n; i++) { const a = rnd(0, 6.283); smokeP.add({ x: at.x + Math.cos(a) * 0.15, y: at.y, z: at.z + Math.sin(a) * 0.15, vx: Math.cos(a) * power * rnd(0.4, 1), vy: rnd(0.15, 0.7) * power, vz: Math.sin(a) * power * rnd(0.4, 1), drag: 1.8, life: rnd(0.6, 1.4), size: size * rnd(0.6, 1.2), grow: size * 0.9, a: 0.42, ...rgb(color) }); } }

    // ── 칼빛: 카메라 앞 초승달 ──
    const slash = new T.Mesh(new T.RingGeometry(0.74, 1.0, 64, 1, 0, Math.PI), new T.ShaderMaterial({
      transparent: true, depthWrite: false, depthTest: false, side: T.DoubleSide, blending: T.AdditiveBlending,
      uniforms: { k: { value: 1 }, c: { value: new T.Color('#fff') } },
      vertexShader: 'varying vec2 p; void main(){ p = position.xy; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `varying vec2 p; uniform float k; uniform vec3 c; void main(){ float a = 1. - atan(p.y,p.x)/3.14159; float r = (length(p)-.74)/.26;
        float head = clamp(k*1.9,0.,1.05), tail = clamp(k*1.9-.75,0.,1.05); float on = smoothstep(tail-.02,head,a)*step(a,head);
        float body = pow(max(0.,r),1.8)*smoothstep(1.,.95,r)*pow(sin(a*3.14159),.7); float w = pow(max(0.,r),7.);
        gl_FragColor = vec4(mix(c,vec3(1.),w)*1.25, on*body*(1.-smoothstep(.55,1.,k))); }`,
    }));
    slash.visible = false; slash.renderOrder = 9; rig.add(slash); let sk = 1;
    // side -1: 거울에 비춘 방향
    function swoosh(angle, color, big, side = 1) { slash.visible = true; sk = 0; slash.rotation.set(0, 0, angle * side); const h = 0.62 * big; slash.position.set(Math.sin(angle) * h * 0.86 * side, -0.12 - Math.cos(angle) * h * 0.86, -2.2); slash.scale.set(1.25 * big * side, h, 1); slash.material.uniforms.c.value.set(color); }

    // 벤 자리의 하얀 선
    const cut = new T.Mesh(new T.PlaneGeometry(1, 1), new T.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, blending: T.AdditiveBlending, uniforms: { k: { value: 1 } }, vertexShader: 'varying vec2 q; void main(){ q = uv*2.-1.; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying vec2 q; uniform float k; void main(){ float w = (1.-abs(q.x)); float a = smoothstep(w*(1.-k), 0., abs(q.y)); gl_FragColor = vec4(1.,.96,.86, a*(1.-k)*1.6); }' }));
    cut.visible = false; cut.renderOrder = 10; scene.add(cut); let ck = 1, cutLen = 0.4;
    function cutLine(at, angle, len = 0.4) { cut.visible = true; ck = 0; cutLen = len; cut.position.copy(at); cut.rotation.set(0, face, angle, 'YXZ'); cut.scale.set(3.6, 0.11, 1); }

    // 검흔: 그은 자리에 빛나는 금이 남아 떨다가(in), 하나씩 차례로 벌어지며 터진다(out)
    const flat = (frag, uniforms) => { const m = new T.Mesh(new T.PlaneGeometry(1, 1), new T.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, blending: T.AdditiveBlending, uniforms, vertexShader: 'varying vec2 q; void main(){ q = uv*2.-1.; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying vec2 q; ' + frag })); m.visible = false; m.renderOrder = 10; scene.add(m); return m; };
    const scars = [0, 1, 2, 3, 4, 5].map(() => flat(`uniform float a, b, t; uniform vec3 c; void main(){ float x = q.x*.5+.5, w = 1.-q.x*q.x, y = abs(q.y);
      float core = smoothstep(w*mix(.16,1.,b), 0., y), halo = pow(max(0.,1.-y/max(.02,w)), 3.)*(.55+.25*sin(t*50.+q.x*9.));
      gl_FragColor = vec4(mix(c, vec3(1.,.98,.92), core)*1.7, (core + halo)*step(x, a)*pow(1.-b, 1.4)); }`, { a: { value: 0 }, b: { value: 0 }, t: { value: 0 }, c: { value: new T.Color() } }));
    function scar(at, angle, color, i) { const o = scars[i % scars.length], u = o.material.uniforms; o.visible = true; o.burst = false; u.a.value = u.b.value = 0; u.c.value.set(color); o.position.copy(at).addScaledVector(off.set(fs, 0, fc), 0.12); o.rotation.set(0, face, angle + Math.PI, 'YXZ'); o.scale.set(1.75, 0.2, 1); }
    const scarBurst = (i) => { scars[i % scars.length].burst = true; };
    // 꿰뚫은 자리: 고리와 네 갈래 빛
    const hole = flat('uniform float k; void main(){ float r = length(q), e = 1.-k; float ring = smoothstep(.16*e+.02, 0., abs(r-.15-.75*k)); float ray = max(smoothstep(.07*e,0.,abs(q.x)), smoothstep(.07*e,0.,abs(q.y)))*max(0.,1.-r); gl_FragColor = vec4(1.,.95,.8, (ring*.8+ray*1.4)*e*e*1.6); }', { k: { value: 0 } });
    function pierce(at, big) { hole.visible = true; hole.material.uniforms.k.value = 0; hole.position.copy(at); hole.scale.setScalar(big); }
    function clear() { for (const o of [slash, cut, hole, ...scars]) o.visible = false; }

    let trauma = 0;
    const shake = (k) => { trauma = Math.min(1, trauma + k); };
    function update(dt, time) {
      sparksP.m.uniforms.px.value = smokeP.m.uniforms.px.value = world.view.h * world.renderer.getPixelRatio() * 0.9;
      sparksP.update(dt); smokeP.update(dt); updateChips(dt); updateCoins(dt);
      if (slash.visible) { sk += dt / 0.3; slash.material.uniforms.k.value = sk; if (sk >= 1) slash.visible = false; }
      if (cut.visible) { ck += dt / cutLen; cut.material.uniforms.k.value = Math.min(1, ck); if (ck >= 1) cut.visible = false; }
      for (const o of scars) if (o.visible) { const u = o.material.uniforms; u.t.value = time; u.a.value = Math.min(1, u.a.value + dt / 0.05); if (o.burst) { u.b.value += dt / 0.28; o.scale.set(1.75 + 0.9 * u.b.value, 0.2 + 0.5 * u.b.value, 1); if (u.b.value >= 1) o.visible = false; } }
      if (hole.visible) { hole.quaternion.copy(world.camera.quaternion); if ((hole.material.uniforms.k.value += dt / 0.3) >= 1) hole.visible = false; }
      trauma = Math.max(0, trauma - dt * 1.9);
      const k = calm ? 0 : trauma * trauma;
      off.set(Math.sin(time * 71) * 0.07 * k, Math.sin(time * 83 + 2) * 0.07 * k, Math.sin(time * 59) * 0.02 * k);
      return off;
    }
    return { sparks, smoke, chip, coin, swoosh, cutLine, scar, scarBurst, pierce, clear, setFace, shake, update };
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
    // 대검이 공기를 미는 소리: 낮은 바람이 부풀었다 꺼지면서 붕붕 떨린다. 0.2초쯤 뒤가 가장 크다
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
      swing(kind = 'dagger') { if (kind === 'great') return whoom(); const [d, v, f, to] = { dagger: [0.2, 0.5, 900, 3200], rapier: [0.16, 0.5, 1300, 4200], saber: [0.2, 0.5, 780, 2700], long: [0.25, 0.55, 560, 1900], hammer: [0.2, 0.5, 500, 1500] }[kind]; hiss(d, v, f, to, 1.4, 'bandpass', 0, 0.05); },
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
      step: (k = 1) => hiss(0.07 * Math.sqrt(k), 0.09 * k, rnd(500, 800), 260, 0.7),
      hang: () => { tone(210, 0.07, 0.3, 'triangle', 130); ring(1180, 0.05, 0.35); },
      land: () => { tone(95, 0.3, 0.8, 'sine', 38); hiss(0.25, 0.35, 420, 130, 0.6, 'lowpass'); },
      hammer(q) { ring(780 + q * 420, 0.2 + q * 0.16, 0.6 + q * 0.7); hiss(0.05, 0.5, 4200, 2000); tone(140, 0.1, 0.5, 'triangle', 70); },
      melt: () => { hiss(0.9, 0.55, 380, 1500, 0.6, 'bandpass', 0, 0.09); hiss(0.7, 0.3, 3200, 900, 0.8, 'bandpass', 0.08, 0.03); tone(70, 0.6, 0.5, 'sine', 42, 0.02, 0.05); },
      whirl: () => hiss(0.32, 0.22, 700, 1700, 1.6, 'bandpass', 0, 0.12),
      quench: () => hiss(1.3, 0.5, 5200, 1800, 0.5, 'highpass', 0, 0.03),
      up(lv) { [0, 4, 7, 12].forEach((s, i) => tone(440 * Math.pow(2, (s + Math.min(lv, 20) * 0.6) / 12), 0.28, 0.14, 'triangle', undefined, i * 0.055)); },
      fail: () => { tone(230, 0.3, 0.25, 'sawtooth', 110); hiss(0.1, 0.25, 700, 300); },
      down: () => { tone(330, 0.4, 0.22, 'sawtooth', 90); hiss(0.2, 0.35, 2600, 500); },
      shatter() { for (let i = 0; i < 8; i++) tone(rnd(1800, 5200), rnd(0.15, 0.6), 0.09, 'sine', undefined, i * 0.03); hiss(0.5, 0.6, 6000, 1500, 0.5, 'highpass'); tone(110, 0.5, 0.6, 'sine', 35); },
      click: () => tone(680, 0.05, 0.08, 'triangle', 480),
      fanfare: () => [0, 4, 7, 12, 16].forEach((s, i) => { tone(392 * Math.pow(2, s / 12), 0.7, 0.16, 'triangle', undefined, i * 0.12); tone(196 * Math.pow(2, s / 12), 0.8, 0.1, 'sine', undefined, i * 0.12); }),
    };
  })();
  return { create, Sound, calm };
})();
