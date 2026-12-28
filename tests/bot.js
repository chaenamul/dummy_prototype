// 브라우저 콘솔용 자동 조작 도우미. 게임에는 포함되지 않는다.
//   await import('/tests/bot.js')  →  await bot.cut()
window.bot = {
  log: [], running: false,
  sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
  wait: (f, ms = 9000) => new Promise((r) => { const t = performance.now(); (function k() { if (f()) return r(true); if (performance.now() - t > ms) return r(false); setTimeout(k, 4); })(); }),
  key(code, up = true) { dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true })); if (up) dispatchEvent(new KeyboardEvent('keyup', { code, bubbles: true })); },
  // 그 자리로 옮겨 서서 한 점을 바라본다
  stand(x, z, tx, ty, tz) { const d = Math.hypot(tx - x, tz - z); Game.player.place({ x, z, yaw: Math.atan2(-(tx - x), -(tz - z)), pitch: Math.atan2(ty - 1.62, d) }); return this.sleep(120); },
  duel() { return this.stand(0, 2.6, 0, 1.3, 0); }, // 도전용 앞
  farm(i = 0, d = 1.8) { const o = Game.crowd.list[i]; return this.stand(o.home.x, o.home.z - d, o.home.x, 1.3, o.home.z); }, // i번째 연습용 앞
  // 대장간 안쪽 좌표 (x, z)만큼 떨어진 곳에 서서 그 점을 바라본다
  near(v, x, z) { const t = Game.world.turn, c = Math.cos(t), s = Math.sin(t); return this.stand(v.x + x * c + z * s, v.z + z * c - x * s, v.x, v.y, v.z); },
  async anvil() { await this.near(Game.world.anvil, 0, 1.4); await this.wait(() => Game.aim.use === 'anvil', 1000); this.key('KeyF'); return this.wait(() => Game.bench, 1500); },
  async shop() { const o = Game.world.merchant; await this.stand(o.x + Math.sin(o.yaw) * 2.2, o.z + Math.cos(o.yaw) * 2.2, o.x, 1.3, o.z); await this.wait(() => Game.aim.use === 'shop', 1000); this.key('KeyF'); return this.wait(() => Game.bench === 'shop', 1500); },
  // 한 번 때리고 동작이 끝날 때까지 기다린다.
  async cut() {
    await this.wait(() => Game.act === 'idle');
    Game.press(); Game.release();
    await this.wait(() => Game.act === 'swing', 500); await this.wait(() => Game.act !== 'swing');
  },
  // 창이 가려지면 브라우저가 화면 갱신을 초당 한 번으로 줄인다. 그때 타이머로 대신 돌린다
  awake() { const c = new MessageChannel(), q = []; let due = 0; c.port1.onmessage = () => { const t = performance.now(); if (t < due) return c.port2.postMessage(0); due = t + 15; for (const f of q.splice(0)) f(t); if (q.length) c.port2.postMessage(0); }; window.requestAnimationFrame = (f) => { if (q.push(f) === 1) c.port2.postMessage(0); return 0; }; },
  // 손동작을 여러 순간으로 나눠 한 장에 모은다: bot.sheet((t) => Game.pose('saber', t), [0, 0.1, 0.3])
  sheet(poseAt, times, cols = 4) {
    const { renderer: r, scene, camera } = Game.world, w = r.domElement.width, h = r.domElement.height, c = document.createElement('canvas'), k = 1000 / cols / w; c.width = 1000; c.height = Math.ceil(times.length / cols) * h * k;
    const x = c.getContext('2d'); x.font = '16px sans-serif'; x.fillStyle = '#fff';
    times.forEach((t, i) => { poseAt(t); r.render(scene, camera); const px = (i % cols) * w * k, py = Math.floor(i / cols) * h * k; x.drawImage(r.domElement, px, py, w * k, h * k); x.fillText(t.toFixed(2), px + 8, py + 20); });
    document.querySelector('#sheetImg')?.remove(); const m = new Image(); m.id = 'sheetImg'; m.src = c.toDataURL('image/jpeg'); m.style.cssText = 'position:fixed;left:0;top:0;width:100%;z-index:99;background:#000'; m.onclick = () => m.remove(); document.body.append(m);
  },
  // 도전 단계(stage), 가진 검과 강화({ dagger: 12 }), 든 검, 연습용 등급, 환생한 횟수를 정해 시작한다. one: 연습용을 맨 앞의 하나만 남긴다
  scene({ stage = 1, swords = { wood: 0 }, held = Object.keys(swords).pop(), p = 0, gold = 0, dp = 0, skills = {}, shop = {}, slot = { bet: 0, win: 0, hit: 0 }, births = 0, one = false } = {}) {
    Object.assign(Game.S, { stage, swords: Object.fromEntries(Object.entries(swords).map(([id, lv]) => [id, Math.min(Logic.MAX, lv)])), held, seen: Math.max(...Object.keys(swords).map((id) => Logic.SWORD[id].i)) + 1, farm: { p }, gold, dp, skills: { ...skills }, shop: { ...shop }, slot: { ...slot }, births, seeded: 0, combo: { n: 0, left: 0 } }); Game.begin();
    if (one) Game.crowd.set(p, 1, 1, true); return this.sleep(200);
  },
  // 처음부터 단축키로 플레이한다. bot.log에 새 검을 만들거나 환생할 때마다 기록이 남는다
  async play(speed = 3) {
    this.running = true; this.log = []; const $ = (q) => document.querySelector(q), t0 = performance.now(), L = Logic; let last = '';
    const go = async (place) => { if (Game.bench && Game.bench !== place) { this.key('Escape'); await this.sleep(60); } if (!Game.bench) await (place === 'shop' ? this.shop() : (this.key('KeyT'), this.wait(() => Game.bench, 2000))); await this.wait(() => Game.act === 'idle', 2000); };
    while (this.running) {
      const S = Game.S, m = L.modsOf(S), at = S.births + ':' + Object.keys(S.swords).length; Game.speed = speed;
      if (at !== last) { last = at; this.log.push([at, Math.round((performance.now() - t0) / 1000), JSON.stringify(S.swords), '도전 ' + S.stage, '등급 ' + S.farm.p, 'DP' + S.stats.dp, '썬 수' + S.stats.cut].join(' | ')); }
      if (!$('#modal').hidden) { await this.sleep(150); this.key('Enter'); await this.sleep(150); continue; }
      if (Game.craft || !['idle', 'enhance'].includes(Game.act)) { await this.sleep(16); continue; }
      const nu = L.SWORDS.find((w) => L.ready(S, w.id));
      if (nu && L.craftCost(nu.id, m) <= S.gold) { if (Game.bench) this.key('Escape'); await this.sleep(50); await go('anvil'); this.key('KeyF'); await this.wait(() => Game.craft, 500); continue; }
      const sk = L.SKILLS.find((k) => L.canLearn(S, k)); if (sk) { Game.learn(sk.id); continue; }
      const id = S.held, best = [[L.toMax(L.lvOf(S, id)) ? L.enhCost(id, L.lvOf(S, id), m) * 1.2 : Infinity, 'enh'], [S.farm.p < L.farmTop(S) && L.attack(S) > L.farmHp(S.farm.p) ? L.gradeCost(S.farm.p, m) : Infinity, 'grade']].sort((a, b) => a[0] - b[0])[0];
      if (S.gold >= best[0] && !(nu && best[1] === 'enh')) { await go(best[1] === 'enh' ? 'anvil' : 'shop'); if (best[1] === 'enh') this.key('KeyF'); else $('[data-id=grade] button').click(); await this.sleep(40); continue; }
      if (Game.bench) { this.key('Escape'); await this.sleep(60); }
      if (L.duelRatio(S) >= 1.1 && Game.dummy) await this.duel(); else { const i = Game.crowd.list.findIndex((d) => d.up); if (i < 0) { await this.sleep(16); continue; } await this.farm(i, 1.6); }
      await this.cut();
    }
  },
};
