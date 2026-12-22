(window.GPV = window.GPV || {}).home = '1798000018';   // 판 번호 — index.html의 GP_BUILD와 같아야 함(섞임 막기, #77). bump_ver.py가 함께 올림
/* ===== 홈 (둘러보기) =====
   검색창 하나 + 업종 아이콘 칩 + 공식 소식 + 가로 추천 묶음
   평점 데이터가 없으므로 추천은 가격·거리·영업·시설 같은 사실 기준으로만 묶는다.
*/
const HOME = { upjong: '', sub: '' };
const HOME_CATS = [
  ['', '전체', '🧭'], ['한식', '한식', '🍚'], ['중식', '중식', '🥟'], ['일식', '일식', '🍣'],
  ['양식', '양식', '🍝'], ['카페·빵', '카페·빵', '☕'], ['미용·이발', '미용·이발', '✂️'], ['생활', '생활', '🧺'],
];
const FOOD_UJ = ['한식', '중식', '일식', '양식', '카페·빵'];          // 음식점류 (업종 칩 값 기준)
const isFoodItem = i => FOOD_UJ.includes(groupOf(i.u));
const NOTICE_URL = 'https://www.goodprice.go.kr/cmnt/boardList.do?bbsId=BBSCTT_00101';
let LIVE_NOTICES = null;
async function loadNotices() {
  try {
    const d = await (await fetch('/api/notices')).json();
    if (d.items && d.items.length) LIVE_NOTICES = d.items;
  } catch (e) { /* 고정 문구 사용 */ }
}
const noticeIcon = t => /카드|할인|혜택|원/.test(t) ? '💳' : /이벤트|당첨/.test(t) ? '🎁' : /보호|센터/.test(t) ? '📬' : '📢';
function topNotice() {
  if (!LIVE_NOTICES) return null;                          // 수집 실패 시 표시하지 않음
  const n = LIVE_NOTICES[0]; return { t: n.title, d: n.date, icon: noticeIcon(n.title) };
}

const HOME_RADII = [1, 2, 5];   // km
/* 홈 기준점: 사용자가 정한 위치 → 선택 시군구 중심 → 시도 전체 중심 */
function homeRef() {
  if (S.my) return { ...S.my, label: (S.refLabel || '지정한 위치').replace(/\(.*\)/, '') };
  const pool = S.sgg ? S.items.filter(inSgg) : S.items;
  if (!pool.length) return null;
  const y = pool.reduce((a, i) => a + i.y, 0) / pool.length;
  const x = pool.reduce((a, i) => a + i.x, 0) / pool.length;
  const sido = S.meta.sido.find(s => s.code === S.sido)?.name || '';
  return { y, x, label: S.sgg ? `${sido.replace(/(특별시|광역시|특별자치시|특별자치도)$/, '')} ${sggName(S.sgg)}` : sido, center: true };
}

function homeCard(it, badge) {
  return `<div class="hc" data-id="${it.i}">
    <div class="hc-ph">${upIcon(it.u)}${it.img ? `<img decoding="async" data-src="${thumb(it)}" alt="" onload="this.classList.add('ok')" onerror="this.remove()">` : ''}
      ${badge ? `<span class="hc-badge ${badge.cls || ''}">${badge.t}</span>` : ''}</div>
    ${(m => m ? `<div class="hc-pr">${won(m[1])}<small>원</small><span>${m[0]}</span></div>` : '')(repMenu(it))}
    <div class="hc-nm">${it.n}</div>
    <div class="hc-mt">${it._hd != null ? fmtDist(it._hd) + ' · ' : ''}${catLabel(it)}</div>
  </div>`;
}

function homeSection(key, title, sub, list, badgeFn) {
  if (!list.length) return '';
  return `<section class="hsec">
    <div class="hsec-h"><div><h3>${title}</h3><small>${sub}</small></div>
      <span class="harr"><button data-harr="prev" aria-label="이전">‹</button><button data-harr="next" aria-label="다음">›</button></span>
      <button class="hmore" data-sec="${key}" aria-label="${title} 전체 보기">→</button></div>
    <div class="hrail">${list.slice(0, 10).map(it => homeCard(it, badgeFn && badgeFn(it))).join('')}</div>
  </section>`;
}

/* 섹션별 조건 — '→'를 누르면 같은 조건을 지도 화면에 적용 */
function sectionDefs(base, ref, ujLabel) {
  const pre = ujLabel ? ujLabel + ' ' : '';
  const isFood = !HOME.upjong || FOOD_UJ.includes(HOME.upjong);
  const byDist = arr => ref ? [...arr].sort((a, b) => a._hd - b._hd) : arr;
  const menuCnt = {};
  const menuBase = HOME.upjong ? base : base.filter(isFoodItem);   // 전체 = 음식점류 기준
  menuBase.forEach(it => it.m.forEach(m => {
    const k = (m[0] || '').replace(/\(.*?\)|\d+.*$/g, '').trim();
    if (k.length >= 2 && k.length <= 6) menuCnt[k] = (menuCnt[k] || 0) + 1;
  }));
  const top = Object.entries(menuCnt).sort((a, b) => b[1] - a[1])[0];
  const area = ref ? ref.label + (ref.radius ? ` ${ref.radius}km 안` : '') : '';
  const defs = [];
  const cheap = isFood ? 5000 : 10000;
  defs.push({ key: 'cheap', title: `${pre}${won(cheap)}원 이하${isFood ? ' 한 끼' : ''}`, sub: `${area} 가까운 순`,
    list: byDist(base.filter(i => (m => m && m[1] <= cheap)(repMenu(i)) && (HOME.upjong || isFoodItem(i)))),   // 대표 메뉴 기준(곁메뉴로 묶이지 않게)
    apply: { maxPrice: cheap, upjong: HOME.upjong || (isFood ? '' : HOME.upjong) } });
  defs.push({ key: 'open', title: `지금 영업 중인 ${pre || '곳'}`.trim(), sub: '영업시간 등록 업소 기준 · 가까운 순',
    list: byDist(base.filter(i => isOpenNow(i) === true)), badge: () => ({ t: '영업중', cls: 'open' }),
    apply: { quick: ['open'] } });
  if (top && top[1] >= 3) defs.push({ key: 'menu', title: `${ref && ref.radius ? '이 근처에 ' : area ? area.split(' ').pop() + '에서 ' : ''}많은 메뉴: ${top[0]}`,
    sub: `착한가격 ${top[1]}곳`, list: byDist(menuBase.filter(i => i.m.some(m => (m[0] || '').includes(top[0])))),
    apply: { keyword: top[0] } });
  defs.push({ key: 'pack', title: `포장 되는 ${pre || '곳'}`.trim(), sub: '가져가서 먹기 좋은 곳',
    list: byDist(base.filter(i => i.f.includes('포장'))), badge: () => ({ t: '포장' }), apply: { fac: ['포장'] } });
  defs.push({ key: 'park', title: `주차 되는 ${pre || '곳'}`.trim(), sub: '차로 가기 편한 곳',
    list: byDist(base.filter(i => i.f.includes('주차'))), badge: () => ({ t: '주차' }), apply: { fac: ['주차'] } });
  if (!HOME.upjong) defs.push({ key: 'hair', title: '미용·이발', sub: '커트·파마 착한가격',
    list: byDist(base.filter(i => groupOf(i.u) === '미용·이발')), apply: { upjong: '미용·이발' } });
  return defs;
}

function renderHome() {
  const el = $('#home'); if (!el) return;
  const ref = homeRef();
  // 기준 위치(내 위치·지정한 곳)가 있으면 구 경계 대신 거리로 고른다 — 같은 구만 보면 옆 구의 가까운 곳이 빠진다(12-22, 반월당역 2km 안 68곳 중 44곳만).
  // 1km 안이 한 줄(10곳)보다 적으면 2km, 5km로 넓히고 범위를 화면에 밝힌다. '→'·'지도에서 전체 보기'도 같은 범위(S.radius)
  let base = S.my ? S.items : S.items.filter(inSgg);
  if (HOME.upjong) base = base.filter(i => matchCat(i, HOME.upjong, HOME.sub));
  base.forEach(i => { i._hd = ref ? dist(ref.y, ref.x, i.y, i.x) : null; });
  HOME._radius = null;
  if (S.my) {
    const r = HOME_RADII.find(k => base.filter(i => i._hd <= k * 1000).length >= 10) || HOME_RADII[HOME_RADII.length - 1];
    base = base.filter(i => i._hd <= r * 1000); HOME._radius = r; ref.radius = r;
  }
  // 사진 있는 곳을 우선 노출(둘러보기 화면이므로)
  base = [...base].sort((a, b) => (b.img ? 1 : 0) - (a.img ? 1 : 0));

  const defs = sectionDefs(base, ref, HOME.upjong ? ujText(HOME.upjong, HOME.sub) : '');
  HOME._defs = defs;
  const subs = HOME.upjong && subList(HOME.upjong);

  el.innerHTML = `
    <div class="home-top">
      <div class="home-brand">
        <img class="only-light" src="assets/logo-pill.png" alt="착한가격"><img class="only-dark" src="assets/logo-pill-dark.png" alt="착한가격">
        <div><b>지도</b><span>행정안전부 착한가격업소 공공데이터 기반</span></div>
        <button class="icobtn vsbtn" id="homeTheme" aria-label="보기 설정(화면 밝기·글씨 크기)" title="보기 설정"><span aria-hidden="true">가</span><small aria-hidden="true">글씨</small></button>
      </div>
      ${typeof installChip === 'function' && !STORE.get('recent').length ? installChip() : ''}   <!-- 업소를 한 번 본 뒤엔 더보기에만(#28) -->
      <button class="home-loc" id="homeLoc">📍 <b>${ref ? ref.label : '지역을 선택하세요'}</b> ${ref && ref.center ? '중심' : ''} 기준${ref && ref.radius ? ` · <b>${ref.radius}km 안</b>` : ''} <span>변경 ›</span></button>
    </div>
    <div class="home-searchbar">   <!-- 내리면 검색창 한 줄만 위에 붙는다(#28) -->
      <button class="home-search" id="homeSearch">
        <svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>
        <span><b>어디서 뭘 찾으세요?</b><small>지역 · 메뉴 · 가격 · 문장으로 검색</small></span>
      </button>
    </div>
    <nav class="home-cats">${HOME_CATS.map(([v, t, ic]) =>
      `<button class="hcat ${HOME.upjong === v ? 'on' : ''}" data-uj="${v}"><span>${ic}</span>${t}</button>`).join('')}</nav>
    ${subs ? `<nav class="home-subs">${[['', '전체'], ...subs].map(([s, t]) =>
      `<button class="chip sub-chip" aria-pressed="${HOME.sub === s}" data-sub="${s}">${t}</button>`).join('')}</nav>` : ''}
    ${revisitHTML()}
    ${(n => n ? `<a class="home-notice" href="${NOTICE_URL}" target="_blank" rel="noopener">
      <span class="ni">${n.icon}</span>
      <span class="nt"><b>${n.t}</b><small>공식 소식 · ${n.d || ''}</small></span><span class="na">›</span>
    </a>` : '')(topNotice())}
    ${defs.map(d => homeSection(d.key, d.title, d.sub, d.list, d.badge)).join('') ||
      '<p class="home-empty">이 조건의 업소가 없습니다. 다른 업종을 골라보세요.</p>'}
    <button class="home-mapbtn" id="homeMap">🗺 지도에서 전체 보기 (${base.length.toLocaleString()}곳)</button>
    <p class="home-foot">자료: 행정안전부 착한가격업소(goodprice.go.kr), 공공데이터포털<br>개인이 공공데이터로 만든 비공식 서비스입니다.</p>`;
  bindHome();
}

/* 다시 갈 곳(#29): 저장 먼저, 그다음 최근 — 2~3곳과 전화 단추. 기록이 없으면 숨김.
   기기 기록에 전화가 없으면(12-22 이전 기록) 지금 불러온 지역의 업소 자료에서 찾는다 */
function revisitList() {
  const seen = new Set(), out = [];
  [...STORE.get('saved').map(x => ({ ...x, k: 'saved' })), ...STORE.get('recent').map(x => ({ ...x, k: 'recent' }))]
    .forEach(x => { if (!seen.has(x.i) && out.length < 3) { seen.add(x.i); out.push(x); } });
  return out;
}
function revisitHTML() {
  const list = revisitList(); if (!list.length) return '';
  const telOf = x => x.tel || (x.s === S.sido && (findItem(x.i) || {}).t) || '';
  return `<section class="revisit"><h3>다시 갈 곳</h3><ul>${list.map(x => {
    const tel = telOf(x);
    return `<li><button class="rv-main" data-rv="${x.i}"><span class="rv-ic" title="${x.k === 'saved' ? '저장한 업소' : '최근 본 업소'}">${ico(x.k === 'saved' ? ICO.heart : ICO.clock, x.k === 'saved')}</span>
      <span class="rv-tx"><b>${x.n}</b><small>${x.p != null ? won(x.p) + '원 ' + (x.m || '') : x.m || ''}${x.g ? ' · ' + x.g : ''}</small></span></button>
      ${tel ? `<a class="rv-call" href="tel:${tel}" aria-label="${x.n}에 전화 ${tel}">${ico(ICO.call)}전화</a>` : ''}</li>`;
  }).join('')}</ul></section>`;
}

function bindHome() {
  const el = $('#home');
  el.querySelectorAll('.hcat').forEach(b => b.onclick = () => { HOME.upjong = b.dataset.uj; HOME.sub = ''; renderHome(); });
  el.querySelectorAll('[data-sub]').forEach(b => b.onclick = () => { HOME.sub = b.dataset.sub; renderHome(); });
  el.querySelectorAll('.hc').forEach(c => c.onclick = () => {
    const it = S.items.find(i => i.i === c.dataset.id);
    if (it) openFrom('home', it);
  });
  el.querySelectorAll('.hmore').forEach(b => b.onclick = () => {
    const d = (HOME._defs || []).find(x => x.key === b.dataset.sec); if (!d) return;
    goMapWith(d.apply || {});
  });
  $('#homeMap').onclick = () => goMapWith({});
  $('#homeSearch').onclick = () => runIntro(introCtx(), { mode: 'other' });   // 홈 검색창 = '다른 곳' 화면(과제 42)
  $('#homeLoc').onclick = () => goMapWith({}, true);
  if ($('#installChip')) $('#installChip').onclick = installApp;
  el.querySelectorAll('[data-rv]').forEach(b => b.onclick = () => {
    const x = revisitList().find(v => v.i === b.dataset.rv); if (x) openSnap(x, 'home');
  });
  $('#homeTheme').onclick = openViewSheet;
}

/* 홈 조건을 지도 화면에 적용 */
function goMapWith(a, pickLocation) {
  S.upjong = a.upjong !== undefined ? a.upjong : HOME.upjong;
  S.sub = a.sub !== undefined ? a.sub : (a.upjong === undefined || a.upjong === HOME.upjong) ? HOME.sub : '';
  S.maxPrice = a.maxPrice || null;
  S.quick = new Set(a.quick || []);
  S.fac = new Set(a.fac || []);
  $('#q').value = a.keyword || ''; $('#qclear').hidden = !a.keyword;
  $('#priceChip').textContent = (S.maxPrice ? won(S.maxPrice) + '원 이하' : '가격') + ' ▾';
  $('#priceChip').classList.toggle('on', !!S.maxPrice);
  document.querySelectorAll('[data-quick]').forEach(b => b.classList.toggle('on', S.quick.has(b.dataset.quick)));
  renderChips(); renderSub(); filterCount();
  if (!S.my) { const r = homeRef(); if (r) S.center = { y: r.y, x: r.x }; }
  S.radius = S.my && HOME._radius ? HOME._radius : null;    // 홈에서 본 범위 그대로 지도로
  showView('map'); apply(); fitMap();
  if (pickLocation) $('#pinBtn').click();
}

/* 화면 전환: home ↔ map ↔ 저장·최근·더보기
   휴대폰 뒤로가기(#30·#26, 12-22): 화면을 바꿀 때마다 기록을 남겨 뒤로가기가 앞 화면으로 돌아가게 한다.
   기록 = {view, d(첫 화면에서 몇 걸음), root(첫 화면), scroll(떠날 때 내린 위치)}.
   홈으로 갈 때 첫 화면이 홈이면 그 자리로 되돌아가(history.go) 홈에서 한 번 더 누르면 앱을 나간다. */
const PAGE_EL = v => v === 'home' ? $('#home') : ['saved', 'recent', 'more'].includes(v) ? $('#pageView') : null;
function rememberScroll() {                    // 지금 화면의 내린 위치를 지금 기록에 적어 둔다
  const el = PAGE_EL(document.body.dataset.view);
  if (el && history.state) history.replaceState({ ...history.state, scroll: el.scrollTop }, '', location.href);
}
function showView(v, o = {}) {
  const prev = document.body.dataset.view, st = history.state || {};
  if (!o.nav && prev !== v) {                  // 사용자가 화면을 바꿈 → 기록
    rememberScroll();
    if (v === 'home' && st.root === 'home' && st.d > 0) { history.go(-st.d); return; }   // popstate가 홈을 그림
    history.pushState({ view: v, d: (st.d || 0) + 1, root: st.root || prev }, '', location.href);
  }
  document.body.dataset.view = v;
  if (typeof mOnView === 'function') mOnView(v);
  if (v === 'home') renderHome();
  if (v === 'saved' || v === 'recent') renderList2(v);
  if (v === 'more') renderMore();
  if (v !== 'map' && v !== 'home') $('#pageView').scrollTop = 0;
  if (v === 'map' && S.map) setTimeout(() => {
    S.map.relayout();                        // 숨겨진 상태에서 만들어진 지도 크기 보정
    if (!S.sel) fitMap();                    // 선택 업소가 없으면 현재 결과에 맞춰 이동
  }, 60);
  if (typeof renderTabbar === 'function') renderTabbar();
  if (o.scroll != null && PAGE_EL(v)) requestAnimationFrame(() => { PAGE_EL(v).scrollTop = o.scroll; });
}
/* 홈·저장·최근에서 업소를 열 때: 지도 화면은 기록 없이 띄우고 상세만 기록 → 닫으면 연 화면·내린 위치로(#26) */
function openFrom(view, it) {
  rememberScroll();
  S.detailFrom = view;
  showView('map', { nav: true });
  apply(); openDetail(it);
}
