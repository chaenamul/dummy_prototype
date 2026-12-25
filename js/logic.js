// 게임 규칙과 숫자만 담당한다. 화면(DOM, three.js)은 전혀 모른다.
// 브라우저에서는 window.Logic, Node(tests/balance.js)에서는 module.exports로 쓴다.
(function (root) {
  'use strict';

  // ── 데이터 ────────────────────────────────────────────────
  // 재료 한 단계마다 공격력이 뛰는 폭은 STEPS를 따른다. 초반은 2배, 4배로 작고 강철부터 16배(허수아비 네 단계)다.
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

  // atk: 공격력 배율, crit: 치명타 확률, move: 그 검의 공격 하나
  // move의 name과 desc는 형태를 고를 때 보이는 설명, x: 한 타의 데미지가 공격력의 몇 배인가, time: 한 번에 걸리는 시간(초), hit: 그중 맞는 순간
  // sure: 반드시 치명타, pierce: 찌르기다. 나머지는 모두 베기다
  // hits: 몇 번 때리는가. 때릴 때마다 데미지와 치명타를 따로 정한다. 기본 횟수보다 늘면 한 번마다 step초 길어진다
  // free: 터지기 몇 초 전에 조작 제한이 풀리는가
  // steady: 맞은 뒤의 후딜레이는 공격 속도가 올라도 줄지 않는다 (공중에서 계속 써도 떨어질 시간이 남게)
  const SHAPES = [
    { id: 'long', name: '장검', atk: 1, crit: 0.05, move: { name: '베기', desc: '좌우로 번갈아 벤다', x: 1, time: 0.64, hit: 0.23 } },
    { id: 'dagger', name: '단검', atk: 0.4, crit: 0.05, move: { name: '베기', desc: '좌우로 번갈아 빠르게 벤다', x: 1, time: 0.32, hit: 0.1 } },
    { id: 'saber', name: '곡도', atk: 0.7, crit: 0.25, move: { name: '연속 베기', desc: '긋고 나서 하나씩 터뜨린다. 치명타는 따로 정해진다', x: 1, hits: 2, step: 0.12, steady: true, free: 0.23, time: 1.19, hit: 0.62 } },
    { id: 'great', name: '대검', atk: 1.4, crit: 0.05, move: { name: '내려찍기', desc: '천천히 들었다가 땅까지 벤다', x: 4, time: 2.4, hit: 1.15 } },
    { id: 'rapier', name: '세검', atk: 0.6, crit: 0.05, move: { name: '찌르기', desc: '팔을 끝까지 뻗어 꿰뚫는다. 반드시 치명타', pierce: true, x: 1.3, time: 0.9, hit: 0.34, sure: true } },
  ];
  const SHAPE = Object.fromEntries(SHAPES.map((s) => [s.id, s]));

  // ── 스킬트리 ──
  // 가운데서 다섯 갈래로 뻗는다. 허수아비를 썰 때마다 받는 DP(더미 포인트)로 찍는다. 서로 다른 스킬끼리는 곱해진다
  // BRANCHES의 dir: 뻗는 방향(도). 0은 오른쪽, 90은 아래
  const BRANCHES = [{ id: 'mat', name: '재료', dir: -81 }, { id: 'shape', name: '형태', dir: 0 }, { id: 'body', name: '능력치', dir: 78 }, { id: 'gain', name: '수련', dir: 144 }, { id: 'smith', name: '대장간', dir: 210 }];
  // from: [앞 스킬, 그 스킬이 몇 레벨이어야 열리는가], cost: 한 레벨에 드는 DP. 가운데서 멀수록 비싸다, at: 갈래 안에서의 자리 [가운데서 떨어진 거리, 옆으로 비킨 거리]
  // mats: 이 스킬이 여는 재료의 첫 번호와 끝 번호, shape: 이 스킬이 여는 형태, free: 처음부터 배운 것으로 친다
  // stat: 올려 주는 값의 이름, per: 한 레벨마다 오르는 양, pow: 레벨마다 곱해진다, unit: %가 아니라 개수로 세는 값의 단위
  const SKILLS = [
    // 재료
    { id: 'm1', branch: 'mat', name: '기초 합금', mats: [1, 2], at: [1.7, 0] },
    { id: 'm2', branch: 'mat', name: '고급 합금', mats: [3, 4], from: ['m1', 1], at: [2.7, 0] },
    { id: 'm3', branch: 'mat', name: '제철', mats: [5, 6], from: ['m2', 1], cost: 2, at: [3.7, 0] },
    { id: 'm4', branch: 'mat', name: '귀금속', mats: [7, 9], from: ['m3', 1], cost: 2, at: [4.7, 0] },
    { id: 'm5', branch: 'mat', name: '보석', mats: [10, 12], from: ['m4', 1], cost: 3, at: [5.7, 0] },
    { id: 'm6', branch: 'mat', name: '용의 유산', mats: [13, 15], from: ['m5', 1], cost: 3, at: [6.7, 0] },
    { id: 'm7', branch: 'mat', name: '하늘 광석', mats: [16, 18], from: ['m6', 1], cost: 4, at: [7.7, 0] },
    { id: 'm8', branch: 'mat', name: '별과 공허', mats: [19, Infinity], from: ['m7', 1], cost: 4, at: [8.7, 0] },
    { id: 'bargain', branch: 'mat', name: '흥정', stat: '재료값', per: -0.05, max: 4, from: ['m1', 1], at: [2.6, -1.1] },
    { id: 'salvage', branch: 'mat', name: '재활용', stat: '녹일 때 돌려받는 재료값', per: 0.1, max: 4, from: ['m2', 1], at: [3.4, 1.1] },
    { id: 'iron', branch: 'mat', name: '쇠 다루기', stat: '합금과 철 재료의 공격력', per: 0.1, max: 3, from: ['m3', 1], at: [4.4, -1.1] },
    { id: 'gem', branch: 'mat', name: '보석 세공', stat: '귀금속과 보석 재료의 공격력', per: 0.1, max: 3, from: ['m5', 1], cost: 2, at: [6.4, 1.1] },
    { id: 'star', branch: 'mat', name: '별빛 벼리기', stat: '용, 하늘, 별 재료의 공격력', per: 0.1, max: 3, from: ['m7', 1], cost: 2, at: [8.4, -1.1] },
    // 형태: 장검에서 시작해 하나씩 차례로 열리고, 형태마다 그 검에만 붙는 스킬이 딸린다
    { id: 'long', branch: 'shape', name: '장검', shape: 'long', free: true, at: [1.7, 0] },
    { id: 'long2', branch: 'shape', name: '장검 연마', stat: '장검 데미지', per: 0.1, max: 5, from: ['long', 1], at: [2.2, -1] },
    { id: 'long3', branch: 'shape', name: '정석', stat: '장검 공격 속도', per: 0.06, max: 3, from: ['long2', 2], cost: 2, at: [2.9, -1.9] },
    { id: 'long4', branch: 'shape', name: '셋째 칼', stat: '장검으로 때리는 세 번째 공격마다 데미지', per: 0.5, max: 3, from: ['long', 1], at: [2.2, 1] },
    { id: 'long5', branch: 'shape', name: '간파', stat: '장검 치명타 확률', per: 0.05, max: 3, from: ['long4', 1], cost: 2, at: [2.9, 1.9] },
    { id: 'dagger', branch: 'shape', name: '단검', shape: 'dagger', from: ['long', 1], at: [3.3, 0] },
    { id: 'dagger2', branch: 'shape', name: '단검 연마', stat: '단검 데미지', per: 0.25, max: 4, from: ['dagger', 1], at: [3.8, -1] },
    { id: 'dagger3', branch: 'shape', name: '급소 노리기', stat: '단검 치명타 확률', per: 0.1, max: 3, from: ['dagger2', 2], cost: 2, at: [4.5, -1.9] },
    { id: 'dagger4', branch: 'shape', name: '잰 손놀림', stat: '단검 공격 속도', per: 0.08, max: 3, from: ['dagger', 1], at: [3.8, 1] },
    { id: 'dagger5', branch: 'shape', name: '소매치기', stat: '단검으로 때려서 버는 골드', per: 0.2, max: 3, from: ['dagger4', 1], cost: 2, at: [4.5, 1.9] },
    { id: 'saber', branch: 'shape', name: '곡도', shape: 'saber', from: ['dagger', 1], at: [4.9, 0] },
    { id: 'saber3', branch: 'shape', name: '곡도 연마', stat: '연속 베기 데미지', per: 0.2, max: 4, from: ['saber', 1], at: [5.4, -1] },
    { id: 'saber2', branch: 'shape', name: '추가타', stat: '연속 베기 타격', per: 1, unit: '회', max: 2, from: ['saber3', 2], cost: 4, at: [6.1, -1.9] },
    { id: 'saber4', branch: 'shape', name: '번지는 검흔', stat: '연속 베기의 다음 타격마다 데미지', per: 0.1, max: 3, from: ['saber', 1], at: [5.4, 1] },
    { id: 'saber5', branch: 'shape', name: '벼린 날', stat: '곡도 치명타 데미지', per: 0.25, max: 3, from: ['saber4', 1], cost: 2, at: [6.1, 1.9] },
    { id: 'great', branch: 'shape', name: '대검', shape: 'great', from: ['saber', 1], at: [6.5, 0] },
    { id: 'great2', branch: 'shape', name: '대검 연마', stat: '내려찍기 데미지', per: 0.25, max: 4, from: ['great', 1], at: [7, -1] },
    { id: 'great5', branch: 'shape', name: '지진', stat: '내려찍기로 썰면 더 받는 골드', per: 0.5, max: 3, from: ['great2', 2], cost: 2, at: [7.7, -1.9] },
    { id: 'great3', branch: 'shape', name: '거인의 손', stat: '대검 공격 속도', per: 0.08, max: 3, from: ['great', 1], at: [7, 1] },
    { id: 'great4', branch: 'shape', name: '무게 싣기', stat: '대검 치명타 데미지', per: 0.3, max: 3, from: ['great3', 1], cost: 2, at: [7.7, 1.9] },
    { id: 'rapier', branch: 'shape', name: '세검', shape: 'rapier', from: ['great', 1], at: [8.1, 0] },
    { id: 'rapier2', branch: 'shape', name: '세검 연마', stat: '찌르기 데미지', per: 0.25, max: 4, from: ['rapier', 1], at: [8.6, -1] },
    { id: 'rapier5', branch: 'shape', name: '선수 치기', stat: '새 허수아비를 찌르기로 처음 때릴 때 데미지', per: 0.5, max: 3, from: ['rapier2', 2], cost: 2, at: [9.3, -1.9] },
    { id: 'rapier4', branch: 'shape', name: '빠른 발', stat: '세검 공격 속도', per: 0.06, max: 3, from: ['rapier', 1], at: [8.6, 1] },
    { id: 'rapier3', branch: 'shape', name: '바늘구멍', stat: '세검 치명타 데미지', per: 0.3, max: 3, from: ['rapier4', 1], cost: 2, at: [9.3, 1.9] },
    // 능력치
    { id: 'power', branch: 'body', name: '기초 근력', stat: '모든 데미지', per: 0.15, pow: true, max: 10, at: [1.7, 0] },
    { id: 'crit', branch: 'body', name: '약점 읽기', stat: '치명타 확률', per: 0.05, max: 5, from: ['power', 2], at: [2.6, -1.1] },
    { id: 'critx', branch: 'body', name: '정밀', stat: '치명타 데미지', per: 0.25, max: 5, from: ['crit', 2], cost: 2, at: [3.6, -1.4] },
    { id: 'plain', branch: 'body', name: '검술', stat: '치명타가 아닌 공격의 데미지', per: 0.1, max: 5, from: ['power', 2], at: [2.8, 0] },
    { id: 'speed', branch: 'body', name: '발도술', stat: '공격 속도', per: 0.05, max: 5, from: ['plain', 2], cost: 2, at: [3.8, -0.3] },
    { id: 'grudge', branch: 'body', name: '펜촉', stat: '10번째 공격마다 데미지', per: 1, max: 4, from: ['speed', 2], cost: 4, at: [4.8, -0.6] },
    { id: 'grit', branch: 'body', name: '끈기', stat: '같은 허수아비를 때릴 때마다(20번까지) 데미지', per: 0.01, max: 5, from: ['speed', 1], cost: 2, at: [4.8, 0.5] },
    { id: 'brave', branch: 'body', name: '기합', stat: '특성이 붙은 허수아비에게 주는 데미지', per: 0.1, max: 5, from: ['power', 2], at: [2.6, 1.1] },
    { id: 'first', branch: 'body', name: '초살', stat: '새 허수아비를 처음 때릴 때 데미지', per: 1, max: 4, from: ['brave', 2], cost: 3, at: [3.6, 1.3] },
    { id: 'hunt', branch: 'body', name: '대장 사냥', stat: '대장 허수아비에게 주는 데미지', per: 0.2, max: 4, from: ['first', 1], cost: 2, at: [4.7, 1.6] },
    // 수련
    { id: 'gold', branch: 'gain', name: '측정 수당', stat: '버는 골드', per: 0.5, max: 5, at: [1.7, 0] },
    { id: 'loot', branch: 'gain', name: '전리품', stat: '썰었을 때 더 받는 골드', per: 0.5, max: 5, from: ['gold', 2], at: [2.7, -0.6] },
    { id: 'critgold', branch: 'gain', name: '반짝이는 급소', stat: '치명타로 때려서 버는 골드', per: 0.5, max: 4, from: ['loot', 1], cost: 2, at: [3.6, -1.3] },
    { id: 'vein', branch: 'gain', name: '금맥', stat: '때려서 버는 골드가 10배가 될 확률', per: 0.02, max: 5, from: ['critgold', 2], cost: 2, at: [4.6, -1.6] },
    { id: 'bounty', branch: 'gain', name: '현상금', stat: '대장 허수아비를 썰면 더 받는 골드', per: 1, max: 3, from: ['loot', 2], cost: 2, at: [3.8, -0.2] },
    { id: 'spare', branch: 'gain', name: '이삭줍기', stat: '썰었을 때 DP를 하나 더 받을 확률', per: 0.08, max: 5, from: ['gold', 1], cost: 2, at: [2.7, 0.6] },
    { id: 'hazard', branch: 'gain', name: '위험 수당', stat: '특성이 붙은 허수아비를 때려서 버는 골드', per: 0.3, max: 4, from: ['spare', 1], cost: 2, at: [3.7, 0.9] },
    { id: 'trophy', branch: 'gain', name: '대장의 표식', stat: '대장 허수아비를 썰면 더 받는 DP', per: 1, unit: '', max: 2, from: ['hazard', 1], cost: 3, at: [4.8, 0.8] },
    // 대장간
    { id: 'haggle', branch: 'smith', name: '절약가', stat: '강화 비용', per: -0.05, pow: true, max: 5, at: [1.7, -0.5] },
    { id: 'safe', branch: 'smith', name: '든든한 모루', stat: '안전 강화 비용', per: -0.08, max: 4, from: ['haggle', 2], at: [2.7, -1.2] },
    { id: 'refund', branch: 'smith', name: '남은 숯', stat: '강화에 실패하면 돌려받는 비용', per: 0.1, max: 4, from: ['safe', 1], cost: 2, at: [3.7, -1.7] },
    { id: 'smith', branch: 'smith', name: '작은 행운', stat: '강화 성공률', per: 0.01, max: 5, from: ['haggle', 1], at: [2.9, -0.2] },
    { id: 'guard', branch: 'smith', name: '이중 담금질', stat: '파괴 확률', per: -0.1, max: 5, from: ['smith', 2], cost: 2, at: [3.9, -0.7] },
    { id: 'brace', branch: 'smith', name: '버팀목', stat: '하락할 때 그대로 유지될 확률', per: 0.1, max: 4, from: ['guard', 2], cost: 2, at: [4.9, -1] },
    { id: 'twice', branch: 'smith', name: '겹벼림', stat: '강화에 성공하면 한 단계 더 오를 확률', per: 0.05, max: 3, from: ['smith', 2], cost: 3, at: [4, 0.4] },
    { id: 'quality', branch: 'smith', name: '베테랑', stat: '새 검의 품질', per: 0.1, pow: true, max: 5, at: [1.7, 0.5] },
    { id: 'pace', branch: 'smith', name: '차분한 망치', stat: '제작할 때 바늘 빠르기', per: -0.06, max: 4, from: ['quality', 1], at: [2.7, 1] },
    { id: 'zone', branch: 'smith', name: '넓은 모루', stat: '제작할 때 성공 칸의 폭', per: 0.1, max: 4, from: ['pace', 1], cost: 2, at: [3.7, 1.5] },
    { id: 'head', branch: 'smith', name: '밑담금질', stat: '새 검의 강화 수치', per: 1, unit: '', max: 3, from: ['zone', 1], cost: 4, at: [4.8, 1.2] },
    { id: 'master', branch: 'smith', name: '걸작 솜씨', stat: '걸작의 품질', per: 0.2, max: 3, from: ['zone', 2], cost: 2, at: [4.6, 2.2] },
  ].map((k) => ({ max: 1, cost: 1, from: null, ...k }));
  const SKILL = Object.fromEntries(SKILLS.map((k) => [k.id, k]));

  const DUMMIES = ['짚', '통나무', '옹기', '바위', '청동', '무쇠', '강철', '백은', '황금', '비취', '수정', '얼음', '용암', '용비늘', '번개', '달', '태양'];
  const RANKS = ['', '질긴 ', '두 겹 ', '대장 '];

  const MAX_LV = 20;
  const RACK = 5; // 벽 거치대 칸 수
  const GOAL = 68; // 대장 태양 허수아비. 이 뒤로는 모두 공허 허수아비다
  const LAST = 298; // 마지막 단계
  const HITS = 5; // 제작 때 두드리는 횟수
  // 제작 막대. 바늘은 성공(완벽, 좋음)할 때마다 22%씩 빨라진다. 1이면 1초에 막대를 한 번 지난다
  const beatSpeed = (scores, m) => (m ? m.pace : 1) * 0.78 * Math.pow(1.22, scores.filter((v) => v >= 0.4).length);
  // 성공 칸의 폭: 처음 30%의 재료까지는 그대로고, 그 위로는 고르게 좁아져 마지막 재료에서 절반이 된다
  const beatZone = (mat, m) => (m ? m.zone : 1) * (1 - 0.5 * Math.min(1, Math.max(0, (mat / (MATERIALS.length - 1) - 0.3) / 0.7)));
  const BASE = 30; // 구리 장검의 공격력
  const HP = 100; // 첫 허수아비의 체력. 한 단계마다 2배가 된다
  const UP = 1.22; // 강화 한 번에 공격력이 몇 배가 되는가
  // 현재 단계 → 다음 단계. 성공·파괴를 뺀 나머지가 실패다
  const ODDS = [1, 0.95, 0.9, 0.85, 0.8, 0.75, 0.7, 0.65, 0.6, 0.55, 0.5, 0.45, 0.4, 0.35, 0.3, 0.25, 0.2, 0.15, 0.1, 0.05];
  const BREAKS = [0, 0, 0, 0, 0, 0, 0, 0.005, 0.01, 0.015, 0.02, 0.03, 0.04, 0.05, 0.06, 0.07, 0.08, 0.1, 0.12, 0.15];
  const DROP_FROM = 7; // 이때부터 실패하면 한 단계 내려간다
  // 안전 강화 값은 일반 강화의 몇 배인가. +7부터 나오고, 되돌릴 것이 많아질수록 비싸진다
  const SAFE = [2, 2.5, 3, 3.5, 4, 5, 6, 8, 10, 15, 20, 30, 50];
  const safeRate = (lv) => SAFE[Math.max(0, lv - DROP_FROM)];

  // ── 계산 ──────────────────────────────────────────────────
  const pow10 = (n) => Number('1e' + n);
  const hpOf = (stage) => HP * Math.pow(2, stage - 1);
  const dummyTier = (stage) => Math.floor((stage - 1) / 4);
  const dummyRank = (stage) => (stage - 1) % 4;
  function dummyName(stage) {
    const t = dummyTier(stage);
    return RANKS[dummyRank(stage)] + (DUMMIES[t] || '공허') + ' 허수아비';
  }

  // ── 특성 ──
  // 허수아비가 달고 나오는 저항. 무리마다 하나까지만 붙는다: 같은 무리끼리는 겹치거나(치명타 데미지와 확률), 둘이 모이면 어떤 공격도 통하지 않는다(베기와 찌르기)
  // of: 무리, val: 단계에 따른 세기 g(0~1)로 정하는 값, text: 설명
  const five = (x) => Math.round(x * 20) / 20, per = (x) => Math.round(x * 100) + '%';
  const TRAITS = [
    { id: 'big', of: 'body', name: '거구', val: (g) => ({ x: five(0.3 + 0.7 * g) }), text: (v) => `체력 +${per(v.x)}` },
    { id: 'critx', of: 'crit', name: '치명타 저항', val: (g) => ({ x: five(0.3 + 0.25 * g) }), text: (v) => `치명타 데미지 -${per(v.x)}` },
    { id: 'critp', of: 'crit', name: '급소 숨기기', val: () => ({ x: 0.5 }), text: (v) => `치명타 확률 -${per(v.x)}` },
    { id: 'slash', of: 'way', name: '베기 저항', val: (g) => ({ x: five(0.3 + 0.25 * g) }), text: (v) => `베기 데미지 -${per(v.x)}` },
    { id: 'pierce', of: 'way', name: '찌르기 저항', val: (g) => ({ x: five(0.3 + 0.25 * g) }), text: (v) => `찌르기 데미지 -${per(v.x)}` },
    { id: 'weak', of: 'sword', name: '약자 멸시', val: (g, stage) => ({ x: five(0.4 + 0.2 * g), n: Math.min(15, 5 + Math.floor((stage - TRAIT_FROM) / 8)) }), text: (v) => `+${v.n}보다 낮은 검의 데미지 -${per(v.x)}` },
    { id: 'taste', of: 'sword', name: '까다로운 눈', val: (g) => ({ x: five(0.3 + 0.2 * g), n: 1.2 + five(0.4 * g) }), text: (v) => `품질 ${per(v.n)}보다 낮은 검의 데미지 -${per(v.x)}` },
    { id: 'wary', of: 'time', name: '경계심', val: (g) => ({ x: 0.5, n: 3 + Math.round(3 * g) }), text: (v) => `처음 ${v.n}번의 공격은 데미지 -${per(v.x)}` },
    { id: 'adapt', of: 'time', name: '적응', val: (g) => ({ x: 0.03 + Math.round(2 * g) / 100, n: 10 }), text: (v) => `공격을 받을 때마다 데미지 -${per(v.x)} (${v.n}번까지)` },
  ];
  const TRAIT_FROM = 9, TRAIT_MORE = [21, 37, 53], GROUPS = [...new Set(TRAITS.map((t) => t.of))]; // 9단계부터 하나까지, 그 뒤로 TRAIT_MORE의 단계마다 하나씩 더 붙을 수 있다
  const traitMax = (stage) => (stage < TRAIT_FROM ? 0 : 1 + TRAIT_MORE.filter((n) => stage >= n).length + (dummyRank(stage) === 3 ? 1 : 0)); // 대장은 하나 더
  // 특성은 게임마다 정해지는 씨앗(seed)과 단계로 정해져서, 다시 열어도 그대로다. seed가 0이면 특성이 없다
  function dice(a) { return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function traitsOf({ seed, stage }) {
    const max = traitMax(stage); if (!seed || !max) return [];
    const rnd = dice(Math.imul(seed, 2654435761) ^ Math.imul(stage, 1597334677)), min = Math.max(0, max - 2), n = min + Math.floor(rnd() * (max - min + 1)), left = [...GROUPS], g = Math.min(1, (stage - TRAIT_FROM) / (GOAL - TRAIT_FROM)), out = [];
    while (out.length < n) { const [of] = left.splice(Math.floor(rnd() * left.length), 1), all = TRAITS.filter((t) => t.of === of), t = all[Math.floor(rnd() * all.length)], v = t.val(g, stage); out.push({ id: t.id, name: t.name, text: t.text(v), ...v }); }
    return out.sort((a, b) => TRAITS.findIndex((t) => t.id === a.id) - TRAITS.findIndex((t) => t.id === b.id));
  }
  const foeHp = (s) => hpOf(s.stage) * (1 + (traitsOf(s).find((t) => t.id === 'big')?.x || 0)); // 지금 허수아비의 최대 체력
  // 이 검으로 지금 허수아비를 때리면 특성이 얼마나 막는가. x: 데미지에 곱할 값, critX와 critP: 치명타 데미지와 확률에 곱할 값, by: 막아 낸 특성들
  function foil(s, sw) {
    const o = { x: 1, critX: 1, critP: 1, by: [] }, pierce = !!SHAPE[sw.shape].move.pierce;
    for (const t of traitsOf(s)) {
      let k = 1;
      if (t.id === 'critx') o.critX = 1 - t.x; else if (t.id === 'critp') o.critP = 1 - t.x;
      else if ((t.id === 'slash' && !pierce) || (t.id === 'pierce' && pierce) || (t.id === 'weak' && sw.lv < t.n) || (t.id === 'taste' && sw.q < t.n) || (t.id === 'wary' && s.tries < t.n)) k = 1 - t.x;
      else if (t.id === 'adapt') k = 1 - t.x * Math.min(t.n, s.tries);
      if (k < 1) { o.x *= k; o.by.push(t.id); }
    }
    return o;
  }

  // 이 스킬이 n레벨일 때 올려 주는 값
  const gainOf = (k, n) => (k.pow ? Math.pow(1 + k.per, n) - 1 : +(k.per * n).toFixed(6));
  function mods(skills) {
    const v = (id) => gainOf(SKILL[id], Math.min(skills[id] || 0, SKILL[id].max)), x = (id) => 1 + v(id);
    return {
      dmg: x('power'), plain: x('plain'), brave: x('brave'), crit: v('crit'), critX: v('critx'), time: 1 / x('speed'), first: x('first'), grudge: x('grudge'), grit: v('grit'), hunt: x('hunt'),
      odds: v('smith'), cost: x('haggle'), safe: x('safe'), refund: v('refund'), guard: x('guard'), brace: v('brace'), twice: v('twice'), quality: x('quality'), master: x('master'), pace: x('pace'), zone: x('zone'), head: v('head'),
      gold: x('gold'), loot: x('loot'), critgold: x('critgold'), vein: v('vein'), bounty: v('bounty'), spare: v('spare'), trophy: v('trophy'), hazard: x('hazard'),
      mat: x('bargain'), salvage: v('salvage'), tier: [x('iron'), x('gem'), x('star')],
      burst: v('saber2'), spread: v('saber4'), third: x('long4'), quake: v('great5'), lead: x('rapier5'),
      // 그 형태의 검을 들었을 때만 붙는 값. dmg 공격력, blow 공격 한 타의 배율, fast 공격 속도, crit 치명타 확률, critX 치명타 데미지
      form: {
        long: { dmg: x('long2'), fast: x('long3'), crit: v('long5') }, dagger: { dmg: x('dagger2'), crit: v('dagger3'), fast: x('dagger4'), gold: x('dagger5') }, saber: { blow: x('saber3'), critX: v('saber5') },
        great: { blow: x('great2'), fast: x('great3'), critX: v('great4') }, rapier: { blow: x('rapier2'), critX: v('rapier3'), fast: x('rapier4') },
      },
    };
  }

  const STEPS = [1, 1, 2, 2, 3, 3], RAMP = STEPS.map((_, i) => STEPS.slice(0, i).reduce((a, b) => a + b, 0)), EARLY = STEPS.length; // 다음 재료가 2의 몇 제곱 배인가
  const rungs = (t) => (t < EARLY ? RAMP[t] : 12 + 4 * (t - EARLY)); // 구리보다 허수아비 몇 단계만큼 센가
  const matBase = (t) => BASE * Math.pow(2, rungs(t));
  const CAP = 1e300; // 이 위로는 배정밀도가 넘친다
  const attack = (sw, m) => Math.min(CAP, matBase(sw.mat) * SHAPE[sw.shape].atk * sw.q * Math.pow(UP, sw.lv) * m.dmg * m.tier[sw.mat < 7 ? 0 : sw.mat < 13 ? 1 : 2] * (m.form[sw.shape].dmg || 1));
  const critOf = (sw, m) => (SHAPE[sw.shape].move.sure ? 1 : Math.min(0.75, SHAPE[sw.shape].crit + m.crit + (m.form[sw.shape].crit || 0)));
  const blowOf = (sw, m) => SHAPE[sw.shape].move.x * (m.form[sw.shape].blow || 1); // 한 타의 데미지가 공격력의 몇 배인가
  const BURST = 0.08; // 연속 베기의 타격이 이어지는 간격(초)
  const hitsOf = (sw, m) => (SHAPE[sw.shape].move.hits || 1) + (sw.shape === 'saber' ? m.burst : 0); // 한 번 공격해서 때리는 횟수
  // 공격의 동작 시간: 횟수가 늘면 긋는 시간과 터지는 시간만큼 길어진다
  function moveOf(sw, m) { const mv = SHAPE[sw.shape].move, hits = hitsOf(sw, m), more = hits - (mv.hits || 1), step = mv.step || 0; return { ...mv, hits, hit: mv.hit + more * step, time: mv.time + more * (step + BURST) }; }
  const CRIT_X = 3;
  const critXOf = (m, sw) => CRIT_X + m.critX + ((sw && m.form[sw.shape].critX) || 0);
  const timeOf = (sw, m) => m.time / (m.form[sw.shape].fast || 1); // 동작 시간이 원래의 몇 배인가
  const paceOf = (sw, m) => { const mv = moveOf(sw, m), k = timeOf(sw, m); return mv.steady ? mv.hit * k + mv.time - mv.hit : mv.time * k; }; // 한 번 공격하는 데 실제로 걸리는 시간(초)
  const speedOf = (sw, m) => 1 / paceOf(sw, m); // 1초에 몇 번 공격하는가

  // ── 골드 ──
  // 버는 골드는 데미지와 상관없이 허수아비 단계로만 정해진다. 1단계 1골드에서 시작해 한 단계마다 1.5배
  const two = (x) => { const k = pow10(Math.max(0, Math.floor(Math.log10(x)) - 1)); return Math.round(x / k) * k; }; // 앞 두 자리만 남긴다
  const hitGold = (stage) => two(Math.ceil(Math.pow(1.5, stage - 1) - 1e-9));
  const KILL = 10; // 썰면 몇 번 때린 값을 더 받는가

  // 값은 모두 '그 재료를 쓸 무렵의 허수아비를 몇 번 때려야 하는가'로 정한다. 완주 40분대를 목표로 맞췄다:
  // 다음 재료로 넘어가기 좋은 강화는 구리·주석 +3, 황동·청동 +6, 백동·무쇠 +9, 강철부터 +10 안팎이다
  const late = (t) => Math.min(1, Math.max(0, (t - 1) / 5)), far = (t) => Math.pow(1.12, Math.max(0, t - 6));
  const matHits = (t) => (50 + 500 * late(t)) * far(t), enhHits = (t) => 3 * Math.pow(0.25, late(t)) * far(t);
  const prime = (t) => Math.pow(1.5, rungs(t));
  const matCost = (t, m) => (t === 0 ? 0 : Math.ceil(two(matHits(t) * prime(t)) * (m ? m.mat : 1))); // 구리는 언제나 무료라 막히는 일이 없다
  const enhCost = (sw, m, safe) => Math.ceil(enhHits(sw.mat) * prime(sw.mat) * Math.pow(1.25, sw.lv) * m.cost * (safe ? safeRate(sw.lv) * m.safe : 1));
  // 강화 한 번의 결과 확률: 성공, 파괴, 하락, 유지 (합은 1)
  function enhOdds(sw, m) {
    if (sw.lv >= MAX_LV) return { ok: 0, brk: 0, drop: 0, stay: 1 };
    const brk = BREAKS[sw.lv] * m.guard, ok = Math.min(1 - brk, ODDS[sw.lv] + m.odds), rest = Math.max(0, 1 - ok - brk), down = sw.lv >= DROP_FROM;
    return { ok, brk, drop: down ? rest * (1 - m.brace) : 0, stay: down ? rest * m.brace : rest };
  }

  // ── DP(더미 포인트) ── 허수아비를 썰 때만 들어온다. 대장은 더 준다
  const dpOf = (stage) => (dummyRank(stage) === 3 ? 3 : 1);
  const dpBy = (stage) => { let n = 0; for (let i = 1; i < stage; i++) n += dpOf(i); return n; }; // 이 단계에 올 때까지 받는 DP
  const rankOf = (s, id) => (SKILL[id].free ? 1 : s.skills[id] || 0);
  const reached = (s, k) => !k.from || rankOf(s, k.from[0]) >= k.from[1]; // 앞 스킬을 필요한 만큼 찍었는가
  const canLearn = (s, k) => reached(s, k) && rankOf(s, k.id) < k.max && s.dp >= k.cost;
  function learn(s, id) {
    const k = SKILL[id]; if (!k || !canLearn(s, k)) return false;
    s.dp -= k.cost; s.skills[id] = rankOf(s, id) + 1; return true;
  }
  const matSkill = (t) => SKILLS.find((k) => k.mats && t >= k.mats[0] && t <= k.mats[1]); // 이 재료를 여는 스킬. 구리에는 없다
  const matOpen = (s, t) => !matSkill(t) || rankOf(s, matSkill(t).id) > 0; // 스킬트리에서 열면 이름이 드러나고 바로 쓸 수 있다
  const shapeOpen = (s, id) => rankOf(s, id) > 0; // 장검은 처음부터 열려 있다

  // 이미 쓰고 있어서 되돌릴 수 없는 스킬: 만들어 본 재료와 가진 검의 형태, 그리고 그 앞의 스킬들
  function inUse(s) {
    const out = {}, have = (k) => { if (k.free) return; out[k.id] = 1; if (k.from) have(SKILL[k.from[0]]); };
    for (let t = 1; t <= s.known; t++) have(matSkill(t)); for (const w of swords(s)) have(SKILL[w.shape]);
    return out;
  }
  const dpIn = (skills) => SKILLS.reduce((n, k) => n + (k.free ? 0 : (skills[k.id] || 0) * k.cost), 0); // 스킬에 들어간 DP
  // 스킬 초기화: 골드를 내고 쓴 DP를 돌려받는다. DP는 썰어야만 들어오므로, 잘못 찍어 더 못 써는 일이 없게 하는 길이다
  const wipeCost = (s) => 100 * hitGold(s.stage), wipeGain = (s) => dpIn(s.skills) - dpIn(inUse(s));
  function wipe(s) { const back = wipeGain(s), cost = wipeCost(s); if (back <= 0 || s.gold < cost) return 0; spend(s, cost); s.skills = inUse(s); s.dp += back; return back; }

  // 두드린 점수들(각 0~1) → 품질 배율
  function qualityOf(scores, m) {
    const avg = scores.reduce((a, b) => a + b, 0) / scores.length;
    const all = scores.every((s) => s >= 1);
    return +((all ? 2.5 * m.master : 0.5 + 1.5 * avg) * m.quality).toFixed(3);
  }
  function gradeOf(scores) {
    const avg = scores.reduce((a, b) => a + b, 0) / scores.length;
    if (scores.every((s) => s >= 1)) return '걸작';
    return avg >= 0.8 ? '명품' : avg >= 0.6 ? '잘 벼린' : avg >= 0.4 ? '수수한' : '조잡한';
  }

  // ── 상태 ──────────────────────────────────────────────────
  function fresh() {
    return {
      v: 12, seed: 1 + Math.floor(Math.random() * 1e9), gold: 0, spent: 0, stage: 1, hand: null, rack: Array(RACK).fill(null), nextId: 1, skills: {}, dp: 0, known: -1, // known: 지금까지 제작한 가장 좋은 재료
      first: true, grudge: 0, combo: 0, tries: 0, ended: false, // grudge: 펜촉까지 센 타수, combo: 장검으로 이어 때린 수, tries: 지금 허수아비를 때린 수
      stats: { swings: 0, enh: 0, fails: 0, breaks: 0, crafted: 0, time: 0, top: 0, dp: 0 },
      opts: { mute: false, vol: 1, sens: 1 },
    };
  }
  // 2판까지는 주석, 황동, 백동이 없었다. 그때의 재료 번호를 지금 번호로 옮긴다
  const oldMat = (t) => [0, 3, 5][t] ?? t + 3;
  function cleanSword(w, old) {
    if (!w || !SHAPE[w.shape] || !(w.mat >= 0) || !(w.q > 0) || !(w.lv >= 0)) return null;
    const name = String(w.name || '').slice(0, 16).replace(/^참나무 /, w.mat ? '참나무 ' : '구리 '); // 첫 재료가 참나무이던 때의 이름
    return { id: w.id | 0, name, grade: String(w.grade || ''), mat: old ? oldMat(w.mat | 0) : w.mat | 0, shape: w.shape, q: +w.q, lv: Math.min(MAX_LV, w.lv | 0) };
  }
  // 저장본을 믿지 않고 모양을 맞춘다. 1판(검 목록 + 들고 있는 번호)부터 11판까지도 읽는다
  function revive(raw) {
    const s = fresh();
    if (!raw || ![1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].includes(raw.v)) return s;
    const clean = (w) => cleanSword(w, raw.v < 3);
    for (const k of ['gold', 'spent', 'stage', 'nextId', 'grudge', 'combo', 'tries']) if (Number.isFinite(raw[k]) && raw[k] >= 0) s[k] = raw[k];
    s.stage = Math.min(LAST, Math.max(1, Math.floor(s.stage)));
    s.first = !!raw.first; s.ended = !!raw.ended;
    if (raw.v === 1) {
      const all = (Array.isArray(raw.swords) ? raw.swords : []).map(clean).filter(Boolean), i = Math.max(0, all.findIndex((w) => w.id === raw.eq));
      s.hand = all.splice(i, 1)[0] || null;
      all.slice(0, RACK).forEach((w, k) => (s.rack[k] = w));
    } else {
      s.hand = clean(raw.hand);
      for (let i = 0; i < RACK; i++) s.rack[i] = clean(raw.rack?.[i]);
    }
    if (raw.v < 4) {
      // 3판까지는 준 데미지가 곧 골드였다. 가진 골드는 '몇 번 때린 값인가'로 옮기고, 쓴 골드는 잴 수 없으므로 지운다
      s.gold = Math.ceil(Math.min(300, s.gold / pow10(s.stage + 1)) * hitGold(s.stage)); s.spent = 0;
    }
    for (const k in s.stats) if (Number.isFinite(raw.stats?.[k])) s.stats[k] = raw.stats[k];
    if (raw.v < 8 && s.stats.top > 0) s.stats.top = Math.floor(HP * Math.pow(2, Math.log10(s.stats.top) - 2)); // 7판까지는 체력이 한 단계마다 10배였다. 가장 센 한 방을 같은 단계의 값으로 옮긴다
    s.opts.mute = !!raw.opts?.mute; for (const [k, lo, hi] of [['vol', 0, 1], ['sens', 0.2, 3]]) if (Number.isFinite(raw.opts?.[k])) s.opts[k] = Math.min(hi, Math.max(lo, raw.opts[k]));
    s.known = Math.max(Number.isInteger(raw.known) ? raw.known : -1, ...swords(s).map((w) => w.mat));
    if (raw.v < 11) {
      // 10판까지는 때린 횟수로 오르는 레벨이 있었고 스킬 값도 달랐다. 썬 만큼 DP를 다시 주고, 쓰던 재료와 가진 검의 형태만 찍어 둔 것으로 친다
      s.skills = inUse(s); s.stats.dp = dpBy(s.stage); s.dp = Math.max(0, s.stats.dp - dpIn(s.skills));
    } else {
      if (Number.isInteger(raw.seed)) s.seed = raw.seed;
      const was = raw.v < 12 ? { plain: 'normal', brave: 'special', hazard: 'spgold' } : {}; // 특수 공격이 있던 11판의 스킬 이름
      for (const k of SKILLS) { const n = raw.skills?.[was[k.id] || k.id]; if (!k.free && n > 0) s.skills[k.id] = Math.min(k.max, n | 0); }
      if (raw.dp > 0) s.dp = Math.floor(raw.dp);
    }
    return s;
  }

  const held = (s) => s.hand;
  const swords = (s) => [s.hand, ...s.rack].filter(Boolean);
  const hasRoom = (s) => !s.hand || s.rack.includes(null);
  function spend(s, cost) { s.gold -= cost; s.spent = Math.min(CAP, s.spent + cost); }

  // 새 검은 손에 들어오고, 들고 있던 검은 거치대 빈자리로 간다
  function craft(s, mat, shape, scores, name) {
    if (!hasRoom(s) || !matOpen(s, mat) || !shapeOpen(s, shape)) return null;
    const m = mods(s.skills);
    const sw = { id: s.nextId++, name: name || material(mat).name + ' ' + SHAPE[shape].name, grade: gradeOf(scores), mat, shape, q: qualityOf(scores, m), lv: m.head };
    if (s.hand) s.rack[s.rack.indexOf(null)] = s.hand;
    s.hand = sw; s.known = Math.max(s.known, mat);
    s.stats.crafted++;
    return sw;
  }
  function swapRack(s, i) { [s.hand, s.rack[i]] = [s.rack[i], s.hand]; }

  // 한 번 공격한다. 연속 베기는 여러 타를 따로 계산해 hits에 담는다. 합친 데미지가 최대 체력 이상이면 베이고, 아니면 허수아비는 전부 회복한다.
  function strike(s, rnd = Math.random) {
    const sw = held(s), m = mods(s.skills), hp = foeHp(s), boss = dummyRank(s.stage) === 3, base = hitGold(s.stage) * m.gold, hits = [];
    const guard = foil(s, sw), odd = traitsOf(s).length > 0; // odd: 특성이 붙은 허수아비인가
    const all = guard.x * (boss ? m.hunt : 1) * (1 + m.grit * Math.min(20, s.tries)) * (odd ? m.brave : 1) * blowOf(sw, m); // 이번 공격의 모든 타에 똑같이 붙는 배율
    s.combo = sw.shape === 'long' ? s.combo + 1 : 0; const third = s.combo >= 3; if (third) s.combo = 0;
    for (let i = 0, n = hitsOf(sw, m); i < n; i++) {
      const sure = SHAPE[sw.shape].move.sure, crit = rnd() < critOf(sw, m) * (sure ? 1 : guard.critP), tags = [];
      let x = all * (crit ? critXOf(m, sw) * guard.critX : m.plain) * (0.92 + 0.16 * rnd());
      if (sw.shape === 'saber') x *= 1 + m.spread * i;
      if (s.first && m.first > 1) { x *= m.first; tags.push('초살'); }
      if (s.first && m.lead > 1 && sw.shape === 'rapier') { x *= m.lead; tags.push('선수'); }
      if (third && m.third > 1) { x *= m.third; tags.push('셋째 칼'); }
      s.grudge++;
      if (m.grudge > 1 && s.grudge >= 10) { x *= m.grudge; tags.push('펜촉'); s.grudge = 0; }
      s.first = false;
      const vein = m.vein && rnd() < m.vein ? 10 : 1; if (vein > 1) tags.push('금맥');
      const gold = Math.round(base * (m.form[sw.shape].gold || 1) * (odd ? m.hazard : 1) * (crit ? m.critgold : 1) * vein); // 이 타로 버는 골드
      hits.push({ dmg: Math.min(CAP, Math.max(1, Math.floor(attack(sw, m) * x))), crit, tags, gold });
    }
    const dmg = Math.min(CAP, hits.reduce((a, h) => a + h.dmg, 0)), kill = dmg >= hp;
    const prize = kill ? Math.round(base * KILL * m.loot * (1 + (boss ? m.bounty : 0) + (sw.shape === 'great' ? m.quake : 0))) : 0, gold = hits.reduce((a, h) => a + h.gold, 0) + prize;
    s.gold = Math.min(CAP, s.gold + gold); s.tries = kill ? 0 : s.tries + 1;
    const dp = kill ? dpOf(s.stage) + (boss ? m.trophy : 0) + (m.spare && rnd() < m.spare ? 1 : 0) : 0; s.dp += dp; s.stats.dp += dp;
    const by = [...guard.by, ...(guard.critX < 1 && hits.some((h) => h.crit) ? ['critx'] : [])]; // 이번 공격을 막아 낸 특성
    s.stats.swings += hits.length;
    s.stats.top = Math.max(s.stats.top, dmg);
    const out = { dmg, hp, kill, hits, crit: hits.some((h) => h.crit), gold, dp, by, each: Math.round(base), stage: s.stage, goal: false };
    if (kill) {
      if (s.stage === GOAL && !s.ended) { s.ended = true; out.goal = true; }
      s.stage = Math.min(LAST, s.stage + 1);
      s.first = true;
    }
    return out;
  }

  function enhance(s, safe, rnd = Math.random) {
    const sw = held(s), m = mods(s.skills);
    if (!sw || sw.lv >= MAX_LV) return { res: 'max' };
    const cost = enhCost(sw, m, safe), o = enhOdds(sw, m);
    if (s.gold < cost) return { res: 'poor', cost };
    spend(s, cost);
    s.stats.enh++;
    const from = sw.lv, r = rnd();
    let res;
    if (r < o.ok) { sw.lv++; res = 'ok'; if (m.twice && sw.lv < MAX_LV && rnd() < m.twice) sw.lv++; } else {
      s.stats.fails++;
      if (safe) res = 'stay';
      else if (r < o.ok + o.brk) { sw.lv = 0; s.stats.breaks++; res = 'break'; } else if (r < o.ok + o.brk + o.drop) { sw.lv--; res = 'down'; } else res = 'stay';
    }
    const back = res === 'ok' ? 0 : Math.floor(cost * m.refund); s.gold += back; // 실패하면 돌려받는 골드
    return { res, from, to: sw.lv, cost, back };
  }

  const meltValue = (sw, m) => Math.floor(matCost(sw.mat) * (0.3 + m.salvage) + 1e-6);
  // 구리 검은 무료라 다 녹여도 막히지 않는다
  // i: 거치대 칸 번호. 주면 그 칸의 검을 녹인다 (모바일의 무기 창)
  function melt(s, i = -1) {
    const sw = i < 0 ? s.hand : s.rack[i]; if (!sw) return 0;
    const v = meltValue(sw, mods(s.skills)); if (i < 0) s.hand = null; else s.rack[i] = null;
    s.gold = Math.min(CAP, s.gold + v);
    return v;
  }

  // ── 숫자 읽기 ─────────────────────────────────────────────
  // 1,000배마다 단위가 하나씩 오른다: K, M, B, T, 그 뒤로는 aa, ab, … az, ba, …
  const UNITS = ['', 'K', 'M', 'B', 'T'], abc = (n) => String.fromCharCode(97 + n);
  const unit = (u) => UNITS[u] ?? abc(Math.floor((u - 5) / 26)) + abc((u - 5) % 26);
  function fmt(x) {
    if (!(x > 0)) return '0';
    x *= 1 + 1e-12; let u = 0;
    while (x >= 1000) { x /= 1000; u++; }
    const k = u === 0 || x >= 100 ? 1 : x >= 10 ? 10 : 100; // 앞 세 자리까지
    return Math.floor(x * k) / k + unit(u);
  }

  // +10으로, +9로: 끝소리에 맞춘 조사
  const ro = (n) => n + ([0, 3, 6].includes(n % 10) ? '으로' : '로');

  const api = {
    KINDS: MATERIALS.length,
    MATERIALS, SHAPES, SHAPE, BRANCHES, SKILLS, SKILL, UP, MAX_LV, RACK, GOAL, LAST, CAP, HITS, beatSpeed, beatZone, DROP_FROM, safeRate, ODDS, BREAKS,
    material, hpOf, foeHp, TRAITS, TRAIT_FROM, traitMax, traitsOf, foil, dpOf, dpBy, dummyTier, dummyRank, dummyName, gainOf, mods, matBase, attack, timeOf, critOf, critXOf, blowOf, hitsOf, moveOf, paceOf, BURST, speedOf, hitGold, KILL, matCost, enhCost, enhOdds,
    qualityOf, gradeOf, wipeCost, wipeGain, wipe, rankOf, reached, canLearn, learn, matSkill, matOpen, shapeOpen, fresh, revive, held, swords, hasRoom, spend, craft, swapRack, strike, enhance, meltValue, melt, fmt, ro,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Logic = api;
})(typeof window !== 'undefined' ? window : globalThis);
