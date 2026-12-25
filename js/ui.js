// 화면 글자와 버튼. 상태를 바꾸는 일은 act(…)로 main.js에 맡긴다.
window.UI = (function () {
  'use strict';
  const L = Logic, f = L.fmt, $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const pct = (p) => (+(p * 100).toFixed(1)).toLocaleString('en-US') + '%';

  // ── 단축키 아이콘 ──
  const mouse = (half, name) => `<svg viewBox="0 0 20 26" width="16" height="21" role="img" aria-label="${name}"><rect x="1.5" y="1.5" width="17" height="23" rx="8.5" fill="none" stroke="currentColor" stroke-width="2.4"/><path d="${half}" fill="currentColor"/></svg>`;
  const LABEL = { Escape: 'Esc', Delete: 'Del', Mouse: mouse('M10 2v9H2v-1.5A7.5 7.5 0 0 1 10 2z', '좌클릭') };
  const kbd = (code) => `<kbd>${LABEL[code] || code.replace(/^(Key|Digit)/, '')}</kbd>`;
  // 단축키가 붙은 버튼. 누르면 main.js가 data-key로 이 버튼을 찾는다
  const btn = (key, label, o = '', after = '') => `<button type="button" data-key="${key}" ${o}><span>${label}${/disabled/.test(o) ? '' : kbd(key)}</span>${after}</button>`;
  const row = (keys, what) => `<li><span>${keys.map(kbd).join('')}</span>${what}</li>`;
  const CONTROLS = [['훈련장', row(['KeyW', 'KeyA', 'KeyS', 'KeyD'], '이동') + row(['Space'], '점프') + row(['Mouse'], '공격 (꾹 누르면 계속)') + row(['KeyF'], '모루, 용광로, 거치대 쓰기') + row(['KeyT'], '모루로 가기') + row(['KeyR'], '무기 살펴보기')],
    ['모루 메뉴', row(['KeyQ', 'KeyE'], '탭 넘기기') + row(['KeyA', 'KeyD'], '재료, 형태 넘기기') + row(['KeyF'], '강화, 제작, 내려치기') + row(['KeyG'], '안전 강화, 재료 바꾸기') + row(['Escape'], '닫기')],
    ['메뉴', row(['Tab'], '메뉴 열기, 닫기') + row(['KeyK'], '스킬트리') + row(['KeyQ', 'KeyE'], '탭 넘기기') + row(['Escape'], '닫기')]].map(([t, l]) => `<section><h3>${t}</h3><ul class="keys">${l}</ul></section>`).join('');

  function create(world, act) {
    let S = null, tab = 'up', pickMat = 0, pickForm = 0, lastBody = '';
    const thumb = (sw) => Sword.thumb(world, sw);
    const title = (sw) => (sw.name ? sw.name : L.material(sw.mat).name + ' ' + L.SHAPE[sw.shape].name);
    const seen = new Map(), put = (el, html) => { if (seen.get(el) !== html) { seen.set(el, html); el.innerHTML = html; } };
    const hide = (id, h) => { const e = $(id); if (e.hidden !== h) e.hidden = h; };

    // ── 골드와 DP ──
    let shownGold = 0;
    function tickGold(dt) {
      if (!S) return;
      const g = S.gold, k = 1 - Math.exp(-dt * 12);
      shownGold = Math.abs(g - shownGold) <= g * 0.002 + 0.5 ? g : shownGold + (g - shownGold) * k;
      const t = f(shownGold); if ($('gold').textContent !== t) $('gold').textContent = t;
    }
    const touch = () => document.body.classList.contains('touch');
    const costOf = (t) => L.matCost(t, L.mods(S.skills)), newMat = () => { let t = S.known; while (L.matOpen(S, t + 1) && costOf(t + 1) <= S.gold && t < S.known + 99) t++; return t; }, newMaterial = () => newMat() > S.known; // newMat: 만들어 본 것보다 좋으면서 지금 살 수 있는 가장 좋은 재료
    const aimMat = () => (newMaterial() ? newMat() : S.known < 0 || (L.matOpen(S, S.known + 1) && costOf(S.known) > S.gold) ? S.known + 1 : S.known); // 재료 목록을 열 때 가운데 놓을 재료: 살 수 있는 새 재료, 없으면 만들어 본 가장 좋은 재료
    function purse() {
      if ($('dp').textContent !== S.dp + '') $('dp').textContent = S.dp;
      const can = L.SKILLS.some((k) => L.canLearn(S, k)); put($('skill'), `스킬트리${kbd('KeyK')}`); $('skill').classList.toggle('lit', can && !isOpen());
      for (const [id, on] of [['make', newMaterial()], ['skill', can]]) nav[id].classList.toggle('lit', on);
    }

    // ── 허수아비 체력 ──
    let foeStage = 1, foeMax = 100;
    const hpText = (now, max) => { $('hpText').textContent = `${f(now)} / ${f(max)}`; };
    function foe() { foeStage = S.stage; foeMax = L.hpOf(foeStage); $('foeName').textContent = `${foeStage}단계 · ${L.dummyName(foeStage)}`; hpHeal(); }
    // dmg: 이번 공격에서 지금까지 들어간 데미지, before: 바로 앞 타까지의 데미지
    function hpHit(dmg, hp, before = 0) {
      const left = Math.max(0, 1 - dmg / hp), a = $('hpFill'), b = $('hpLag');
      a.className = b.className = ''; a.style.transform = `scaleX(${left})`; b.style.transform = `scaleX(${Math.max(0, 1 - before / hp)})`;
      void b.offsetWidth; b.className = 'drain'; b.style.transform = `scaleX(${left})`; hpText(Math.max(0, hp - dmg), hp);
    }
    let healOff = 0;
    function hpHeal() { const a = $('hpFill'), b = $('hpLag'); a.className = 'heal'; b.className = ''; a.style.transform = b.style.transform = 'scaleX(1)'; hpText(foeMax, foeMax); clearTimeout(healOff); healOff = setTimeout(() => (a.className = ''), 300); }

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
    function tick({ aim, auto, bench, craft, sure, inspect, attack, way, place }) {
      const walk = !bench && !craft, ask = walk && !touch() && !auto && !inspect, menu = bench || craft || isOpen();
      $('foe').classList.toggle('on', walk && aim.foe);
      $('cross').hidden = !walk; $('cross').className = aim.foe ? 'foe' : aim.use !== null ? 'use' : '';
      document.body.classList.toggle('look', !!inspect);
      hide('auto', !touch() || menu || S.stage < 3); for (const id in nav) nav[id].setAttribute('aria-current', id === place);
      hide('look', menu || !S.hand); $('look').setAttribute('aria-pressed', !!inspect);
      hide('bHit', menu || !S.hand); $('bHit').classList.toggle('on', attack);
      hide('way', menu || !way || touch()); $('way').classList.toggle('right', way < 0);
      hide('info', !inspect); if (inspect) put($('info'), infoHTML());
      let h = '';
      if (ask && aim.use === 'anvil') h = `<div class="acts">${btn('KeyF', '검 제작, 강화', 'data-do="use"')}</div>`;
      else if (ask && aim.use === 'furnace') { const v = L.meltValue(S.hand, L.mods(S.skills)); h = `<p><b>${esc(title(S.hand))}</b><b>+${S.hand.lv}</b></p><div class="acts">${btn('KeyF', `${sure ? '정말 녹이기' : '녹이기'}${v ? ` +${f(v)} 골드` : ''}`, `data-do="use" class="${sure ? 'go' : ''}"`)}</div>`; }
      else if (ask && aim.use !== null) {
        const i = aim.use, sw = S.rack[i], m = L.mods(S.skills);
        if (sw) h = `<p><b>${esc(title(sw))}</b><b>+${sw.lv}</b></p><p class="muted">공격력 ${f(L.attack(sw, m))}</p><div class="acts">${btn('KeyF', S.hand ? '바꿔 들기' : '손에 들기', 'data-do="use"')}</div>`;
        else if (S.hand) h = `<div class="acts">${btn('KeyF', '걸어 두기', 'data-do="use"')}</div>`;
      }
      put($('prompt'), h); hide('prompt', !h);
    }
    $('info').addEventListener('click', (e) => { if (e.target.closest('button')) act.inspect(); });
    $('prompt').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; FX.Sound.wake(); act[b.dataset.do](); b.blur(); });

    const spec = (m, sw) => [['치명타 확률', pct(L.critOf(sw, m))], ['치명타 데미지', pct(L.critXOf(m, sw))], ['공격', `${L.SHAPE[sw.shape].move.name} ${pct(L.blowOf(sw, m))}${L.hitsOf(sw, m) > 1 ? ` × ${L.hitsOf(sw, m)}` : ''}`]];
    const dl = (rows) => `<dl>${rows.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('')}</dl>`;

    // ── 무기 정보창 (살펴보기) ──
    function infoHTML() {
      const sw = S.hand; if (!sw) return '';
      const m = L.mods(S.skills), a = L.attack(sw, m), sh = L.SHAPE[sw.shape], max = sw.lv >= L.MAX_LV;
      return `<h2><span>${esc(title(sw))}</span><span>+${sw.lv}</span></h2><p class="muted">${esc(sw.grade)}, ${L.material(sw.mat).name} ${sh.name}</p><p class="atk"><small>공격력</small>${f(a)}</p>
        ${dl([...spec(m, sw), ['품질', pct(sw.q)], ['공격 속도', L.speedOf(sw, m).toFixed(2)]])}${dl([[max ? '최고 강화' : `+${sw.lv + 1} 성공 확률`, max ? '+20' : pct(L.enhOdds(sw, m).ok)]])}
        <button type="button" class="close">${kbd('KeyR')}닫기</button>`;
    }

    // ── 모루 메뉴: 본문과, 화면 아래 가운데에 놓일 동작 버튼 ──
    function upHTML() {
      const sw = L.held(S);
      if (!sw) return ['<p class="muted">손에 든 검이 없다.</p>', touch() ? btn('KeyG', '무기 고르기', 'data-do="go" data-v="bag"') : ''];
      const m = L.mods(S.skills), a = L.attack(sw, m);
      let up, acts = '';
      if (sw.lv >= L.MAX_LV) up = '<section><h2>최고 강화 +20</h2></section>';
      else {
        const o = L.enhOdds(sw, m), cost = L.enhCost(sw, m), sc = L.enhCost(sw, m, true), risky = o.drop + o.brk > 0;
        const cells = [['ok', '성공', o.ok], ...(o.drop ? [['down', `하락 (+${sw.lv - 1})`, o.drop]] : []), ...(o.stay || !o.drop ? [['stay', '유지', o.stay]] : []), ['brk', '파괴 (+0)', o.brk]];
        up = `<section><h2><span>+${sw.lv} → +${sw.lv + 1}</span><small>공격력 +${f(L.attack({ ...sw, lv: sw.lv + 1 }, m) - a)}</small></h2>
          <dl class="odds n${cells.length}">${cells.map(([c, n, p]) => `<div class="${c}${p ? '' : ' none'}"><dt>${n}</dt><dd>${pct(p)}</dd></div>`).join('')}</dl>
          <div class="track">${cells.map(([c, , p]) => `<i class="${c}" style="width:${p * 100}%"></i>`).join('')}</div></section>`;
        acts = btn('KeyF', '강화', `class="go" data-do="enh" ${S.gold < cost ? 'disabled' : ''}`, `<small>${f(cost)} 골드</small>`)
          + (risky ? btn('KeyG', '안전 강화', `data-do="safe" ${S.gold < sc ? 'disabled' : ''}`, `<small>${f(sc)} 골드</small><small>하락·파괴 0%</small>`) : '');
      }
      const own = S.known, nc = costOf(own + 1), np = Math.min(1, S.gold / nc), seen = L.matOpen(S, own + 1);
      const next = `<section><h2><span><small>다음 재료</small> ${seen ? L.material(own + 1).name : '???'}</span><small>${seen ? `${f(nc)} 골드` : '스킬트리에서 해금'}</small></h2>${seen ? `<div class="track"><i class="gold" style="width:${np * 100}%"></i></div>` : ''}</section>`;
      return [`<div class="split"><section><div class="mine"><img src="${thumb(sw)}" alt=""><h2><span>${esc(title(sw))}</span><span>+${sw.lv}</span></h2>
        <p class="atk"><small>공격력</small>${f(a)}</p>${dl(spec(m, sw).slice(0, 2))}</div></section><div>${up}${next}</div></div>`, acts];
    }
    // ── 검 제작: 재료를 먼저 고르고, 그다음에 형태를 고른다 ──
    let step = 'mat';
    const steps = () => `<div class="steps">${[['mat', '재료'], ['shape', '형태']].map(([id, n], i) => `<button type="button" data-do="step" data-v="${id}" aria-pressed="${id === step}"><i>${i + 1}</i>${n}</button>`).join('')}</div>`;
    // 재료와 형태는 옆으로 넘기는 한 줄(캐러셀)로 늘어서고, 가운데 온 것이 고른 것이다
    // 재료는 낮은 것부터. 스킬트리에서 연 재료만 드러난다
    const CHEV = '<svg class="chev" viewBox="0 0 16 72" aria-hidden="true"><path d="M3 5 13 36 3 67"/></svg>';
    const beltLen = () => (step === 'shape' ? L.SHAPES.length : Math.max(L.KINDS, S.known + 5)), can = (t) => L.matOpen(S, t) && costOf(t) <= S.gold, form = () => L.SHAPES[pickForm];
    const reel = (cards, cls, gap) => `<div class="reel ${cls}"><div class="belt">${cards.join(gap)}</div></div>`;
    const mats = () => reel(Array.from({ length: beltLen() }, (_, t) => {
      const c = costOf(t), at = `type="button" data-do="mat" data-v="${t}"`;
      return L.matOpen(S, t) ? `<button ${at}><img src="${thumb({ mat: t, shape: 'great' })}" alt="" draggable="false"><span>${L.material(t).name}</span><em>${c ? f(c) + ' 골드' : '무료'}</em><small>공격력 ${f(L.matBase(t))}</small>${c > S.gold ? '<b>골드 부족</b>' : ''}</button>`
        : `<button ${at} class="lock"><img src="${thumb({ mat: 0, shape: 'great' })}" alt="" draggable="false"><span>???</span><b>스킬트리에서 해금</b></button>`;
    }), '', CHEV);
    // 형태 자체의 값이다. 스킬은 뺐다
    const formStats = (s) => `<dl><dt>공격력</dt><dd>${pct(s.atk)}</dd><dt>공격 속도</dt><dd>${(1 / s.move.time).toFixed(1)}</dd><dt>치명타</dt><dd>${pct(s.move.sure ? 1 : s.crit)}</dd></dl><p><b>${s.move.name} ${pct(s.move.x)}${s.move.hits > 1 ? ` × ${s.move.hits}` : ''}</b>${s.move.desc}</p>`;
    const forms = () => reel(L.SHAPES.map((s, i) => { const open = L.shapeOpen(S, s.id); return `<button type="button" data-do="shape" data-v="${i}" class="${open ? '' : 'shut'}"><img src="${thumb({ mat: pickMat, shape: s.id })}" alt="" draggable="false"><span>${s.name}</span>${formStats(s)}${open ? '' : '<b>스킬트리에서 해금</b>'}</button>`; }), 'wide', '');
    // 고른 것을 가운데로 민다
    const picked = () => (step === 'shape' ? pickForm : pickMat);
    function center() {
      const belt = $('body').querySelector('.belt'); if (!belt) return;
      belt.style.setProperty('--i', picked()); belt.style.setProperty('--d', '0px');
      for (const b of belt.querySelectorAll('button')) b.setAttribute('aria-pressed', +b.dataset.v === picked());
      $('body').querySelector('.steps [data-v=shape]').disabled = !can(pickMat);
    }
    function pick(t) { t = Math.max(0, Math.min(beltLen() - 1, t)); if (t === picked()) return center(); if (step === 'shape') pickForm = t; else pickMat = t; FX.Sound.click(); panel(); }
    const slide = (code) => { const n = { KeyA: -1, KeyD: 1 }[code]; if (!n || !$('body').querySelector('.reel')) return false; pick(picked() + n); return true; };
    // 끌어서 넘기기와 휠
    let drag = null, slid = false, wheelT = 0;
    $('body').addEventListener('pointerdown', (e) => { slid = false; const r = e.target.closest('.reel'); if (r && !e.button) drag = { id: e.pointerId, x: e.clientX, d: 0, belt: r.firstElementChild }; });
    addEventListener('pointermove', (e) => { if (!drag || e.pointerId !== drag.id) return; drag.d = e.clientX - drag.x; if (Math.abs(drag.d) > 6) slid = true; if (slid) { drag.belt.classList.add('held'); drag.belt.style.setProperty('--d', drag.d + 'px'); } });
    for (const end of ['pointerup', 'pointercancel']) addEventListener(end, (e) => {
      if (!drag || e.pointerId !== drag.id) return; const { d, belt } = drag; drag = null; if (!slid) return;
      const [a, b] = belt.querySelectorAll('button'), n = d / (b.offsetLeft - a.offsetLeft); void belt.offsetWidth; belt.classList.remove('held');
      pick(picked() - (Math.round(n) || (Math.abs(d) > 30 ? Math.sign(d) : 0)));
    });
    $('body').addEventListener('wheel', (e) => { if (!e.target.closest('.reel')) return; e.preventDefault(); const d = e.deltaX || e.deltaY, t = performance.now(); if (Math.abs(d) < 4 || t - wheelT < 110) return; wheelT = t; pick(picked() + Math.sign(d)); }, { passive: false });

    function makeHTML() {
      const m = L.mods(S.skills), room = L.hasRoom(S); if (step === 'shape' && !can(pickMat)) step = 'mat';
      const c = costOf(pickMat), cost = c ? f(c) + ' 골드' : '무료', name = L.material(pickMat).name, shut = !L.matOpen(S, pickMat) && L.SKILLS.find((k) => k.mats && !L.rankOf(S, k.id));
      if (step === 'mat') {
        const why = can(pickMat) ? `${name}, ${cost}` : '골드 부족';
        return [`${steps()}<section>${mats()}<p class="muted hint pc">${kbd('KeyA')}${kbd('KeyD')}재료 넘기기</p></section>`,
          shut ? toTree(shut) : btn('KeyF', '형태 고르기', `class="go" data-do="step" data-v="shape" ${can(pickMat) ? '' : 'disabled'}`, `<small>${why}</small>`)];
      }
      const at = (q) => L.attack({ mat: pickMat, shape: form().id, q, lv: m.head }, m);
      return [`${steps()}<section>${forms()}<p class="muted hint pc">${kbd('KeyA')}${kbd('KeyD')}형태 넘기기</p></section>`,
        btn('KeyG', '재료 바꾸기', 'data-do="step" data-v="mat"', `<small>${name}</small>`) + (!L.shapeOpen(S, form().id) ? toTree(L.SKILL[form().id]) : btn('KeyF', '제작하기', `class="go" data-do="craft" ${room ? '' : 'disabled'}`, `<small>${room ? `${form().name}, ${cost}` : touch() ? '무기 칸이 가득 찼다' : '거치대가 가득 찼다'}</small>${room ? `<small>공격력 ${f(at(L.qualityOf(Array(L.HITS).fill(0.1), m)))} ~ ${f(at(L.qualityOf(Array(L.HITS).fill(1), m)))}</small>` : ''}`))];
    }
    const toTree = (k) => btn('KeyF', '스킬트리 열기', `class="go" data-do="tree" data-v="${k.id}"`, `<small>${k.name} 필요</small>`);

    // ── 무기 창 (모바일): 가진 검을 한자리에서 보고 바꿔 들거나 분해한다 ──
    let pickBag = -1, scrapSure = null; // -1은 손에 든 검, 0부터는 거치대 칸
    const inBag = (i) => (i < 0 ? S.hand : S.rack[i]);
    function bagHTML() {
      const m = L.mods(S.skills), all = [-1, ...S.rack.keys()]; if (!inBag(pickBag)) pickBag = all.find(inBag) ?? -1;
      const sw = inBag(pickBag), cells = all.map((i) => { const w = inBag(i), tag = i < 0 ? '<i>손에 든 검</i>' : ''; return `<button type="button" data-do="slot" data-v="${i}" aria-pressed="${!!w && i === pickBag}" ${w ? '' : 'disabled'}>${tag}${w ? `<img src="${thumb(w)}" alt=""><span>+${w.lv}</span><small>${f(L.attack(w, m))}</small>` : '<small>빈칸</small>'}</button>`; }).join('');
      if (!sw) return [`<div class="bag">${cells}</div><p class="muted">가진 검이 없다.</p>`, ''];
      const now = S.hand && pickBag >= 0 ? L.attack(sw, m) - L.attack(S.hand, m) : 0, v = L.meltValue(sw, m), sure = scrapSure === sw.id;
      return [`<div class="bag">${cells}</div><section class="mine"><h2><span>${esc(title(sw))}</span><span>+${sw.lv}</span></h2><p class="atk"><small>공격력</small>${f(L.attack(sw, m))}${now ? `<small class="${now > 0 ? 'up' : 'down'}">${now > 0 ? '+' : '-'}${f(Math.abs(now))}</small>` : ''}</p>${dl([...spec(m, sw), ['품질', pct(sw.q)], ['공격 속도', L.speedOf(sw, m).toFixed(2)]])}</section>`,
        btn('KeyG', sure ? '정말 분해' : '분해', 'data-do="scrap"', `<small>${v ? `+${f(v)} 골드` : '골드 없음'}</small>`) + btn('KeyF', pickBag < 0 ? '들고 있음' : '들기', `class="go" data-do="hold" ${pickBag < 0 ? 'disabled' : ''}`)];
    }
    function panel() {
      if (!S || $('panel').hidden) { put($('acts'), ''); hide('acts', true); return; }
      for (const t of ['up', 'make']) $('tab-' + t).setAttribute('aria-selected', t === tab);
      $('tab-make').classList.toggle('lit', newMaterial() && tab !== 'make');
      const [h, acts] = tab === 'up' ? upHTML() : tab === 'bag' ? bagHTML() : makeHTML();
      put($('acts'), acts); hide('acts', !acts);
      if (h !== lastBody) { lastBody = h; const b = $('body'), y = b.scrollTop; b.innerHTML = h; b.scrollTop = y; }
      if (tab === 'make') center();
    }
    function show(t) { tab = t; lastBody = ''; step = 'mat'; scrapSure = null; if (t === 'make') pickMat = aimMat(); if (t === 'bag') pickBag = -1; panel(); $('body').scrollTop = 0; }
    function go(to) { if (step === to || (to === 'shape' && !can(pickMat))) return; step = to; lastBody = ''; panel(); $('body').scrollTop = 0; }
    for (const id of ['panel', 'acts']) $(id).addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b || b.disabled || (slid && b.closest('.reel'))) return;
      FX.Sound.wake(); const d = b.dataset.do, v = b.dataset.v;
      if (d === 'leave') return act.leave();
      if (d === 'enh' || d === 'safe') return act.enhance(d === 'safe');
      if (d === 'craft') return act.craft(pickMat, form().id);
      if (d === 'tree') return act.skills(v);
      if (d === 'hold') { const i = pickBag; pickBag = -1; return act.hold(i); }
      if (d === 'scrap') { const w = inBag(pickBag); if (scrapSure !== w.id) { scrapSure = w.id; FX.Sound.click(); return panel(); } scrapSure = null; return act.scrap(pickBag); }
      if (d === 'go') return act.go(v);
      if ((d === 'mat' || d === 'shape') && +v !== picked()) return pick(+v);
      FX.Sound.click();
      if (d === 'tab') show(v); else if (d === 'mat') go('shape'); else if (d === 'step') go(v); else if (d === 'slot') { pickBag = +v; scrapSure = null; panel(); }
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
    function auto(on) { $('auto').setAttribute('aria-pressed', on); put($('auto'), `자동 베기 ${on ? '끄기' : '켜기'}`); }
    put($('tabs'), '메뉴' + kbd('Tab')); put($('grab'), `${kbd('Mouse')}시점 조작`); put($('bHit'), '공격' + kbd('Mouse')); put($('look'), '무기 살펴보기' + kbd('KeyR'));
    put($('forgeHit'), `<span>내려치기${kbd('KeyF')}</span>`); put($('forgeQuit'), `<span>그만두기${kbd('Escape')}</span>`);
    put($('leave'), '닫기' + kbd('Escape'));
    if (!touch()) document.body.insertBefore($('purse'), $('nav')); // PC에서는 골드/레벨 창이 메뉴에 가리지 않고 늘 왼쪽 아래에 있다
    for (const [id, run] of [['auto', act.auto], ['skill', () => act.skills()], ['tMenu', act.pause], ['tabs', () => act.menu()], ['look', act.inspect]]) $(id).onclick = (e) => { FX.Sound.wake(); e.currentTarget.blur(); run(); };

    // ── 모바일 내비게이션 바. 가운데는 허수아비 앞으로, 나머지는 그 메뉴를 쓰는 자리로 간다 ──
    const icon = (d, box = 24) => `<svg viewBox="0 0 ${box} ${box}" aria-hidden="true"><path d="${d}"/></svg>`;
    const NAV = [['make', '검 제작', icon('M13 4l7 7-3 3-7-7zM11.500 8.500 3.500 16.500l4 4 8-8')], ['up', '강화', icon('M6 12l6-6 6 6M6 19l6-6 6 6')], ['foe', '', '<svg viewBox="0 0 48 48" aria-hidden="true"><path class="blade" d="M39 6l1 7-20 20-5-5z"/><path d="M11 25l12 12M15 33l-7 7M5 22C7 13 13 7 22 5M28 43c8-2 14-8 16-17"/></svg>'], ['bag', '무기', icon('M20 3v5L10 18l-3-3L17 4zM5 13l6 6M7.500 16.500 4 20')], ['skill', '스킬', icon('M12 3.500a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5zM5.500 16a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5zM18.500 16a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5zM12 8.500v4M5.500 16v-3.500h13V16')]];
    $('nav').innerHTML = NAV.map(([id, name, pic]) => `<button type="button" data-v="${id}" ${name ? '' : 'aria-label="허수아비 앞으로"'}>${pic}${name ? `<span>${name}</span>` : ''}</button>`).join('');
    const nav = Object.fromEntries([...$('nav').children].map((b) => [b.dataset.v, b]));
    $('nav').onclick = (e) => { const b = e.target.closest('button'); if (b) { FX.Sound.wake(); b.blur(); act.go(b.dataset.v); } };

    // ── 창 ──
    // out: 창 밖을 눌러도 Esc를 누른 것처럼 닫힌다. 때리던 중에 뜬 창이 바로 닫히지 않게 잠깐은 듣지 않는다
    let onEsc = null, out = false, born = 0, onBack = false; // onEsc: Esc를 누르면 할 일
    $('modal').addEventListener('pointerdown', (e) => { onBack = e.target === e.currentTarget; });
    $('modal').addEventListener('click', (e) => { if (out && onBack && e.target === e.currentTarget && performance.now() - born > 700) { FX.Sound.click(); escape(); } });
    function modal(html, opt = {}) {
      $('modal').hidden = false; $('modal').className = opt.cls || ''; $('sheet').innerHTML = html; onEsc = opt.esc || null; out = !!opt.out; born = performance.now();
      $('sheet').onclick = (e) => { const b = e.target.closest('button'); if (b && !b.disabled) opt.pick?.(b.dataset.v, b); };
    }
    const escape = () => onEsc?.();
    const close = () => { $('modal').hidden = true; $('sheet').innerHTML = ''; };
    const isOpen = () => !$('modal').hidden;

    // ── 스킬트리. PC에서는 메뉴의 탭으로, 모바일에서는 창 하나로 나온다 ──
    // 마우스는 마디에 올리기만 해도 말풍선이 뜬다. 마디와 말풍선 둘레를 벗어나면 닫히고, 그 안에서도 다른 마디에 올라가면 그리로 바뀐다. 터치는 눌러서 연다
    let sel = null, redraw = null, sure = false; // sel: 말풍선이 떠 있는 스킬, sure: 초기화를 한 번 눌렀다
    const dpText = () => `<b class="dp">DP ${S.dp}</b>`;
    function woods(id) { // id: 이 스킬을 골라 둔 채로 연다
      sel = id || null; sure = false; const el = $('sheet').querySelector('.woods'), o = { thumb, btn, form: formStats }; Tree.mount(el);
      let inside = false; // 마우스가 말풍선의 영역에 들어온 적이 있는가. 밖에서 열린 말풍선은 한 번 들어왔다 나가야 닫힌다
      const pick = (v) => { inside = !!v; if (v === sel) return; sel = v; Tree.pick(S, sel, o); };
      redraw = () => {
        Tree.draw(S, sel, o); for (const b of $('sheet').querySelectorAll('.dp')) b.outerHTML = dpText();
        const n = L.wipeGain(S), c = L.wipeCost(S); el.querySelector('.wipe')?.remove(); if (n) el.insertAdjacentHTML('beforeend', btn('KeyR', sure ? '정말 초기화' : '스킬 초기화', `class="wipe" data-v="wipe" ${S.gold < c ? 'disabled' : ''}`, `<small>DP +${n}, ${f(c)} 골드 사용</small>`));
      };
      if (id) Tree.center(id); redraw();
      el.onpointermove = (e) => {
        if (e.pointerType !== 'mouse' || Tree.held()) return; const b = e.target.closest('.node');
        if (b) pick(b.dataset.v); else if (sel && Tree.near(e.clientX, e.clientY)) inside = true; else if (inside) pick(null);
      };
      el.onpointerleave = (e) => { if (e.pointerType === 'mouse' && inside && !Tree.held()) pick(null); };
      el.onclick = (e) => {
        if (Tree.slid()) return e.stopPropagation(); if (e.target.closest('.tip, .wipe')) return;
        const b = e.target.closest('.node'); if (!b && !sel) return; e.stopPropagation(); if (e.pointerType === 'mouse') { if (b) pick(b.dataset.v); return; }
        FX.Sound.click(); pick(!b || b.dataset.v === sel ? null : b.dataset.v);
      };
    }
    function wipe() { FX.Sound.click(); if (sure) act.wipe(); sure = !sure; redraw(); }
    const learn = () => { sure = false; act.learn(sel); redraw(); };
    function skillModal(done, id) {
      const shut = () => { redraw = null; close(); done(); };
      modal(`<header><h2 id="modalTitle">스킬트리</h2>${dpText()}${btn('KeyK', '닫기', 'data-v="x"')}</header><div class="woods"></div>`, { cls: 'tree', out: true, esc: shut, pick: (v) => { if (v === 'x') shut(); else if (v === 'learn') learn(); else if (v === 'wipe') wipe(); } });
      woods(id);
    }
    addEventListener('resize', () => redraw?.());

    // ── PC의 메뉴: 기록, 스킬트리, 조작법, 옵션을 탭으로 오간다 ──
    const PAGES = [['stats', '기록'], ['skill', '스킬트리'], ['keys', '조작법'], ['opts', '옵션']]; let page = 'skill', turnPage = null;
    function menuModal(resume, reset, want, id) {
      const shut = () => { redraw = turnPage = null; close(); resume(); };
      const open = (p, at) => {
        page = p; redraw = null;
        $('sheet').innerHTML = `<header><nav role="tablist">${kbd('KeyQ')}${PAGES.map(([v, n]) => `<button type="button" role="tab" data-v="tab:${v}" aria-selected="${v === p}" ${v === p ? 'id="modalTitle"' : ''}>${n}${v === 'skill' && (S.dp || p === 'skill') ? dpText() : ''}</button>`).join('')}${kbd('KeyE')}</nav>${btn('Escape', '닫기', 'data-v="x"')}</header>${p === 'skill' ? '<div class="woods"></div>' : `<div class="page">${{ stats: () => statRows() + learned(), keys: () => `<div class="howto">${CONTROLS}</div>`, opts: optsHTML }[p]()}</div>`}`;
        if (p === 'skill') woods(at); if (p === 'opts') optsWire();
      };
      modal('', { cls: 'tree book', out: true, esc: shut, pick: (v, b) => {
        if (v === 'x') shut(); else if (v === 'learn') learn(); else if (v === 'wipe') wipe(); else if (v.startsWith('tab:')) { FX.Sound.click(); open(v.slice(4)); } else if (v === 'mute') { act.mute(); open('opts'); }
        else if (v === 'reset') { if (b.dataset.sure) { redraw = turnPage = null; close(); reset(); } else { b.dataset.sure = 1; b.innerHTML = `<span>정말 전부 지우기${kbd('Delete')}</span>`; } }
      } });
      turnPage = (n) => { FX.Sound.click(); const i = PAGES.findIndex(([v]) => v === page); open(PAGES[(i + n + PAGES.length) % PAGES.length][0]); };
      open(want || page, id);
    }
    const toSkills = () => (page === 'skill' ? escape() : turnPage(1 - PAGES.findIndex(([v]) => v === page))); // K: 스킬트리 탭으로, 이미 거기면 닫는다
    // 옵션
    const SLIDES = [['vol', '소리 크기', 0, 1, 0.05], ['sens', '시점 감도', 0.2, 3, 0.01, true]], cent = (v) => Math.round(v * 100); // 마지막 true: 숫자를 직접 적는 칸이 붙는다
    const optsHTML = () => `<div class="opts">${btn('KeyM', S.opts.mute ? '소리 꺼짐' : '소리 켜짐', 'data-v="mute"')}${SLIDES.map(([k, n, lo, hi, step, typed]) => `<label><span>${n}</span><input type="range" min="${lo}" max="${hi}" step="${step}" value="${S.opts[k]}" data-o="${k}" aria-label="${n}">${typed ? `<b><input type="number" inputmode="numeric" min="${cent(lo)}" max="${cent(hi)}" step="1" value="${cent(S.opts[k])}" aria-label="${n} 숫자 입력">%</b>` : `<b>${cent(S.opts[k])}%</b>`}</label>`).join('')}<hr>${btn('Delete', '처음부터 다시', 'data-v="reset"')}<p class="muted">진행 상황은 이 브라우저에만 저장된다.</p></div>`;
    function optsWire() {
      for (const i of $('sheet').querySelectorAll('[data-o]')) {
        const out = i.nextElementSibling, box = out.querySelector('input'), k = i.dataset.o;
        i.oninput = () => { if (box) box.value = cent(i.value); else out.textContent = cent(i.value) + '%'; act.option(k, +i.value); };
        i.onchange = () => { i.blur(); FX.Sound.click(); };
        if (!box) continue;
        // 적는 동안에는 범위 안의 수만 바로 적용하고, 다 적으면 범위에 맞춰 고친다. 비워 두면 쓰던 값으로 돌아간다
        const set = (n) => { i.value = n / 100; act.option(k, n / 100); };
        box.onfocus = () => box.select();
        box.oninput = () => { const n = Math.round(box.value); if (box.value !== '' && n >= +box.min && n <= +box.max) set(n); };
        box.onchange = () => { if (box.value !== '') set(Math.min(+box.max, Math.max(+box.min, Math.round(box.value)))); };
        box.onblur = () => { box.value = cent(S.opts[k]); };
        box.onkeydown = (e) => { if (e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Escape') { e.preventDefault(); e.stopPropagation(); box.blur(); } };
      }
    }
    // Q, E: 앞에 나온 메뉴의 탭을 옆으로 넘긴다
    function turn(n) {
      if (turnPage) turnPage(n); else if (!isOpen() && !$('panel').hidden && $('forge').hidden && !touch()) { FX.Sound.click(); show(tab === 'make' ? 'up' : 'make'); } else return false;
      return true;
    }
    function swordModal(sw, done) {
      const m = L.mods(S.skills);
      modal(`<h2 id="modalTitle">${esc(sw.grade)} ${L.material(sw.mat).name} ${L.SHAPE[sw.shape].name}</h2><p>공격력 <b class="big">${f(L.attack(sw, m))}</b> <span class="muted">품질 ${pct(sw.q)}</span></p>
        <label for="swordName">검 이름</label><input id="swordName" maxlength="16" autocomplete="off" value="${esc(title(sw))}"><div class="row">${btn('Enter', '이 검을 든다', 'class="go"')}</div>`, { cls: 'low', pick: () => fin(), esc: () => fin() });
      const inp = $('swordName'); if (!document.body.classList.contains('touch')) { inp.focus({ preventScroll: true }); inp.select(); }
      function fin() { const n = inp.value.trim(); close(); done(n); }
      inp.onkeydown = (e) => { e.stopPropagation(); if ((e.key === 'Enter' || e.key === 'Escape') && !e.isComposing) { e.preventDefault(); fin(); } };
    }
    const span = (s) => { const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60; return (h ? h + '시간 ' : '') + m + '분 ' + Math.floor(s % 60) + '초'; };
    const num = (n) => n.toLocaleString('en-US');
    const statRows = () => { const t = S.stats; return `<dl><dt>썬 허수아비</dt><dd>${num(S.stage - 1)}</dd><dt>가장 센 한 방</dt><dd>${f(t.top)}</dd><dt>때린 횟수</dt><dd>${num(t.swings)}</dd><dt>제작한 검</dt><dd>${t.crafted}</dd><dt>강화</dt><dd>${num(t.enh)} <span class="muted">(실패 ${num(t.fails)}, 파괴 ${num(t.breaks)})</span></dd><dt>얻은 DP</dt><dd>${num(t.dp)}</dd><dt>사용한 골드</dt><dd>${f(S.spent)}</dd><dt>훈련한 시간</dt><dd>${span(t.time)}</dd></dl>`; };
    // 배운 스킬 가운데 값을 올려 주는 것들
    const learned = () => { const l = L.SKILLS.filter((k) => S.skills[k.id] && k.stat).map((k) => `<li><b>${k.name} ${S.skills[k.id]}레벨</b>${k.stat} ${Tree.say(k, S.skills[k.id])}</li>`).join(''); return l ? `<h3>배운 스킬</h3><ul class="perks">${l}</ul>` : ''; };
    // 모바일의 일시정지 메뉴와 그 안의 기록
    function pauseModal(resume, reset) {
      const mute = () => `${S.opts.mute ? '소리 꺼짐' : '소리 켜짐'}${kbd('KeyM')}`, back = () => { close(); resume(); };
      modal(`<h2 id="modalTitle">일시정지</h2><div class="list">${btn('Escape', '계속하기', 'class="go" data-v="resume"')}${btn('Tab', '기록', 'data-v="stats"')}${btn('KeyM', '', 'data-v="mute"')}</div>
`, {
        out: true, esc: back, pick: (v, b) => { if (v === 'resume') back(); else if (v === 'stats') statsModal(back, reset, () => pauseModal(resume, reset)); else { act.mute(); b.innerHTML = `<span>${mute()}</span>`; } } });
      $('sheet').querySelector('[data-v=mute]').innerHTML = `<span>${mute()}</span>`;
    }
    function statsModal(resume, reset, back) {
      modal(`<h2 id="modalTitle">기록</h2>${statRows()}${learned()}
        <p class="muted">진행 상황은 이 브라우저에만 저장된다.</p><div class="row">${btn('Delete', '처음부터 다시', 'data-v="reset"')}${btn('Tab', '뒤로', 'class="go" data-v="x"')}</div>`, {
        out: true, esc: () => { close(); resume(); }, pick: (v, b) => { if (v !== 'reset') return back(); if (b.dataset.sure) { close(); reset(); } else { b.dataset.sure = 1; b.innerHTML = `<span>정말 전부 지우기${kbd('Delete')}</span>`; } } });
    }
    function endModal(done) {
      modal(`<h2 id="modalTitle">대장 태양 허수아비를 한칼에 썰었다</h2><p>이 너머에는 공허 허수아비가 끝없이 서 있다.</p>${statRows()}<div class="row">${btn('Enter', '공허로 나아가기', 'class="go"')}</div>`, { pick: () => { close(); done(); }, esc: () => { close(); done(); } });
    }

    // 지금 앞에 나온 화면에서 이 단축키가 붙은 버튼
    function hotkey(code) {
      const at = isOpen() ? ['#sheet'] : !$('forge').hidden ? ['#forge'] : !$('panel').hidden ? ['#panel', '#hud', '#purse'] : ['#hud', '#purse'];
      for (const q of at) for (const b of document.querySelectorAll(`${q} [data-key="${code}"]`)) if (!b.disabled && b.getClientRects().length) return b;
      return null;
    }

    return {
      kbd, set(s) { S = s; shownGold = s.gold; lastBody = ''; tab = 'up'; pickForm = 0; sel = redraw = turnPage = null; Tree.forget(); close(); forge(false); },
      refresh() { purse(); panel(); }, foe, shown: () => foeStage, hpHit, hpHeal, call, number, place, tick, panel, show, slide, tickGold, newMaterial,
      forge, beat, pips, auto, skillModal, menuModal, toSkills, turn, treeOpen: () => !!redraw, menuOpen: () => !!turnPage, tab: () => tab, swordModal, pauseModal, endModal, isOpen, escape, hotkey,
    };
  }
  return { create };
})();
