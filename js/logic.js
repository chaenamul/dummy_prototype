// 게임 규칙과 숫자만 담당한다. 화면(DOM, three.js)은 전혀 모른다.
// 브라우저에서는 window.Logic, Node(tests/balance.js)에서는 module.exports로 쓴다.
(function (root) {
  'use strict';

  // ── 데이터 ────────────────────────────────────────────────
  // 재료 한 단계마다 공격력이 뛰는 폭은 STEPS를 따른다. 초반은 10배, 100배로 작고 강철부터 1만 배(허수아비 네 단계)다.
  // tex: sword.js가 칼날 무늬를 고르는 이름, glow: 스스로 빛나는 색
  const MATERIALS = [
    { name: '구리', color: '#d4714a', metal: 1, rough: 0.46, tex: 'patina' },
    { name: '주석', color: '#b9bdb6', metal: 1, rough: 0.42, tex: 'forged' },
    { name: '황동', color: '#e3bd52', metal: 1, rough: 0.3, tex: 'forged' },
    { name: '청동', color: '#c0924a', metal: 1, rough: 0.38, tex: 'forged' },
    { name: '백동', color: '#d9cdbd', metal: 1, rough: 0.26, tex: 'plain' },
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

  // atk: 공격력 배율, time: 일반 공격 한 번에 걸리는 시간(초), hit: 그중 맞는 순간
  // sp: 우클릭 특수 공격. x는 일반 공격의 몇 배인가, crit은 반드시 치명타. 쿨타임은 없고 앞뒤 동작이 길 뿐이다
  // hits: 몇 번 때리는가. 때릴 때마다 데미지와 치명타를 따로 정한다. 기본 횟수보다 늘면 한 번마다 step초 길어진다
  // free: 터지기 몇 초 전에 조작 제한이 풀리는가
  // steady: 맞은 뒤의 후딜레이는 공격 속도가 올라도 줄지 않는다 (공중에서 계속 써도 떨어질 시간이 남게)
  const SHAPES = [
    { id: 'long', name: '장검', atk: 1, time: 0.64, hit: 0.23, crit: 0.05, unlock: 1, note: '일반 공격만으로 고르게 세다' },
    { id: 'dagger', name: '단검', atk: 0.4, time: 0.32, hit: 0.1, crit: 0.05, unlock: 2, note: '빨라서 골드벌이에 좋다', sp: { name: '역수 찌르기', x: 2.2, time: 0.7, hit: 0.28 } },
    { id: 'saber', name: '곡도', atk: 0.7, time: 0.52, hit: 0.18, crit: 0.25, unlock: 5, note: '치명타 확률 25%', sp: { name: '연속 베기', x: 1, hits: 2, step: 0.12, steady: true, free: 0.23, time: 1.19, hit: 0.62 } },
    { id: 'great', name: '대검', atk: 1.4, time: 1.4, hit: 0.64, crit: 0.05, unlock: 9, note: '느리지만 한 방이 무겁다', sp: { name: '내려찍기', x: 2.5, time: 2.4, hit: 1.15 } },
    { id: 'rapier', name: '세검', atk: 0.6, time: 0.46, hit: 0.14, crit: 0.05, unlock: 13, note: '찌르기는 반드시 치명타', sp: { name: '찌르기', x: 1.3, time: 0.9, hit: 0.34, crit: true } },
  ];
  const SHAPE = Object.fromEntries(SHAPES.map((s) => [s.id, s]));

  // 레벨이 오를 때마다 하나씩 고르는 비급. 서로 다른 비급끼리는 곱해진다
  const PERKS = [
    { id: 'power', name: '기초 근력', desc: '모든 데미지 +15%' },
    { id: 'crit', name: '약점 읽기', desc: '치명타 확률 +5%', max: 14 },
    { id: 'critx', name: '정밀', desc: '치명타 데미지 +40%' },
    { id: 'special', name: '기합', desc: '특수 공격 데미지 +20%' },
    { id: 'speed', name: '발도술', desc: '공격 속도 +5%', max: 5 },
    { id: 'smith', name: '작은 행운', desc: '강화 성공률 +1%', max: 5 },
    { id: 'quality', name: '베테랑', desc: '새로 제작하는 검의 품질 +10%' },
    { id: 'haggle', name: '절약가', desc: '강화 비용 -5%', max: 5 },
    { id: 'gold', name: '측정 수당', desc: '버는 골드 +50%' },
    { id: 'xp', name: '속성 수련', desc: '얻는 경험치 +20%' },
    { id: 'first', name: '초살', desc: '새 허수아비를 처음 벨 때 데미지 +100%', max: 4 },
    { id: 'grudge', name: '펜촉', desc: '10번째 공격마다 데미지 +100%', max: 4 },
  ];
  const PERK = Object.fromEntries(PERKS.map((p) => [p.id, p]));

  const DUMMIES = ['짚', '통나무', '옹기', '바위', '청동', '무쇠', '강철', '백은', '황금', '비취', '수정', '얼음', '용암', '용비늘', '번개', '달', '태양'];
  const RANKS = ['', '질긴 ', '두 겹 ', '대장 '];

  const MAX_LV = 20;
  const RACK = 5; // 벽 거치대 칸 수
  const GOAL = 67; // 체력 10^68 = 무량대수
  const LAST = 298; // 배정밀도 숫자가 버티는 끝
  const HITS = 5; // 제작 때 두드리는 횟수
  // 제작 막대. 바늘은 성공(완벽, 좋음)할 때마다 22%씩 빨라진다. 1이면 1초에 막대를 한 번 지난다
  const beatSpeed = (scores) => 0.78 * Math.pow(1.22, scores.filter((v) => v >= 0.4).length);
  // 성공 칸의 폭: 처음 30%의 재료까지는 그대로고, 그 위로는 고르게 좁아져 마지막 재료에서 절반이 된다
  const beatZone = (mat) => 1 - 0.5 * Math.min(1, Math.max(0, (mat / (MATERIALS.length - 1) - 0.3) / 0.7));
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
      special: 1 + 0.2 * n('special'),
      time: 1 / (1 + 0.05 * n('speed')),
      odds: 0.01 * n('smith'),
      quality: Math.pow(1.1, n('quality')),
      cost: Math.pow(0.95, n('haggle')),
      gold: 1 + 0.5 * n('gold'),
      xp: 1 + 0.2 * n('xp'),
      first: 1 + n('first'),
      grudge: 1 + n('grudge'),
    };
  }

  const STEPS = [1, 1, 2, 2, 3, 3], RAMP = STEPS.map((_, i) => STEPS.slice(0, i).reduce((a, b) => a + b, 0)), EARLY = STEPS.length; // 다음 재료가 10의 몇 제곱 배인가
  const matBase = (t) => BASE * pow10(t < EARLY ? RAMP[t] : 12 + 4 * (t - EARLY));
  const CAP = 1e300; // 이 위로는 배정밀도가 넘친다
  const attack = (sw, m) => Math.min(CAP, matBase(sw.mat) * SHAPE[sw.shape].atk * sw.q * Math.pow(2, sw.lv) * m.dmg);
  const critOf = (sw, m, special) => (special && SHAPE[sw.shape].sp?.crit ? 1 : Math.min(0.75, SHAPE[sw.shape].crit + m.crit));
  const specialOf = (sw, m) => SHAPE[sw.shape].sp.x * m.special; // 특수 공격 한 타는 일반 공격의 몇 배인가
  const BURST = 0.08; // 연속 베기의 타격이 이어지는 간격(초)
  const hitsOf = (sw, m) => (SHAPE[sw.shape].sp?.hits || 1); // 특수 공격 한 번에 때리는 횟수. 늘리는 비급이 생기면 여기에 m을 더한다
  // 특수 공격의 동작 시간: 횟수가 늘면 긋는 시간과 터지는 시간만큼 길어진다
  function moveOf(sw, m) { const sp = SHAPE[sw.shape].sp, hits = hitsOf(sw, m), more = hits - (sp.hits || 1), step = sp.step || 0; return { ...sp, hits, hit: sp.hit + more * step, time: sp.time + more * (step + BURST) }; }
  const CRIT_X = 3;
  const critXOf = (m) => CRIT_X + m.critX;
  const speedOf = (sw, m) => 1 / (SHAPE[sw.shape].time * m.time); // 1초에 일반 공격을 몇 번 하는가

  // ── 골드 ──
  // 버는 골드는 데미지와 상관없이 허수아비 단계로만 정해진다. 1단계 1골드에서 시작해 한 단계마다 1.5배
  const two = (x) => { const k = pow10(Math.max(0, Math.floor(Math.log10(x)) - 1)); return Math.round(x / k) * k; }; // 앞 두 자리만 남긴다
  const hitGold = (stage) => two(Math.ceil(Math.pow(1.5, stage - 1) - 1e-9));
  const KILL = 10; // 썰면 몇 번 때린 값을 더 받는가

  // 값은 모두 '그 재료를 쓸 무렵의 허수아비를 몇 번 때려야 하는가'로 정한다. 숫자는 tests/balance.js의 자동 플레이로 맞췄다:
  // 다음 재료로 넘어가기 좋은 강화는 구리·주석 +3, 황동·청동 +6, 백동·무쇠 +9, 강철부터 +10 안팎이고 완주는 40분대
  const late = (t) => Math.min(1, Math.max(0, (t - 1) / 5)), far = (t) => Math.pow(1.08, Math.max(0, t - 6));
  const matHits = (t) => (45 + 185 * late(t)) * far(t), enhHits = (t) => 2 * Math.pow(0.25, late(t)) * far(t);
  const prime = (t) => Math.pow(1.5, t < EARLY ? RAMP[t] : 12 + 4 * (t - EARLY));
  const matCost = (t) => (t === 0 ? 0 : two(matHits(t) * prime(t))); // 구리는 언제나 공짜라 막히는 일이 없다
  const enhCost = (sw, m, safe) => Math.ceil(enhHits(sw.mat) * prime(sw.mat) * Math.pow(1.25, sw.lv) * m.cost * (safe ? safeRate(sw.lv) : 1));
  // 강화 한 번의 결과 확률: 성공, 파괴, 하락, 유지 (합은 1)
  function enhOdds(sw, m) {
    if (sw.lv >= MAX_LV) return { ok: 0, brk: 0, drop: 0, stay: 1 };
    const brk = BREAKS[sw.lv], ok = Math.min(1 - brk, ODDS[sw.lv] + m.odds), rest = Math.max(0, 1 - ok - brk), down = sw.lv >= DROP_FROM;
    return { ok, brk, drop: down ? rest : 0, stay: down ? 0 : rest };
  }

  // 경험치로 오르는 레벨. 한 번 때리면 1이고, 필요한 양은 8, 10, 12, 14로 시작해 2씩 늘다가 3레벨마다 늘어나는 폭이 1씩 커진다
  // needOf(lv): 그 레벨까지 모두 합친 값
  const NEED = [0, 0]; for (let lv = 2, n = 8; lv <= 300; lv++) { NEED[lv] = NEED[lv - 1] + n; n += 2 + Math.floor((lv - 2) / 3); }
  const needOf = (lv) => NEED[Math.max(1, lv)];
  function levelOf(xp) { let l = 1; while (l < 299 && xp >= needOf(l + 1)) l++; return l; }
  const owed = (s) => Math.max(0, levelOf(s.xp) - 1 - s.taken);
  // 경험치는 모두 여기로 들어온다. 다른 데서 얻게 하려면 이 함수를 부르면 된다
  function gainXp(s, n) { s.xp = Math.min(CAP, s.xp + n * mods(s.perks).xp); }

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
      v: 7, gold: 0, spent: 0, xp: 0, stage: 1, hand: null, rack: Array(RACK).fill(null), nextId: 1, perks: {}, taken: 0, offer: null,
      first: true, grudge: 0, ended: false,
      stats: { swings: 0, specials: 0, enh: 0, fails: 0, breaks: 0, crafted: 0, time: 0, top: 0 },
      opts: { mute: false },
    };
  }
  // 2판까지는 주석, 황동, 백동이 없었다. 그때의 재료 번호를 지금 번호로 옮긴다
  const oldMat = (t) => [0, 3, 5][t] ?? t + 3;
  function cleanSword(w, old) {
    if (!w || !SHAPE[w.shape] || !(w.mat >= 0) || !(w.q > 0) || !(w.lv >= 0)) return null;
    const name = String(w.name || '').slice(0, 16).replace(/^참나무 /, w.mat ? '참나무 ' : '구리 '); // 첫 재료가 참나무이던 때의 이름
    return { id: w.id | 0, name, grade: String(w.grade || ''), mat: old ? oldMat(w.mat | 0) : w.mat | 0, shape: w.shape, q: +w.q, lv: Math.min(MAX_LV, w.lv | 0) };
  }
  // 저장본을 믿지 않고 모양을 맞춘다. 1판(검 목록 + 들고 있는 번호)부터 6판까지도 읽는다
  const spentFor = (lv) => (lv < 2 ? 0 : two(8 * (lv - 1) * Math.pow(1.5, lv - 2))); // 4판까지는 쓴 골드로 레벨이 올랐다
  function revive(raw) {
    const s = fresh();
    if (!raw || ![1, 2, 3, 4, 5, 6, 7].includes(raw.v)) return s;
    const clean = (w) => cleanSword(w, raw.v < 3);
    for (const k of ['gold', 'spent', 'xp', 'stage', 'nextId', 'grudge', 'taken']) if (Number.isFinite(raw[k]) && raw[k] >= 0) s[k] = raw[k];
    s.stage = Math.min(LAST, Math.max(1, Math.floor(s.stage)));
    s.first = !!raw.first; s.ended = !!raw.ended;
    const book = { special: raw.perks?.perfect, ...raw.perks }; // 기합은 3판까지 '완벽 베기 데미지'였다
    for (const p of PERKS) if (book[p.id] > 0) s.perks[p.id] = Math.min(p.max || 99, book[p.id] | 0);
    if (raw.v === 1) {
      const all = (Array.isArray(raw.swords) ? raw.swords : []).map(clean).filter(Boolean), i = Math.max(0, all.findIndex((w) => w.id === raw.eq));
      s.hand = all.splice(i, 1)[0] || null;
      all.slice(0, RACK).forEach((w, k) => (s.rack[k] = w));
    } else {
      s.hand = clean(raw.hand);
      for (let i = 0; i < RACK; i++) s.rack[i] = clean(raw.rack?.[i]);
      s.offer = Array.isArray(raw.offer) && raw.offer.length && raw.offer.every((id) => PERK[id]) ? raw.offer : null;
    }
    if (raw.v < 4) {
      // 3판까지는 준 데미지가 곧 골드였다. 가진 골드는 '몇 번 때린 값인가'로, 쓴 골드는 그때의 레벨에 맞는 값으로 옮긴다
      // 없어진 비급(안정된 자세)만큼은 다시 고를 수 있다
      const was = Math.max(s.taken, PERKS.reduce((n, p) => n + (s.perks[p.id] || 0), 0));
      s.gold = Math.ceil(Math.min(300, s.gold / hpOf(s.stage)) * hitGold(s.stage));
      s.spent = spentFor(Math.max(was + 1, raw.v === 1 || !(s.spent >= 1000) ? 1 : Math.floor(Math.log10(s.spent)) - 1));
      s.taken = PERKS.reduce((n, p) => n + (s.perks[p.id] || 0), 0);
    }
    if (raw.v < 5) { let lv = 1; while (lv < 299 && s.spent >= spentFor(lv + 1)) lv++; s.xp = needOf(lv); } // 레벨은 그대로 이어진다
    if (raw.v === 5 || raw.v === 6) { // 5판과 6판은 필요한 경험치가 더 조금씩 늘었다. 레벨과 채운 만큼을 그대로 옮긴다
      const was = raw.v === 5 ? (lv) => Math.round((8 * (Math.pow(1.035, lv - 1) - 1)) / 0.035) : (lv) => (lv - 1) * (lv + 6);
      let lv = 1; while (lv < 299 && s.xp >= was(lv + 1)) lv++;
      s.xp = needOf(lv) + Math.min(0.99, (s.xp - was(lv)) / (was(lv + 1) - was(lv))) * (needOf(lv + 1) - needOf(lv));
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

  // 한 번 공격한다. 연속 베기는 여러 타를 따로 계산해 hits에 담는다. 합친 데미지가 최대 체력 이상이면 베이고, 아니면 허수아비는 전부 회복한다.
  function strike(s, special, rnd = Math.random) {
    const sw = held(s), m = mods(s.perks), hp = hpOf(s.stage), hits = [];
    special = !!(special && SHAPE[sw.shape].sp);
    for (let n = special ? hitsOf(sw, m) : 1; n > 0; n--) {
      const crit = rnd() < critOf(sw, m, special), tags = [];
      let x = (special ? specialOf(sw, m) : 1) * (crit ? critXOf(m) : 1) * (0.92 + 0.16 * rnd());
      if (s.first && m.first > 1) { x *= m.first; tags.push('초살'); }
      s.grudge++;
      if (m.grudge > 1 && s.grudge >= 10) { x *= m.grudge; tags.push('펜촉'); s.grudge = 0; }
      s.first = false;
      hits.push({ dmg: Math.min(CAP, Math.max(1, Math.floor(attack(sw, m) * x))), crit, tags });
    }
    const dmg = Math.min(CAP, hits.reduce((a, h) => a + h.dmg, 0)), kill = dmg >= hp;
    const each = Math.round(hitGold(s.stage) * m.gold), gold = Math.round(hitGold(s.stage) * m.gold * (hits.length + (kill ? KILL : 0))); // each: 한 타마다 버는 골드
    s.gold = Math.min(CAP, s.gold + gold);
    gainXp(s, hits.length);
    s.stats.swings += hits.length;
    s.stats.top = Math.max(s.stats.top, dmg);
    if (special) s.stats.specials++;
    const out = { dmg, hp, kill, hits, crit: hits.some((h) => h.crit), special, gold, each, stage: s.stage, goal: false };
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
    MATERIALS, SHAPES, SHAPE, PERKS, PERK, UNITS, MAX_LV, RACK, GOAL, LAST, CAP, HITS, beatSpeed, beatZone, DROP_FROM, safeRate, ODDS, BREAKS,
    material, hpOf, dummyTier, dummyRank, dummyName, mods, attack, critOf, critXOf, specialOf, hitsOf, moveOf, BURST, speedOf, hitGold, KILL, matCost, enhCost, enhOdds,
    qualityOf, gradeOf, needOf, levelOf, owed, gainXp, fresh, revive, held, swords, hasRoom, spend, craft, swapRack, strike, nextOffer, takePerk, enhance, meltValue, melt, parts, fmt, fmtLong, ro,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Logic = api;
})(typeof window !== 'undefined' ? window : globalThis);
