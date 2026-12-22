// 불꽃, 지푸라기, 연기, 칼빛, 흔들림, 그리고 전부 즉석에서 합성하는 소리.
window.FX = (function () {
  'use strict';
  const T = THREE, rnd = (a, b) => a + Math.random() * (b - a);

  function create(world) {
    const { scene, rig } = world;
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
    function swoosh(angle, color, big) { slash.visible = true; sk = 0; slash.rotation.set(0, 0, angle); const h = 0.62 * big; slash.position.set(Math.sin(angle) * h * 0.86, -0.12 - Math.cos(angle) * h * 0.86, -2.2); slash.scale.set(1.25 * big, h, 1); slash.material.uniforms.c.value.set(color); }

    // 벤 자리의 하얀 선
    const cut = new T.Mesh(new T.PlaneGeometry(1, 1), new T.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, blending: T.AdditiveBlending, uniforms: { k: { value: 1 } }, vertexShader: 'varying vec2 q; void main(){ q = uv*2.-1.; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying vec2 q; uniform float k; void main(){ float w = (1.-abs(q.x)); float a = smoothstep(w*(1.-k), 0., abs(q.y)); gl_FragColor = vec4(1.,.96,.86, a*(1.-k)*1.6); }' }));
    cut.visible = false; cut.renderOrder = 10; scene.add(cut); let ck = 1, cutLen = 0.4;
    function cutLine(at, angle, len = 0.4) { cut.visible = true; ck = 0; cutLen = len; cut.position.copy(at); cut.rotation.set(0, face, angle, 'YXZ'); cut.scale.set(3.6, 0.11, 1); }

    let trauma = 0;
    const shake = (k) => { trauma = Math.min(1, trauma + k); };
    const off = new T.Vector3();
    function update(dt, time) {
      sparksP.m.uniforms.px.value = smokeP.m.uniforms.px.value = world.view.h * world.renderer.getPixelRatio() * 0.9;
      sparksP.update(dt); smokeP.update(dt); updateChips(dt);
      if (slash.visible) { sk += dt / 0.3; slash.material.uniforms.k.value = sk; if (sk >= 1) slash.visible = false; }
      if (cut.visible) { ck += dt / cutLen; cut.material.uniforms.k.value = Math.min(1, ck); if (ck >= 1) cut.visible = false; }
      trauma = Math.max(0, trauma - dt * 1.9);
      const k = calm ? 0 : trauma * trauma;
      off.set(Math.sin(time * 71) * 0.07 * k, Math.sin(time * 83 + 2) * 0.07 * k, Math.sin(time * 59) * 0.02 * k);
      return off;
    }
    return { sparks, smoke, chip, swoosh, cutLine, setFace, shake, update };
  }
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ── 소리 ──
  const Sound = (function () {
    let ac = null, out = null, noise = null, mute = false;
    function wake() {
      if (!ac) {
        const A = window.AudioContext || window.webkitAudioContext; if (!A) return;
        ac = new A(); const comp = ac.createDynamicsCompressor(); out = ac.createGain(); out.gain.value = mute ? 0 : 0.55; out.connect(comp).connect(ac.destination);
        noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      }
      if (ac.state === 'suspended') ac.resume().catch(() => {});
    }
    const on = () => ac && ac.state === 'running' && !mute;
    function env(g, t, a, peak, d) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); }
    function tone(f, d, v, type = 'sine', to = f, at = 0, a = 0.004) { if (!on()) return; const t = ac.currentTime + at, o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + d); env(g, t, a, v, d); o.connect(g).connect(out); o.start(t); o.stop(t + d + a + 0.05); }
    function hiss(d, v, f, to = f, q = 1, type = 'bandpass', at = 0, a = 0.004) { if (!on()) return; const t = ac.currentTime + at, s = ac.createBufferSource(), b = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = noise; s.loop = true; b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f, t); b.frequency.exponentialRampToValueAtTime(to, t + d); env(g, t, a, v, d); s.connect(b).connect(g).connect(out); s.start(t, Math.random()); s.stop(t + d + a + 0.05); }
    const ring = (f, v, d) => [1, 2.76, 5.4, 8.93].forEach((k, i) => tone(f * k, d / (1 + i * 0.7), v / (1 + i * 1.3)));
    return {
      wake, setMute(m) { mute = m; if (out) out.gain.value = m ? 0 : 0.55; },
      swing: (heavy) => hiss(0.2, 0.5, heavy ? 500 : 900, heavy ? 1500 : 3200, 1.4, 'bandpass', 0, 0.05),
      hit(k, metal) { tone(150, 0.16, 0.5 + k * 0.3, 'triangle', 55); hiss(0.12, 0.6, 1400, 300, 0.7); if (metal) ring(rnd(620, 720), 0.09, 0.5); },
      heal: () => { tone(420, 0.22, 0.07, 'sine', 840, 0.12); },
      // 슁: 칼날이 짧게 쓸리며 치솟고 바로 끊긴다. 0.2초 안에 사라져 허수아비가 부서지는 소리를 덮지 않는다
      perfect() {
        if (!on()) return; const t = ac.currentTime;
        hiss(0.11, 1.8, 5200, 13500, 1.1, 'bandpass', 0, 0.003);
        const src = ac.createBufferSource(); src.buffer = noise; src.loop = true; src.start(t, Math.random() * 0.5); src.stop(t + 0.3);
        [[4130, 1, 0.27], [5870, 1, 0.25], [8240, 0.8, 0.2], [11300, 0.6, 0.16]].forEach(([f, v, d]) => {
          const b = ac.createBiquadFilter(), g = ac.createGain(); b.type = 'bandpass'; b.Q.value = 28; b.frequency.setValueAtTime(f * 0.62, t); b.frequency.exponentialRampToValueAtTime(f, t + 0.045);
          env(g, t, 0.005, v * 4.5, d); src.connect(b).connect(g).connect(out);
          tone(f * 0.8, d, v * 0.12, 'sine', f, 0, 0.004);
        });
      },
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
      coin: () => { tone(988, 0.07, 0.07, 'square'); tone(1319, 0.2, 0.06, 'square', 1319, 0.06); },
      fanfare: () => [0, 4, 7, 12, 16].forEach((s, i) => { tone(392 * Math.pow(2, s / 12), 0.7, 0.16, 'triangle', undefined, i * 0.12); tone(196 * Math.pow(2, s / 12), 0.8, 0.1, 'sine', undefined, i * 0.12); }),
    };
  })();
  return { create, Sound, calm };
})();
