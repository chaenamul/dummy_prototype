// 게임 규칙과 숫자만 담당한다. 화면(DOM, three.js)은 전혀 모른다.
// 브라우저에서는 window.Logic, Node(tests/balance.js)에서는 module.exports로 쓴다.
(function (root) {
  'use strict';

  // ── 데이터 ────────────────────────────────────────────────
  // 재료 한 단계 = 공격력 1만 배. 허수아비 네 단계(×10⁴)와 맞물린다.
  // tex: sword.js가 칼날 무늬를 고르는 이름, glow: 스스로 빛나는 색
  const MATERIALS = [
    { name: '구리', color: '#d4714a', metal: 1, rough: 0.46, tex: 'patina' },
    { name: '청동', color: '#c0924a', metal: 1, rough: 0.38, tex: 'forged' },
    { name: '무쇠', color: '#7d8288', metal: 1, rough: 0.5, tex: 'forged' },
    { name: '강철', color: '#cfd6dc', metal: 1, rough: 0.24, tex: 'damascus' },
    { name: '은', color: '#f1f3f5', metal: 1, rough: 0.16, tex: 'plain' },
    { name: '흑철', color: '#3a3d45', metal: 1, rough: 0.3, tex: 'damascus' },
    { name: '황금', color: '#ffc74d', metal: 1, rough: 0.2, tex: 'plain' },
    { name: '비취', color: '#4fb286', metal: 0.2, rough: 0.18, tex: 'marble' },
    { name: '수정', color: '#e79ad0', metal: 0.1, rough: 0.06, tex: 'crystal', glow: '#c04c9c', gi: 0.18 },
    { name: '빙정', color: '#a9e4f5', metal: 0.1, rough: 0.08, tex: 'crystal', glow: '#2f9fc4', gi: 0.3 },
    { name: '용암석', color: '#33201c', metal: 0.2, rough: 0.7, tex: 'lava', glow: '#ff5a1f', gi: 1.5 },
    { name: '용뼈', color: '#e9ddc0', metal: 0, rough: 0.55, tex: 'marble', glow: '#8c2f1b', gi: 0.12 },
    { name: '뇌철', color: '#7fa2ff', metal: 0.9, rough: 0.2, tex: 'veins', glow: '#9fd0ff', gi: 1.4 },
    { name: '운석철', color: '#54505e', metal: 1, rough: 0.35, tex: 'veins', glow: '#b45cff', gi: 1.1 },
    { name: '달빛은', color: '#dfe6ff', metal: 0.8, rough: 0.12, tex: 'damascus', glow: '#8ea6ff', gi: 0.5 },
    { name: '태양금', color: '#ffb02e', metal: 0.8, rough: 0.2, tex: 'lava', glow: '#ffd44a', gi: 1.8 },
    { name: '별의 핵', color: '#1b2350', metal: 0.4, rough: 0.2, tex: 'stars', glow: '#dfeaff', gi: 1.8 },
  ];
  const VOID_HUES = ['#6b2cff', '#ff2c6d', '#18c9a3', '#ff8a1f', '#2c8bff'];
  const ROMAN = ['', ' II', ' III', ' IV', ' V', ' VI', ' VII', ' VIII', ' IX', ' X'];
  function material(t) {
    if (t < MATERIALS.length) return MATERIALS[t];
    const k = t - MATERIALS.length;
    return { name: '공허 결정' + (ROMAN[k] ?? ' ' + (k + 1)), color: '#120c1f', metal: 0.5, rough: 0.12, tex: 'stars', glow: VOID_HUES[k % VOID_HUES.length], gi: 2 };
  }

  // atk: 공격력 배율, charge: 기 모으는 시간(초), rec: 휘두르고 거두는 시간, zone: 완벽 구간 [시작, 끝]
  const SHAPES = [
    { id: 'long', name: '장검', atk: 1, charge: 0.8, rec: 0.52, crit: 0.05, critX: 3, zone: [0.72, 0.92], unlock: 1, note: '모자람 없는 기본기' },
    { id: 'dagger', name: '단검', atk: 0.55, charge: 0.36, rec: 0.38, crit: 0.05, critX: 3, zone: [0.62, 0.95], unlock: 2, note: '빨라서 골드벌이에 좋다' },
    { id: 'saber', name: '곡도', atk: 0.85, charge: 0.72, rec: 0.5, crit: 0.25, critX: 3, zone: [0.74, 0.92], unlock: 5, note: '치명타 확률 25%' },
    { id: 'great', name: '대검', atk: 2.2, charge: 1.6, rec: 0.85, crit: 0.05, critX: 3, zone: [0.8, 0.92], unlock: 9, note: '느리지만 한 방이 무겁다' },
    { id: 'rapier', name: '세검', atk: 0.6, charge: 0.66, rec: 0.46, crit: 0.07, critX: 12, zone: [0.76, 0.92], unlock: 13, note: '치명타 확률 7%, 치명타 데미지 1,200%' },
  ];
  const SHAPE = Object.fromEntries(SHAPES.map((s) => [s.id, s]));

  // 레벨이 오를 때마다 하나씩 고르는 비급. 서로 다른 비급끼리는 곱해진다
  const PERKS = [
    { id: 'power', name: '기초 근력', desc: '모든 데미지 +15%' },
    { id: 'crit', name: '약점 읽기', desc: '치명타 확률 +5%', max: 14 },
    { id: 'critx', name: '정밀', desc: '치명타 데미지 +40%' },
    { id: 'perfect', name: '기합', desc: '완벽 베기 데미지 +20%' },
    { id: 'zone', name: '안정된 자세', desc: '완벽 구간 +10%', max: 5 },
    { id: 'speed', name: '발도술', desc: '공격 속도 +5%', max: 5 },
    { id: 'smith', name: '작은 행운', desc: '강화 성공률 +1%', max: 5 },
    { id: 'quality', name: '베테랑', desc: '새로 제작하는 검의 품질 +10%' },
    { id: 'haggle', name: '절약가', desc: '강화 비용 -5%', max: 5 },
    { id: 'gold', name: '측정 수당', desc: '버는 골드 +10%' },
    { id: 'first', name: '초살', desc: '새 허수아비를 처음 벨 때 데미지 +100%', max: 4 },
    { id: 'grudge', name: '펜촉', desc: '열 번째 베기마다 데미지 +100%', max: 4 },
  ];
  const PERK = Object.fromEntries(PERKS.map((p) => [p.id, p]));

  const DUMMIES = ['짚', '통나무', '옹기', '바위', '청동', '무쇠', '강철', '백은', '황금', '비취', '수정', '얼음', '용암', '용비늘', '번개', '달', '태양'];
  const RANKS = ['', '질긴 ', '두 겹 ', '대장 '];

  const MAX_LV = 20;
  const RACK = 5; // 벽 거치대 칸 수
  const GOAL = 67; // 체력 10^68 = 무량대수
  const LAST = 298; // 배정밀도 숫자가 버티는 끝
  const HITS = 5; // 제작 때 두드리는 횟수
  const BASE = 10;
  // 현재 단계 → 다음 단계. 성공·파괴를 뺀 나머지가 실패다
  const ODDS = [1, 0.95, 0.9, 0.85, 0.8, 0.75, 0.7, 0.65, 0.6, 0.55, 0.5, 0.45, 0.4, 0.35, 0.3, 0.25, 0.2, 0.15, 0.1, 0.05];
  const BREAKS = [0, 0, 0, 0, 0, 0, 0, 0.005, 0.01, 0.015, 0.02, 0.03, 0.04, 0.05, 0.06, 0.07, 0.08, 0.1, 0.12, 0.15];
  const DROP_FROM = 7; // 이때부터 실패하면 한 단계 내려간다
  // 안전 강화 값은 일반 강화의 몇 배인가. +7부터 나오고, 되돌릴 것이 많아질수록 비싸진다
  const SAFE = [2, 2.5, 3, 3.5, 4, 5, 6, 8, 10, 15, 20, 30, 50];
  const safeRate = (lv) => SAFE[Math.max(0, lv - DROP_FROM)];

  // ── 계산 ──────────────────────────────────────────────────
  const pow10 = (n) => Number('1e' + n);
  const hpOf = (stage) => pow10(stage + 1);
  const dummyTier = (stage) => Math.floor((stage - 1) / 4);
  const dummyRank = (stage) => (stage - 1) % 4;
  function dummyName(stage) {
    const t = dummyTier(stage);
    return RANKS[dummyRank(stage)] + (DUMMIES[t] || '공허') + ' 허수아비';
  }

  function mods(perks) {
    const n = (id) => Math.min(perks[id] || 0, PERK[id].max || 99);
    return {
      dmg: Math.pow(1.15, n('power')),
      crit: 0.05 * n('crit'),
      critX: 0.4 * n('critx'),
      perfect: 2 + 0.2 * n('perfect'),
      zone: 1 + 0.1 * n('zone'),
      time: 1 / (1 + 0.05 * n('speed')),
      odds: 0.01 * n('smith'),
      quality: Math.pow(1.1, n('quality')),
      cost: Math.pow(0.95, n('haggle')),
      gold: Math.pow(1.1, n('gold')),
      first: 1 + n('first'),
      grudge: 1 + n('grudge'),
    };
  }

  const matBase = (t) => BASE * pow10(4 * t);
  const CAP = 1e300; // 이 위로는 배정밀도가 넘친다
  const attack = (sw, m) => Math.min(CAP, matBase(sw.mat) * SHAPE[sw.shape].atk * sw.q * Math.pow(2, sw.lv) * m.dmg);
  const critOf = (sw, m) => Math.min(0.75, SHAPE[sw.shape].crit + m.crit);
  // 공격 속도: 완벽 구간이 시작되자마자 뗄 때 1초에 휘두르는 횟수
  const speedOf = (sw, m) => { const s = SHAPE[sw.shape]; return 1 / ((s.charge * s.zone[0] + s.rec) * m.time); };
  const critXOf = (sw, m) => SHAPE[sw.shape].critX + m.critX;

  // 값의 크기는 tests/balance.js의 자동 플레이로 맞췄다. 재료값이 수입보다 빨리 올라서
  // 다음 재료로 넘어가기 좋은 강화 단계가 초반 +11에서 후반 +14로 올라간다 (완주 70~80분)
  const climb = (t, g) => Math.pow(g, Math.min(t, 16)) * Math.pow(1.12, Math.max(0, t - 16));
  const two = (x) => { const k = pow10(Math.max(0, Math.floor(Math.log10(x)) - 1)); return Math.round(x / k) * k; }; // 앞 두 자리만 남긴다
  // 재료값: 구리는 언제나 공짜라 막히는 일이 없다
  const matCost = (t) => (t === 0 ? 0 : two(12 * climb(t, 1.4)) * matBase(t));
  const enhCost = (sw, m, safe) => Math.ceil(3 * climb(sw.mat, 1.05) * matBase(sw.mat) * Math.pow(2.2, sw.lv) * m.cost * (safe ? safeRate(sw.lv) : 1));
  // 강화 한 번의 결과 확률: 성공, 파괴, 하락, 유지 (합은 1)
  function enhOdds(sw, m) {
    if (sw.lv >= MAX_LV) return { ok: 0, brk: 0, drop: 0, stay: 1 };
    const brk = BREAKS[sw.lv], ok = Math.min(1 - brk, ODDS[sw.lv] + m.odds), rest = Math.max(0, 1 - ok - brk), down = sw.lv >= DROP_FROM;
    return { ok, brk, drop: down ? rest : 0, stay: down ? 0 : rest };
  }

  // 쓴 골드로 오르는 레벨: 2레벨 1,000, 3레벨 10만, 4레벨 1,000만…
  const needOf = (lv) => (lv < 2 ? 0 : pow10(2 * lv - 1));
  function levelOf(spent) { let l = 1; while (l < 150 && spent >= needOf(l + 1)) l++; return l; }
  const owed = (s) => Math.max(0, levelOf(s.spent) - 1 - s.taken);

  function zoneOf(shapeId, m) {
    const [a, b] = SHAPE[shapeId].zone;
    const mid = (a + b) / 2, half = Math.min(0.24, ((b - a) / 2) * m.zone);
    return [Math.max(0.3, mid - half), Math.min(0.98, mid + half)];
  }
  // 얼마나 모았는지(0~1) → 배율과 판정
  function chargeMult(c, zone, m) {
    if (c >= zone[0] && c <= zone[1]) return { x: m.perfect, kind: 'perfect' };
    if (c > zone[1]) return { x: 1, kind: 'late' };
    return { x: 0.4 + 0.6 * (c / zone[0]), kind: 'early' };
  }

  // 두드린 점수들(각 0~1) → 품질 배율
  function qualityOf(scores, m) {
    const avg = scores.reduce((a, b) => a + b, 0) / scores.length;
    const all = scores.every((s) => s >= 1);
    return +((all ? 2.5 : 0.5 + 1.5 * avg) * m.quality).toFixed(3);
  }
  function gradeOf(scores) {
    const avg = scores.reduce((a, b) => a + b, 0) / scores.length;
    if (scores.every((s) => s >= 1)) return '걸작';
    return avg >= 0.8 ? '명품' : avg >= 0.6 ? '잘 벼린' : avg >= 0.4 ? '수수한' : '조잡한';
  }

  // ── 상태 ──────────────────────────────────────────────────
  function fresh() {
    return {
      v: 2, gold: 0, spent: 0, stage: 1, hand: null, rack: Array(RACK).fill(null), nextId: 1, perks: {}, taken: 0, offer: null,
      first: true, grudge: 0, ended: false,
      stats: { swings: 0, perfects: 0, enh: 0, fails: 0, breaks: 0, crafted: 0, time: 0, top: 0 },
      opts: { mute: false },
    };
  }
  function cleanSword(w) {
    if (!w || !SHAPE[w.shape] || !(w.mat >= 0) || !(w.q > 0) || !(w.lv >= 0)) return null;
    const name = String(w.name || '').slice(0, 16).replace(/^참나무 /, w.mat ? '참나무 ' : '구리 '); // 첫 재료가 참나무이던 때의 이름
    return { id: w.id | 0, name, grade: String(w.grade || ''), mat: w.mat | 0, shape: w.shape, q: +w.q, lv: Math.min(MAX_LV, w.lv | 0) };
  }
  // 저장본을 믿지 않고 모양을 맞춘다. 첫 버전(검 목록 + 들고 있는 번호)도 읽는다
  function revive(raw) {
    const s = fresh();
    if (!raw || (raw.v !== 1 && raw.v !== 2)) return s;
    for (const k of ['gold', 'spent', 'stage', 'nextId', 'grudge', 'taken']) if (Number.isFinite(raw[k]) && raw[k] >= 0) s[k] = raw[k];
    s.stage = Math.min(LAST, Math.max(1, Math.floor(s.stage)));
    s.first = !!raw.first; s.ended = !!raw.ended;
    for (const p of PERKS) if (raw.perks?.[p.id] > 0) s.perks[p.id] = Math.min(p.max || 99, raw.perks[p.id] | 0);
    if (raw.v === 1) {
      const all = (Array.isArray(raw.swords) ? raw.swords : []).map(cleanSword).filter(Boolean), i = Math.max(0, all.findIndex((w) => w.id === raw.eq));
      s.hand = all.splice(i, 1)[0] || null;
      all.slice(0, RACK).forEach((w, k) => (s.rack[k] = w));
      s.taken = PERKS.reduce((n, p) => n + (s.perks[p.id] || 0), 0);
      s.spent = needOf(s.taken + 1); // 이미 익힌 비급만큼의 레벨에서 이어 간다
    } else {
      s.hand = cleanSword(raw.hand);
      for (let i = 0; i < RACK; i++) s.rack[i] = cleanSword(raw.rack?.[i]);
      s.offer = Array.isArray(raw.offer) && raw.offer.length && raw.offer.every((id) => PERK[id]) ? raw.offer : null;
    }
    for (const k in s.stats) if (Number.isFinite(raw.stats?.[k])) s.stats[k] = raw.stats[k];
    s.opts.mute = !!raw.opts?.mute;
    return s;
  }

  const held = (s) => s.hand;
  const swords = (s) => [s.hand, ...s.rack].filter(Boolean);
  const hasRoom = (s) => !s.hand || s.rack.includes(null);
  function spend(s, cost) { s.gold -= cost; s.spent = Math.min(CAP, s.spent + cost); }

  // 새 검은 손에 들어오고, 들고 있던 검은 거치대 빈자리로 간다
  function craft(s, mat, shape, scores, name) {
    if (!hasRoom(s)) return null;
    const m = mods(s.perks);
    const sw = { id: s.nextId++, name: name || material(mat).name + ' ' + SHAPE[shape].name, grade: gradeOf(scores), mat, shape, q: qualityOf(scores, m), lv: 0 };
    if (s.hand) s.rack[s.rack.indexOf(null)] = s.hand;
    s.hand = sw;
    s.stats.crafted++;
    return sw;
  }
  function swapRack(s, i) { [s.hand, s.rack[i]] = [s.rack[i], s.hand]; }

  // 한 번 벤다. 최대 체력 이상이면 베이고, 아니면 허수아비는 전부 회복한다.
  function strike(s, charge, rnd = Math.random) {
    const sw = held(s), m = mods(s.perks), hp = hpOf(s.stage);
    const ch = charge === 'auto' ? { x: 1, kind: 'auto' } : chargeMult(charge, zoneOf(sw.shape, m), m);
    const crit = rnd() < critOf(sw, m);
    let x = ch.x * (crit ? critXOf(sw, m) : 1) * (0.92 + 0.16 * rnd());
    const tags = [];
    if (s.first && m.first > 1) { x *= m.first; tags.push('초살'); }
    s.grudge++;
    if (m.grudge > 1 && s.grudge >= 10) { x *= m.grudge; tags.push('펜촉'); s.grudge = 0; }
    const dmg = Math.min(CAP, Math.max(1, Math.floor(attack(sw, m) * x)));
    const kill = dmg >= hp;
    const gold = Math.ceil(dmg * m.gold) + (kill ? hp * 3 : 0);
    s.first = false;
    s.gold = Math.min(CAP, s.gold + gold);
    s.stats.swings++;
    s.stats.top = Math.max(s.stats.top, dmg);
    if (ch.kind === 'perfect') s.stats.perfects++;
    const out = { dmg, hp, kill, crit, kind: ch.kind, gold, tags, stage: s.stage, goal: false };
    if (kill) {
      if (s.stage === GOAL && !s.ended) { s.ended = true; out.goal = true; }
      s.stage = Math.min(LAST, s.stage + 1);
      s.first = true;
    }
    return out;
  }

  function rollOffer(s, rnd = Math.random) {
    const pool = PERKS.filter((p) => (s.perks[p.id] || 0) < (p.max || 99)).map((p) => p.id);
    const out = [];
    while (out.length < 3 && pool.length) out.push(pool.splice(Math.floor(rnd() * pool.length), 1)[0]);
    return out;
  }
  function nextOffer(s, rnd = Math.random) {
    if (!s.offer && owed(s) > 0) s.offer = rollOffer(s, rnd);
    return s.offer;
  }
  function takePerk(s, id) {
    if (!s.offer?.includes(id)) return false;
    s.perks[id] = (s.perks[id] || 0) + 1;
    s.taken++;
    s.offer = null;
    return true;
  }

  function enhance(s, safe, rnd = Math.random) {
    const sw = held(s), m = mods(s.perks);
    if (!sw || sw.lv >= MAX_LV) return { res: 'max' };
    const cost = enhCost(sw, m, safe), o = enhOdds(sw, m);
    if (s.gold < cost) return { res: 'poor', cost };
    spend(s, cost);
    s.stats.enh++;
    const from = sw.lv, r = rnd();
    let res;
    if (r < o.ok) { sw.lv++; res = 'ok'; } else {
      s.stats.fails++;
      if (safe || o.stay) res = 'stay';
      else if (r < o.ok + o.brk) { sw.lv = 0; s.stats.breaks++; res = 'break'; } else { sw.lv--; res = 'down'; }
    }
    return { res, from, to: sw.lv, cost };
  }

  const meltValue = (sw) => Math.floor(matCost(sw.mat) * 0.3);
  // 손에 든 검만 녹인다. 구리 검은 공짜라 다 녹여도 막히지 않는다
  function melt(s) {
    if (!s.hand) return 0;
    const v = meltValue(s.hand); s.hand = null;
    s.gold = Math.min(CAP, s.gold + v);
    return v;
  }

  // ── 숫자 읽기 ─────────────────────────────────────────────
  const UNITS = ['', '만', '억', '조', '경', '해', '자', '양', '구', '간', '정', '재', '극', '항하사', '아승기', '나유타', '불가사의', '무량대수'];
  function parts(x) {
    if (!(x > 0)) return ['0', ''];
    x *= 1 + 1e-12;
    if (x < 1e4) return [Math.floor(x).toLocaleString('en-US'), ''];
    if (x >= 1e136) { const e = Math.floor(Math.log10(x)); return [(x / pow10(e)).toFixed(2) + '×10^' + e, '']; }
    let tail = '';
    if (x >= 1e72) { x /= 1e68; tail = '무량대수'; }
    let u = 0;
    while (u < UNITS.length - 1 && x >= pow10(4 * (u + 1))) u++;
    const v = x / pow10(4 * u), d = u === 0 ? 0 : v < 10 ? 2 : v < 100 ? 1 : 0, k = 10 ** d;
    const n = (Math.floor(v * k) / k).toLocaleString('en-US', { maximumFractionDigits: d });
    return [n, UNITS[u] + (tail && UNITS[u] ? ' ' : '') + tail];
  }
  const fmt = (x) => { const [n, u] = parts(x); return n + (u.split(' ')[0].length > 1 ? ' ' : '') + u; };

  // 데미지 숫자용: 바로 아래 단위까지 읽는다. 6억 5821만
  function fmtLong(x) {
    if (!(x >= 1e4) || x >= 1e136) return fmt(x);
    x *= 1 + 1e-12; let tail = '', u = 0;
    if (x >= 1e72) { x /= 1e68; tail = ' 무량대수'; }
    while (u < UNITS.length - 1 && x >= pow10(4 * (u + 1))) u++;
    const q = Math.floor(x / pow10(4 * (u - 1))), name = (n, k) => n + (UNITS[k].length > 1 ? ' ' : '') + UNITS[k];
    return name(Math.floor(q / 1e4), u) + (q % 1e4 ? ' ' + name(q % 1e4, u - 1) : '') + tail;
  }

  // +10으로, +9로: 끝소리에 맞춘 조사
  const ro = (n) => n + ([0, 3, 6].includes(n % 10) ? '으로' : '로');

  const api = {
    MATERIALS, SHAPES, SHAPE, PERKS, PERK, UNITS, MAX_LV, RACK, GOAL, LAST, HITS, DROP_FROM, safeRate, ODDS, BREAKS,
    material, hpOf, dummyTier, dummyRank, dummyName, mods, attack, critOf, critXOf, speedOf, matCost, enhCost, enhOdds, zoneOf, chargeMult,
    qualityOf, gradeOf, needOf, levelOf, owed, fresh, revive, held, swords, hasRoom, spend, craft, swapRack, strike, nextOffer, takePerk, enhance, meltValue, melt, parts, fmt, fmtLong, ro,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Logic = api;
})(typeof window !== 'undefined' ? window : globalThis);
