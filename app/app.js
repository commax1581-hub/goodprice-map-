(window.GPV = window.GPV || {}).app = '1798000018';   // 판 번호 — index.html의 GP_BUILD와 같아야 함(섞임 막기, #77). bump_ver.py가 함께 올림
// 옛 index.html에 새 스크립트가 섞임 — tabs.js도 같은 일을 한다(어느 쪽이 옛 판일지 몰라 둘 다, 같은 표시로 한 번만)
if (!window.GP_BUILD) {                       // 옛 index.html(판 점검이 없는 판)에 새 스크립트가 섞임(#71) → index만 새로 받아 한 번 다시 연다
  let t = ''; try { t = sessionStorage.getItem('gpHealIdx') || ''; } catch (e) { t = 'x'; }
  if (t !== window.GPV.app) {
    try { sessionStorage.setItem('gpHealIdx', window.GPV.app);
      Promise.race([fetch(location.pathname, { cache: 'reload' }).catch(() => { }), new Promise(r => setTimeout(r, 4000))]).then(() => location.reload());
    } catch (e) { }
  }
}
/* ===== 착한가격 지도 — 프로토타입 ===== */
const S = {
  meta: null, items: [], filtered: [], sido: '11', sgg: '', upjong: '', sub: '',
  pinMode: false, refLabel: '', pinMarker: null, radius: null,   // radius(km): 내 위치 기준 홈에서 넘어온 '반경 안' 범위 — 구 경계 대신 거리로(12-22)
  quick: new Set(), fac: new Set(), maxPrice: null, sort: 'dist',
  center: null, my: null, page: 0, PAGE: 40, sel: null, map: null, markers: [], cluster: null, markerById: {}, selMarkerId: null,
};
const $ = s => document.querySelector(s);
const WD = ['월', '화', '수', '목', '금', '토', '일'];
const UPJONG = [
  ['', '전체'], ['한식', '한식'], ['중식', '중식'], ['일식', '일식'], ['양식', '양식'],
  ['카페·빵', '카페·빵'], ['미용·이발', '미용·이발'], ['생활', '생활'],
];
const SUBS = { 한식: ['일반', '육류', '면류', '분식', '찌개류', '한정식', '해산물', '기타'] };
/* 업종 묶음: 데이터의 업종 값은 그대로 두고 화면에서만 묶는다. 묶음의 세부 칩 = 원래 업종 [업종 값, 칩 이름] */
const GROUPS = {
  '카페·빵': [['기타요식업', '카페·기타'], ['베이커리', '베이커리']],
  '미용·이발': [['미용업', '미용'], ['이용업', '이용']],
  '생활': [['세탁업', '세탁'], ['목욕업', '목욕'], ['숙박업', '숙박'], ['기타비요식업', '기타']],
};
const UJ_GROUP = {};
Object.entries(GROUPS).forEach(([g, list]) => list.forEach(([u]) => { UJ_GROUP[u] = g; }));
// 업소 업종 → 칩 값 (한식·중식·일식·양식은 그대로, 묶음에 없는 새 업종은 생활로 보내 사라지지 않게)
const groupOf = u => ['한식', '중식', '일식', '양식'].includes(u) ? u : UJ_GROUP[u] || '생활';
// 세부 칩 목록 [값, 이름]: 한식은 세부분류, 묶음은 원래 업종
const subList = uj => GROUPS[uj] || (SUBS[uj] ? SUBS[uj].map(s => [s, s]) : null);
// 업종 칩·세부 칩 조건에 맞는지 (한식 세부 칩은 세부분류로, 묶음 세부 칩은 업종으로 거른다)
// uj는 업종 하나 또는 '한식,중식'처럼 여럿(휴대폰 지도 업종 줄, 12-23). 여럿이면 세부 업종은 보지 않는다
function matchCat(it, uj, sub) {
  if (uj && uj.includes(',')) return uj.split(',').includes(groupOf(it.u));
  if (uj && groupOf(it.u) !== uj) return false;
  if (sub) return GROUPS[uj] ? it.u === sub : it.s === sub;
  return true;
}
// 조건 문구: 미용·이발·이용, 카페·기타, 생활·기타, 한식·면류
function ujText(uj, sub) {
  if (!sub) return uj;
  if (!GROUPS[uj]) return `${uj}·${sub}`;
  if (sub === '기타요식업') return '카페·기타';
  const s = (GROUPS[uj].find(x => x[0] === sub) || [])[1] || sub;
  return `${uj}·${s}`;
}
// 업소 카드의 업종 표시
const catLabel = it => GROUPS[groupOf(it.u)] ? ujText(groupOf(it.u), it.u) : it.s ? `${it.u}·${it.s}` : it.u;

/* ---------- 유틸 ---------- */
const upIcon = u => ({ 한식: '🍚', 중식: '🥟', 일식: '🍣', 양식: '🍝', 베이커리: '🥐', 기타요식업: '☕',
  미용업: '✂️', 이용업: '💈', 세탁업: '👕', 목욕업: '♨️', 숙박업: '🏨' }[u] || '🏪');
const won = n => n == null ? '' : n.toLocaleString('ko-KR');
const dist = (a, b, c, d) => {
  const R = 6371000, p1 = a * Math.PI / 180, p2 = c * Math.PI / 180;
  const dp = p2 - p1, dl = (d - b) * Math.PI / 180;
  const x = Math.sin(dp / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
};
const fmtDist = m => m == null ? '' : m < 1000 ? `${Math.round(m / 10) * 10}m` : `${(m / 1000).toFixed(1)}km`;
const isOpenNow = it => {
  if (!it.o || !it.c) return null;
  const now = new Date(), day = (now.getDay() + 6) % 7;
  if (it.w && it.w.split(',').includes(String(day))) return false;
  const cur = now.getHours() * 60 + now.getMinutes();
  const [oh, om] = it.o.split(':').map(Number), [ch, cm] = it.c.split(':').map(Number);
  let s = oh * 60 + om, e = ch * 60 + cm;
  if (e <= s) e += 1440;
  return (cur >= s && cur <= e) || (cur + 1440 >= s && cur + 1440 <= e);
};
const q = s => encodeURIComponent(s);
const links = it => ({
  official: it.sn ? `https://www.goodprice.go.kr/bssh/bsshInfo.do?bsshSn=${it.sn}` : '',
  kakao: it.k ? `https://place.map.kakao.com/${it.k}` : `https://map.kakao.com/link/map/${q(it.n)},${it.y},${it.x}`,
  roadview: `https://map.kakao.com/link/roadview/${it.y},${it.x}`,
  naver: `https://map.naver.com/p/search/${q(it.n + ' ' + it.g)}`,
  google: `https://www.google.com/maps/search/?api=1&query=${q(it.n + ' ' + it.a)}`,
  navi_kakao: `https://map.kakao.com/link/to/${q(it.n)},${it.y},${it.x}`,
  navi_naver: `https://map.naver.com/p/directions/-/${it.x},${it.y},${q(it.n)}/-/transit`,
  navi_google: `https://www.google.com/maps/dir/?api=1&destination=${q(it.n + ' ' + it.a)}`,   // 좌표 대신 이름+주소
  navi_tmap: `tmap://route?goalname=${q(it.n)}&goalx=${it.x}&goaly=${it.y}`,
  streetview: `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${it.y},${it.x}`,
});

/* ---------- 스마트 검색 안내 ---------- */
function hintPill(msg) {
  let el = document.querySelector('.hintpill');
  if (!msg) { el?.remove(); return; }
  if (!el) { el = document.createElement('div'); el.className = 'hintpill'; $('.searchbar').appendChild(el); }
  el.textContent = msg;
}
let smartTimer;
function setSmartNote(msg, ms) {
  const el = $('#smartNote'); if (!el) return;
  el.textContent = msg; el.hidden = false;
  clearTimeout(smartTimer);
  if (ms) smartTimer = setTimeout(() => el.hidden = true, ms);
}
function describeShort(p) {
  const b = [];
  if (p.nearFailed) b.push('위치 확인 안 됨');
  if (p.region) b.push(p.region.label || p.region.name);
  else if (p.keptArea) b.push(`${p.keptArea}(보던 지역)`);
  if (p.upjong) b.push(ujText(p.upjong, p.sub));
  if (p.keyword) b.push(`'${p.widened || p.keyword}'`);
  if (p.maxPrice) b.push(won(p.maxPrice) + '원 이하');
  p.conds.forEach(c => b.push(c === 'open' ? '영업중' : c === 'photo' ? '사진' : c.slice(4)));
  return b.join(' · ') || '전체';
}

/* 번호로 업소 찾기 — 없으면 대체 번호(같은 가게가 다른 번호로 남은 경우, 중복·상호 변경 정리)로 */
function findItem(id) {
  return S.items.find(i => i.i === id) || (S.meta && S.meta.alias && S.meta.alias[id] && S.items.find(i => i.i === S.meta.alias[id])) || null;
}

/* ---------- 공유 / URL 상태 ---------- */
function shareUrl(it) {
  const u = new URL(location.href);
  u.search = ''; u.hash = '';
  u.searchParams.set('s', S.sido);
  u.searchParams.set('id', it.i);
  return u.toString();
}
function shareText(it) {
  const m = repMenu(it);
  return [`${it.n} (착한가격업소)`,
          m ? `${m[0]} ${won(m[1])}원` : '',
          it.a, it.t || ''].filter(Boolean).join(String.fromCharCode(10));
}
async function shareItem(it, btn) {
  const url = shareUrl(it), text = shareText(it);
  if (navigator.share) {
    try { await navigator.share({ title: it.n, text, url }); return; }
    catch (e) { if (e.name === 'AbortError') return; }
  }
  try {
    await navigator.clipboard.writeText(text + String.fromCharCode(10) + url);
    if (btn) { const o = btn.textContent; btn.textContent = '복사됨 ✓'; setTimeout(() => btn.textContent = o, 1500); }
  } catch (e) {
    prompt('아래 주소를 복사하세요', url);
  }
}
function syncUrl(it) {
  const u = new URL(location.href);
  u.searchParams.set('s', S.sido);
  if (it) u.searchParams.set('id', it.i); else u.searchParams.delete('id');
  history.replaceState(history.state, '', u);
}

/* ---------- 테마 ---------- */
function initTheme() {
  let mode = null;
  try { mode = localStorage.getItem('themeMode'); localStorage.removeItem('theme'); } catch (e) { }
  const mq = matchMedia('(prefers-color-scheme: dark)');
  setTheme(!mode || mode === 'auto' ? (mq.matches ? 'dark' : 'light') : mode);
  // 자동 모드일 때 기기 설정이 바뀌면 바로 따라감
  mq.addEventListener?.('change', () => {
    let m = null; try { m = localStorage.getItem('themeMode'); } catch (e) { }
    if (!m || m === 'auto') { setTheme(mq.matches ? 'dark' : 'light'); if (document.body.dataset.view === 'home') renderHome(); }
  });
  $('#theme').onclick = openViewSheet;                   // 보기 설정(화면 3 · 글씨 3)
}
function setTheme(t) {
  const changed = document.documentElement.dataset.theme !== t;
  document.documentElement.dataset.theme = t;
  if (changed && typeof restyleMap === 'function') restyleMap();
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', t === 'dark' ? '#14161B' : '#1241BC');
}

/* ---------- 데이터 ---------- */
async function getJSON(url, opt) {
  try {
    const r = await fetch(url, opt);
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return await r.json();
  } catch (e) { loadFail(); throw e; }
}
function loadFail() {                   // 통신이 끊겼거나 서버 오류일 때
  if (document.querySelector('.loadfail')) return;
  document.body.insertAdjacentHTML('beforeend', `<div class="loadfail" role="alert">
    <b>데이터를 불러오지 못했습니다</b><span>인터넷 연결을 확인한 뒤 다시 시도해 주세요.</span>
    <button onclick="location.reload()">다시 시도</button></div>`);
}
async function loadMeta() {
  S.meta = await getJSON('data/index.json', { cache: 'no-cache' });
}
async function loadSido(code) {
  if (code !== S.sido) S.sgg = '';
  S.sido = code;
  S.items = await getJSON(`data/${code}.json?v=${encodeURIComponent((S.meta.updated || '') + (S.meta.ver || ''))}`);
  const s = S.meta.sido.find(x => x.code === code);
  $('#areaLabel').textContent = s ? s.name : '';
  renderSgg();
  apply();
  fitMap();
}

/* ---------- 마지막으로 본 지역 (기기에만 저장, 12-22) ----------
   시도·시군구 코드만 저장한다. 정확한 위치·검색어는 저장하지 않는다. 다음에 열면 그 지역으로 시작 */
const AREA_KEY = 'lastArea';
function saveArea() {
  const v = S.sido + '|' + (S.sgg || '');
  if (v === S.savedArea) return;
  S.savedArea = v;
  try { localStorage.setItem(AREA_KEY, v); } catch (e) { }
}
function savedArea() {
  let v = ''; try { v = localStorage.getItem(AREA_KEY) || ''; } catch (e) { }
  const [sido, sgg = ''] = v.split('|');
  const s = S.meta.sido.find(x => x.code === sido);
  if (!s) return null;
  const codes = (s.sgg || []).map(([c]) => c);
  return { sido, sgg: sgg && sgg.split(',').every(c => codes.includes(c)) ? sgg : '' };   // 없어진 구 코드면 시도 전체로
}

/* ---------- 지역 선택 ---------- */
function renderArea() {
  const a = $('#selSido');
  a.innerHTML = S.meta.sido.map(x =>
    `<option value="${x.code}" ${x.code === S.sido ? 'selected' : ''}>${x.name} (${x.count.toLocaleString()})</option>`).join('');
  renderSgg();
}
/* 시군구는 이름이 아니라 코드(gc)로 고른다(버그이력 #58). S.sgg = 코드, 옛 이름이 새 구 여럿이면 '코드,코드' */
function sggList() { return (S.meta.sido.find(x => x.code === S.sido) || {}).sgg || []; }
function inSgg(it) { return !S.sgg || S.sgg.split(',').includes(it.gc); }
function sggName(key) {
  if (!key) return '';
  const list = sggList(), one = list.find(([c]) => c === key);
  if (one) return one[1];
  const old = Object.entries((S.meta.sido.find(x => x.code === S.sido) || {}).old || {}).find(([, cs]) => cs.join(',') === key);
  const names = key.split(',').map(c => (list.find(([x]) => x === c) || [, ''])[1]).filter(Boolean).join('·');
  return old ? `${old[0]}(현 ${names})` : names;
}
/* 이름 → 코드: 현재 이름이면 그 코드, 옛 이름(인천 중구 등)이면 새 구 코드 묶음 */
function sggKeyOf(name, sido = S.sido) {
  const s = S.meta.sido.find(x => x.code === sido) || {};
  const one = (s.sgg || []).find(([, n]) => n === name);
  if (one) return one[0];
  return ((s.old || {})[name] || []).join(',');
}
function renderSgg() {
  const cnt = {};
  S.items.forEach(it => cnt[it.gc] = (cnt[it.gc] || 0) + 1);
  const list = sggList().filter(([c]) => cnt[c]);
  const extra = S.sgg && !list.some(([c]) => c === S.sgg)      // 옛 이름으로 고른 묶음은 목록에 없으니 맨 위에 보여 준다
    ? `<option value="${S.sgg}" selected>${sggName(S.sgg)} (${S.items.filter(inSgg).length.toLocaleString()})</option>` : '';
  $('#selSgg').innerHTML = `<option value="">시군구 전체 (${S.items.length.toLocaleString()})</option>` + extra +
    list.map(([c, n]) => `<option value="${c}" ${c === S.sgg ? 'selected' : ''}>${n} (${cnt[c].toLocaleString()})</option>`).join('');
}
function setRef(pt, label) {
  S.my = pt; S.center = pt; S.refLabel = label; S.refShop = null; S.radius = null;
  if (pt && !S.sortPicked) S.sort = 'dist';              // 위치를 정하는 이유는 대개 '가까운 곳' — 직접 고른 정렬은 존중
  $('#refNote').textContent = label ? `기준: ${label}` : '';
  $('#refNote').hidden = !label; $('#refClear').hidden = !label;
  if (S.map && pt) {
    if (S.pinMarker) S.pinMarker.setMap(null);
    S.pinMarker = new kakao.maps.Marker({
      position: new kakao.maps.LatLng(pt.y, pt.x), map: S.map, zIndex: 10,
      image: new kakao.maps.MarkerImage(
        'data:image/svg+xml;base64,' + btoa('<svg xmlns="http://www.w3.org/2000/svg" width="26" height="26"><circle cx="13" cy="13" r="8" fill="#F59F0A" stroke="white" stroke-width="3"/></svg>'),
        new kakao.maps.Size(26, 26)),
    });
  }
  apply();
}

/* ---------- 필터 ---------- */
// 한 글자 검색어는 엉뚱한 곳에 걸린다('회' → PT 10회권, 마을회관). 메뉴 이름에서 규칙으로 판별
// 음식 종류를 넓게 가리키는 말('닭요리'): 메뉴 이름이 아니라 메뉴 묶음으로 찾는다(음식점만 — 세탁소 '오리털 패딩' 제외)
const MENU_GROUPS = {
  '닭요리': /닭|치킨|삼계|백숙/,
  '오리요리': /오리(?!지널|엔탈)/,
  '생선요리': /생선|고등어|갈치|조기|꽁치|삼치|임연수|가자미|동태|코다리/,
  '돼지고기': /돼지|삼겹|목살|항정|제육|족발|보쌈/,
  '소고기': /소고기|쇠고기|한우|차돌|육회|소갈비|우삼겹/,
};
const isFoodUj = u => ['한식', '중식', '일식', '양식', '카페·빵'].includes(groupOf(u));
// 검색어가 메뉴 묶음에 속하면 그 묶음 이름('치킨' → '닭요리'). 결과가 0곳일 때 검색어를 빼기 전에 묶음으로 넓힌다
const menuGroupOf = kw => Object.keys(MENU_GROUPS).find(g => g !== kw && MENU_GROUPS[g].test(kw)) || '';
// '회' 메뉴 판별(생선회·회국수 인정, 10회권·육회·다회용기·회관 등 제외) — 검색 규칙과 가격 표시에 같이 쓴다
const HOE_MENU = s => /(?<![0-9육다])회(?![관사원차권의당]|비(?!빔))/.test(s || '') && !/(상회|교회|협회|회관)/.test(s || '');
/* 같은 말 묶기: 검색어와 업소명·메뉴를 같은 표기로 맞춰 비교한다(어느 쪽으로 써도 찾게).
   메뉴 표기 수(12-22): 짜장 984·자장 154, 돈까스 480·돈가스 195·돈카츠 10, 파마 858·펌 652 */
const SYNONYMS = [[/자장/g, '짜장'], [/돈가스|돈카츠/g, '돈까스'], [/펌(?![프킨])/g, '파마']];
const synNorm = s => SYNONYMS.reduce((t, [re, to]) => t.replace(re, to), s);
const KW_RULES = {
  ...Object.fromEntries(Object.entries(MENU_GROUPS).map(([g, re]) =>
    [g, it => isFoodUj(it.u) && (re.test(it.n) || it.m.some(m => re.test(m[0] || '')))])),
  // 메뉴의 '회'(생선회·멸치회·회국수·회덮밥·회비빔밥)는 인정, 숫자 뒤(10회)·육회·다회용기·회관·상회·회사·회원·회차·회당·회비는 제외. 업소명은 횟집·회센터만
  '회': it => /횟집|회센터|활어/.test(it.n) || it.m.some(m => HOE_MENU(m[0])),
};

/* 카드에 보이는 가격 = 메뉴 이름과 항상 짝 (버그이력 #56)
   검색어가 있으면 그 메뉴 중 가장 싼 것, 없으면 대표 메뉴(착한가격 지정 메뉴 중 가장 싼 것 → 없으면 전체 중 가장 싼 것) */
/* 너무 낮은 음식 가격(1원·5원·8원 — 공식 누리집 원자료에 그렇게 적힘, 12-22 점검): '가격 확인 필요'로 보이고
   대표 가격·가격 필터·낮은 가격순에서 뺀다. 음식점만(복사 50원 같은 생활 업소 값은 그대로) */
const priceSuspect = (it, p) => p > 0 && p < 100 && isFoodUj(it.u);
const priceOk = (it, m) => m[1] > 0 && !priceSuspect(it, m[1]);
function repMenu(it) {
  let best = null;
  for (const m of it.m) {
    if (!priceOk(it, m)) continue;                       // 0원·빈 값(무료 입장료 등)·확인 필요 값은 대표 가격에서 제외
    if (!best || (m[2] && !best[2]) || (!!m[2] === !!best[2] && m[1] < best[1])) best = m;
  }
  return best;
}
function kwMenu(it, kw) {
  if (!kw) return null;
  const hit = MENU_GROUPS[kw] ? n => MENU_GROUPS[kw].test(n) : kw === '회' ? HOE_MENU : n => synNorm(n.toLowerCase()).includes(synNorm(kw));
  let best = null;
  for (const m of it.m) {
    if (!priceOk(it, m) || !hit(m[0] || '')) continue;
    if (!best || m[1] < best[1] || (m[1] === best[1] && m[2] && !best[2])) best = m;
  }
  return best;
}
const shownMenu = (it, kw) => kwMenu(it, kw) || repMenu(it);

/* 정렬: 거리순 · 가격 낮은순 · 지금 영업 중 먼저. 기준 위치가 없으면 거리순 대신 가격 낮은순 */
const SORTS = { dist: '거리순', price: '가격 낮은순', open: '영업 중 먼저' };
const effSort = ref => (S.sort === 'dist' && !ref ? 'price' : S.sort);
function sorter(ref) {
  const pr = it => (it._sm && it._sm[1] != null ? it._sm[1] : 9e9);
  const tie = ref ? (a, b) => (a._d ?? 9e9) - (b._d ?? 9e9)
    : (a, b) => ((b._sm && b._sm[2]) ? 1 : 0) - ((a._sm && a._sm[2]) ? 1 : 0) || (b.img ? 1 : 0) - (a.img ? 1 : 0) || a.n.localeCompare(b.n, 'ko');
  const byPrice = (a, b) => pr(a) - pr(b) || tie(a, b);
  const byDist = (a, b) => (a._d ?? 9e9) - (b._d ?? 9e9) || pr(a) - pr(b);
  const mode = effSort(ref);
  if (mode === 'dist') return byDist;
  if (mode === 'open') return (a, b) => (b._op === true) - (a._op === true) || (ref ? byDist : byPrice)(a, b);
  return byPrice;
}
function openSortMenu() {
  closeSortMenu();
  const ref = S.my || S.center, cur = effSort(ref);
  const opts = [
    ['dist', '거리순', ref ? '기준 위치에서 가까운 곳부터' : '위치를 정하면 쓸 수 있어요 — 📍 내 위치 · 지도에서 지정', !ref],
    ['price', '가격 낮은순', '검색한 메뉴(없으면 대표 메뉴) 가격 기준', false],
    ['open', '지금 영업 중 먼저', `영업 중 → 나머지, 각각 ${ref ? '거리순' : '가격 낮은순'} · 영업시간 등록 업소 기준`, false],
  ];
  const box = document.createElement('div'); box.id = 'sortMenu'; box.className = 'sortmenu'; box.setAttribute('role', 'menu');
  box.innerHTML = `<div class="sm-grab"></div><div class="sm-title">정렬</div>` + opts.map(([v, t, d, off]) =>
    `<button class="sm-opt${v === cur ? ' on' : ''}" data-sort="${v}" role="menuitemradio" aria-checked="${v === cur}" ${off ? 'aria-disabled="true"' : ''}>
      <span><b>${t}</b><small>${d}</small></span>${v === cur ? '<i>✓</i>' : ''}</button>`).join('');
  const scrim = document.createElement('div'); scrim.id = 'sortScrim'; scrim.className = 'sortscrim';
  document.body.append(scrim, box);
  if (!matchMedia('(max-width:760px)').matches) {              // PC: 버튼 아래 작은 목록
    const r = $('#sortBtn').getBoundingClientRect();
    box.style.top = `${r.bottom + 6}px`; box.style.left = `${Math.max(8, Math.min(r.left, innerWidth - 288))}px`;
  }
  box.querySelectorAll('[data-sort]').forEach(b => b.onclick = () => {
    if (b.getAttribute('aria-disabled') === 'true') return;
    S.sort = b.dataset.sort; S.sortPicked = true; closeSortMenu(); apply();
  });
  scrim.onclick = closeSortMenu;
}
function closeSortMenu() { $('#sortMenu')?.remove(); $('#sortScrim')?.remove(); }

function apply() {
  const kw = $('#q').value.trim().toLowerCase();
  const ref = S.my || S.center;
  const rad = S.radius && S.my ? S.radius * 1000 : 0;
  // 업종을 뺀 조건으로 먼저 거르고(휴대폰 업종 줄의 업종별 개수), 그다음 업종으로 거른다(12-23)
  const pre = S.items.filter(it => {
    if (rad ? dist(S.my.y, S.my.x, it.y, it.x) > rad : !inSgg(it)) return false;   // 반경 모드면 구 경계를 보지 않는다
    if (kw) {
      const hay = synNorm((it.n + ' ' + it.m.map(m => m[0]).join(' ')).toLowerCase());
      if (KW_RULES[kw] ? !KW_RULES[kw](it) : !hay.includes(synNorm(kw))) return false;
    }
    it._sm = shownMenu(it, kw);                          // 카드 가격·가격 필터·가격순이 모두 같은 기준
    if (S.maxPrice && !(it._sm && it._sm[1] != null && it._sm[1] <= S.maxPrice)) return false;
    if (S.quick.has('photo') && !it.img) return false;
    if (S.quick.has('open') && isOpenNow(it) !== true) return false;
    for (const f of S.fac) if (!it.f.includes(f)) return false;
    return true;
  });
  S.ujCnt = {}; S.preN = pre.length;
  pre.forEach(it => { const g = groupOf(it.u); S.ujCnt[g] = (S.ujCnt[g] || 0) + 1; });
  let r = pre.filter(it => matchCat(it, S.upjong, S.sub));
  r.forEach(it => { it._d = ref ? dist(ref.y, ref.x, it.y, it.x) : null; it._op = S.sort === 'open' ? isOpenNow(it) : null; });
  r.sort(sorter(ref));
  S.filtered = r; S.page = 0;
  $('#count').textContent = r.length.toLocaleString('ko-KR'); const cu = $('#countUnit'); if (cu) cu.hidden = false;   // 옛 index.html이 캐시에 남아 새 app.js와 섞여도 멈추지 않게(배포 직후 12-22 확인)   // 불러오기 전엔 '0곳' 대신 '불러오는 중…'
  let on = $('#openNote');                                  // 영업중 필터: 영업시간 등록 업소만 대상
  if (!on) { on = document.createElement('span'); on.id = 'openNote'; on.className = 'opennote'; $('#count').parentNode.insertBefore(on, $('#count').nextSibling.nextSibling); }
  on.textContent = S.quick.has('open') ? '(영업시간 등록 업소 중)' : '';
  const sn = (S.meta.sido.find(x => x.code === S.sido) || {}).name || '';
  $('#areaLabel').textContent = rad ? `${(S.refLabel || '기준 위치').replace(/\(.*\)/, '')} ${S.radius}km 안` : sn;
  // 정렬 표시: 기준 위치가 없으면 거리를 계산할 수 없으므로 '기본순'
  $('#sortBtn').textContent = SORTS[effSort(ref)] + ' ▾';
  renderList(); renderMarkers(); saveArea();
  if (typeof mAfterApply === 'function') mAfterApply();          // 휴대폰 지도 위 지역 단추·업종 개수·필터 수
  if (typeof kbIndex !== 'undefined') kbIndex = -1;
  if (typeof renderReco === 'function') renderReco();
}

/* ---------- 목록 ---------- */
function card(it) {
  const op = isOpenNow(it);
  const menu = it._sm || repMenu(it);                     // 가격과 메뉴 이름이 항상 짝
  const price = menu ? menu[1] : null;
  const li = document.createElement('li');
  li.className = 'card'; li.dataset.id = it.i;
  li.innerHTML = `
    <div class="thumb ph">${upIcon(it.u)}${it.img ? `<img decoding="async" data-src="${thumb(it)}" alt="" onload="this.classList.add('ok')" onerror="this.remove()">` : ''}</div>
    <div class="cbody">
      <div class="cprice">${price != null ? won(price) + '<span class="won">원</span>' : `<span class="won">${it.m.some(m => priceSuspect(it, m[1])) ? '가격 확인 필요' : '가격 정보 없음'}</span>`}
        ${menu ? `<span class="cmenu">${menu[0]}</span>${menu[2] ? '<span class="cdes">지정 메뉴</span>' : ''}` : ''}</div>
      <div class="cname">${it.n}</div>
      <div class="cmeta">
        ${it._d != null && it.i !== S.refShop ? `<span>${fmtDist(it._d)}</span><i class="dot"></i>` : ''}
        <span class="pill cat">${catLabel(it)}</span>
        ${op === true ? '<span class="pill open">영업중</span>' : op === false ? '<span class="pill closed">영업종료</span>' : ''}
        ${it.f.includes('포장') ? '<span class="pill closed">포장</span>' : ''}
        ${it.f.includes('배달') ? '<span class="pill closed">배달</span>' : ''}
      </div>
    </div>`;
  li.onclick = () => openDetail(it);
  return li;
}
function renderList(append) {
  const ul = $('#list');
  if (!append) { ul.innerHTML = ''; ul.scrollTop = 0; }
  const start = S.page * S.PAGE;
  S.filtered.slice(start, start + S.PAGE).forEach(it => ul.appendChild(card(it)));
  $('#more').hidden = (start + S.PAGE) >= S.filtered.length;
  if (!S.filtered.length && !append)
  {
    ul.innerHTML = '<li class="listempty">조건에 맞는 업소가 없습니다.<br><button class="btn primary" id="clearAll">조건 모두 지우기</button></li>';
    $('#clearAll').onclick = clearConditions;                 // 빈 화면에 다음 단추(#34)
  }
}

/* 검색어·업종·가격·빠른 조건·편의시설을 모두 지운다(지역·기준 위치는 그대로) */
function clearConditions() {
  $('#q').value = ''; $('#qclear').hidden = true; hintPill('');
  S.upjong = ''; S.sub = ''; S.maxPrice = null; S.quick.clear(); S.fac.clear();
  $('#priceChip').textContent = '가격 ▾'; $('#priceChip').classList.remove('on');
  document.querySelectorAll('[data-quick]').forEach(b => b.classList.remove('on'));
  renderChips(); filterCount(); apply(); fitMap();
}

/* ---------- 상세 ---------- */
const BACK_LABEL = { home: '홈으로', saved: '저장으로', recent: '최근으로' };   // 연 화면으로 돌아감(#26)
const MENU_FOLD = 5;                                                             // 메뉴 6개 이상이면 5개만 먼저(#32)
const SVG_SHARE = `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4"/></svg>`;
const SVG_KAKAO = `<svg viewBox="0 0 24 24" width="20" height="20"><path fill="currentColor" d="M12 3.5C6.8 3.5 2.6 6.8 2.6 10.9c0 2.6 1.7 4.9 4.3 6.2l-1 3.7c-.1.3.3.6.6.4l4.4-2.9c.4 0 .7.1 1.1.1 5.2 0 9.4-3.3 9.4-7.5S17.2 3.5 12 3.5z"/></svg>`;
/* 새 단추 그림은 이모지 대신 SVG(공통지식 보기설정-접근성 '이모지를 쓰지 않는다' — 기기마다 모양이 다름) */
const ico = (d, fill) => `<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="${fill ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const ICO = {
  call: '<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z"/>',
  navi: '<path d="M3 11l19-9-9 19-2-8z"/>',
  heart: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>',
  clock: '<circle cx="12" cy="12" r="8"/><path d="M12 8v4l3 2"/>',
};
const menuRow = (it, m) => `<div class="menurow"><span class="mn">${m[0]}${m[2] ? '<span class="star">지정</span>' : ''}</span>
  <span class="mp">${priceSuspect(it, m[1]) ? '<span class="muted" title="공식 자료의 가격이 너무 낮아 확인이 필요합니다">가격 확인 필요</span>' : m[1] ? won(m[1]) + '원' : '-'}</span></div>`;
/* 길찾기: 누르면 지도 앱 고르기(#27) — 정렬 메뉴와 같은 시트 모양 */
function openNaviMenu(it) {
  closeSortMenu();
  const L = links(it);
  const box = document.createElement('div'); box.id = 'sortMenu'; box.className = 'sortmenu navimenu'; box.setAttribute('role', 'menu');
  box.innerHTML = `<div class="sm-grab"></div><div class="sm-title">길찾기 — 지도 앱 고르기</div>` +
    [['카카오맵', L.navi_kakao, 1], ['네이버맵', L.navi_naver, 1], ['구글맵', L.navi_google, 1], ['티맵', L.navi_tmap, 0]].map(([t, h, blank]) =>
      `<a class="sm-opt" role="menuitem" href="${h}" ${blank ? 'target="_blank" rel="noopener"' : ''}><span><b>${t}</b></span><i>›</i></a>`).join('');
  const scrim = document.createElement('div'); scrim.id = 'sortScrim'; scrim.className = 'sortscrim';
  document.body.append(scrim, box);
  if (!matchMedia('(max-width:760px)').matches) {               // PC: 단추 위에 작은 목록
    const r = $('#naviBtn').getBoundingClientRect();
    box.style.top = `${Math.max(8, r.top - box.offsetHeight - 6)}px`; box.style.left = `${Math.max(8, Math.min(r.left, innerWidth - 288))}px`;
  }
  box.querySelectorAll('a').forEach(a => a.addEventListener('click', () => setTimeout(closeSortMenu, 0)));
  scrim.onclick = closeSortMenu;
}
function openDetail(it, o = {}) {
  S.sel = it;
  const L = links(it), op = isOpenNow(it);
  const showDist = it._d != null && it.i !== S.refShop;                         // 공유 링크로 연 업소 자신은 '0m'를 숨김(#35)
  const fold = it.m.length > MENU_FOLD;
  const el = $('#detail'); el.hidden = false;
  el.innerHTML = `
    <div class="dbar"><button class="dback" id="dback" aria-label="닫고 ${BACK_LABEL[S.detailFrom] || '목록으로'}">‹ ${BACK_LABEL[S.detailFrom] || '목록'}</button>
      <span class="dbar-t">${it.n}</span></div>
    <div class="dhero">
      ${it.img ? `<img src="${it.img}" alt="${it.n}" style="background:center/cover url(${thumb(it)})"
        onerror="if(!this.dataset.f){this.dataset.f=1;this.src='${thumb(it)}'}else{this.outerHTML='<div class=noimg>${upIcon(it.u)}</div>'}">` : `<div class="noimg">${upIcon(it.u)}</div>`}
      <button class="dclose" id="dclose" aria-label="닫기">✕</button>
    </div>
    <div class="dbody">
      <h2 class="dtitle">${it.n}</h2>
      <div class="dsub">
        <span class="pill cat">${catLabel(it)}</span>
        ${op === true ? '<span class="pill open">영업중</span>' : op === false ? '<span class="pill closed">영업종료</span>' : ''}
        <span>${it.g} ${it.e || ''}</span>
        ${showDist ? `<i class="dot"></i><span>${fmtDist(it._d)}</span>` : ''}
      </div>
      <div class="dbadges">
        <span class="gpbadge" title="착한가격업소 지정"><img class="only-light" src="assets/logo-pill.png" alt="착한가격업소"><img class="only-dark" src="assets/logo-pill-dark.png" alt="착한가격업소"></span>
        ${L.official ? `<a class="offbadge" href="${L.official}" target="_blank" rel="noopener" title="공식 누리집의 업소 정보">공식정보 ↗</a>` : ''}
      </div>

      <div class="menubox">
        <h4>착한가격 메뉴 ${it.m.length > 1 ? `(${it.m.length})` : ''}</h4>
        ${it.m.some(m => m[2]) ? '<p class="menunote"><span class="star">지정</span> 착한가격으로 지정된 메뉴</p>' : ''}
        ${it.m.slice(0, fold ? MENU_FOLD : it.m.length).map(m => menuRow(it, m)).join('') || '<div class="menurow muted">메뉴 정보 없음</div>'}
        ${fold ? `<div class="menurest" hidden>${it.m.slice(MENU_FOLD).map(m => menuRow(it, m)).join('')}</div>
          <button class="menumore" id="menuMore" aria-expanded="false">나머지 ${it.m.length - MENU_FOLD}개 펼치기 ▾</button>` : ''}
      </div>

      <dl class="infogrid">
        <dt>주소</dt><dd>${it.a}${it.bd ? ` (${it.bd})` : ''}</dd>
        ${it.t ? `<dt>전화</dt><dd class="telrow"><span>${it.t}</span></dd>` : ''}
        <dt>영업시간</dt><dd>${it.h ? it.h.replace(/\s*\/\s*/g, '<br>') : '<span class="muted">미확인</span>'}</dd>
        ${it.w ? `<dt>휴무</dt><dd>${it.w.split(',').map(d => WD[+d]).join('·')}요일</dd>` : ''}
      </dl>

      ${it.f.length ? `<div class="facs">${it.f.map(f => `<span class="fac">${f}</span>`).join('')}</div>` : ''}

      <div class="sec-title">후기 보기</div>
      <div class="btnrow">
        <a class="btn" href="${L.naver}" target="_blank" rel="noopener">네이버</a>
        <a class="btn" href="${L.google}" target="_blank" rel="noopener">구글</a>
        <a class="btn" href="${L.kakao}" target="_blank" rel="noopener">카카오맵</a>
      </div>

      <div class="sec-title">현장 확인</div>
      <div class="btnrow">
        <a class="btn ghost" href="${L.roadview}" target="_blank" rel="noopener">카카오 로드뷰</a>
        <a class="btn ghost" href="${L.streetview}" target="_blank" rel="noopener">구글 거리뷰</a>
      </div>

      <p class="src">
        자료: 행정안전부 착한가격업소(goodprice.go.kr), 공공데이터포털<br>
        ${it.dept ? `문의: ${it.dept} ${it.dtel || ''}<br>` : ''}
        사진: 공식 누리집 원본(목록에는 작게 줄인 사본).  본 앱은 비공식 개인 프로젝트입니다.
      </p>
    </div>
    <div class="dactions ${it.t ? '' : 'notel'}">
      ${it.t ? `<a class="da call" href="tel:${it.t}">${ico(ICO.call)}전화</a>` : ''}
      <button class="da navi" id="naviBtn">${ico(ICO.navi)}길찾기</button>
      <button class="da ${isSaved(it.i) ? 'on' : ''}" id="saveBtn" aria-pressed="${isSaved(it.i)}">${ico(ICO.heart, isSaved(it.i))}저장</button>
      <button class="da kakao" id="kakaoBtn">${SVG_KAKAO}카톡</button>
      <button class="da" id="shareBtn">${SVG_SHARE}공유</button>
    </div>`;
  // 닫기·목록·휴대폰 뒤로가기 모두 같은 경로로: 기록이 있으면 back → popstate에서 닫음
  const requestClose = () => (history.state && history.state.detail) ? history.back() : hideDetail();
  $('#dback').onclick = requestClose;
  $('#dclose').onclick = requestClose;
  const st = history.state || {};
  if (st.detail) history.replaceState({ ...st, detail: it.i }, '', location.href);      // 상세에서 다른 업소(PC) → 같은 칸을 바꿈
  else if (!o.nav) history.pushState({ view: 'map', detail: it.i, from: S.detailFrom || 'map', d: (st.d || 0) + 1, root: st.root }, '', location.href);
  el.scrollTop = 0; el.classList.remove('scrolled');
  el.onscroll = () => el.classList.toggle('scrolled', el.scrollTop > 180);
  $('#shareBtn').onclick = e => shareItem(it, e.currentTarget);
  $('#kakaoBtn').onclick = () => kakaoShare(it);
  $('#naviBtn').onclick = () => openNaviMenu(it);
  $('#saveBtn').onclick = e => {
    const on = toggleSave(it), b = e.currentTarget;
    b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); b.firstElementChild.setAttribute('fill', on ? 'currentColor' : 'none');
  };
  if ($('#menuMore')) $('#menuMore').onclick = e => {
    const rest = el.querySelector('.menurest'), open = rest.hidden;
    rest.hidden = !open; e.currentTarget.setAttribute('aria-expanded', open);
    e.currentTarget.textContent = open ? '접기 ▴' : `나머지 ${it.m.length - MENU_FOLD}개 펼치기 ▾`;
  };
  addRecent(it);
  syncUrl(it);
  document.querySelectorAll('.card').forEach(c => c.classList.toggle('active', c.dataset.id === it.i));
  highlightMarker(it.i);
  if (S.map) S.map.panTo(new kakao.maps.LatLng(it.y, it.x));
}

/* ---------- 지도 ---------- */
function initMap() {
  if (window.__kakaoFail || typeof kakao === 'undefined' || !kakao.maps) { $('#mapfallback').hidden = false; $('#origin').textContent = location.origin; return; }
  kakao.maps.load(() => {
    S.map = new kakao.maps.Map($('#map'), { center: new kakao.maps.LatLng(37.5665, 126.978), level: 5 });
    S.zoomCtl = new kakao.maps.ZoomControl();             // 휴대폰은 오른쪽 아래 단추 줄이 대신함(mapm.js)
    if (!(typeof isMobile === 'function' && isMobile())) S.map.addControl(S.zoomCtl, kakao.maps.ControlPosition.RIGHT);
    S.cluster = makeCluster();
    kakao.maps.event.addListener(S.map, 'dragend', () => $('#research').hidden = false);
    kakao.maps.event.addListener(S.map, 'dragstart', () => { if (typeof onMapDragMobile === 'function') onMapDragMobile(); });
    kakao.maps.event.addListener(S.map, 'click', e => {
      if (!S.pinMode) { if (typeof closePinCard === 'function') closePinCard(); return; }
      const ll = e.latLng;
      setRef({ y: ll.getLat(), x: ll.getLng() }, '지도에서 지정한 위치');
      S.pinMode = false; $('#pinBtn').classList.remove('on');
      document.body.classList.remove('pinmode'); document.querySelector('.pinhint')?.remove();
    });
    $('#research').onclick = () => {
      const c = S.map.getCenter();
      S.center = { y: c.getLat(), x: c.getLng() }; S.my = null;
      $('#research').hidden = true; apply();
    };
    renderMarkers(); fitMap();
  });
}
/* 파랑 = 로고 색 #1241BC(밝은 화면, #31 12-22). 어두운 화면은 예전 색 그대로(마커 #2453C7 · 묶음 기본 모양) */
const LOGO_BLUE = '#1241BC';
const isDark = () => document.documentElement.dataset.theme === 'dark';
function makeCluster() {                                      // 어두운 화면은 카카오 기본 묶음 모양(지금까지와 같게)
  const o = { map: S.map, averageCenter: true, minLevel: 8, disableClickZoom: false };
  if (!isDark()) o.styles = clusterStyles();
  return new kakao.maps.MarkerClusterer(o);
}
function clusterStyles() {
  const st = (w, fs) => ({ width: w + 'px', height: w + 'px', lineHeight: w + 'px', borderRadius: '50%', textAlign: 'center',
    background: 'rgba(18,65,188,.82)', color: '#fff', fontWeight: '700', fontSize: fs + 'px', border: '2px solid #fff', boxShadow: '0 1px 4px rgba(0,0,0,.3)' });
  return [st(36, 13), st(44, 14), st(52, 15), st(60, 16)];
}
function restyleMap() {                                        // 화면 밝기가 바뀌면 마커·묶음 색도 바꿈
  if (!S.cluster) return;
  Object.keys(MK_IMG).forEach(k => delete MK_IMG[k]);
  Object.values(S.mkCache || {}).forEach(mk => mk.setImage(markerImage(mk.__g, false)));
  S.cluster.clear(); S.cluster.setMap(null);
  S.cluster = makeCluster(); S.mkSig = null; renderMarkers();
}
/* 핀: 업종별 색 + 흰 선 그림(과제 38, 12-23) — 색만으로 구분하지 않게 그림도 다르다. 고른 핀은 빨강 대신 크게 */
const PIN_COLOR = { 한식: '#1241BC', 중식: '#C2410C', 일식: '#0E7490', 양식: '#15803D', '카페·빵': '#7C4A1E', '미용·이발': '#A21CAF', 생활: '#475569' };
const PIN_GLYPH = {                       // 30×36 핀 안 (중심 15,14) 흰 선 그림
  한식: '<path d="M9 13h12a6 6 0 0 1-12 0z"/><path d="M11.5 10.5c0-1.6 1.6-2.6 3.5-2.6s3.5 1 3.5 2.6"/>',              // 밥그릇
  중식: '<path d="M9 13.5h12a6 6 0 0 1-12 0z"/><path d="M12 7l3.5 5M18.5 7l-3 5"/>',                                      // 그릇+젓가락
  일식: '<path d="M8.5 14c2.5-3.6 7.5-3.6 10 0-2.5 3.6-7.5 3.6-10 0z"/><path d="M18.5 14l3-2.6v5.2z"/>',                    // 생선
  양식: '<path d="M11 8v4.5a1.5 1.5 0 0 0 3 0V8M12.5 8v12"/><path d="M18.5 20V8c-1.8 1-2.3 3.2-2.3 5.2h2.3"/>',             // 포크·나이프
  '카페·빵': '<path d="M9.5 11h9v3.5a4.5 4.5 0 0 1-9 0z"/><path d="M18.5 12h1a1.8 1.8 0 0 1 0 3.6h-1.3"/>',                   // 잔
  '미용·이발': '<circle cx="11" cy="17.5" r="2"/><circle cx="19" cy="17.5" r="2"/><path d="M12.4 16L19 8M17.6 16L11 8"/>',     // 가위
  생활: '<path d="M8.5 14.5l6.5-6 6.5 6M10.5 13v7h9v-7"/>',                                                                // 집
};
const MK_IMG = {};
function markerImage(g, sel) {
  g = PIN_COLOR[g] ? g : '생활';
  const k = g + (sel ? ':sel' : '');
  if (MK_IMG[k]) return MK_IMG[k];
  const w = sel ? 42 : 30, h = sel ? 50 : 36;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 30 36">
    <path d="M15 35C15 35 27 22.5 27 14A12 12 0 1 0 3 14c0 8.5 12 21 12 21z" fill="${PIN_COLOR[g]}" stroke="#fff" stroke-width="${sel ? 2 : 2.5}"/>
    <g fill="none" stroke="#fff" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${PIN_GLYPH[g]}</g></svg>`;
  MK_IMG[k] = new kakao.maps.MarkerImage(
    'data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(svg))),
    new kakao.maps.Size(w, h), { offset: new kakao.maps.Point(w / 2, h) });
  return MK_IMG[k];
}
function renderMarkers() {
  if (!S.map || !S.cluster) return;
  if (S.mkItems !== S.items) { S.mkCache = {}; S.mkItems = S.items; }   // 시도가 바뀌면 새로 만듦
  S.markerById = {};
  const ms = S.filtered.map(it => {             // 묶음(클러스터)이 처리하므로 전부 표시
    let mk = S.mkCache[it.i];
    if (!mk) {
      const g = groupOf(it.u);
      mk = new kakao.maps.Marker({ position: new kakao.maps.LatLng(it.y, it.x), title: it.n, image: markerImage(g, false) });
      mk.__g = g;
      kakao.maps.event.addListener(mk, 'click', () => {     // 휴대폰: 작은 카드 먼저(지도가 가려지지 않게), PC: 바로 상세
        if (typeof showPinCard === 'function' && isMobile()) showPinCard(it); else openDetail(it);
      });
      S.mkCache[it.i] = mk;
    }
    S.markerById[it.i] = mk;
    return mk;
  });
  if (S.sel) highlightMarker(S.sel.i);
  // 묶음 다시 그리기는 넓은 지역에서 무거우므로: 결과가 같으면 생략, 연달아 호출되면 마지막 한 번만
  const sig = S.sido + ':' + S.filtered.map(i => i.i).sort().join(',');   // 정렬 순서만 바뀐 경우도 같은 결과
  if (sig === S.mkSig) return;
  S.mkSig = sig;
  clearTimeout(S.mkTimer);
  S.mkTimer = setTimeout(() => { S.cluster.clear(); S.cluster.addMarkers(ms, true); S.cluster.redraw(); }, 30);
}
function highlightMarker(id) {
  if (!S.markerById) return;
  if (S.selMarkerId && S.markerById[S.selMarkerId]) {
    S.markerById[S.selMarkerId].setImage(markerImage(S.markerById[S.selMarkerId].__g, false));
    S.markerById[S.selMarkerId].setZIndex(1);
  }
  const mk = S.markerById[id];
  if (mk) { mk.setImage(markerImage(mk.__g, true)); mk.setZIndex(20); }
  S.selMarkerId = id;
}
function fitMap() {
  if (!S.map || !S.filtered.length) return;
  const b = new kakao.maps.LatLngBounds();
  S.filtered.slice(0, 300).forEach(it => b.extend(new kakao.maps.LatLng(it.y, it.x)));
  // 모바일: 아래 목록 시트가 가리는 만큼 아래 여백을 줘서 보이는 영역에 맞춘다.
  // 여백 합이 지도 높이보다 크면 카카오 지도가 가장 멀리(전국) 보여 주므로(높이 680·760·850 휴대폰, 12-22 점검)
  // ① 시트가 실제로 지도를 가리는 만큼만 ② 보이는 칸이 작으면 여백을 줄이고 ③ 시트 없이 맞춘 높이보다 한 단계 넘게 멀어지지 않게 한다
  const mobile = matchMedia('(max-width:760px)').matches;
  const mr = $('#map').getBoundingClientRect();
  const cover = mobile ? Math.max(0, mr.bottom - ($('#listpane').getBoundingClientRect().top || mr.bottom)) : 0;
  // 휴대폰 지도(12-23): 위에 뜬 검색·업종 두 줄과 오른쪽 단추 줄만큼도 비켜서 맞춘다
  const fl = mobile && $('#mfloat'), mb = mobile && $('#mbtns');
  const topC = fl && fl.offsetParent ? Math.max(0, fl.getBoundingClientRect().bottom - mr.top) : 0;
  const rightC = mb && mb.offsetParent ? Math.max(0, mr.right - mb.getBoundingClientRect().left) : 0;
  const vis = mr.height - cover - topC;                           // 가리지 않고 보이는 지도 높이
  const pad = vis < 220 ? 12 : 40;
  S.map.setBounds(b, pad + topC, pad + rightC, pad, pad);
  const fullLevel = S.map.getLevel();                             // 시트가 없을 때 고른 지역이 다 보이는 높이
  if (cover > 0 && vis > 2 * pad + 40) {
    S.map.setBounds(b, pad + topC, pad + rightC, cover + pad, pad);
    if (S.map.getLevel() > fullLevel + 1) {                       // 보이는 칸이 너무 작아 멀어지면 한 단계까지만
      const c = b.getSouthWest(), d = b.getNorthEast();
      S.map.setLevel(fullLevel + 1, { anchor: new kakao.maps.LatLng((c.getLat() + d.getLat()) / 2, (c.getLng() + d.getLng()) / 2) });
    }
  }
  setTimeout(() => $('#research').hidden = true, 300);
}

/* ---------- 칩/필터 UI ---------- */
function renderChips() {
  const box = $('#chips'); box.innerHTML = '';
  UPJONG.forEach(([v, label]) => {
    const b = document.createElement('button');
    b.className = 'chip'; b.textContent = label;
    b.setAttribute('aria-pressed', String(S.upjong === v));
    b.onclick = () => { S.upjong = v; S.sub = ''; renderChips(); renderSub(); apply(); };
    box.appendChild(b);
  });
  renderSub();
}
function renderSub() {
  const box = $('#subchips'), list = subList(S.upjong);
  if (!list) { box.hidden = true; return; }
  box.hidden = false; box.innerHTML = '';
  [['', '전체'], ...list].forEach(([v, label]) => {
    const b = document.createElement('button');
    b.className = 'chip sub-chip'; b.textContent = label;
    b.setAttribute('aria-pressed', String(S.sub === v));
    b.onclick = () => { S.sub = v; renderSub(); apply(); };
    box.appendChild(b);
  });
}
function renderFilterModal() {
  const facs = ['주차', '포장', '배달', '예약', '단체가능', '와이파이', '반려동물', '유아시설', '장애인시설', '임산부우대', '지역화폐', '남녀화장실'];
  $('#filterBody').innerHTML = `
    <div class="fgroup"><h4>최대 가격 <span id="fPriceLabel" class="muted">${S.maxPrice ? won(S.maxPrice) + '원 이하' : '제한 없음'}</span></h4>
      <div class="range"><input type="range" id="fPrice" min="0" max="30000" step="1000" value="${S.maxPrice || 0}"></div></div>
    <div class="fgroup"><h4>편의시설</h4><div class="chips" id="fFacs">
      ${facs.map(f => `<button class="chip" data-fac="${f}" aria-pressed="${S.fac.has(f)}">${f}</button>`).join('')}
    </div></div>`;
  if (typeof mFilterExtra === 'function' && isMobile()) mFilterExtra();   // 휴대폰: 정렬·빠른 조건·세부 업종도 필터 안에(12-23)
  $('#fPrice').oninput = e => {
    const v = +e.target.value;
    $('#fPriceLabel').textContent = v ? won(v) + '원 이하' : '제한 없음';
  };
  $('#fFacs').onclick = e => {
    const b = e.target.closest('[data-fac]'); if (!b) return;
    const on = b.getAttribute('aria-pressed') === 'true';
    b.setAttribute('aria-pressed', String(!on));
  };
}
function filterCount() {
  const n = S.fac.size + (S.maxPrice ? 1 : 0);
  const b = $('#filterCount'); b.hidden = !n; b.textContent = n;
}

/* ---------- 이벤트 ---------- */
let searchSeq = 0;
function bind() {
  let t;
  $('#q').oninput = e => {
    const v = e.target.value;
    $('#qclear').hidden = !v;
    const isSentence = /\s/.test(v.trim());
    hintPill(isSentence ? 'Enter를 누르면 문장으로 검색합니다' : '');
    clearTimeout(t);
    if (isSentence) return;                 // 문장은 Enter 전까지 조회하지 않음
    t = setTimeout(apply, 180);
  };
  $('#q').onkeydown = async e => {                       // Enter = 문장 해석 검색
    if (e.key !== 'Enter') return;
    const text = e.target.value.trim(); if (!text) return;
    hintPill('');
    if (typeof parseQuery !== 'function') return;
    const dict = buildRegionDict(S.meta);
    setSmartNote('문장을 해석하는 중…');
    const my = ++searchSeq;                              // 가장 최근 검색의 답만 적용(늦게 온 이전 답 무시)
    let p = parseQuery(text, dict, S.items);
    let src = '', aiFailed = false;
    if (p.hits <= 1 && typeof aiParse === 'function') {
      try { const ai = await aiParse(text, dict); p = mergeRule(ai, p); src = 'AI'; }
      catch (err) { aiFailed = true; /* 규칙 결과로 진행(실패·8초 초과) */ }
    }
    if (my !== searchSeq) return;
    if (p.hits === 0) {
      setSmartNote(aiFailed ? 'AI 해석이 잠시 안 돼요. 잠시 뒤 다시 시도하거나 지역·메뉴 위주로 입력해 주세요'
        : '조건을 못 읽었어요. 단어 검색으로 표시합니다', aiFailed ? 5000 : 2500);
      apply(); return;
    }
    await applyParsed(p);
    const relaxed = p.relaxed && p.relaxed.length ? ` → ${p.relaxed.join(', ')} 조건은 결과가 없어 ${p.widened ? `'${p.widened}' 전체로 넓혔어요` : '뺐어요'}` : '';
    setSmartNote(describeShort(p) + (src ? ` · ${src} 해석` : '') + relaxed, relaxed ? 6000 : 3500);
  };
  $('#qclear').onclick = () => { $('#q').value = ''; $('#qclear').hidden = true; hintPill(''); apply(); };
  document.querySelectorAll('[data-quick]').forEach(b => b.onclick = () => {
    const k = b.dataset.quick;
    S.quick.has(k) ? S.quick.delete(k) : S.quick.add(k);
    b.classList.toggle('on', S.quick.has(k)); apply();
  });
  $('#sortBtn').onclick = () => ($('#sortMenu') ? closeSortMenu() : openSortMenu());
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeSortMenu(); });
  $('#more').onclick = () => { S.page++; renderList(true); };
  $('#selSido').onchange = async e => {
    S.sgg = ''; S.center = null; S.my = null; S.refLabel = ''; S.radius = null;
    $('#refNote').hidden = true; $('#refClear').hidden = true;            // 이전 지역의 기준 위치 표시 제거
    if (S.pinMarker) { S.pinMarker.setMap(null); S.pinMarker = null; }
    if (S.pinMode) $('#pinBtn').click();                                 // 위치 지정 모드 해제
    await loadSido(e.target.value); renderSgg(); if (document.body.dataset.view === 'home') renderHome(); };
  $('#selSgg').onchange = e => { S.sgg = e.target.value; S.radius = null; apply(); fitMap(); if (document.body.dataset.view === 'home') renderHome(); };
  $('#pinBtn').onclick = () => {
    S.pinMode = !S.pinMode;
    $('#pinBtn').classList.toggle('on', S.pinMode);
    document.body.classList.toggle('pinmode', S.pinMode);
    let hint = document.querySelector('.pinhint');
    if (S.pinMode) {
      if (!hint) { hint = document.createElement('div'); hint.className = 'pinhint'; hint.textContent = '지도를 클릭해 기준 위치를 지정하세요'; $('.mappane').appendChild(hint); }
    } else if (hint) hint.remove();
  };
  $('#priceChip').onclick = e => {
    document.querySelector('.popover')?.remove();
    const pop = document.createElement('div'); pop.className = 'popover';
    const opts = [[null, '가격 제한 없음'], [3000, '3,000원 이하'], [5000, '5,000원 이하'], [7000, '7,000원 이하'], [10000, '10,000원 이하']];
    pop.innerHTML = opts.map(([v, t]) => `<button data-v="${v ?? ''}" aria-pressed="${S.maxPrice === v}">${t}</button>`).join('');
    const r = e.currentTarget.getBoundingClientRect();
    pop.style.left = r.left + 'px'; pop.style.top = (r.bottom + 6) + 'px';
    document.body.appendChild(pop);
    pop.onclick = ev => {
      const b = ev.target.closest('button'); if (!b) return;
      S.maxPrice = b.dataset.v ? +b.dataset.v : null;
      $('#priceChip').textContent = (S.maxPrice ? won(S.maxPrice) + '원 이하' : '가격') + ' ▾';
      $('#priceChip').classList.toggle('on', !!S.maxPrice);
      pop.remove(); apply();
    };
    setTimeout(() => document.addEventListener('click', function h(ev2) {
      if (!pop.contains(ev2.target)) { pop.remove(); document.removeEventListener('click', h); }
    }), 0);
  };
  $('#gpsBtn').onclick = async () => {
    const r = await locate();
    if (!r.ok) return alert(LOCATE_MSG[r.why] + (r.why === 'denied' ? '' : '\nPC에서는 지도를 움직여 "이 지역에서 다시 검색"을 눌러주세요.'));
    if (!(await useLocation(r))) return;
    if (S.map) { S.map.setCenter(new kakao.maps.LatLng(r.y, r.x)); S.map.setLevel(4); }
  };
  $('#refClear').onclick = () => {
    S.my = null; S.refLabel = ''; S.refShop = null; S.radius = null;
    $('#refNote').hidden = true; $('#refClear').hidden = true;
    if (S.pinMarker) { S.pinMarker.setMap(null); S.pinMarker = null; }
    if (S.map) { const c = S.map.getCenter(); S.center = { y: c.getLat(), x: c.getLng() }; }
    apply();
  };
  $('#moreFilter').onclick = () => { renderFilterModal(); $('#filterModal').hidden = false; };
  $('#closeFilter').onclick = () => { $('#filterModal').hidden = true; if (typeof mCloseOv === 'function') mCloseOv('filter'); };
  $('#resetFilter').onclick = () => {
    document.querySelectorAll('#fFacs [aria-pressed]').forEach(b => b.setAttribute('aria-pressed', 'false'));
    $('#fPrice').value = 0; $('#fPriceLabel').textContent = '제한 없음';
  };
  $('#applyFilter').onclick = () => {
    S.fac = new Set([...document.querySelectorAll('#fFacs [aria-pressed="true"]')].map(b => b.dataset.fac));
    S.maxPrice = +$('#fPrice').value || null;
    $('#priceChip').textContent = (S.maxPrice ? won(S.maxPrice) + '원 이하' : '가격') + ' ▾';
    $('#priceChip').classList.toggle('on', !!S.maxPrice);
    if (typeof mFilterApply === 'function' && isMobile()) mFilterApply();
    $('#filterModal').hidden = true; filterCount(); apply();
    if (typeof mCloseOv === 'function') mCloseOv('filter');
  };
  // 모바일 목록 시트·앱 안 브라우저 안내 (mobile.js)
  if (typeof initMobile === 'function') initMobile();
}

/* ---------- 내 위치 받기 (한 곳에서만, 12-22) ----------
   예전엔 '내 위치(GPS)' 단추와 문장 검색 '내 주변'이 따로 받았다(시간 8초·6초, 정확도 확인은 단추만).
   locate() = 좌표만 받기, useLocation() = 정확도 확인 → 지역 찾기 → 기준 위치로. 지역 찾기는 바꿔 끼울 수 있게 따로 둔다 */
const LOCATE_MSG = {
  unsupported: '이 브라우저는 위치를 지원하지 않습니다.',
  denied: '위치 사용이 꺼져 있어요. 주소창 왼쪽 자물쇠(ⓘ) → 위치 → 허용으로 바꾸면 쓸 수 있어요.',
  timeout: '위치를 받는 데 시간이 너무 걸렸어요. 실내라면 창가에서 다시 시도해 보세요.',
  unavailable: '지금은 위치를 알 수 없어요.',
};
function locate(timeout = 8000) {
  return new Promise(res => {
    if (!navigator.geolocation) return res({ ok: false, why: 'unsupported' });
    navigator.geolocation.getCurrentPosition(
      p => res({ ok: true, y: p.coords.latitude, x: p.coords.longitude, acc: Math.round(p.coords.accuracy || 0) }),
      e => res({ ok: false, why: e && e.code === 1 ? 'denied' : e && e.code === 3 ? 'timeout' : 'unavailable' }),
      { enableHighAccuracy: true, timeout, maximumAge: 60000 });
  });
}
async function useLocation(r) {
  if (r.acc > 3000 && !confirm(`현재 위치 정확도가 약 ${(r.acc / 1000).toFixed(1)}km로 낮습니다.
PC는 GPS가 없어 부정확할 수 있습니다.
그래도 이 위치를 기준으로 할까요? (취소 후 '지도에서 위치 지정'을 권장합니다)`)) return false;
  if (typeof moveToRegionOf === 'function') await moveToRegionOf(r.y, r.x);   // 내 위치의 시도로 전환(지역 찾기 — mobile.js)
  setRef({ y: r.y, x: r.x }, `내 위치(오차 ±${r.acc < 1000 ? r.acc + 'm' : (r.acc / 1000).toFixed(1) + 'km'})`);
  return true;
}

/* ---------- 인트로 연동 ---------- */
async function applyParsed(p) {
  // 지역
  if (p.region) {
    if (p.region.code !== S.sido) { S.center = null; S.my = null; await loadSido(p.region.code); renderArea(); }
    S.sgg = p.region.type === 'sgg' ? p.region.key : '';
    $('#selSido').value = S.sido; renderSgg();
  } else if (!p.near && !p.dong) {        // 문장에 지역이 없으면 보던 지역에서 찾는다 → 문구에 표시
    p.keptArea = sggName(S.sgg) || (S.meta.sido.find(x => x.code === S.sido) || {}).name || '';
  }
  // 업종·검색어
  S.upjong = p.upjong || ''; S.sub = p.sub || '';
  $('#q').value = p.keyword || '';
  $('#qclear').hidden = !p.keyword;
  renderChips();
  // 가격
  S.maxPrice = p.maxPrice || null;
  $('#priceChip').textContent = (S.maxPrice ? won(S.maxPrice) + '원 이하' : '가격') + ' ▾';
  $('#priceChip').classList.toggle('on', !!S.maxPrice);
  // 조건
  S.quick.clear(); S.fac.clear();
  p.conds.forEach(c => c.startsWith('fac:') ? S.fac.add(c.slice(4)) : S.quick.add(c));
  document.querySelectorAll('[data-quick]').forEach(b => b.classList.toggle('on', S.quick.has(b.dataset.quick)));
  filterCount();
  // 행정동 → 해당 동 첫 업소를 기준점으로
  if (p.dong) {
    const hit = S.items.find(i => i.e === p.dong);
    if (hit) setRef({ y: hit.y, x: hit.x }, p.dong);
  }
  // 내 주변
  if (p.near) {
    const r = await locate();
    if (!r.ok || !(await useLocation(r))) p.nearFailed = true;
  }
  // 위치를 못 받았으면(허용 안 함·시간 초과) '현재 위치 주변'이라 하지 않고 보던 지역에서 찾았다고 알린다(12-22 점검)
  if (p.nearFailed && !p.region) p.keptArea = sggName(S.sgg) || (S.meta.sido.find(x => x.code === S.sido) || {}).name || '';
  apply();
  // 결과가 0곳이면 조건을 하나씩 풀어서 다시 찾고, 뺀 조건을 알려준다
  p.relaxed = [];
  const steps = [
    [() => menuGroupOf($('#q').value.trim()), () => {       // '치킨' 0곳 → 닭요리 전체로 넓힘(검색어를 빼기 전에)
      const kw = $('#q').value.trim(), g = menuGroupOf(kw);
      p.relaxed.push(`'${kw}'`); p.widened = g; $('#q').value = g;
    }],
    [() => $('#q').value.trim(), () => { p.relaxed.push(`'${$('#q').value.trim()}'`); delete p.widened; $('#q').value = ''; $('#qclear').hidden = true; }],
    [() => S.maxPrice, () => {
      p.relaxed.push(won(S.maxPrice) + '원 이하'); S.maxPrice = null;
      $('#priceChip').textContent = '가격 ▾'; $('#priceChip').classList.remove('on');
    }],
    [() => S.fac.size || S.quick.size, () => {
      p.relaxed.push([...S.fac, ...[...S.quick].map(q => q === 'open' ? '지금 영업중' : '사진 있음')].join('·'));
      S.fac.clear(); S.quick.clear();
      document.querySelectorAll('[data-quick]').forEach(b => b.classList.remove('on')); filterCount();
    }],
    [() => S.sub, () => { p.relaxed.push(ujText(S.upjong, S.sub)); S.sub = ''; renderSub(); }],
  ];
  for (const [has, drop] of steps) {
    if (S.filtered.length) break;
    if (!has()) continue;
    drop(); apply();
  }
  if (!p.dong && !p.near) fitMap();
  return S.filtered.length;
}

function hideDetail() {
  const el = $('#detail'); if (el.hidden) return;
  if (typeof installNudge === 'function') setTimeout(installNudge, 600);
  const wasShared = S.sel && S.sel.i === S.refShop;
  el.hidden = true; S.sel = null; S.detailFrom = null; syncUrl(null); closeSortMenu();
  if (S.selMarkerId && S.markerById[S.selMarkerId]) {
    S.markerById[S.selMarkerId].setImage(markerImage(S.markerById[S.selMarkerId].__g, false)); S.selMarkerId = null;
  }
  if (wasShared) {                       // 공유 링크로 연 업소를 닫으면 그 업소 가까운 곳 목록(#35)
    if (typeof setSheet === 'function' && isMobile()) setSheet('mini');   // 휴대폰은 홈 입구와 같은 '작게'(12-23, #74) — 가까운 순 목록은 위 안내로 알림
    setSmartNote(`'${S.refLabel.replace(/ 가까운 곳$/, '')}' 가까운 착한가격업소 ${S.filtered.length.toLocaleString('ko-KR')}곳 — 가까운 순`, 6000);
  }
}
/* 뒤로·앞으로(#30): 기록에 적힌 화면으로. 상세 기록이면 그 업소를 다시 연다 */
window.addEventListener('popstate', e => {
  const st = e.state || {};
  if (st.detail) {
    const it = findItem(st.detail); if (!it) return;
    S.detailFrom = st.from && st.from !== 'map' ? st.from : null;
    if (document.body.dataset.view !== 'map') showView('map', { nav: true });
    openDetail(it, { nav: true }); return;
  }
  hideDetail(); closeSortMenu();
  if (typeof mSyncState === 'function') mSyncState(st);          // 휴대폰 지도: 핀 카드·전체보기·지역/필터 시트를 기록대로
  const v = st.view || 'home';
  if (v !== document.body.dataset.view) showView(v, { nav: true, scroll: st.scroll });
});

/* 첫 화면·'다른 곳'이 앱에 부탁하는 일 */
function introCtx() {
  return {
    meta: S.meta, items: () => S.items, pc: typeof isPC === 'function' && isPC(),
    applyParsed, locate, useLocation, msg: LOCATE_MSG,
    area: () => ({ sido: S.sido, sgg: S.sgg }),
    setArea: async (sido, sgg) => {                // '다른 곳'에서 고른 시도·시군구로(기준 위치는 지움)
      S.my = null; S.refLabel = ''; S.refShop = null; S.radius = null;
      $('#refNote').hidden = true; $('#refClear').hidden = true;
      if (S.pinMarker) { S.pinMarker.setMap(null); S.pinMarker = null; }
      if (sido !== S.sido) { S.center = null; await loadSido(sido); renderArea(); }
      S.sgg = sgg; S.center = null; $('#selSido').value = S.sido; renderSgg(); $('#selSgg').value = S.sgg;
      apply();
    },
    go: v => showView(v),
  };
}

/* ---------- 시작 ---------- */
(async function main() {
  initTheme(); bind();
  await loadMeta();
  loadNotices().then(() => { if (document.body.dataset.view === 'home') renderHome(); });
  renderChips();
  const qs = new URLSearchParams(location.search);
  const last = savedArea();                 // 공유 링크(?s=)가 우선, 없으면 마지막으로 본 지역, 그것도 없으면 서울
  if (!(qs.get('s') && S.meta.sido.some(x => x.code === qs.get('s'))) && last) { S.sido = last.sido; S.sgg = last.sgg; }
  await loadSido(qs.get('s') && S.meta.sido.some(x => x.code === qs.get('s')) ? qs.get('s') : last ? last.sido : '11');
  renderArea();
  initMap();
  if (typeof initPC === 'function') initPC();
  $('#brandHome').onclick = () => showView('home');
  const sharedId = qs.get('id');
  const hit = sharedId && findItem(sharedId);
  const first = hit || (typeof isPC === 'function' && isPC()) ? 'map' : 'home';
  history.replaceState({ view: first, d: 0, root: first }, '', location.href);   // 첫 화면 = 기록의 바닥(#30)
  if (hit) {                            // 공유 링크로 들어온 경우 해당 업소 바로 열기
    showView('map', { nav: true }); setRef({ y: hit.y, x: hit.x }, `${hit.n} 가까운 곳`); S.refShop = hit.i;
    apply(); openDetail(hit); sessionStorage.setItem('introSeen', '1');
  } else {
    showView(first, { nav: true });
    if (sharedId) {                     // 지정 해제 등으로 사라진 업소
      syncUrl(null);
      setTimeout(() => alert('공유된 업소를 찾을 수 없습니다. 착한가격업소 지정이 해제되었을 수 있습니다.'), 300);
    }
  }
  if (typeof runIntro === 'function' && !sessionStorage.getItem('introSeen')) {
    sessionStorage.setItem('introSeen', '1');
    runIntro(introCtx());
  }
})();
