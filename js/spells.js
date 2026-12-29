// 검마다 다른 공격의 그림: 휩쓴 자리, 검기, 불기둥, 번개, 가시, 떨어지는 별… 언제 누가 맞는가는 모른다(strikes.js).
// 한 번 만든 것은 버리지 않고 돌려 쓴다. 바닥에 눕힌 그림은 모두 -z가 앞, +x가 오른쪽이다
window.Spells = (function () {
  'use strict';
  const T = THREE, { sin, cos, PI, min, max, sqrt, atan2, hypot } = Math, rnd = (a, b) => a + Math.random() * (b - a), pick = (l) => l[Math.floor(Math.random() * l.length)];
  const UP = new T.Vector3(0, 1, 0), unit = (k) => min(1, max(0, k)), smooth = (k) => k * k * (3 - 2 * k);

  function create(world, fx) {
    const { scene, camera } = world, small = world.small, eye = new T.Vector3(), clock = { value: 0 };
    const flat = new T.PlaneGeometry(2, 2).rotateX(-PI / 2), card = new T.PlaneGeometry(2, 2);
    const NOISE = 'float h1(vec2 p){ return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5); } float ns(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y); } ';
    // 빛나는 판. q: 가운데가 0인 좌표(-1~1), k: 흐른 정도(0~1), c: 색
    function glow(geo, frag, more = {}, add = false) {
      const m = new T.Mesh(geo, new T.ShaderMaterial({
        transparent: true, depthWrite: false, side: T.DoubleSide, blending: add ? T.AdditiveBlending : T.NormalBlending, uniforms: { k: { value: 0 }, c: { value: new T.Color() }, t: clock, ...more },
        vertexShader: 'varying vec2 q; varying float f; void main(){ q = uv*2.-1.; vec4 v = modelViewMatrix*vec4(position,1.); f = abs(dot(normalize(normalMatrix*normal), normalize(-v.xyz))); gl_Position = projectionMatrix*v; }',
        fragmentShader: `varying vec2 q; varying float f; uniform float k, t${Object.keys(more).map((n) => ', ' + n).join('')}; uniform vec3 c; ${NOISE} void main(){ vec4 o = vec4(0.); ${frag} if (o.a < .004) discard; gl_FragColor = o;
          #include <colorspace_fragment>
        }`,
      }));
      m.frustumCulled = false; m.renderOrder = 7; return m;
    }
    const num = (v = 0) => ({ value: v });
    const std = (color, o) => new T.MeshStandardMaterial({ color, roughness: 0.5, ...o });
    const bare = (geo, mat) => { const m = new T.Mesh(geo, mat); m.frustumCulled = false; return m; };

    // ── 그림의 종류 ──
    const KIND = {
      // 칼이 휩쓴 부채꼴. 바깥 테두리가 이 검의 범위 끝이다
      arc: () => glow(flat, `float r = length(q), a = atan(q.x,q.y), u = .5 - dir*a/(2.*half_); if (r < 1. && u > 0. && u < 1.) {
        float head = k*1.55, on = step(u,head)*smoothstep(head-.6,head,u), b = clamp((r-inr)/(1.-inr),0.,1.), rim = smoothstep(.94,.98,r)*smoothstep(1.,.985,r);
        o = vec4(mix(c, vec3(1.), clamp(rim + pow(b,9.)*.5,0.,1.)), on*(pow(b,2.4)*.7 + rim)*(1.-smoothstep(.7,1.,k))); }`.replace(/half_/g, 'half1'), { half1: num(1), dir: num(1), inr: num(0.35) }),
      // 땅을 타고 번지는 고리
      wave: () => glow(flat, 'float r = length(q), e = 1.-pow(1.-k,3.); float b = smoothstep(e-.34,e,r)*step(r,e), w = ns(vec2(atan(q.x,q.y)*7., r*5.-t*3.)); o = vec4(mix(c,vec3(1.),pow(b,7.)), (b*b*(.45+.5*w) + smoothstep(.05,0.,abs(r-e))*.8)*(1.-smoothstep(.55,1.,k)));'),
      // 찌른 바람: 칼끝이 가는 쪽(-z)으로 좁아지는 깔때기. 결만 보이고 테두리는 없다
      lunge: () => glow(new T.CylinderGeometry(0.06, 1, 1, 40, 1, true).rotateX(-PI / 2).translate(0, 0, -0.5), 'float y = q.y*.5+.5, a = q.x*3.14159, e = 1.-pow(1.-min(1.,k*2.2),2.); vec2 d = vec2(cos(a),sin(a)); float s = ns(d*11.+vec2(3.,y*1.3-k*2.)), l = smoothstep(.58,.9,s), on = smoothstep(e+.02,e-.12,y)*smoothstep(e-1.1+k*.5,e-.3+k*.5,y); o = vec4(mix(c,vec3(1.),l*.7), on*l*smoothstep(0.,.3,y)*smoothstep(1.,.8,y)*(1.-smoothstep(.45,1.,k))*smoothstep(.4,2.2,1./gl_FragCoord.w)*.8);'), // 눈앞에 닿는 곳은 옅다
      // 칼끝이 땅에 그은 금: 양 끝이 뾰족하고, 발치부터 앞으로 달려 나간 뒤 가늘어지며 식는다
      slit: () => glow(flat, 'float y = q.y*.5+.5, e = 1.-pow(1.-min(1.,k*2.6),2.), w = pow(max(0.,sin(3.1416*pow(y,.75))),.7)*(1.-smoothstep(.3,1.,k))*(.8+.35*ns(vec2(y*22.,2.))), x = abs(q.x + (ns(vec2(y*7.,5.))-.5)*.12), on = smoothstep(e+.01,e-.05,y); float core = smoothstep(w*.3,w*.08,x), halo = pow(max(0.,1.-x/max(.001,w)),2.2); o = vec4(mix(c,vec3(1.,.98,.92),core), on*min(1.,core + halo*.6)*(1.-smoothstep(.6,1.,k)));'),
      // 갈라진 땅
      crack: () => glow(flat, 'float y = q.y*.5+.5, w = .13*(1.-y*.7)*(.5+ns(vec2(y*17.,3.))), x = abs(q.x + (ns(vec2(y*9.,7.))-.5)*.34); float e = smoothstep(0.,.12,k), a = smoothstep(w,w*.5,x)*step(y,e*1.05); o = vec4(mix(c, vec3(.05,.03,.03), smoothstep(w,w*.35,x)), a*(1.-smoothstep(.6,1.,k))*.92);'),
      // 초승달 검기: 앞쪽이 볼록하다
      crescent: () => glow(flat, 'float r = length(q), r2 = length(q+vec2(0.,.42)), a = smoothstep(1.,.95,r)*smoothstep(.86,.98,r2*.86+.12); float rim = smoothstep(.8,.97,r)*a; o = vec4(mix(c,vec3(1.),rim), a*(.72+.28*rim)*on);', { on: num(1) }),
      // 넓게 남은 빛의 검흔. 반지름 1인 원의 앞쪽 테두리다
      scar: () => { const m = glow(flat, 'float r = length(q), a = abs(atan(q.x,q.y))/span, w = .085*max(0.,1.-a*a); float x = r-.93, core = smoothstep(w*.5,0.,abs(x)), halo = smoothstep(w*2.2,0.,abs(x)), tail = step(x,0.)*smoothstep(-.42,0.,x)*max(0.,1.-a)*(.35+.3*ns(vec2(a*14.*sign(q.x),r*22.+t*9.))); o = vec4(mix(c,vec3(1.),core), step(a,1.)*max(max(core,halo*.7),tail*.55)*on);', { on: num(1), span: num(1.5) });
        const u = m.material.uniforms, wall = glow(new T.CylinderGeometry(0.93, 0.93, 0.24, 40, 1, true, PI - 1.5, 3), 'float w = max(0.,1.-q.x*q.x), y = abs(q.y)/max(.02,w); o = vec4(mix(c,vec3(1.),smoothstep(.34,.12,y)), (smoothstep(.34,.18,y) + smoothstep(1.,.2,y)*.5)*on);', { on: u.on }); Object.assign(wall.material.uniforms, { c: u.c, k: u.k }); m.add(wall); return m; },
      // 바람
      wind: () => glow(flat, `float r = length(q), a = atan(q.x,q.y), u = a/half1, e = k*1.15; if (r < 1. && abs(u) < 1.) { float s = ns(vec2(a*5.+r*2., r*26.-t*22.)), l = smoothstep(.6,.95,s), b = step(r,e)*smoothstep(e-.4,e,r)*smoothstep(.1,.25,r);
        o = vec4(mix(c,vec3(1.),l), b*(l*.95+.18)*smoothstep(1.,.86,abs(u))*(1.-smoothstep(.8,1.,k))); }`, { half1: num(1) }),
      // 솟구치는 불기둥
      pillar: () => glow(new T.CylinderGeometry(0.62, 1, 1, 14, 1, true).translate(0, 0.5, 0), 'float y = q.y*.5+.5, n = ns(vec2(q.x*7., y*4.-t*9.))*.65 + ns(vec2(q.x*15.,y*9.-t*15.))*.35, a = smoothstep(y*.95, y*.95+.35, n+.28*(1.-y)); vec3 h = mix(vec3(1.,.95,.62), c, smoothstep(.05,.7,y+.25*(1.-n))); o = vec4(h, a*smoothstep(0.,.3,f)*smoothstep(0.,.06,k)*(1.-smoothstep(.55,1.,k)));'),
      // 하늘에서 내리는 빛기둥
      beam: () => glow(new T.CylinderGeometry(1, 1, 1, 18, 1, true).translate(0, 0.5, 0), 'float y = q.y*.5+.5; o = vec4(mix(vec3(1.),c,.4+.6*y), smoothstep(0.,1.,f)*(1.-y)*(1.-k)*.85);'),
      // 화면을 보는 섬광
      flash: () => glow(card, 'float r = length(q), a = atan(q.y,q.x), ray = pow(abs(cos(a*3.+.6)),14.)*.5+pow(abs(sin(a*2.)),30.); float e = 1.-k; o = vec4(mix(c,vec3(1.),smoothstep(.45,0.,r)), clamp(smoothstep(.5*e,0.,r)*1.3 + ray*smoothstep(1.,.1,r)*e,0.,1.)*e);'),
      // 부풀어 터지는 공
      dome: () => glow(new T.SphereGeometry(1, 40, 20), 'float n = ns(q*vec2(9.,5.)+t*2.), e = pow(1.-f,1.7); o = vec4(mix(c,vec3(1.,.97,.8),e*.6+n*.25), (e*.85+.16*n)*(1.-k)*(1.-k));'),
      // 해
      sun: () => { const g = new T.Group(), s = glow(new T.SphereGeometry(1, 32, 20), 'float n = ns(q*vec2(12.,7.)+vec2(t*1.4,-t))*.6 + ns(q*vec2(26.,15.)-t*2.)*.4; o = vec4(mix(c, vec3(1.,.98,.8), smoothstep(.25,.75,n)*.6+f*.45), 1.);'), h = glow(card, 'float r = length(q), a = atan(q.y,q.x), w = ns(vec2(a*5.,t*3.))*.2; o = vec4(c, pow(max(0.,1.-r+w*r),2.2)*.9);'); h.scale.setScalar(2.3); g.add(h, s); g.userData = { s, h }; return g; },
      // 블랙홀: 검은 공과 빨려 드는 고리
      hole: () => { const g = new T.Group(), b = bare(new T.SphereGeometry(1, 32, 20), new T.MeshBasicMaterial({ color: '#050008' })), d = glow(flat, 'float r = length(q), a = atan(q.y,q.x), s = ns(vec2(a*2.2+9./(r+.12)+t*5., r*7.)); float b = smoothstep(.2,.3,r)*smoothstep(1.,.25,r); o = vec4(mix(c,vec3(1.,.93,1.),pow(s,3.)*smoothstep(.7,.25,r)), b*(.25+.95*s));'), h = glow(card, 'float r = length(q); o = vec4(mix(c,vec3(1.),smoothstep(.06,0.,abs(r-.36))), smoothstep(.07,0.,abs(r-.36)) + smoothstep(1.,.36,r)*step(.36,r)*.5);'); d.scale.setScalar(4.4); h.scale.setScalar(2.85); g.add(d, h, b); g.userData = { b, d, h }; return g; },
      rock: () => bare(new T.IcosahedronGeometry(1, 0), std('#3a2a2c', { roughness: 0.95, flatShading: true, emissive: '#ff4a12', emissiveIntensity: 0.5 })),
      // 줄: 두 점을 잇는 번개나 꼬리. 폭은 언제나 화면을 마주 본다
      line: () => { const N = 13, g = new T.BufferGeometry(), at = new Float32Array(N * 6), uv = new Float32Array(N * 4), ix = []; for (let i = 0; i < N; i++) { uv.set([0, i / (N - 1), 1, i / (N - 1)], i * 4); if (i) ix.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2, i * 2 - 1, i * 2 + 1); } g.setAttribute('position', new T.BufferAttribute(at, 3)); g.setAttribute('normal', new T.BufferAttribute(new Float32Array(N * 6).fill(1), 3)); g.setAttribute('uv', new T.BufferAttribute(uv, 2)); g.setIndex(ix); const m = glow(g, 'float x = abs(q.x), y = q.y*.5+.5, w = mix(1., y, fade); o = vec4(mix(c,vec3(1.),smoothstep(.42,.12,x)), (smoothstep(.4,.2,x) + smoothstep(1.,.2,x)*.45)*w*(1.-smoothstep(.45,1.,k)));', { fade: num(0) }); m.userData.N = N; return m; },
      feather: () => bare(leaf(0.075, 0.42, 0.16), new T.MeshBasicMaterial({ color: '#ffffff', side: T.DoubleSide })),
      knife: () => bare(new T.ConeGeometry(0.045, 0.42, 4).scale(1, 1, 0.3).translate(0, 0.1, 0), std('#dfe6ec', { metalness: 0.9, roughness: 0.25, envMap: world.studio })),
      petals: () => { const n = small ? 130 : 340, m = new T.InstancedMesh(leaf(0.09, 0.2, 0.05), new T.MeshBasicMaterial({ side: T.DoubleSide }), n), C = new T.Color(); m.frustumCulled = false; for (let i = 0; i < n; i++) m.setColorAt(i, C.set(pick(['#ff8fbb', '#ffb3d1', '#ff6fa5', '#ffe0ec']))); m.userData.p = Array.from({ length: n }, () => [rnd(0, 6.28), sqrt(rnd(0.04, 1)), rnd(0.15, 2.7), rnd(1.6, 3.4), rnd(0, 6)]); return m; },
      ghost: () => { const g = new T.Group(), mat = new T.MeshBasicMaterial({ color: '#8e0c1c', transparent: true, opacity: 0.86, depthWrite: false }), dark = new T.MeshBasicMaterial({ color: '#ff5a4a' }); g.add(bare(new T.SphereGeometry(0.2, 16, 12), mat), bare(new T.ConeGeometry(0.19, 0.75, 12, 1, true).rotateX(PI / 2).translate(0, 0, 0.42), mat), bare(new T.SphereGeometry(0.05, 8, 6).translate(-0.08, 0.03, -0.16), dark), bare(new T.SphereGeometry(0.05, 8, 6).translate(0.08, 0.03, -0.16), dark), bare(new T.SphereGeometry(0.045, 8, 6).scale(1, 1.6, 1).translate(0, -0.09, -0.15), dark)); return g; }, // 앞(-z)을 보는 해골 불
      dragon, whip: () => { const g = new T.Group(), geo = new T.OctahedronGeometry(0.1).scale(0.55, 0.22, 1.7), mat = std('#dfe7ff', { metalness: 0.95, roughness: 0.2, envMap: world.studio, emissive: '#5c7cff', emissiveIntensity: 0.25 }); for (let i = 0; i < 26; i++) g.add(bare(geo, mat)); return g; },
      phantom: () => { const m = bare(Sword.bladeOf('long').clone().rotateX(-PI / 2).rotateZ(PI / 2), new T.MeshBasicMaterial({ color: '#5fe9d8', transparent: true, opacity: 0.6, depthWrite: false, side: T.DoubleSide })); m.renderOrder = 7; return m; },
      // 모래 회오리: 아래가 좁은 깔때기 두 겹이 서로 다른 빠르기로 돈다
      twister: () => { const g = new T.Group(), one = () => glow(new T.CylinderGeometry(1, 0.22, 1, 26, 8, true).translate(0, 0.5, 0), 'float y = q.y*.5+.5, s = ns(vec2(q.x*5.+y*4.-t*3.6, y*7.-t*2.))*.6 + ns(vec2(q.x*13.+y*7.-t*7., y*16.))*.4; float a = smoothstep(.34,.72,s)*smoothstep(0.,.35,f)*smoothstep(0.,.08,y)*smoothstep(1.,.72,y); o = vec4(mix(c*.62, mix(c,vec3(1.),.45), s), a*.9*smoothstep(0.,.12,k)*(1.-smoothstep(.82,1.,k)));'), a = one(), b = one(); b.scale.set(0.62, 1.12, 0.62); g.add(a, b); g.userData = { a, b }; return g; },
      // 둥글게 번지는 불길: 땅에 선 불의 고리
      firering: () => glow(new T.CylinderGeometry(1.05, 1, 1, 72, 1, true).translate(0, 0.5, 0), 'float y = q.y*.5+.5, n = ns(vec2(q.x*46., y*2.6-t*7.))*.6 + ns(vec2(q.x*110.,y*6.-t*12.))*.4, a = smoothstep(y*.95, y*.95+.3, n+.3*(1.-y)); vec3 h = mix(vec3(1.,.93,.6), c, smoothstep(.02,.6,y+.3*(1.-n))); o = vec4(h, a*smoothstep(0.,.1,k)*(1.-smoothstep(.7,1.,k)));'),
      hoop: () => bare(new T.TorusGeometry(0.2, 0.034, 8, 26), std('#ffd24a', { metalness: 1, roughness: 0.2, envMap: world.studio, emissive: '#a86a00', emissiveIntensity: 0.5 })),
      ice: () => { const m = bare(new T.IcosahedronGeometry(1, 0).scale(0.62, 1.12, 0.62), std('#bfeaff', { roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.55, flatShading: true, envMap: world.studio, emissive: '#5fc4ff', emissiveIntensity: 0.25, depthWrite: false })); m.renderOrder = 6; return m; },
      shard: () => bare(new T.TetrahedronGeometry(0.2).scale(0.55, 1.7, 0.2), std('#c9d2d0', { metalness: 0.9, roughness: 0.3, flatShading: true, envMap: world.studio, emissive: '#3fd0c0', emissiveIntensity: 0.45 })),
      // 하늘에 걸린 별 하나
      sky: () => glow(card, 'float r = length(q), a = atan(q.y,q.x), ray = pow(abs(cos(a*2.)),40.); float in1 = smoothstep(0.,.08,k), e = in1*(1.-smoothstep(.75,1.,k)); o = vec4(mix(c,vec3(1.),smoothstep(.3,0.,r)), clamp(smoothstep(.16,.04,r)*1.4 + ray*smoothstep(1.,.05,r)*.8 + pow(max(0.,1.-r),4.)*.5,0.,1.)*e*(.85+.15*sin(t*9.)));'),
      sword: null, // 그때그때 다른 검. giant와 missile이 채운다
    };
    function leaf(w, l, bow) { const s = new T.Shape(); s.moveTo(0, -l / 2); s.bezierCurveTo(w, -l * 0.25, w, l * 0.25, 0, l / 2); s.bezierCurveTo(-w, l * 0.25, -w, -l * 0.25, 0, -l / 2); const g = new T.ShapeGeometry(s, 5), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, bow * (p.getY(i) / l) ** 2 * 2); return g; }
    // 용: 머리(head)는 앞(-z)을 보고 아래턱(jaw)이 따로 움직인다. 등뼈(neck)는 머리가 지나온 길을 따라온다
    function dragon() {
      const root = new T.Group(), g = new T.Group(), neck = [], bone = std('#efe3c4', { roughness: 0.55, emissive: '#ff5a1f', emissiveIntensity: 0.28 }), horn = std('#5a4636', { emissive: '#ff5a1f', emissiveIntensity: 0.15 }), eyeM = new T.MeshBasicMaterial({ color: '#ff5a1f' });
      const add = (to, geo, mat, x, y, z, rx = 0, ry = 0, rz = 0, s = [1, 1, 1]) => { const m = bare(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.scale.set(...s); to.add(m); return m; };
      const jaw = new T.Group(); jaw.position.set(0, -0.12, 0.55); g.add(jaw);
      add(g, new T.SphereGeometry(0.62, 18, 12), bone, 0, 0.2, 0.55, 0, 0, 0, [1.05, 0.78, 1.15]); add(g, new T.CylinderGeometry(0.3, 0.6, 1.7, 10), bone, 0, 0.12, -0.5, -PI / 2, 0, 0, [1, 1, 0.55]);
      add(g, new T.SphereGeometry(0.3, 12, 8), bone, 0, 0.14, -1.32, 0, 0, 0, [1, 0.62, 0.8]); add(jaw, new T.CylinderGeometry(0.22, 0.5, 1.75, 10), bone, 0, -0.16, -1.0, -PI / 2, 0, 0, [1, 1, 0.3]);
      for (const s of [-1, 1]) {
        add(g, new T.SphereGeometry(0.13, 10, 8), eyeM, s * 0.42, 0.36, -0.02); add(g, new T.ConeGeometry(0.16, 0.5, 6), bone, s * 0.42, 0.56, 0.15, 0.9, 0, s * -0.3);
        add(g, new T.ConeGeometry(0.17, 1.5, 7), horn, s * 0.5, 0.75, 1.35, 1.15, 0, s * -0.25); add(g, new T.ConeGeometry(0.11, 0.8, 6), horn, s * 0.68, 0.1, 1.25, 1.4, 0, s * -0.7);
        for (let i = 0; i < 6; i++) { const z = -1.4 + i * 0.27, x = s * (0.25 + i * 0.045); add(g, new T.ConeGeometry(0.055, i ? 0.24 : 0.4, 5), bone, x, -0.14, z, PI); add(jaw, new T.ConeGeometry(0.05, i ? 0.2 : 0.34, 5), bone, x * 0.86, 0.02, z - 0.55); }
      }
      root.add(g); for (let i = 0; i < 16; i++) { const v = new T.Group(); add(v, new T.SphereGeometry(0.3 - i * 0.009, 10, 8), bone, 0, 0, 0, 0, 0, 0, [1, 0.85, 0.75]); add(v, new T.ConeGeometry(0.08, 0.55, 5), horn, 0, 0.36, 0.08, 0.6); for (const s of [-1, 1]) add(v, new T.ConeGeometry(0.06, 0.6, 5), bone, s * 0.36, -0.06, 0.05, 0, 0, s * -1.9); root.add(v); neck.push(v); }
      root.userData = { head: g, jaw, neck }; return root;
    }

    // ── 보여 주기 ── step(k, 그림, dt, 흐른 시간)이 매 프레임 자리를 잡고, 끝나면 end를 부른다. 돌려준 것을 drop에 넘기면 바로 치운다
    let live = []; const free = {};
    function show(kind, dur, step, end, make = KIND[kind]) {
      const o = free[kind]?.pop() || make(); o.rotation.set(0, 0, 0, 'YXZ'); o.scale.setScalar(1); o.visible = true; scene.add(o);
      const a = { o, kind, dur, t: 0, step, end }; live.push(a); step?.(0, o, 0, 0); return a;
    }
    // 모든 그림을 하나씩 미리 만들어, 숨어 있던 것까지 화면 밖에서 한 번 그려 본다(draw). 처음 쓰는 순간에 셰이더를 준비하느라 화면이 멈칫하지 않는다
    function warm(draw) { const g = new T.Group(); for (const k in KIND) if (KIND[k]) { const o = KIND[k](); g.add(o); (free[k] ||= []).push(o); } scene.add(g); draw(); scene.remove(g); for (const o of [...g.children]) g.remove(o); }
    function drop(a) { if (a.gone) return; a.gone = true; scene.remove(a.o); (free[a.kind] ||= []).push(a.o); a.end?.(); }
    const paint = (o, k, color) => { const u = o.material.uniforms; u.k.value = k; if (color) u.c.value.set(color); return u; };
    // 바닥이나 허공에 눕힌 그림 하나. at: { x, z, yaw }
    function lay(kind, at, dur, color, sx, sz, y, fwd = 0, more) { // k의 0.645에서 부채꼴이 다 펴진다
      return show(kind, dur, (k, o) => { if (!k) { o.position.set(at.x - sin(at.yaw || 0) * fwd, y, at.z - cos(at.yaw || 0) * fwd); o.rotation.y = at.yaw || 0; o.scale.set(sx, 1, sz); paint(o, 0, color); o.userData.swing = 0; more?.(o, o.material.uniforms); } paint(o, !o.userData.swing ? k : k < 0.5 ? smooth(k * 2) * 0.645 : 0.645 + (k - 0.5) * 0.71); });
    }
    // swing: 칼이 그 범위를 훑는 데 걸리는 시간. 주면 앞머리가 칼날과 나란히 돌고, 다 돈 뒤에 사라진다
    const arc = (at, r, deg, color, { dir = 1, y = 1.05, lean, dur = 0.3, inner = 0.35, swing = 0 } = {}) => lay('arc', at, swing ? swing * 2 : dur, color, r, r, y, 0, (o, u) => { o.userData.swing = swing; u.half1.value = (deg * PI) / 360; u.dir.value = dir; u.inr.value = inner; o.rotation.x = lean ?? (deg < 300 ? -min(0.13, 0.55 / r) : 0); }); // lean: 앞이 들리는 각도
    const wave = (at, r, color, dur = 0.55, y = 0.05) => lay('wave', at, dur, color, r, r, y);
    const lunge = (at, r, w, color, { dur = 0.32, y = 1.15, lean = 0 } = {}) => lay('lunge', at, dur, color, w / 2, r - 0.7, y, 0.7, (o) => { o.scale.y = w / 2; o.rotation.x = lean; });
    const slit = (at, r, w, color, dur = 0.5) => lay('slit', at, dur, color, w / 2, (r - 0.5) / 2, 0.05, (r + 0.5) / 2);
    const crack = (at, r, w, color, dur = 1.6) => lay('crack', at, dur, color, w / 2, r / 2, 0.035, r / 2);
    const wind = (at, r, deg, color, { dur = 0.45, y = 1.05, lean = 0 } = {}) => { for (const d of [-0.55, 0.15]) lay('wind', at, dur, color, r, r, y + d, 0, (o, u) => { u.half1.value = (deg * PI) / 360; o.rotation.x = lean; }); };
    const pillar = (x, z, r, h, color, dur = 0.55) => show('pillar', dur, (k, o) => { if (!k) { o.position.set(x, 0, z); o.rotation.y = rnd(0, 6); } o.scale.set(r, h * min(1, k * 6), r); paint(o, k, color); });
    const beam = (x, z, r, h, color, dur = 0.4) => show('beam', dur, (k, o) => { o.position.set(x, 0, z); o.scale.set(r * (1 - 0.5 * k), h, r * (1 - 0.5 * k)); paint(o, k, color); });
    const flash = (at, size, color, dur = 0.25) => show('flash', dur, (k, o) => { if (!k) { o.position.copy(at); o.userData.r = rnd(0, 6); } o.quaternion.copy(camera.quaternion); o.rotateZ(o.userData.r); o.scale.setScalar(size); paint(o, k, color); });
    const dome = (x, y, z, r, color, dur = 0.45) => show('dome', dur, (k, o) => { o.position.set(x, y, z); o.scale.setScalar(r * (0.08 + 0.92 * (1 - (1 - k) ** 3))); paint(o, k, color); });
    // a와 b를 잇는 줄. jag: 꺾이는 폭, fade: a쪽으로 갈수록 옅어진다
    const p0 = new T.Vector3(), dirV = new T.Vector3(), sideV = new T.Vector3();
    function string(o, a, b, wide, jag, seed) {
      const N = o.userData.N, at = o.geometry.attributes.position; dirV.subVectors(b, a); const len = dirV.length() || 1; sideV.crossVectors(dirV, p0.addVectors(a, b).multiplyScalar(0.5).sub(eye)).normalize(); const up = p0.crossVectors(sideV, dirV).normalize().clone();
      for (let i = 0; i < N; i++) { const u = i / (N - 1), w = i && i < N - 1 ? jag * min(1, len / 3) : 0, r = (n) => { const s = sin((i * 12.9 + n * 78.2 + seed) * 43.7) * 4375.5; return (s - Math.floor(s) - 0.5) * 2; }; p0.copy(a).addScaledVector(dirV, u).addScaledVector(sideV, r(1) * w).addScaledVector(up, r(2) * w); at.setXYZ(i * 2, p0.x - sideV.x * wide, p0.y - sideV.y * wide, p0.z - sideV.z * wide); at.setXYZ(i * 2 + 1, p0.x + sideV.x * wide, p0.y + sideV.y * wide, p0.z + sideV.z * wide); }
      at.needsUpdate = true;
    }
    const bolt = (a, b, color, { wide = 0.13, jag = 0.32, dur = 0.24 } = {}) => { a = a.clone(); b = b.clone(); return show('line', dur, (k, o, dt, t) => { string(o, a, b, wide, jag, Math.floor(t / 0.05)); paint(o, k, color).fade.value = 0; }); };
    // 꼬리를 끌며 a에서 b로 간다. 닿으면 end
    // 굽은 줄: path(u, out)이 0~1의 점을 돌려준다. grow까지 앞으로 자라난 뒤 옅어진다. thin: 끝으로 갈수록 가늘다
    const cA = new T.Vector3(), cB = new T.Vector3(), cS = new T.Vector3();
    function ribbon(o, path, u0, u1, wide, thin) {
      const N = o.userData.N, at = o.geometry.attributes.position;
      for (let i = 0; i < N; i++) { const u = u0 + ((u1 - u0) * i) / (N - 1); path(max(0, u - 0.02), cA); path(min(1, u + 0.02), cB); cS.subVectors(cB, cA); path(u, cA); cS.cross(cB.subVectors(cA, eye)).normalize().multiplyScalar(wide * (thin ? 1 - 0.8 * (i / (N - 1)) : 1)); at.setXYZ(i * 2, cA.x - cS.x, cA.y - cS.y, cA.z - cS.z); at.setXYZ(i * 2 + 1, cA.x + cS.x, cA.y + cS.y, cA.z + cS.z); }
      at.needsUpdate = true;
    }
    const curve = (path, dur, color, { wide = 0.1, grow = 0.4, fade = 0, thin = false } = {}) => show('line', dur, (k, o) => { ribbon(o, path, 0, max(0.03, min(1, k / grow)), wide, thin); paint(o, k < grow ? 0.1 : 0.1 + (0.9 * (k - grow)) / (1 - grow), color).fade.value = fade; });
    // 세 점을 지나는 매끄러운 길
    const bend = (a, m, b) => { a = a.clone(); m = m.clone(); b = b.clone(); return (u, out) => out.set(0, 0, 0).addScaledVector(a, (1 - u) ** 2).addScaledVector(m, 2 * u * (1 - u)).addScaledVector(b, u * u); };
    const streak = (a, b, dur, color, { wide = 0.09, tail = 2.4 } = {}, end) => { a = a.clone(); b = b.clone(); const h = new T.Vector3(), s = new T.Vector3(), len = a.distanceTo(b); return show('line', dur, (k, o) => { h.lerpVectors(a, b, k); s.lerpVectors(a, b, max(0, k - tail / len)); string(o, s, h, wide, 0, 0); paint(o, k * 0.4, color).fade.value = 1; }, end); };

    // ── 솟는 가시: 얼음, 수정, 피 ──
    const SP = small ? 130 : 320, spikes = new T.InstancedMesh(new T.ConeGeometry(1, 1, 5).translate(0, 0.5, 0), new T.MeshStandardMaterial({ roughness: 0.18, metalness: 0.15, flatShading: true, envMap: world.studio, envMapIntensity: 0.7 }), SP), sp = Array.from({ length: SP }, () => ({ life: 0 })); let sn = 0, anySpike = false;
    spikes.frustumCulled = false; const C = new T.Color(), mx = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler(), v = new T.Vector3(), sc = new T.Vector3(); for (let i = 0; i < SP; i++) { spikes.setMatrixAt(i, mx.makeScale(0, 0, 0)); spikes.setColorAt(i, C.set('#fff')); } spikes.visible = false; scene.add(spikes);
    // y: 뿌리의 높이, dir·lean: 어느 쪽으로 얼마나 기우는가, rise: 솟는 시간, life: 사라질 때까지
    function spike(x, z, { y = 0, h = 1, r = 0.12, color = '#fff', dir = rnd(0, 6.28), lean = rnd(0.1, 0.6), rise = 0.08, life = 0.7, delay = 0 } = {}) { if (hypot(x - eye.x, z - eye.z) < 1.2) return; const s = sp[sn]; Object.assign(s, { x, z, y, h, r, dir, lean, rise, life, t: -delay }); spikes.setColorAt(sn, C.set(color)); sn = (sn + 1) % SP; spikes.instanceColor.needsUpdate = true; anySpike = true; }
    // 한 점에서 여러 방향으로 솟는 뭉치
    function burst(x, z, n, o) { for (let i = 0; i < n; i++) spike(x + rnd(-1, 1) * (o.spread || 0.2), z + rnd(-1, 1) * (o.spread || 0.2), { ...o, h: o.h * rnd(0.6, 1.15), dir: (i / n) * 6.28 + rnd(-0.3, 0.3), lean: rnd(...(o.leans || [0.15, 0.7])) }); }

    // ── 던진 검, 하늘에서 떨어지는 검: 손에 든 것과 같은 모델 ──
    const missile = (id, a, b, dur, scale, { spin = 0 } = {}, end) => {
      const dir = b.clone().sub(a).normalize(), turn = new T.Quaternion().setFromUnitVectors(UP, dir), from = a.clone(), to = b.clone();
      return show('fly-' + id, dur, (k, o) => { o.position.lerpVectors(from, to, k); o.quaternion.copy(turn); if (spin) o.rotateY(k * spin); o.scale.setScalar(scale); }, end, () => plain(Sword.build({ shape: id, lv: 0 })));
    };
    // 손에 든 검이 거대해져 눕는다. 칼끝이 앞(-z), 날이 도는 쪽을 본다. 뿌리가 원점이고 칼끝까지의 길이가 1이다
    const huge = (id) => { const f = Forms.FORM[id], s = 1 / f.len, g = Sword.bladeOf(id).clone().translate(0, -f.grip / 2 - 0.035, 0).rotateX(-PI / 2).rotateZ(PI / 2).scale(s, s, s); return bare(g, std('#c9d2dc', { metalness: 0.35, roughness: 0.4, emissive: '#8fa0b4', emissiveIntensity: 0.35, side: T.DoubleSide })); }; // 날만 눕힌 것: 밑동이 원점, 끝이 -z, 길이 1
    const plain = (g) => { g.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.frustumCulled = false; } }); return g; };
    // 거대한 검이 칼끝부터 내리꽂혀 잠시 서 있다가 빛으로 흩어진다. fall: 떨어지는 시간
    function giant(id, x, z, yaw, fall, scale, onHit) {
      let hit = false; const len = Forms.FORM[id].len * scale;
      return show('big-' + id, fall + 1.55, (k, o, dt, t) => { const u = unit(t / fall), out = unit((t - fall - 1.05) / 0.5), y = len * 0.78 + 34 * (1 - 0.14 * u - 0.86 * u ** 5); o.position.set(x, y + (hit ? sin(t * 55) * 0.12 * Math.exp(-(t - fall) * 9) : 0), z); o.rotation.set(PI, yaw, 0); o.scale.setScalar(scale * (1 - out)); if (u >= 1 && !hit) { hit = true; onHit(); } if (out > 0 && out < 1) fx.sparks(v.set(x + rnd(-0.8, 0.8), rnd(0.5, len * 0.8), z + rnd(-0.8, 0.8)), 6, '#fff0b8', 2, { size: 1.6, g: -1 }); }, null, () => plain(Sword.build({ shape: id, lv: 0 })));
    }

    function update(dt, time) {
      clock.value = time % 1000; eye.setFromMatrixPosition(camera.matrixWorld);
      for (const a of live.slice()) { if (a.gone) continue; a.t += dt; const k = min(1, a.t / a.dur); a.step?.(k || 1e-6, a.o, dt, a.t); if (k >= 1) drop(a); } if (live.some((a) => a.gone)) live = live.filter((a) => !a.gone);
      if (anySpike) {
        anySpike = false;
        for (let i = 0; i < SP; i++) { const s = sp[i]; if (!(s.life > 0)) continue; s.t += dt; anySpike = true; const u = unit(s.t / s.rise), out = unit((s.t - s.life) / 0.18); if (out >= 1) s.life = 0; q.setFromEuler(e.set(-s.lean * cos(s.dir), 0, s.lean * sin(s.dir))); const h = s.h * (1 - (1 - u) ** 2) * (1 - out), r = s.r * (0.4 + 0.6 * u) * (1 - out); spikes.setMatrixAt(i, mx.compose(v.set(s.x, s.y, s.z), q, sc.set(r, max(1e-4, h), r))); }
        spikes.instanceMatrix.needsUpdate = true;
      }
      spikes.visible = anySpike;
    }
    function clear() { for (const a of live) { a.end = null; drop(a); } live = []; for (const s of sp) s.life = 0; for (let i = 0; i < SP; i++) spikes.setMatrixAt(i, mx.makeScale(0, 0, 0)); spikes.instanceMatrix.needsUpdate = true; }
    return { show, drop, warm, paint, lay, curve, bend, ribbon, arc, wave, lunge, slit, crack, wind, pillar, beam, flash, dome, bolt, streak, string, spike, burst, missile, giant, huge, update, clear, eye };
  }
  return { create, rnd, unit, smooth, pick };
})();
