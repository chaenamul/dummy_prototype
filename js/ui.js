// 화면 글자와 버튼. 상태를 바꾸는 일은 act(…)로 main.js에 맡긴다.
window.UI = (function () {
  'use strict';
  const L = Logic, f = L.fmt, $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const pct = (p) => (+(p * 100).toFixed(1)).toLocaleString('en-US') + '%';

  // ── 단축키 아이콘 ──
  const mouse = (half, name) => `<svg viewBox="0 0 20 26" width="16" height="21" role="img" aria-label="${name}"><rect x="1.5" y="1.5" width="17" height="23" rx="8.5" fill="none" stroke="currentColor" stroke-width="2.4"/><path d="${half}" fill="currentColor"/></svg>`;
  const LABEL = { Escape: 'Esc', Delete: 'Del', ArrowLeft: '←', ArrowRight: '→', Mouse: mouse('M10 2v9H2v-1.5A7.5 7.5 0 0 1 10 2z', '좌클릭'), Mouse2: mouse('M10 2v9h8v-1.5A7.5 7.5 0 0 0 10 2z', '우클릭') };
  const kbd = (code) => `<kbd>${LABEL[code] || code.replace(/^(Key|Digit)/, '')}</kbd>`;
  // 단축키가 붙은 버튼. 누르면 main.js가 data-key로 이 버튼을 찾는다
  const btn = (key, label, o = '', after = '') => `<button type="button" data-key="${key}" ${o}><span>${label}${/disabled/.test(o) ? '' : kbd(key)}</span>${after}</button>`;
  const CONTROLS = `<li>${['W', 'A', 'S', 'D'].map((k) => kbd('Key' + k)).join('')}이동</li><li>${kbd('Space')}점프</li><li>${kbd('Mouse')}공격 (꾹 누르면 계속)</li><li>${kbd('Mouse2')}특수 공격</li><li>${kbd('KeyR')}무기 살펴보기</li>`;

  function create(world, act) {
    let S = null, tab = 'up', pickMat = 0, pickShape = 'long', lastBody = '';
    const thumb = (sw) => Sword.thumb(world, sw);
    const title = (sw) => (sw.name ? sw.name : L.material(sw.mat).name + ' ' + L.SHAPE[sw.shape].name);
    const seen = new Map(), put = (el, html) => { if (seen.get(el) !== html) { seen.set(el, html); el.innerHTML = html; } };
    const hide = (id, h) => { const e = $(id); if (e.hidden !== h) e.hidden = h; };

    // ── 골드와 레벨 ──
    let shownGold = 0;
    function tickGold(dt) {
      if (!S) return;
      const g = S.gold, k = 1 - Math.exp(-dt * 12);
      shownGold = Math.abs(g - shownGold) <= g * 0.002 + 0.5 ? g : shownGold + (g - shownGold) * k;
      const t = f(shownGold); if ($('gold').textContent !== t) $('gold').textContent = t;
    }
    const newMaterial = () => L.matCost(S.known + 1) <= S.gold;
    const aimMat = () => (!newMaterial() && S.known >= 0 && L.matCost(S.known) <= S.gold ? S.known : S.known + 1); // 재료 목록을 열 때 가운데 놓을 재료: 다음 재료, 그것이 비싸면 만들어 본 가장 좋은 재료
    function purse() {
      const lv = L.levelOf(S.xp), from = L.needOf(lv), now = S.xp - from, need = L.needOf(lv + 1) - from;
      $('lvText').textContent = lv; $('xpText').textContent = `${f(now + 1e-6)} / ${f(need)}`; $('lvBar').style.transform = `scaleX(${Math.min(1, now / need)})`;
      hide('perk', !L.owed(S));
    }

    // ── 허수아비 체력 ──
    let foeStage = 1;
    const hpText = (now, max) => { $('hpText').textContent = `${f(now)} / ${f(max)}`; };
    function foe() { foeStage = S.stage; $('foeName').textContent = `${foeStage}단계 · ${L.dummyName(foeStage)}`; hpHeal(); }
    // dmg: 이번 공격에서 지금까지 들어간 데미지, before: 바로 앞 타까지의 데미지
    function hpHit(dmg, hp, before = 0) {
      const left = Math.max(0, 1 - dmg / hp), a = $('hpFill'), b = $('hpLag');
      a.className = b.className = ''; a.style.transform = `scaleX(${left})`; b.style.transform = `scaleX(${Math.max(0, 1 - before / hp)})`;
      void b.offsetWidth; b.className = 'drain'; b.style.transform = `scaleX(${left})`; hpText(Math.max(0, hp - dmg), hp);
    }
    function hpHeal() { const a = $('hpFill'), b = $('hpLag'); a.className = 'heal'; b.className = ''; a.style.transform = b.style.transform = 'scaleX(1)'; hpText(L.hpOf(foeStage), L.hpOf(foeStage)); setTimeout(() => (a.className = ''), 300); }

    let callT = 0;
    function call(big, small = '', ms = 1500) {
      const c = $('call'); clearTimeout(callT); c.innerHTML = `<span>${esc(big)}${small ? `<small>${esc(small)}</small>` : ''}</span>`;
      callT = setTimeout(() => c.replaceChildren(), ms);
    }
    // 허수아비 곁의 한 점(v)에 매달린 숫자. 화면 자리는 매 프레임 place가 다시 잡는다
    const floats = [];
    function number(text, tag, cls, v) {
      const d = document.createElement('div'), b = document.createElement('b'); b.className = cls;
      if (tag) { const s = document.createElement('small'); s.textContent = tag; b.append(s); }
      b.append(text); d.append(b); $('nums').append(d); const w = b.offsetWidth, max = innerWidth * 0.94, n = { d, v, half: Math.min(w, max) / 2 + 4 };
      if (w > max) b.style.fontSize = parseFloat(getComputedStyle(b).fontSize) * max / w + 'px'; // 좁은 화면에서는 긴 숫자를 줄인다
      floats.push(n); setTimeout(() => { d.remove(); floats.splice(floats.indexOf(n), 1); }, 1100);
    }
    function place(toScreen) { for (const { d, v, half } of floats) { const p = toScreen(v), w = innerWidth; d.style.visibility = p ? '' : 'hidden'; if (p) d.style.transform = `translate(${(p[0] > 0 && p[0] < w ? Math.max(half, Math.min(w - half, p[0])) : p[0]).toFixed(1)}px, ${p[1].toFixed(1)}px)`; } }

    // ── 매 프레임: 무엇을 보고 있는가에 따라 띄울 것 ──
    function tick({ aim, auto, bench, craft, sure, inspect, attack, way }) {
      const walk = !bench && !craft, ask = walk && !auto && !inspect, menu = bench || craft || isOpen();
      $('foe').classList.toggle('on', walk && aim.foe);
      $('cross').hidden = !walk; $('cross').className = aim.foe ? 'foe' : aim.use !== null ? 'use' : '';
      document.body.classList.toggle('look', !!inspect);
      hide('keys', !walk || S.stage > 3 || inspect); hide('auto', menu || S.stage < 3); hide('toAnvil', menu); hide('look', menu || !S.hand); $('look').setAttribute('aria-pressed', !!inspect);
      // 마우스 두 버튼이 하는 일. 특수 공격이 없는 모양이면 오른쪽 버튼은 없다
      const sp = S.hand && L.SHAPE[S.hand.shape].sp; hide('bHit', menu || !S.hand); hide('bSpec', menu || !sp); if (sp) put($('bSpec'), sp.name + kbd('Mouse2'));
      $('bHit').classList.toggle('on', attack === 'normal'); $('bSpec').classList.toggle('on', attack === 'special');
      hide('way', menu || !way); $('way').classList.toggle('right', way < 0);
      hide('info', !inspect); if (inspect) put($('info'), infoHTML());
      let h = '';
      if (ask && aim.use === 'anvil') h = `<div class="acts">${btn('KeyE', '검 제작, 강화', 'data-do="use"')}</div>`;
      else if (ask && aim.use === 'furnace') { const v = L.meltValue(S.hand); h = `<p><b>${esc(title(S.hand))}</b><b>+${S.hand.lv}</b></p><div class="acts">${btn('KeyE', `${sure ? '정말 녹이기' : '녹이기'}${v ? ` +${f(v)} 골드` : ''}`, `data-do="use" class="${sure ? 'go' : ''}"`)}</div>`; }
      else if (ask && aim.use !== null) {
        const i = aim.use, sw = S.rack[i], m = L.mods(S.perks);
        if (sw) h = `<p><b>${esc(title(sw))}</b><b>+${sw.lv}</b></p><p class="muted">공격력 ${f(L.attack(sw, m))}</p><div class="acts">${btn('KeyE', S.hand ? '바꿔 들기' : '손에 들기', 'data-do="use"')}</div>`;
        else if (S.hand) h = `<div class="acts">${btn('KeyE', '걸어 두기', 'data-do="use"')}</div>`;
      }
      put($('prompt'), h); hide('prompt', !h);
    }
    $('info').addEventListener('click', (e) => { if (e.target.closest('button')) act.inspect(); });
    $('prompt').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; FX.Sound.wake(); act[b.dataset.do](); b.blur(); });

    const spec = (m, sw) => [['치명타 확률', pct(L.critOf(sw, m))], ['치명타 데미지', pct(L.critXOf(m))], ...(L.SHAPE[sw.shape].sp ? [['특수 공격', `${L.SHAPE[sw.shape].sp.name} ${pct(L.specialOf(sw, m))}${L.hitsOf(sw, m) > 1 ? ` × ${L.hitsOf(sw, m)}` : ''}`]] : [])];
    const dl = (rows) => `<dl>${rows.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('')}</dl>`;

    // ── 무기 정보창 (살펴보기) ──
    function infoHTML() {
      const sw = S.hand; if (!sw) return '';
      const m = L.mods(S.perks), a = L.attack(sw, m), sh = L.SHAPE[sw.shape], max = sw.lv >= L.MAX_LV;
      return `<h2><span>${esc(title(sw))}</span><span>+${sw.lv}</span></h2><p class="muted">${esc(sw.grade)}, ${L.material(sw.mat).name} ${sh.name}</p><p class="atk"><small>공격력</small>${f(a)}</p>
        ${dl([...spec(m, sw), ['품질', pct(sw.q)], ['공격 속도', L.speedOf(sw, m).toFixed(2)]])}${dl([[max ? '최고 강화' : `+${sw.lv + 1} 성공 확률`, max ? '+20' : pct(L.enhOdds(sw, m).ok)]])}
        <button type="button" class="close">${kbd('KeyR')}닫기</button>`;
    }

    // ── 모루 메뉴: 본문과, 화면 아래 가운데에 놓일 동작 버튼 ──
    function upHTML() {
      const sw = L.held(S);
      if (!sw) return ['<p class="muted">손에 든 검이 없다.</p>', ''];
      const m = L.mods(S.perks), a = L.attack(sw, m);
      let up, acts = '';
      if (sw.lv >= L.MAX_LV) up = '<section><h2>최고 강화 +20</h2></section>';
      else {
        const o = L.enhOdds(sw, m), cost = L.enhCost(sw, m), sc = L.enhCost(sw, m, true), risky = o.drop + o.brk > 0;
        const cells = [['ok', '성공', o.ok], o.drop ? ['down', `하락 (+${sw.lv - 1})`, o.drop] : ['stay', '유지', o.stay], ['brk', '파괴 (+0)', o.brk]];
        up = `<section><h2><span>+${sw.lv} → +${sw.lv + 1}</span><small>공격력 +${f(L.attack({ ...sw, lv: sw.lv + 1 }, m) - a)}</small></h2>
          <dl class="odds">${cells.map(([c, n, p]) => `<div class="${c}${p ? '' : ' none'}"><dt>${n}</dt><dd>${pct(p)}</dd></div>`).join('')}</dl>
          <div class="track">${cells.map(([c, , p]) => `<i class="${c}" style="width:${p * 100}%"></i>`).join('')}</div></section>`;
        acts = btn('KeyF', '강화', `class="go" data-do="enh" ${S.gold < cost ? 'disabled' : ''}`, `<small>${f(cost)} 골드</small>`)
          + (risky ? btn('KeyG', '안전 강화', `data-do="safe" ${S.gold < sc ? 'disabled' : ''}`, `<small>${f(sc)} 골드</small><small>하락·파괴 0%</small>`) : '');
      }
      const own = S.known, nc = L.matCost(own + 1), np = Math.min(1, S.gold / nc);
      const next = `<section><h2><span><small>다음 재료</small> ${L.material(own + 1).name}</span><small>${f(nc)} 골드</small></h2><div class="track"><i class="gold" style="width:${np * 100}%"></i></div></section>`;
      return [`<div class="split"><section><div class="mine"><img src="${thumb(sw)}" alt=""><h2><span>${esc(title(sw))}</span><span>+${sw.lv}</span></h2>
        <p class="atk"><small>공격력</small>${f(a)}</p>${dl(spec(m, sw).slice(0, 2))}</div></section><div>${up}${next}</div></div>`, acts];
    }
    // ── 검 제작: 재료를 먼저 고르고, 그다음에 모양을 고른다 ──
    let step = 'mat';
    const steps = () => `<div class="steps">${[['mat', '재료'], ['shape', '모양']].map(([id, n], i) => `<button type="button" data-do="step" data-v="${id}" aria-pressed="${id === step}"><i>${i + 1}</i>${n}</button>`).join('')}</div>`;
    // 지금 든 검과 같은 모양을 이 재료로 새로 만들면 공격력이 얼마나 달라지는가
    function gain(t, m) {
      const sw = L.held(S), to = L.attack({ mat: t, shape: sw ? sw.shape : 'long', q: m.quality, lv: 0 }, m); if (!sw) return `<small>공격력 ${f(to)}</small>`;
      const now = L.attack(sw, m), d = to - now, r = to / now;
      return Math.abs(d) < now * 1e-6 ? '<small>공격력 그대로</small>' : `<small class="${d > 0 ? 'up' : 'down'}">공격력 ${d > 0 ? '+' : '-'}${f(Math.abs(d))}${r < 0.1 ? '' : ` (${r < 10 ? +r.toFixed(1) : f(r)}배)`}</small>`;
    }
    // 재료는 낮은 것부터 한 줄로 늘어서고, 가운데 온 것이 고른 재료다. 제작해 본 재료와 바로 다음 재료까지만 이름이 보인다
    const CHEV = '<svg class="chev" viewBox="0 0 16 72" aria-hidden="true"><path d="M3 5 13 36 3 67"/></svg>';
    const beltLen = () => Math.max(L.KINDS, S.known + 5), can = (t) => L.canUse(S, t) && L.matCost(t) <= S.gold;
    function reel(m) {
      return `<div class="reel"><div class="belt">${Array.from({ length: beltLen() }, (_, t) => {
        const c = L.matCost(t), open = L.canUse(S, t), at = `type="button" data-do="mat" data-v="${t}"`;
        return (t ? CHEV : '') + (open ? `<button ${at}><img src="${thumb({ mat: t, shape: 'great' })}" alt="" draggable="false"><span>${L.material(t).name}</span><em>${c ? f(c) + ' 골드' : '공짜'}</em>${gain(t, m)}${c > S.gold ? '<b>골드 부족</b>' : ''}</button>`
          : `<button ${at} class="lock"><img src="${thumb({ mat: 0, shape: 'great' })}" alt="" draggable="false"><span>???</span></button>`);
      }).join('')}</div></div>`;
    }
    // 고른 재료를 가운데로 민다
    function center() {
      const belt = $('body').querySelector('.belt'); if (!belt) return;
      belt.style.setProperty('--i', pickMat); belt.style.setProperty('--d', '0px');
      for (const b of belt.querySelectorAll('button')) b.setAttribute('aria-pressed', +b.dataset.v === pickMat);
      $('body').querySelector('[data-v=shape]').disabled = !can(pickMat);
    }
    function pick(t) { t = Math.max(0, Math.min(beltLen() - 1, t)); if (t === pickMat) return center(); pickMat = t; FX.Sound.click(); panel(); }
    const slide = (code) => { const n = { ArrowLeft: -1, ArrowRight: 1 }[code]; if (!n || !$('body').querySelector('.reel')) return false; pick(pickMat + n); return true; };
    // 끌어서 넘기기와 휠
    let drag = null, slid = false, wheelT = 0;
    $('body').addEventListener('pointerdown', (e) => { slid = false; const r = e.target.closest('.reel'); if (r && !e.button) drag = { id: e.pointerId, x: e.clientX, d: 0, belt: r.firstElementChild }; });
    addEventListener('pointermove', (e) => { if (!drag || e.pointerId !== drag.id) return; drag.d = e.clientX - drag.x; if (Math.abs(drag.d) > 6) slid = true; if (slid) { drag.belt.classList.add('held'); drag.belt.style.setProperty('--d', drag.d + 'px'); } });
    for (const end of ['pointerup', 'pointercancel']) addEventListener(end, (e) => {
      if (!drag || e.pointerId !== drag.id) return; const { d, belt } = drag; drag = null; if (!slid) return;
      const [a, b] = belt.querySelectorAll('button'), n = d / (b.offsetLeft - a.offsetLeft); void belt.offsetWidth; belt.classList.remove('held');
      pick(pickMat - (Math.round(n) || (Math.abs(d) > 30 ? Math.sign(d) : 0)));
    });
    $('body').addEventListener('wheel', (e) => { if (!e.target.closest('.reel')) return; e.preventDefault(); const d = e.deltaX || e.deltaY, t = performance.now(); if (Math.abs(d) < 4 || t - wheelT < 110) return; wheelT = t; pick(pickMat + Math.sign(d)); }, { passive: false });

    function makeHTML() {
      const m = L.mods(S.perks), room = L.hasRoom(S), sw = L.held(S); if (step === 'shape' && !can(pickMat)) step = 'mat';
      const c = L.matCost(pickMat), cost = c ? f(c) + ' 골드' : '공짜', name = L.material(pickMat).name;
      if (step === 'mat') {
        const why = !L.canUse(S, pickMat) ? '앞 재료로 먼저 제작해야 한다' : can(pickMat) ? `${name}, ${cost}` : '골드 부족';
        return [`${steps()}<section>${reel(m)}<p class="muted hint pc">${kbd('ArrowLeft')}${kbd('ArrowRight')}재료 넘기기</p><p class="muted">${sw ? '지금 든 검과 비교: ' : ''}${L.SHAPE[sw ? sw.shape : 'long'].name} +0, 품질 ${pct(m.quality)}일 때</p></section>`,
          btn('KeyF', '모양 고르기', `class="go" data-do="step" data-v="shape" ${can(pickMat) ? '' : 'disabled'}`, `<small>${why}</small>`)];
      }
      // 여기 적는 값은 비급을 뺀, 모양 자체의 값이다
      const forms = L.SHAPES.map((s) => {
        const lock = S.stage < s.unlock, img = `<img src="${thumb({ mat: pickMat, shape: s.id })}" alt="" ${lock ? 'style="filter:brightness(0);opacity:.35"' : ''}>`, sp = s.sp;
        const about = lock ? `<small>${s.unlock}단계부터</small>` : `<dl><dt>공격력</dt><dd>${pct(s.atk)}</dd><dt>공격 속도</dt><dd>${(1 / s.time).toFixed(1)}</dd><dt>치명타</dt><dd>${pct(s.crit)}</dd></dl>`;
        const skill = lock ? '' : sp ? `<p><b>${kbd('Mouse2')}${sp.name} ${pct(sp.x)}${sp.hits > 1 ? ` × ${sp.hits}` : ''}</b>${sp.desc}</p>` : '<p>특수 공격 없음</p>';
        return `<button type="button" data-do="shape" data-v="${s.id}" aria-pressed="${s.id === pickShape}" ${lock ? 'disabled' : ''}>${img}<span>${s.name}</span>${about}${skill}</button>`;
      }).join('');
      const at = (q) => L.attack({ mat: pickMat, shape: pickShape, q: q * m.quality, lv: 0 }, m);
      return [`${steps()}<section><div class="forms">${forms}</div></section>`,
        btn('KeyG', '재료 바꾸기', 'data-do="step" data-v="mat"', `<small>${name}</small>`) + btn('KeyF', '제작하기', `class="go" data-do="craft" ${room ? '' : 'disabled'}`, `<small>${room ? cost : '거치대가 가득 찼다'}</small>${room ? `<small>공격력 ${f(at(0.65))} ~ ${f(at(2.5))}</small>` : ''}`)];
    }
    function panel() {
      if (!S || $('panel').hidden) { put($('acts'), ''); hide('acts', true); return; }
      for (const t of ['up', 'make']) $('tab-' + t).setAttribute('aria-selected', t === tab);
      $('tab-make').classList.toggle('lit', newMaterial() && tab !== 'make');
      const [h, acts] = tab === 'up' ? upHTML() : makeHTML();
      put($('acts'), acts); hide('acts', !acts);
      if (h !== lastBody) { lastBody = h; const b = $('body'), y = b.scrollTop; b.innerHTML = h; b.scrollTop = y; }
      if (tab === 'make' && step === 'mat') center();
    }
    function show(t) { tab = t; lastBody = ''; step = 'mat'; if (t === 'make') pickMat = aimMat(); panel(); $('body').scrollTop = 0; }
    function go(to) { if (step === to || (to === 'shape' && !can(pickMat))) return; step = to; lastBody = ''; panel(); $('body').scrollTop = 0; }
    for (const id of ['panel', 'acts']) $(id).addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b || b.disabled || (slid && b.closest('.reel'))) return;
      FX.Sound.wake(); const d = b.dataset.do, v = b.dataset.v;
      if (d === 'leave') return act.leave();
      if (d === 'enh' || d === 'safe') return act.enhance(d === 'safe');
      if (d === 'craft') return act.craft(pickMat, pickShape);
      if (d === 'mat' && +v !== pickMat) return pick(+v);
      FX.Sound.click();
      if (d === 'tab') show(v); else if (d === 'mat') go('shape'); else if (d === 'step') go(v); else if (d === 'shape') { pickShape = v; panel(); }
    });

    // ── 망치질 막대 ──
    function forge(on, head) { $('forge').hidden = !on; if (on) $('forgeTitle').textContent = head; }
    function beat(pos, zone, perfect, good) {
      $('mark').style.left = pos * 100 + '%';
      const put = (id, h) => { $(id).style.left = (zone - h) * 100 + '%'; $(id).style.width = h * 200 + '%'; };
      put('hot', good); put('hotter', perfect);
    }
    const pips = (scores) => { $('pips').innerHTML = Array.from({ length: L.HITS }, (_, i) => { const s = scores[i]; return s === undefined ? `<i>${i + 1}타</i>` : `<i class="p${s >= 1 ? 3 : s >= 0.4 ? 2 : 1}">${s >= 1 ? '완벽' : s >= 0.4 ? '좋음' : '빗맞음'}</i>`; }).join(''); };
    // 손가락과 마우스는 누르는 순간, 단축키는 click()으로 들어온다
    $('forgeHit').addEventListener('pointerdown', (e) => { e.preventDefault(); FX.Sound.wake(); act.strike(); });
    $('forgeHit').addEventListener('click', (e) => { if (!e.detail) act.strike(); });
    $('forgeQuit').onclick = () => act.quit();

    // ── 늘 떠 있는 버튼 ──
    function auto(on) { $('auto').setAttribute('aria-pressed', on); put($('auto'), `자동 베기 ${on ? '끄기' : '켜기'}${kbd('KeyQ')}`); }
    put($('keys'), `${CONTROLS.replace(/<li>(?:(?!<li>).)*특수 공격<\/li>/, '')}<li>${kbd('Tab')}기록</li>`); put($('grab'), `${kbd('Mouse')}시점 조작`); put($('bHit'), '공격' + kbd('Mouse')); put($('perk'), '비급 고르기' + kbd('KeyK')); put($('toAnvil'), '모루로 가기' + kbd('KeyT')); put($('look'), '무기 살펴보기' + kbd('KeyR'));
    put($('forgeHit'), `<span>내려치기${kbd('KeyF')}</span>`); put($('forgeQuit'), `<span>그만두기${kbd('KeyE')}</span>`);
    put($('tab-make'), '검 제작' + kbd('Digit1')); put($('tab-up'), '강화' + kbd('Digit2')); put($('leave'), '나가기' + kbd('KeyE'));
    for (const [id, run] of [['auto', act.auto], ['toAnvil', act.anvil], ['perk', act.perks], ['tMenu', act.pause], ['look', act.inspect]]) $(id).onclick = (e) => { FX.Sound.wake(); e.currentTarget.blur(); run(); };

    // ── 창 ──
    // out: 창 밖을 눌러도 Esc를 누른 것처럼 닫힌다. 때리던 중에 뜬 창이 바로 닫히지 않게 잠깐은 듣지 않는다
    let onEsc = null, out = false, born = 0, onBack = false; // onEsc: Esc를 누르면 할 일
    $('modal').addEventListener('pointerdown', (e) => { onBack = e.target === e.currentTarget; });
    $('modal').addEventListener('click', (e) => { if (out && onBack && e.target === e.currentTarget && performance.now() - born > 700) { FX.Sound.click(); escape(); } });
    function modal(html, opt = {}) {
      $('modal').hidden = false; $('modal').className = opt.low ? 'low' : ''; $('sheet').innerHTML = html; onEsc = opt.esc || null; out = !!opt.out; born = performance.now();
      $('sheet').onclick = (e) => { const b = e.target.closest('button'); if (b && !b.disabled) opt.pick?.(b.dataset.v, b); };
    }
    const escape = () => onEsc?.();
    const close = () => { $('modal').hidden = true; $('sheet').innerHTML = ''; };
    const isOpen = () => !$('modal').hidden;

    const rank = (p) => `${S.perks[p.id] || 0}레벨`;
    function perkModal(done, closed) {
      const born = performance.now(); // 때리던 중에 뜨므로, 뜨자마자 눌린 것은 고른 것으로 치지 않는다
      const o = S.offer, n = 2 + S.taken; // 아직 고르지 않은 첫 레벨
      modal(`<h2 id="modalTitle">레벨 ${n}</h2><p class="muted">비급 하나를 익힌다</p><div class="cards">${o.map((id, i) => { const p = L.PERK[id]; return btn('Digit' + (i + 1), p.name, `data-v="${id}"`, `<em>${p.desc}</em><small>${rank(p)}${p.max ? ` (최대 ${p.max}레벨)` : ''}</small>`); }).join('')}</div><div class="row">${btn('Escape', '나중에 고르기', 'data-v="later"')}</div>`, { pick: (v) => { if (!v || performance.now() - born < 400) return; close(); if (v === 'later') closed(); else done(v); }, esc: () => { close(); closed(); }, out: true });
    }
    function swordModal(sw, done) {
      const m = L.mods(S.perks);
      modal(`<h2 id="modalTitle">${esc(sw.grade)} ${L.material(sw.mat).name} ${L.SHAPE[sw.shape].name}</h2><p>공격력 <b class="big">${f(L.attack(sw, m))}</b> <span class="muted">품질 ${pct(sw.q)}</span></p>
        <label for="swordName">검 이름</label><input id="swordName" maxlength="16" autocomplete="off" value="${esc(title(sw))}"><div class="row">${btn('Enter', '이 검을 든다', 'class="go"')}</div>`, { low: true, pick: () => fin(), esc: () => fin() });
      const inp = $('swordName'); if (!document.body.classList.contains('touch')) { inp.focus({ preventScroll: true }); inp.select(); }
      function fin() { const n = inp.value.trim(); close(); done(n); }
      inp.onkeydown = (e) => { e.stopPropagation(); if ((e.key === 'Enter' || e.key === 'Escape') && !e.isComposing) { e.preventDefault(); fin(); } };
    }
    const span = (s) => { const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60; return (h ? h + '시간 ' : '') + m + '분 ' + Math.floor(s % 60) + '초'; };
    const num = (n) => n.toLocaleString('en-US');
    const statRows = () => { const t = S.stats, lv = L.levelOf(S.xp); return `<dl><dt>썬 허수아비</dt><dd>${num(S.stage - 1)}</dd><dt>가장 센 한 방</dt><dd>${f(t.top)}</dd><dt>때린 횟수</dt><dd>${num(t.swings)} <span class="muted">(특수 공격 ${num(t.specials)})</span></dd><dt>제작한 검</dt><dd>${t.crafted}</dd><dt>강화</dt><dd>${num(t.enh)} <span class="muted">(실패 ${num(t.fails)}, 파괴 ${num(t.breaks)})</span></dd><dt>레벨</dt><dd>${lv}</dd><dt>얻은 경험치</dt><dd>${f(S.xp + 1e-6)}</dd><dt>사용한 골드</dt><dd>${f(S.spent)}</dd><dt>훈련한 시간</dt><dd>${span(t.time)}</dd></dl>`; };
    // 일시정지 메뉴와 그 안의 기록
    function pauseModal(resume, reset) {
      const mute = () => `${S.opts.mute ? '소리 꺼짐' : '소리 켜짐'}${kbd('KeyM')}`, back = () => { close(); resume(); };
      modal(`<h2 id="modalTitle">일시정지</h2><div class="list">${btn('Escape', '계속하기', 'class="go" data-v="resume"')}${btn('Tab', '기록', 'data-v="stats"')}${btn('KeyM', '', 'data-v="mute"')}</div>
        <h3 class="pc">조작</h3><ul class="keys pc">${CONTROLS}<li>${kbd('KeyQ')}자동 베기</li><li>${kbd('KeyT')}모루로 가기</li><li>${kbd('KeyE')}모루·용광로·거치대</li></ul>`, {
        out: true, esc: back, pick: (v, b) => { if (v === 'resume') back(); else if (v === 'stats') statsModal(back, reset, () => pauseModal(resume, reset)); else { act.mute(); b.innerHTML = `<span>${mute()}</span>`; } } });
      $('sheet').querySelector('[data-v=mute]').innerHTML = `<span>${mute()}</span>`;
    }
    // back: 일시정지 메뉴에서 열었을 때 돌아갈 곳. Tab으로 바로 열었으면 없다
    function statsModal(resume, reset, back) {
      const done = back || (() => { close(); resume(); });
      const perks = L.PERKS.filter((p) => S.perks[p.id]).map((p) => `<li><b>${p.name} ${rank(p)}</b>${p.desc}</li>`).join('');
      modal(`<h2 id="modalTitle">기록</h2>${statRows()}${perks ? `<h3>익힌 비급</h3><ul class="perks">${perks}</ul>` : ''}
        <p class="muted">진행 상황은 이 브라우저에만 저장된다.</p><div class="row">${btn('Delete', '처음부터 다시', 'data-v="reset"')}${btn('Tab', back ? '뒤로' : '닫기', 'class="go" data-v="x"')}</div>`, {
        out: true, esc: back ? resume : done, pick: (v, b) => { if (v !== 'reset') return done(); if (b.dataset.sure) { close(); reset(); } else { b.dataset.sure = 1; b.innerHTML = `<span>정말 전부 지우기${kbd('Delete')}</span>`; } } });
    }
    function endModal(done) {
      modal(`<h2 id="modalTitle">대장 태양 허수아비를 한칼에 썰었다</h2><p>이 너머에는 공허 허수아비가 끝없이 서 있다.</p>${statRows()}<div class="row">${btn('Enter', '공허로 나아가기', 'class="go"')}</div>`, { pick: () => { close(); done(); }, esc: () => { close(); done(); } });
    }

    // 지금 앞에 나온 화면에서 이 단축키가 붙은 버튼
    function hotkey(code) {
      const at = isOpen() ? ['#sheet'] : !$('forge').hidden ? ['#forge'] : !$('panel').hidden ? ['#panel', '#hud'] : ['#hud'];
      for (const q of at) for (const b of document.querySelectorAll(`${q} [data-key="${code}"]`)) if (!b.disabled && b.getClientRects().length) return b;
      return null;
    }

    return {
      kbd, set(s) { S = s; shownGold = s.gold; lastBody = ''; tab = 'up'; pickShape = 'long'; close(); forge(false); },
      refresh() { purse(); panel(); }, foe, shown: () => foeStage, hpHit, hpHeal, call, number, place, tick, panel, show, slide, tickGold, newMaterial,
      forge, beat, pips, auto, perkModal, swordModal, pauseModal, statsModal, endModal, isOpen, escape, hotkey,
    };
  }
  return { create };
})();
