// 게임 규칙과 숫자만 담당한다. 화면(DOM, three.js)은 전혀 모른다.
// 브라우저에서는 window.Logic, Node(tests/balance.js)에서는 module.exports로 쓴다.
(function (root) {
  'use strict';

  // ── 범위 ── 미터. 강화해도 넓어지지 않는다
  // one 앞의 하나, near 가까운 n마리, arc 부채꼴(r, deg). 1인칭 시야에 범위가 다 들어오도록 가운데를 몸보다 조금 앞(at)에 둔다, line 한 줄(r, w), circle 앞쪽(at) 한 점의 둘레, toss 던져서 닿는 거리(r)와 꽂힌 자리의 둘레(blast)
  const one = (r) => ({ type: 'one', r, deg: 90, n: 1 }), near = (n, r) => ({ type: 'near', r, deg: 110, n }), arc = (r, deg) => ({ type: 'arc', r, deg, at: +Math.min(2.5, 0.6 + 0.15 * r).toFixed(2) }), ring = (r) => arc(r, 360);
  const line = (r, w, say) => ({ type: 'line', r, w, say }), circle = (at, r) => ({ type: 'circle', at, r }), toss = (r, blast, say) => ({ type: 'toss', r, deg: 50, blast, say });
  const BODY = 0.3; // 허수아비 몸통의 반지름. 이만큼은 걸쳐도 맞는다
  // yaw로 선 사람(P)이 공격할 때 (x, z)에 선 허수아비가 범위 안인가
  function inArea(a, P, x, z) {
    const dx = x - P.x, dz = z - P.z, s = Math.sin(P.yaw), c = Math.cos(P.yaw), fwd = -s * dx - c * dz, side = c * dx - s * dz;
    if (a.type === 'line') return fwd > 0 && fwd <= a.r + BODY && Math.abs(side) <= a.w / 2 + BODY;
    if (a.type === 'circle') return Math.hypot(fwd - a.at, side) <= a.r + BODY;
    const fan = (f, r) => { const l = Math.hypot(f, side); return l <= r + BODY && (a.deg >= 360 || (l < 0.9 ? fwd > 0 : Math.abs(Math.atan2(side, f)) <= (a.deg * Math.PI) / 360 + Math.asin(BODY / l))); };
    return a.at ? fan(fwd - a.at, a.r) || fan(fwd, a.at) : fan(fwd, a.r); // 몸과 그 가운데 사이에 바짝 붙은 것도 맞는다
  }

  // ── 검 ────────────────────────────────────────────────────
  // 만드는 순서대로. 앞의 검을 +10까지 강화하면 다음 검을 제작할 수 있다. id는 forms.js의 모델 이름
  // time: 한 번에 걸리는 시간(초), hit: 그중 첫 타가 맞는 순간, area: 이 검의 고유한 범위. 안에 든 것은 모두 맞는다
  // hits: 데미지. 하나가 [공격력 합계의 몇 배, 타수, 이름]이고, 합칠 필요 없이 따로 정한다. 언제 어디에 맞는지는 strikes.js가 정한다
  //   foe: 여러 곳을 옮겨 다니는 공격은 도전용에게 모두 들어가는 대신 한 타가 이만큼이다. alone: 뒤늦게 이어지는 타라서 도전용의 '한 번 공격'에 더하지 않는다. 배율이 0이면 남은 데미지를 그대로 옮긴다
  // turns: hits를 한꺼번에 치지 않고 공격할 때마다 하나씩 번갈아 친다. areas: 그때마다의 범위
  // step: 첫 타 뒤로 이어지는 간격(초), far: 이어지는 공격이 닿는 거리, note: 범위 설명에 덧붙이는 말
  // steady·free: 연속 베기에서 맞은 뒤의 후딜레이는 공격 속도가 올라도 줄지 않는다, 터지기 몇 초 전에 조작 제한이 풀리는가
  const T = (id, name, time, hit, hits, area, desc, o) => ({ id, name, move: { desc, time, hit, area, ...o, hits: hits.map(([x, n = 1, say = '', more]) => ({ x, n, say, ...more })) } });
  const SWORDS = [
    T('wood', '목검', 0.52, 0.22, [[1]], one(2.4), '머리 위에서 곧게 내려친다'),
    T('dagger', '단검', 0.32, 0.1, [[1.1]], one(2.4), '좌우로 번갈아 빠르게 벤다'),
    T('gladius', '글라디우스', 0.34, 0.12, [[1.2, 1, '찌르기'], [1.2, 1, '베기']], arc(2.5, 90), '찌르기와 베기를 번갈아 한다', { turns: true, areas: [line(2.5, 0.5), arc(2.5, 90)] }),
    T('long', '장검', 0.6, 0.22, [[2.3]], arc(3, 90), '좌우로 번갈아 크게 벤다'),
    T('throwing', '스로잉 나이프', 0.714, 0.24, [[3]], near(3, 10), '세 자루를 부챗살로 던진다. 날아가며 조금씩 떨어지고, 저마다 처음 닿은 것에 꽂힌다', { par: 3.4 }),
    T('rapier', '레이피어', 0.62, 0.25, [[3.6]], line(5.2, 1.5), '팔을 끝까지 뻗어 줄지어 선 것을 꿰뚫는다'),
    T('ring', '환두대도', 0.75, 0.34, [[4]], line(6, 1.5), '발을 크게 내디디며 곧게 내리긋는다'),
    T('saber', '사브르', 1.19, 0.62, [[3.5], [3.5]], arc(3.3, 170), '눈 깜짝할 새 긋고 나면 검흔이 하나씩 터진다', { step: 0.12, steady: true, free: 0.23 }),
    T('twin', '쌍검', 0.56, 0.18, [[2.2], [2.2]], arc(3, 130), '양손을 옆으로 눕혀 엇갈려 벤다. 내려 베기와 올려 베기를 번갈아 한다', { step: 0.09 }),
    T('scimitar', '시미터', 0.75, 0.27, [[3], [3.2, 1, '회오리']], arc(3.5, 150), '베고 나면 모래 회오리가 일어나 앞으로 굴러가며 썬다', { far: 8.5, note: '회오리는 8.5m까지' }),
    T('saw', '톱날검', 1, 0.24, [[2.2, 4]], line(4.5, 2), '박아 넣고 밀고 당기며 썬다. 톱질할 때마다 그때 보는 쪽이 썰린다', { step: 0.13 }),
    T('double', '트윈블레이드', 0.95, 0.24, [[2.4, 4]], ring(4), '풍차처럼 돌리며 연달아 벤다', { step: 0.16 }),
    T('kunai', '축지 쿠나이', 1, 0.24, [[3.5, 1, '꽂힐 때'], [8, 1, '나타날 때']], toss(12, 3.5), '멀리 던져 꽂고, 꽂힌 곳으로 순간이동하며 그 둘레를 벤다'),
    T('great', '츠바이헨더', 1.4, 0.74, [[18]], circle(2.4, 3), '천천히 들었다가 땅까지 내려찍는다'),
    T('shotel', '쇼텔', 1.05, 0.46, [[18]], arc(6.5, 130), '휘어진 날을 갈고리처럼 걸어 멀리 있는 것까지 끌어당긴 뒤 한꺼번에 벤다'),
    T('gale', '질풍 레이피어', 0.78, 0.16, [[27]], line(9, 2.5, '돌진한 길'), '찌르면서 순식간에 앞으로 빠져나간다. 지나친 것이 뒤에서 차례로 베인다'),
    T('wave', '플랑베르주', 1.05, 0.32, [[18], [26, 1, '불길']], ring(3.5), '한 바퀴 돌면 칼날에서 번진 불길이 둥글게 퍼져 나가며 태운다', { far: 5.5, note: '불길은 둘레 5.5m까지' }),
    T('axe', '할버드', 1.2, 0.6, [[58]], line(8, 4), '크게 돌려 도끼날로 땅까지 쪼갠다'),
    T('rings', '구환도', 1.05, 0.32, [[26], [15, 18, '고리', { foe: 1.7 }]], arc(4, 180), '휘두르면 칼등의 아홉 고리가 튀어 나가 두 번씩 튕기며 때리고 돌아온다', { far: 9, note: '고리는 9m 안에서 튕긴다' }),
    T('glaive', '월도', 1.25, 0.62, [[78]], circle(4.5, 4.2), '앞으로 뛰어올라 달을 그리며 내려찍는다'),
    T('whip', '사복검', 1.15, 0.26, [[39], [41, 1, '돌아올 때']], arc(9, 160), '마디가 풀려 뱀처럼 허수아비 사이를 누비고, 온 길을 되짚어 돌아온다', { max: 16, note: '열여섯까지' }),
    T('cleaver', '참마도', 1.25, 0.62, [[98]], arc(7.5, 220), '휘두르는 순간 칼이 집채만큼 커져 앞을 통째로 쓸어 벤다'),
    T('arc', '테슬라 블레이드', 1.05, 0.3, [[75], [30, 20, '전기', { foe: 0.75 }]], arc(4, 120), '맞은 것에서 전기가 튀어 가까운 것으로 옮겨 다닌다', { step: 0.05, far: 6, note: '전기는 6m 안의 다음 것으로' }),
    T('fan', '철선', 1.2, 0.66, [[120]], arc(9, 120), '부채질로 모두 하늘로 띄워 올린 뒤, 되받아 부친 칼바람으로 허공에서 가른다'),
    T('seven', '칠지도', 0.95, 0.28, [[95, 1, '찌르기'], [50, 1, '가지']], line(11, 2, '찌른 길'), '꿰뚫은 자리에서 여섯 가지가 차례로 자라나, 칠지도 모양의 빛이 앞을 뒤덮는다', { step: 0.07, far: 4, note: '가지는 양옆으로 4m까지' }),
    T('curse', '티르빙', 0.8, 0.28, [[160], [0, 12, '저주']], arc(5, 180), '죽이고 남은 데미지가 저주의 형상이 되어 다른 것에게 옮겨 간다. 남은 데미지가 없어질 때까지 되풀이한다', { far: 8, note: '저주는 8m 안의 다음 것으로' }),
    T('ice', '빙검', 1.05, 0.3, [[218, 1, '깨질 때']], arc(4.5, 160), '벤 것이 얼어붙고, 얼음이 옆으로 두 번 번진 뒤 한꺼번에 산산조각 난다', { step: 0.5, far: 2.2, note: '얼음은 2.2m씩 두 번 번진다' }),
    T('feather', '페더 블레이드', 1.2, 0.34, [[230], [95, 15, '깃털', { foe: 1.5 }]], arc(6, 180), '벤 뒤에 깃털이 흩날려 저마다 다른 하나에 꽂힌다', { far: 12, note: '깃털은 12m까지' }),
    T('crystal', '크리스탈 소드', 0.8, 0.28, [[130], [140, 1, '파편']], arc(6.5, 200), '맞은 것마다 수정 파편이 튀어 둘레를 벤다', { far: 2.5, note: '파편은 맞은 것마다 둘레 2.5m' }),
    T('lava', '레바테인', 1.45, 0.42, [[510]], line(12, 6), '땅을 긁어 올리면 발 앞부터 한 칸씩 화산이 터져 나간다', { step: 0.17 }),
    T('broken', '부러진 검', 1.45, 0.72, [[240, 1, '조각'], [330, 1, '온전한 검']], arc(8, 220), '흩어졌던 조각이 먼 곳부터 베며 날아와 모이고, 온전해진 검으로 크게 벤다', { far: 14, note: '조각은 14m 밖에서부터' }),
    T('flower', '블로섬 소드', 1.1, 0.34, [[450], [150, 4, '꽃잎', { alone: true }]], ring(8), '한 바퀴 돌아 휘두른 뒤 3초 동안 꽃잎이 둘레를 소용돌이치며 벤다', { last: 3 }),
    T('bone', '드래곤본 소드', 1.5, 0.5, [[220], [240, 2, '물기']], line(16, 6), '용의 머리가 앞으로 뻗어 나가며 물어뜯는다'),
    T('thunder', '뇌전 쿠나이', 1.45, 0.26, [[180], [190, 3, '벼락']], toss(15, 8), '던져 꽂으면 먹구름이 몰려와 그 자리에 벼락이 떨어져 둘레로 번진다', { step: 0.24 }),
    T('blood', '혈검', 1.1, 0.32, [[290], [175, 3, '가시']], arc(5.5, 240), '벤 것에서 흐른 피가 땅을 기어가, 아직 서 있는 것을 밑에서 가시로 꿰뚫는다. 꿰인 것의 피가 또 흐른다', { step: 0.22, far: 4.5, note: '피는 4.5m씩 세 번 번진다' }),
    T('flying', '비검', 1.6, 0.28, [[500, 36, '비수', { foe: 34 }]], { ...arc(15, 170), say: '앞쪽 전부' }, '떠 있던 비수 여섯 자루가 저마다 먹이를 쫓듯 휘어 날며, 여섯 번씩 옮겨 다니고 돌아온다'),
    T('moon', '월광검', 1.05, 0.32, [[450], [1400, 1, '검기']], arc(5, 160), '초승달 모양 검기를 부메랑처럼 날린다. 검기는 돌아올 때까지 지나는 길에 있는 것을 모두 벤다', { far: 10, note: '검기는 10m까지 갔다가 돌아온다' }),
    T('sun', '태양검', 1.9, 1.15, [[3600, 1, '폭발'], [900, 4, '불바다', { alone: true }]], ring(16), '해를 띄워 키우다가 터뜨린다. 터진 자리는 4초 동안 불바다가 되어, 새로 떨어지는 것까지 태운다', { last: 4 }),
    T('meteor', '메테오 소드', 2, 1.05, [[1060, 5, '운석']], circle(8, 10), '하늘을 끌어내리듯 내리그으면 붉은 하늘에서 거대한 운석이 차례로 떨어진다', { step: 0.26 }),
    T('light', '광검', 0.85, 0.28, [[1800], [2050, 1, '검흔']], arc(7, 200), '휘두른 자리에 빛으로 검흔이 남아 앞으로 천천히 나아간다. 검흔은 다섯 개까지 남는다', { max: 5 }),
    T('heaven', '천검', 2.2, 1.35, [[10800]], toss(18, 12, '가리킨 곳'), '검을 하늘 높이 치켜들었다가 내리치면, 같은 모습의 거대한 검이 하늘에서 떨어져 땅을 가른다'),
    T('star', '칠성검', 2.1, 0.95, [[1850, 7, '별똥별']], circle(10, 13), '하늘이 밤이 되고, 그은 별자리의 일곱 별이 차례로 떨어진다', { step: 0.19 }),
    T('void', '보이드 블레이드', 2.2, 0.55, [[2000, 4], [8500, 1, '닫힐 때']], ring(16), '하늘빛까지 삼키는 블랙홀이 열려, 주변 것을 빨아들였다가 닫힌다', { step: 0.32, note: '가운데로 끌려온다' }),
  ];
  // 처음 공격력(atk)은 순서에 맞춰 정해진다. 한 번 공격의 데미지가 검마다 RISE배쯤 되게 하고, 배율이 큰 검일수록 공격력은 작게 잡는다
  // 비용(cost: 제작, enh: 첫 강화)은 버는 골드보다 검마다 STEEP배씩 더 빨리 오른다. 그래서 여덟 자루쯤에서 성장이 크게 느려지고, 환생해서 DP로 스킬을 찍어야 더 나아간다
  const sumOf = (mv) => mv.hits.reduce((a, h) => a + (h.alone ? 0 : (h.foe ?? h.x) * h.n), 0) / (mv.turns ? mv.hits.length : 1), two = (x) => { const k = Number('1e' + Math.max(0, Math.floor(Math.log10(x)) - 1)); return Math.round(x / k) * k; }; // sumOf: 한 번 공격의 배율, two: 앞 두 자리만 남긴다
  const START = 20, RISE = 17.2, LIFT = 2.4, lift = (i) => Math.pow(LIFT, Math.min(1, i / 7)); // START: 첫 검의 공격력, lift: 처음 여덟 자루는 뒤로 갈수록 조금씩 더 세진다
  const CRAFT = 16, ENH = 8, CLIMB = 17, STEEP = 2.1, EASY = 2; // CLIMB: 검마다 비용이 오르는 배수. 재질이 하나 오를 때 버는 골드(16배)와 비슷하다, EASY: 처음 이만큼은 느려지지 않는다
  // LATE: 아홉째 검부터 비용이 더 붙는 배수. 환생 배율(RISE_X)로 더 버는 만큼을 받아 낸다
  const LATE = 1.7, swell = (i) => Math.pow(CLIMB, i) * Math.pow(LATE, Math.max(0, i - 8)) * Math.pow(STEEP, Math.log2(1 + Math.pow(2, 2 * (i - EASY))) / 2);
  SWORDS.forEach((w, i) => { const k = swell(i); w.atk = two((START * Math.pow(RISE, i) * lift(i)) / (w.move.par || sumOf(w.move))); /* par: 공격력을 정할 때 대신 쓰는 배율. 배율만 낮추면 공격력이 그만큼 올라 약해지지 않으므로 따로 적는다 */ w.cost = i ? two(CRAFT * k) : 0; w.enh = ENH * k; });
  const SWORD = Object.fromEntries(SWORDS.map((w, i) => [w.id, Object.assign(w, { i })]));

  // ── 스킬트리 ──
  // 가운데서 네 갈래로 뻗는다. 환생할 때 받는 DP(더미 포인트)로 찍고, 첫 환생 전에는 잠겨 있다
  // 같은 줄기의 스킬은 뒤로 갈수록 DP를 많이 받는 대신 훨씬 큰 단위로 오른다. 공격력(atk)과 시작 골드(seed)는 곱하지 않고 그대로 더하므로, 환생한 직후에 가장 힘을 쓰고 검이 좋아질수록 티가 덜 난다
  // BRANCHES의 dir: 뻗는 방향(도). 0은 오른쪽, 90은 아래
  const BRANCHES = [{ id: 'body', name: '능력치', dir: 180 }, { id: 'gain', name: '수당', dir: 0 }, { id: 'yard', name: '연습장', dir: 90 }, { id: 'smith', name: '대장간', dir: -90 }];
  // from: [앞 스킬, 그 스킬이 몇 레벨이어야 열리는가], cost: 첫 레벨에 드는 DP, up: 레벨마다 DP가 몇 배가 되는가, at: 갈래 안에서의 자리 [가운데서 떨어진 거리, 옆으로 비킨 거리]
  // stat: 올려 주는 값의 이름, per: 한 레벨마다 오르는 양, pow: 레벨마다 곱해진다
  // show: 값을 읽는 법. 없으면 %, 'n'은 큰 수 그대로, 'x'는 배율, 나머지는 뒤에 붙는 단위. note: 덧붙이는 설명
  const SKILLS = [
    { id: 'power', branch: 'body', name: '기초 근력', stat: '공격력', per: 100, show: 'n', max: 5, at: [1.7, 0] },
    { id: 'power2', branch: 'body', name: '상급 근력', stat: '공격력', per: 1e5, show: 'n', max: 5, from: ['power', 5], cost: 4, at: [2.9, 0] },
    { id: 'power3', branch: 'body', name: '괴력', stat: '공격력', per: 1e8, show: 'n', max: 5, from: ['power2', 5], cost: 14, at: [4.1, 0] },
    { id: 'power4', branch: 'body', name: '신력', stat: '공격력', per: 1e11, show: 'n', max: 5, from: ['power3', 5], cost: 45, at: [5.3, 0] },
    { id: 'power5', branch: 'body', name: '역발산', stat: '공격력', per: 1e14, show: 'n', max: 5, from: ['power4', 5], cost: 140, at: [6.5, 0] },
    { id: 'power6', branch: 'body', name: '천하장사', stat: '공격력', per: 1e17, show: 'n', max: 5, from: ['power5', 5], cost: 420, at: [7.7, 0] },
    { id: 'speed', branch: 'body', name: '발도술', stat: '공격 속도', per: 0.05, max: 5, from: ['power', 3], cost: 3, up: 2, at: [2.3, -1.1] },
    { id: 'duel', branch: 'body', name: '한판 승부', stat: '도전용 허수아비에게 주는 데미지', per: 0.2, max: 5, from: ['power', 3], cost: 3, up: 2, at: [2.3, 1.1] },
    { id: 'walk', branch: 'body', name: '빠른 걸음', stat: '이동 속도', per: 0.06, max: 5, from: ['speed', 1], cost: 2, up: 1.5, at: [3.5, -1.1] },

    { id: 'gold', branch: 'gain', name: '측정 수당', stat: '버는 골드', per: .4, pow: true, show: 'x', max: 15, cost: 2, at: [1.7, 0] },
    { id: 'gold2', branch: 'gain', name: '특별 수당', stat: '버는 골드', per: .4, pow: true, show: 'x', max: 15, from: ['gold', 10], cost: 12, at: [2.9, 0] },
    { id: 'gold3', branch: 'gain', name: '위험 수당', stat: '버는 골드', per: .4, pow: true, show: 'x', max: 15, from: ['gold2', 10], cost: 70, at: [4.1, 0] },
    { id: 'gold4', branch: 'gain', name: '명장 수당', stat: '버는 골드', per: .4, pow: true, show: 'x', max: 15, from: ['gold3', 10], cost: 400, at: [5.3, 0] },
    { id: 'loot', branch: 'gain', name: '전리품', stat: '처치 골드', per: 0.3, max: 5, from: ['gold', 3], cost: 2, up: 1.6, at: [2.3, -1.1] },
    { id: 'vein', branch: 'gain', name: '금맥', stat: '골드 보너스 확률', per: 0.03, max: 5, from: ['gold', 3], cost: 2, up: 1.6, at: [2.3, 1.1] },
    { id: 'bonus', branch: 'gain', name: '노다지', stat: '골드 보너스 배율', per: 0.5, show: '배', max: 6, from: ['vein', 1], cost: 4, up: 1.6, at: [3.5, 1.1] },

    { id: 'wide', branch: 'yard', name: '가로줄 추가', stat: '연습용 허수아비 가로줄', per: 1, show: '줄', max: 5, cost: 1, up: 4, at: [1.7, -0.6] },
    { id: 'deep', branch: 'yard', name: '세로줄 추가', stat: '연습용 허수아비 세로줄', per: 1, show: '줄', max: 5, cost: 1, up: 4, at: [1.7, 0.6] },
    { id: 'again', branch: 'yard', name: '빠른 보충', stat: '모두 썬 뒤 다시 설 때까지 걸리는 시간', per: -0.12, max: 5, from: ['wide', 1], cost: 2, up: 1.6, at: [2.9, -0.6] },
    { id: 'flood', branch: 'yard', name: '황금 물결', stat: '모두 보물 허수아비로 다시 설 확률', per: 0.01, max: 5, from: ['deep', 1], cost: 6, up: 2, at: [2.9, 0.6] },

    { id: 'haggle', branch: 'smith', name: '절약가', stat: '강화 비용', per: -0.06, pow: true, max: 10, cost: 1, up: 1.4, at: [1.7, 0] },
    { id: 'bargain', branch: 'smith', name: '흥정', stat: '제작 비용', per: -0.06, pow: true, max: 10, from: ['haggle', 1], cost: 1, up: 1.4, at: [2.3, -1.1] },
    { id: 'straw', branch: 'smith', name: '볏짚 더미', stat: '상점 비용', per: -0.06, pow: true, max: 10, from: ['haggle', 1], cost: 1, up: 1.4, at: [2.3, 1.1] },
    { id: 'seed', branch: 'smith', name: '쌈짓돈', stat: '시작 골드', per: 1e4, show: 'n', max: 10, from: ['haggle', 1], at: [2.9, 0], note: '배울 때, 그리고 환생할 때마다 받는다' },
    { id: 'seed2', branch: 'smith', name: '목돈', stat: '시작 골드', per: 1e8, show: 'n', max: 10, from: ['seed', 5], cost: 6, at: [4.1, 0], note: '배울 때, 그리고 환생할 때마다 받는다' },
    { id: 'seed3', branch: 'smith', name: '한밑천', stat: '시작 골드', per: 1e13, show: 'n', max: 10, from: ['seed2', 5], cost: 40, at: [5.3, 0], note: '배울 때, 그리고 환생할 때마다 받는다' },
    { id: 'keep', branch: 'smith', name: '대물림', stat: '+10으로 가지고 시작하는 검', per: 1, show: '자루', max: 10, from: ['bargain', 1], cost: 8, up: 1.7, at: [3.5, -1.1], note: '단검부터 차례로. 배울 때, 그리고 환생할 때마다 받는다' },
  ].map((k) => ({ max: 1, cost: 1, up: 1, from: null, ...k }));
  const SKILL = Object.fromEntries(SKILLS.map((k) => [k.id, k]));

  // ── 허수아비 ──
  // 연습용: 재질마다 네 등급이고 한 번 업그레이드할 때마다 체력이 2배다. 도전용: 재질마다 하나이고 체력은 그 재질의 연습용(등급 없음)의 4배, 다음 재질마다 16배다
  const DUMMIES = ['짚', '통나무', '옹기', '벽돌', '바위', '구리', '청동', '무쇠', '강철', '백은', '황금', '백금', '호박', '산호', '비취', '진주', '자수정', '수정', '루비', '사파이어', '흑요석', '금강석',
    '화석', '수은', '맹독', '얼음', '용암', '용비늘', '운철', '그림자', '안개', '구름', '파도', '폭풍', '번개', '노을', '무지개', '오로라', '신기루', '혜성', '별', '은하', '달', '태양']; // 검이 모두 나온 뒤 그 마지막 검으로 써는 것이 태양이다
  const RANKS = ['', '정예 ', '대장 ', '제왕 '], HP = 50, CAP = 1e300; // CAP: 이 위로는 배정밀도가 넘친다
  const GOAL = DUMMIES.length - 1, LAST = 240; // GOAL: 도전용 태양 허수아비. 이 뒤로는 모두 공허 허수아비다. LAST: 마지막 도전용
  const matName = (t) => DUMMIES[t] || '공허';
  const tierOf = (p) => Math.floor(p / 4), rankOfFarm = (p) => p % 4; // p: 연습용이 업그레이드된 횟수
  const farmHp = (p) => HP * Math.pow(2, p), farmName = (p) => `${RANKS[rankOfFarm(p)]}${matName(tierOf(p))} 허수아비`;
  const duelHp = (t) => 4 * farmHp(4 * t), duelName = (t) => `${matName(t)} 허수아비`;
  const farmTop = (s) => 4 * s.stage - 1; // 마지막에 썬 도전용의 재질까지 업그레이드할 수 있다. 처음에는 제왕 짚까지
  const ROWS = 3, FIELD = { most: 8, gap: 1.6 }, gridOf = (s) => ({ cols: ROWS + modsOf(s).wide, rows: ROWS + modsOf(s).deep }), countOf = (s) => gridOf(s).cols * gridOf(s).rows; // 연습용이 서는 자리. ROWS: 처음의 가로와 세로, most: 가로와 세로로 가장 많이 설 수 있는 수, gap: 간격(미터). 글라디우스의 찌르기가 둘까지 꿰뚫는 간격이다

  // ── 상점 ── 골드로 사는 업그레이드. 재질은 farm에, 나머지는 산 횟수를 shop에 적는다
  // 모두 레벨 1에서 시작해 살 때마다 한 레벨씩 오른다. base: 레벨 1의 값, per: 레벨마다 오르는 값, max: 몇 번 살 수 있는가, cost: 첫 값, up: 살 때마다 값이 몇 배가 되는가
  // hit: 한 번 맞을 때마다, kill: 썰릴 때 주는 골드(짚 허수아비 기준. 등급이 오를 때마다 둘 다 2배)
  // 보물 허수아비: 연습용이 새로 설 때 odds의 확률로 나오고 골드를 rich배 준다. 콤보: time초 안에 이어서 일격에 썰면 쌓이고, 하나마다 그때 버는 골드가 combo만큼 는다. cap까지만 는다
  const WARES = [
    { id: 'grade' },
    { id: 'hit', base: 2, per: 2, max: 10, cost: 100, up: 5000 }, { id: 'kill', base: 10, per: 5, max: 15, cost: 200, up: 5000 },
    { id: 'odds', base: 0.01, per: 0.014, max: 10, cost: 1000, up: 3000 }, { id: 'rich', base: 5, per: 1, max: 10, cost: 5000, up: 3000 },
    { id: 'combo', base: 0.01, per: 0.005, max: 8, cost: 800, up: 5000 }, { id: 'cap', base: 10, per: 5, max: 8, cost: 600, up: 5000 }, { id: 'time', base: 2, per: 0.5, max: 6, cost: 400, up: 10000 },
  ];
  const WARE = Object.fromEntries(WARES.map((w) => [w.id, w]));
  const perk = (s, id, n = s.shop[id] || 0) => +(WARE[id].base + WARE[id].per * n).toFixed(6); // n번 샀을 때의 값

  // ── 계산 ──────────────────────────────────────────────────
  // 이 스킬이 n레벨일 때 올려 주는 값
  const gainOf = (k, n) => (k.pow ? Math.pow(1 + k.per, n) - 1 : +(k.per * n).toFixed(6));
  function mods(skills) {
    const v = (id) => gainOf(SKILL[id], Math.min(skills[id] || 0, SKILL[id].max)), x = (id) => 1 + v(id), line = (id) => SKILLS.filter((k) => k.id.replace(/\d$/, '') === id).map((k) => k.id); // line: 같은 줄기의 스킬들
    return {
      atk: line('power').reduce((a, id) => a + v(id), 0), time: 1 / x('speed'), duel: x('duel'), walk: x('walk'), gold: line('gold').reduce((a, id) => a * x(id), 1), loot: x('loot'), odds: LUCK + v('vein'), bonus: LUCK_X + v('bonus'),
      wide: v('wide'), deep: v('deep'), again: x('again'), flood: v('flood'), enh: x('haggle'), craft: x('bargain'), farm: x('straw'), seed: line('seed').reduce((a, id) => a + v(id), 0), keep: v('keep'),
    };
  }
  const memo = new WeakMap(), modsOf = (s) => { const key = JSON.stringify(s.skills), was = memo.get(s); if (was?.key === key) return was.m; const m = mods(s.skills); memo.set(s, { key, m }); return m; }; // 스킬을 모두 넣은 값. 한 타마다 여러 번 찾으므로 적어 둔다

  // 강화: 언제나 성공한다. 한 번마다 처음 공격력의 10%씩 오르고, 마지막 +MAX에서 통째로 2배가 된다
  const MAX = 10, STEP = 0.1;
  const growth = (lv) => (1 + STEP * lv) * Math.pow(2, Math.floor(lv / MAX));
  const atkOf = (id, lv) => Math.min(CAP, SWORD[id].atk * growth(lv));
  const swordAtk = (s) => { const id = best(s); return id ? atkOf(id, s.swords[id]) : 0; }; // 무기 공격력: 마지막에 만든 검의 공격력. 예전 검을 들고 있어도 같다
  const attack = (s) => Math.min(CAP, swordAtk(s) + modsOf(s).atk); // 전체 공격력: 무기 공격력 + 스킬의 공격력
  const blowOf = (id) => sumOf(SWORD[id].move); // 한 번 공격하면 도전용에게 모두 합쳐 공격력의 몇 배가 들어가는가
  const foeHits = (id) => (SWORD[id].move.turns ? 1 : SWORD[id].move.hits.reduce((a, h) => a + (h.alone || !h.x ? 0 : h.n), 0)); // 그때의 타수
  const paceOf = (id, m) => { const mv = SWORD[id].move; return mv.steady ? mv.hit * m.time + mv.time - mv.hit : mv.time * m.time; }; // 한 번 공격하는 데 실제로 걸리는 시간(초)
  const speedOf = (id, m) => 1 / paceOf(id, m); // 1초에 몇 번 공격하는가
  // 범위와 타수별 데미지를 글로: '앞 3m, 90도', '7,500% + 전기 3,000% x 10'
  const m1 = (x) => +x.toFixed(1) + 'm', AREA = {
    one: (a) => `앞의 하나, ${m1(a.r)}`, near: (a) => `가까운 ${['', '하나', '둘', '셋'][a.n]}, ${m1(a.r)}`, line: (a) => `${a.say || '한 줄'} ${m1(a.r)}, 폭 ${m1(a.w)}`, circle: (a) => `${m1(a.at)} 앞의 둘레 ${m1(a.r)}`,
    toss: (a) => (a.say ? `${a.say}의 둘레 ${m1(a.blast)}, ${m1(a.r)}까지` : `${m1(a.r)}까지 던져 둘레 ${m1(a.blast)}`), arc: (a) => (a.say ? `${a.say} ${m1(a.r)}` : a.deg >= 360 ? `둘레 전부 ${m1(a.r)}` : `앞 ${m1(a.r)}, ${a.deg}도`),
  };
  const areaText = (id) => (SWORD[id].move.areas || [SWORD[id].move.area]).map((a, i) => `${SWORD[id].move.areas ? SWORD[id].move.hits[i].say + ' ' : ''}${AREA[a.type](a)}`).join('. ');
  const hitText = (id) => SWORD[id].move.hits.map(({ x, n, say }) => `${say ? say + ' ' : ''}${x ? Math.round(x * 100).toLocaleString('en-US') + '%' : ''}${n > 1 ? (x ? ` x ${n}` : `${n}번`) : ''}`).join(SWORD[id].move.turns ? ', ' : ' + ');
  const reachOf = (id) => { const a = SWORD[id].move.area; return a.r + (a.at || 0); }; // 앞으로 닿는 거리

  // ── 골드 ──
  // 데미지와 상관없이 한 번 맞을 때마다 정해진 만큼(hit), 썰리면 거기에 더해(kill) 번다. 둘 다 연습용의 등급이 오를 때마다 2배가 된다. 환생한 뒤에는 yieldOf만큼이다
  const LUCK = 0.05, LUCK_X = 2; // LUCK: 골드 보너스 확률, LUCK_X: 그 배율
  // 환생 배율: 환생하기 전까지 만들어 본 검(rise)마다 버는 골드가 RISE_X배. 거기에 더해 그때의 재질(back)에 닿기 전에는 이미 그 재질을 써는 만큼 벌어서, 예전 검까지 몇 분 안에 되찾는다
  // 그동안에도 재질을 올리면 조금씩은 더 번다. 짚은 그 재질의 1 / 2^SLACK만큼 번다
  const RISE_X = 1.6, SLACK = 2, riseOf = (s) => Math.pow(RISE_X, s.rise), backOf = (s) => Math.max(0, 4 * (s.rise - 1) - 1);
  const yieldOf = (s, p) => { const q = backOf(s); return riseOf(s) * Math.pow(2, p < q ? q - SLACK * (1 - p / q) : p); };
  const hitGold = (s, m, p = s.farm.p) => perk(s, 'hit') * yieldOf(s, p) * m.gold, killGold = (s, m, p = s.farm.p) => perk(s, 'kill') * yieldOf(s, p) * m.gold * m.loot, fullGold = (s, m, p) => hitGold(s, m, p) + killGold(s, m, p); // fullGold: 한 마리를 일격에 썰어서 버는 골드

  const ENH_UP = 1.17, GRADE = 20; // 재질 하나(네 등급)의 값도 검과 같은 빠르기로 오른다
  const enhCost = (id, lv, m) => Math.min(CAP, Math.ceil(SWORD[id].enh * Math.pow(ENH_UP, lv) * m.enh));
  const enhSum = (id, lv, n, m) => { let c = 0; for (let i = 0; i < n; i++) c += enhCost(id, lv + i, m); return c; }; // n번 이어서 강화하는 비용
  const toMax = (lv) => Math.max(0, MAX - lv); // 남은 강화 횟수
  const craftCost = (id, m) => Math.ceil(SWORD[id].cost * m.craft);
  const gradeCost = (p, m) => Math.ceil(two(GRADE * swell(p / 4)) * m.farm);

  // 이 상품의 지금 값. full: 더 살 수 없다, shut: 도전을 더 넘어야 살 수 있다, lv: 지금 레벨
  function ware(s, id) {
    const w = WARE[id], m = modsOf(s), n = s.shop[id] || 0;
    if (id === 'grade') return { cost: gradeCost(s.farm.p, m), lv: s.farm.p + 1, full: false, shut: s.farm.p >= farmTop(s) };
    return { cost: Math.ceil(two(w.cost * Math.pow(w.up, n)) * m.farm), lv: n + 1, full: n >= w.max, shut: false };
  }
  const canBuy = (s, id) => { const { cost, full, shut } = ware(s, id); return !full && !shut && s.gold >= cost; };
  function buy(s, id) {
    if (!canBuy(s, id)) return false; spend(s, ware(s, id).cost);
    if (id === 'grade') s.farm.p++; else s.shop[id] = (s.shop[id] || 0) + 1; return true;
  }

  // ── 콤보 ── 저장하지 않는다. n: 이어서 일격에 썬 수, left: 끊길 때까지 남은 시간(초). 둘째부터 콤보로 친다
  const comboBonus = (s) => (s.combo.n < 2 ? 0 : perk(s, 'combo') * Math.min(s.combo.n, perk(s, 'cap')));
  function coolCombo(s, dt) { if (s.combo.n && (s.combo.left -= dt) <= 0) s.combo = { n: 0, left: 0 }; }

  // ── 스킬 ──
  const rankOf = (s, id) => s.skills[id] || 0;
  const reached = (s, k) => !k.from || rankOf(s, k.from[0]) >= k.from[1]; // 앞 스킬을 필요한 만큼 찍었는가
  const opened = (s) => s.births > 0, dpCost = (k, n) => Math.round(k.cost * Math.pow(k.up, n)); // opened: 스킬트리가 열렸는가, dpCost: n레벨에서 다음 레벨로 가는 데 드는 DP
  const canLearn = (s, k) => opened(s) && reached(s, k) && rankOf(s, k.id) < k.max && s.dp >= dpCost(k, rankOf(s, k.id));
  function learn(s, id) {
    const k = SKILL[id]; if (!k || !canLearn(s, k)) return false;
    s.dp -= dpCost(k, rankOf(s, id)); s.skills[id] = rankOf(s, id) + 1; endow(s); return true;
  }
  const wipeGain = (s) => SKILLS.reduce((a, k) => { for (let n = 0; n < rankOf(s, k.id); n++) a += dpCost(k, n); return a; }, 0), wipeCost = (s) => two(10 * ROWS * ROWS * fullGold(s, mods({})));
  // 스킬 초기화: 골드를 내고 쓴 DP를 돌려받는다
  function wipe(s) { const back = wipeGain(s), cost = wipeCost(s); if (back <= 0 || s.gold < cost) return 0; spend(s, cost); s.skills = {}; s.dp += back; return back; }

  // ── 환생 ──
  // 도전을 하나라도 넘으면 할 수 있다. 골드와 검, 재질, 도전이 처음으로 돌아가는 대신 이번 생에 넘은 도전만큼 DP를 받는다. 뒤의 도전일수록 많이 준다
  const DP = 2, DP_UP = 1.2, dpOf = (t) => Math.round(DP * Math.pow(DP_UP, t - 1)); // dpOf: t번째 도전의 몫
  const pending = (s) => { let n = 0; for (let t = 1; t < s.stage; t++) n += dpOf(t); return n; }, canRebirth = (s) => s.stage > 1; // pending: 지금 환생하면 받을 DP
  const riseTo = (s) => Math.pow(RISE_X, Math.max(s.rise, SWORD[best(s)].i + 1)); // 지금 환생하면 되는 골드의 환생 배율
  function rebirth(s) {
    if (!canRebirth(s)) return false; giveBack(s); s.met = SWORDS.filter((w) => known(s, w.id)).length; const f = fresh(), dp = pending(s);
    s.dp += dp; s.stats.dp += dp; s.births++; s.rise = Math.max(s.rise, SWORD[best(s)].i + 1); for (const k of ['gold', 'stage', 'swords', 'held', 'farm', 'combo', 'slot', 'seeded']) s[k] = f[k]; endow(s); s.held = best(s); return true; // 상점의 나머지 상품, 스킬, DP, 기록은 남는다
  }
  // 시작할 때 주는 것(시작 골드, 물려받는 검)을 아직 받지 않은 만큼만 준다. 스킬을 초기화했다가 다시 배워도 한 생에 두 번 받지 않는다
  function endow(s) {
    const m = modsOf(s); if (m.seed > s.seeded) { s.gold = Math.min(CAP, s.gold + m.seed - s.seeded); s.seeded = m.seed; }
    for (const w of SWORDS.slice(0, m.keep ? m.keep + 1 : 0)) { s.swords[w.id] = MAX; if (s.loan) s.loan.swords[w.id] = MAX; } s.seen = Math.max(s.seen, SWORD[best({ swords: own(s) })].i + 1);
  }

  // ── 슬롯머신 ── 건 골드(bet)를 내고 세 칸을 돌린다. 셋이 같으면 x배를 받는다. 받을 골드(win)가 건 것보다 많으면 당첨이고, 슬롯머신 허수아비를 썰어야 들어온다. 1배까지는 멈추는 순간 바로 돌려받는다
  const REELS = [{ id: 'kaki', name: '감', x: 0.5, p: 0.5 }, { id: 'coin', name: '금화', x: 1, p: 0.3 }, { id: 'sword', name: '검', x: 5, p: 0.08 }, { id: 'star', name: '별', x: 20, p: 0.015 }, { id: 'crown', name: '왕관', x: 100, p: 0.005 }], NEAR = 0.05; // 나머지 10%가 꽝이다. NEAR: 그중 앞의 두 그림이 같은 꽝. 나머지 꽝은 셋이 모두 다르다
  const setBet = (s, x) => (s.slot.bet = Math.floor(Math.max(0, Math.min(s.gold, x)))); // 가진 골드까지만 건다
  function spin(s, rnd = Math.random) {
    const { bet, win } = s.slot; if (win || !(bet > 0) || !pay(s, bet)) return null; s.stats.spins++;
    let r = rnd(), hit = REELS.findIndex((q) => (r -= q.p) < 0), reels = [hit, hit, hit];
    if (hit < 0) { const left = REELS.map((_, i) => i), draw = () => left.splice(Math.floor(rnd() * left.length), 1)[0], a = draw(), b = draw(); reels = r < NEAR ? [a, a, b] : [a, b, draw()]; } else Object.assign(s.slot, { win: Math.min(CAP, Math.floor(bet * REELS[hit].x)), hit });
    return { reels, hit, bet, win: s.slot.win };
  }
  function cash(s) { const { win } = s.slot; s.gold = Math.min(CAP, s.gold + win); if (REELS[s.slot.hit].x > 1) s.stats.won = Math.min(CAP, s.stats.won + win); s.slot.win = 0; return win; }

  // ── 상태 ──────────────────────────────────────────────────
  // stage: 지금 서 있는 도전용의 재질 번호, swords: 가진 검과 강화 수치, held: 손에 든 검, seen: 이제껏 만들어 본 검의 수, met: 지난 생까지 생김새를 본 검의 수, loan: 디버그로 모든 검을 빌리기 전의 검, farm: 연습용의 업그레이드(p), shop: 상점에서 산 횟수, births: 환생한 횟수, seeded: 이번 생에 받은 시작 골드
  const VERSION = 16;
  function fresh() {
    return {
      v: VERSION, gold: 0, spent: 0, stage: 1, swords: { wood: 0 }, held: 'wood', seen: 1, met: 0, loan: null, farm: { p: 0 }, shop: {}, slot: { bet: 0, win: 0, hit: 0 }, combo: { n: 0, left: 0 }, skills: {}, dp: 0, births: 0, rise: 0, seeded: 0, ended: false,
      stats: { swings: 0, cut: 0, duel: 0, rich: 0, combo: 0, enh: 0, crafted: 0, time: 0, top: 0, dp: 0, spins: 0, won: 0 },
      opts: { mute: false, vol: 1, sens: 1 },
    };
  }
  // 저장본을 믿지 않고 모양을 맞춘다. 15판까지는 규칙이 달라 처음부터 다시 하고, 옵션만 이어받는다
  function revive(raw) {
    const s = fresh(), num = (v, lo, hi) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : null), put = (o, k, v) => { if (v !== null) o[k] = v; };
    s.opts.mute = !!raw?.opts?.mute; put(s.opts, 'vol', num(raw?.opts?.vol, 0, 1)); put(s.opts, 'sens', num(raw?.opts?.sens, 0.2, 3));
    if (raw?.v !== VERSION) return s;
    for (const k of ['gold', 'spent']) put(s, k, num(raw[k], 0, CAP));
    s.stage = Math.floor(num(raw.stage, 1, LAST) ?? 1); s.dp = Math.floor(num(raw.dp, 0, 1e9) ?? 0); s.ended = !!raw.ended;
    for (const w of SWORDS) { const lv = num(raw.swords?.[w.id], 0, MAX); if (lv !== null) s.swords[w.id] = Math.floor(lv); }
    for (const w of SWORDS.slice(0, SWORD[best(s)].i)) s.swords[w.id] ??= MAX; // 검의 순서가 바뀌어 중간이 비면 채운다
    s.held = owned(s, raw.held) ? raw.held : best(s); if (raw.loan) { const l = { swords: { wood: 0 }, held: 'wood' }; for (const w of SWORDS) { const lv = num(raw.loan.swords?.[w.id], 0, MAX); if (lv !== null) l.swords[w.id] = Math.floor(lv); } l.held = owned(l, raw.loan.held) ? raw.loan.held : best(l); s.loan = l; }
    const n = SWORD[best({ swords: own(s) })].i + 1; s.seen = Math.floor(num(raw.seen, n, SWORDS.length) ?? n);
    s.met = Math.floor(num(raw.met, 0, SWORDS.length) ?? 0); put(s, 'seeded', num(raw.seeded, 0, CAP)); s.births = Math.floor(num(raw.births, 0, 1e6) ?? 0); s.rise = s.births ? Math.floor(num(raw.rise, 1, SWORDS.length) ?? s.seen) : 0; for (const k of ['bet', 'win']) put(s.slot, k, num(raw.slot?.[k], 0, CAP)); s.slot.hit = Math.floor(num(raw.slot?.hit, 0, REELS.length - 1) ?? 0);
    s.farm.p = Math.floor(num(raw.farm?.p, 0, farmTop(s)) ?? 0);
    for (const w of WARES) { const n = raw.shop?.[w.id]; if (w.max && n > 0) s.shop[w.id] = Math.min(w.max, n | 0); }
    for (const k of SKILLS) { const n = raw.skills?.[k.id]; if (n > 0) { s.skills[k.id] = Math.min(k.max, n | 0); if (k.id.startsWith('power')) s.dp += k.cost * Math.max(0, Math.min(10, n | 0) - k.max); } } // 공격력 스킬이 10레벨까지 있던 때의 저장본은 넘치는 만큼 DP를 돌려준다
    for (const k in s.stats) put(s.stats, k, num(raw.stats?.[k], 0, CAP));
    return s;
  }

  const owned = (s, id) => Object.hasOwn(s.swords, id), prev = (id) => SWORDS[SWORD[id].i - 1]?.id;
  const shown = (s, id) => owned(s, id) || owned(s, prev(id)); // 모루에서 보이는가. 앞의 검이 있으면 윤곽이 보인다
  const ready = (s, id) => !owned(s, id) && owned(s, prev(id)) && lvOf(s, prev(id)) >= MAX; // 제작할 수 있는가. 앞의 검이 +10이어야 한다
  const known = (s, id) => SWORD[id].i < Math.max(s.seen, s.met) || ready(s, id); // 생김새와 이름을 아는가
  const best = (s) => SWORDS.findLast((w) => owned(s, w.id))?.id ?? null; // 가진 검 가운데 가장 나중에 만든 검
  // 디버그: 모든 검을 빌렸다가(가진 검은 그대로, 없는 검은 +0) 빌리기 전으로 되돌린다. loan: 빌리기 전의 검과 손에 든 검. 빌린 검은 만들어 본 것으로 치지 않는다
  const own = (s) => s.loan?.swords || s.swords;
  function lend(s) { if (s.loan) return false; s.loan = { swords: { ...s.swords }, held: s.held }; for (const w of SWORDS) s.swords[w.id] ??= 0; return true; }
  function giveBack(s) { if (!s.loan) return false; s.swords = s.loan.swords; s.held = s.loan.held; s.loan = null; return true; }
  const lvOf = (s, id) => s.swords[id] || 0;
  function spend(s, cost) { s.gold -= cost; s.spent = Math.min(CAP, s.spent + cost); }
  const pay = (s, cost) => (s.gold >= cost ? (spend(s, cost), true) : false);

  const craftable = (s, id) => ready(s, id) && s.gold >= craftCost(id, modsOf(s));
  function craft(s, id) { if (!ready(s, id) || !pay(s, craftCost(id, modsOf(s)))) return false; s.swords[id] = 0; s.seen = Math.max(s.seen, SWORD[id].i + 1); s.held = id; s.stats.crafted++; return true; } // 새 검은 바로 손에 든다
  function hold(s, id) { if (!owned(s, id) || s.held === id) return false; s.held = id; return true; }
  function enhance(s, id, n = 1) { if (!owned(s, id) || !(n >= 1 && n <= toMax(lvOf(s, id))) || !pay(s, enhSum(id, lvOf(s, id), n, modsOf(s)))) return false; s.swords[id] += n; s.stats.enh += n; return true; }

  // ── 공격 ──
  // 한 번 공격을 시작한다. 돌려준 것을 들고 타마다 land를 부른다. sum: 이번 공격에서 도전용에 들어간 데미지
  function swing(s) { s.stats.swings++; return { id: s.held, sum: 0, over: false }; }
  const echo = (blow) => ({ id: blow.id, sum: 0, over: false }); // 뒤늦게 이어지는 타(alone)는 도전용에게 저마다 따로 친다
  // 그 공격의 한 타. g: hits의 몇 번째 데미지인가, farm: 이 타에 맞은 연습용들({ hp, max, rich }). hp는 여기서 깎는다. foe: 도전용도 맞았는가, raw: 배율 대신 그대로 옮겨 줄 데미지
  // 연습용은 타마다 골드를 주고 잃은 체력이 쌓인다. 멀쩡하던 것을 공격 한 번으로 썰면(whole) 콤보가 는다. 도전용은 한 번 공격의 합계가 최대 체력 이상이어야 썰리고, 아니면 전부 회복한다
  function land(s, blow, g, farm, foe, rnd = Math.random, raw = 0) {
    const m = modsOf(s), h = SWORD[blow.id].move.hits[g], atk = attack(s), roll = (x) => Math.min(CAP, Math.max(1, Math.floor(atk * x * (0.92 + 0.16 * rnd())))), out = { hits: [], foe: null, gold: 0 };
    for (const d of farm) {
      if (d.blow !== blow) { d.blow = blow; d.whole = d.hp >= d.max; }
      const dmg = raw || roll(h.x), lost = Math.min(d.hp, dmg); d.hp -= lost;
      const kill = d.hp <= 0, bonus = rnd() < m.odds ? m.bonus : 1, rich = d.rich ? perk(s, 'rich') : 1;
      const clean = kill && d.whole; if (kill) { s.stats.cut++; if (d.rich) s.stats.rich++; } if (clean) { s.combo = { n: s.combo.n + 1, left: perk(s, 'time') }; s.stats.combo = Math.max(s.stats.combo, s.combo.n); }
      const gold = Math.max(1, Math.round((hitGold(s, m) + (kill ? killGold(s, m) : 0)) * rich * (clean ? 1 + comboBonus(s) : 1) * bonus)); // 보물, 콤보, 보너스는 이 타로 번 골드 전부에 곱해진다
      out.hits.push({ dmg, over: dmg - lost, kill, gold, bonus, rich }); out.gold += gold; s.stats.top = Math.max(s.stats.top, dmg);
    }
    s.gold = Math.min(CAP, s.gold + out.gold);
    if (foe && !blow.over) {
      const hp = duelHp(s.stage), dmg = roll((h.foe ?? h.x) * m.duel), before = blow.sum; blow.sum = Math.min(CAP, blow.sum + dmg); s.stats.top = Math.max(s.stats.top, blow.sum);
      const kill = blow.sum >= hp; out.foe = { dmg, before, sum: blow.sum, hp, kill, stage: s.stage, dp: 0, goal: false };
      if (kill) {
        blow.over = true; s.stats.duel++; out.foe.dp = s.stage < LAST ? dpOf(s.stage) : 0; // 환생할 때 받을 몫
        if (s.stage === GOAL && !s.ended) s.ended = out.foe.goal = true;
        if (s.stage < LAST) s.stage++; // 연습용을 다음 재질까지 업그레이드할 수 있다
      }
    }
    return out;
  }
  // 지금 한 번 공격하면 도전용 체력의 몇 배까지 내는가 (데미지 폭의 가운데 값)
  const duelRatio = (s) => (s.held ? (attack(s) * blowOf(s.held) * modsOf(s).duel) / duelHp(s.stage) : 0);

  // ── 숫자 읽기 ─────────────────────────────────────────────
  // 1,000배마다 단위가 하나씩 오른다: K, M, B, T, 그 뒤로는 aa, ab, … az, ba, …
  const UNITS = ['', 'K', 'M', 'B', 'T'], abc = (n) => String.fromCharCode(97 + n);
  const unit = (u) => UNITS[u] ?? abc(Math.floor((u - 5) / 26)) + abc((u - 5) % 26);
  function fmt(x) {
    if (!(x > 0)) return '0'; if (x === Infinity) return '∞';
    x *= 1 + 1e-12; let u = 0;
    while (x >= 1000) { x /= 1000; u++; }
    const k = u === 0 || x >= 100 ? 1 : x >= 10 ? 10 : 100; // 앞 세 자리까지
    return Math.floor(x * k) / k + unit(u);
  }

  // 적은 글자를 수로: '1500', '2.5M', '3aa'. 읽을 수 없으면 null
  function parse(text) {
    const [, n, u] = /^([\d.,]+)\s*([a-z]{0,2})$/i.exec(String(text).trim()) || [], x = n ? +n.replace(/,/g, '') : NaN; if (!(x > 0)) return null;
    const k = !u ? 0 : u.length === 1 ? UNITS.indexOf(u.toUpperCase()) : (u.toLowerCase().charCodeAt(0) - 97) * 26 + u.toLowerCase().charCodeAt(1) - 97 + 5; return k < 0 ? null : Math.min(CAP, x * 1000 ** k);
  }

  const api = {
    SWORDS, SWORD, WARES, WARE, BRANCHES, SKILLS, SKILL, DUMMIES, RANKS, GOAL, LAST, CAP, FIELD, REELS, MAX, VERSION, inArea,
    matName, tierOf, rankOfFarm, farmHp, farmName, farmTop, duelHp, duelName, duelRatio, gainOf, mods, modsOf, growth, atkOf, swordAtk, attack, blowOf, foeHits, paceOf, speedOf, reachOf, riseOf, riseTo, yieldOf, backOf, craftable, areaText, hitText,
    gridOf, countOf, hitGold, killGold, fullGold, enhCost, enhSum, toMax, craftCost, gradeCost, perk, ware, canBuy, buy, comboBonus, coolCombo, rankOf, reached, opened, dpCost, canLearn, learn, wipeGain, wipeCost, wipe,
    dpOf, pending, canRebirth, rebirth, setBet, spin, cash, fresh, revive, owned, shown, ready, known, best, lvOf, spend, craft, hold, lend, giveBack, parse, enhance, swing, echo, land, fmt,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Logic = api;
})(typeof window !== 'undefined' ? window : globalThis);
