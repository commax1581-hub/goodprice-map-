(window.GPV = window.GPV || {}).mapm = '1798000018';   // 판 번호 — index.html의 GP_BUILD와 같아야 함(섞임 막기, #77). bump_ver.py가 함께 올림
/* ===== 휴대폰 지도 탭: 지도를 넓게 (12-23) =====
   예전: 로고·지역·업종·조건·검색 다섯 줄 + 목록 절반 → 500×850에서 지도가 15%만 보였다.
   지금: 지도 위에 두 줄만 띄운다.
     첫 줄 = [지역 ▾ | 메뉴·업소 검색 | 필터(걸린 조건 수)]  둘째 줄 = 업종(그림·이름·개수, 여러 개 고르기)
     가격·지금 영업중·사진·정렬·세부 업종은 필터 안, '지도에서 위치 지정'·내 위치는 지역 ▾ 안.
   목록은 처음엔 '44곳 · 가까운 순' + 업소 한 곳 높이, 올리면 절반·전체.
   오른쪽 아래 단추: 전체보기 · 한눈에 · 내 위치 · ＋/－ (카카오 확대 단추 대신).
   핀을 누르면 상세 대신 아래에 작은 카드 → 카드를 누르면 상세.
   뒤로가기 순서: 상세 → 카드 → 전체보기 → 지도 탭 (기록 = {…, full, card, ov}).
   PC(761px 이상)는 그대로 — 새 요소는 모두 여기서 만들고 휴대폰에서만 보인다(옛 index.html이 남아도 멈추지 않게, #71). */

const M_ICO = {
  full: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
  shrink: '<path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/>',
  fit: '<rect x="4" y="4" width="16" height="16" rx="3"/><circle cx="9.5" cy="10" r="1.6"/><circle cx="14.5" cy="14" r="1.6"/>',
  me: '<circle cx="12" cy="12" r="3"/><circle cx="12" cy="12" r="7.5"/><path d="M12 1.5v3M12 19.5v3M1.5 12h3M19.5 12h3"/>',
  filter: '<path d="M4 6h16M7 12h10M10 18h4"/>',
  down: '<path d="M7 10l5 5 5-5"/>',
  list: '<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>',
};
const mIco = (k, w = 22) => `<svg viewBox="0 0 24 24" width="${w}" height="${w}" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${M_ICO[k]}</svg>`;
const UJ_ORDER = ['한식', '중식', '일식', '양식', '카페·빵', '미용·이발', '생활'];
const ujIco = g => g
  ? `<svg viewBox="0 0 30 30" aria-hidden="true"><circle cx="15" cy="15" r="14" fill="${PIN_COLOR[g]}"/><g transform="translate(0 1)" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${PIN_GLYPH[g]}</g></svg>`
  : `<svg viewBox="0 0 30 30" aria-hidden="true"><circle cx="15" cy="15" r="14" fill="var(--brand)"/><g fill="#fff"><rect x="9" y="9" width="5" height="5" rx="1"/><rect x="16" y="9" width="5" height="5" rx="1"/><rect x="9" y="16" width="5" height="5" rx="1"/><rect x="16" y="16" width="5" height="5" rx="1"/></g></svg>`;
const M = { built: false, cardId: null, afterPop: null, ph: '' };
const SORT_SHORT = { dist: '가까운 순', price: '가격 낮은 순', open: '영업 중 먼저' };

/* ── 기록(뒤로가기) ── */
function mPush(extra) {
  const st = history.state || {};
  history.pushState({ ...st, ...extra, d: (st.d || 0) + 1, root: st.root }, '', location.href);
}
function mCloseOv(kind) {                         // 시트를 닫을 때: 열면서 남긴 기록을 걷는다
  if (history.state && history.state.ov === kind) history.back();
  else mSyncState(history.state || {});
}
function mSyncState(st) {
  st = st || {};
  const onMap = (st.view || document.body.dataset.view) === 'map';
  setFull(onMap && !!st.full);
  const it = onMap && st.card && findItem(st.card);
  it ? cardUI(it) : cardHide();
  document.body.classList.toggle('areaopen', onMap && st.ov === 'area');
  if (st.ov !== 'filter' && $('#filterModal')) $('#filterModal').hidden = true;
  const f = M.afterPop; M.afterPop = null; if (f) setTimeout(f, 0);
}
function mOnView(v) {                              // 탭을 옮기면 지도 위 카드·전체보기·시트를 닫는다(기록은 그대로)
  if (v === 'map') { if (M.built && S.sheet === 'mini') miniHeight(); return; }   // 숨어 있을 땐 높이를 잴 수 없어 보일 때 다시 잰다
  cardHide(); setFull(false); document.body.classList.remove('areaopen');
}

/* ── 화면 만들기 ── */
function buildMapMobile() {
  if (M.built || !$('.mappane')) return;
  // 판이 섞여도(#71·#77) 깨지지 않게: 판 번호가 아니라 '실제로 쓸 수 있는가'로 정한다.
  //  - 쓰는 함수가 다 있고 CSS가 휴대폰 새 화면용(위 막대를 숨김)이면 → 새 화면을 만든다
  //  - 아니면 → 만들지 않고 html.gp-nomap으로 옛 막대를 보인다(옛 CSS면 원래 보임). 판 맞추기는 index.html이 한 번 새로 받아 다시 연다
  const deps = typeof PIN_COLOR === 'object' && typeof PIN_GLYPH === 'object' && typeof effSort === 'function' && typeof findItem === 'function'
    && typeof renderFilterModal === 'function' && typeof repMenu === 'function' && typeof openNaviMenu === 'function' && typeof thumb === 'function'
    && typeof upIcon === 'function' && typeof catLabel === 'function' && typeof fmtDist === 'function' && typeof won === 'function'
    && typeof sggName === 'function' && typeof renderChips === 'function' && typeof highlightMarker === 'function' && typeof markerImage === 'function';
  const cssNew = getComputedStyle(document.documentElement).getPropertyValue('--gpv').trim() !== '';   // 판 번호가 찍힌 CSS = 새 화면 규칙이 있는 판
  if (!deps || !cssNew) { document.documentElement.classList.add('gp-nomap'); return; }
  try { buildMapMobileDom(); }
  catch (e) {                                       // 만들다 실패하면 만든 것을 걷고 옛 화면으로
    console.warn('휴대폰 지도 새 화면을 만들지 못함 → 옛 화면', e);
    ['#mfloat', '#mbtns', '#mfullbar', '#pincard', '#abDim', '.ab-head', '#mSortTx'].forEach(s => { const el = $(s); if (el) el.remove(); });
    M.built = false; document.documentElement.classList.add('gp-nomap');
  }
}
function buildMapMobileDom() {
  M.built = true;
  $('.mappane').insertAdjacentHTML('beforeend', `
    <div class="mfloat" id="mfloat">
      <div class="mf-row">
        <button class="mf-area" id="mfArea" aria-label="지역·기준 위치 바꾸기"><span id="mfAreaTx">지역</span>${mIco('down', 16)}</button>
        <div class="mf-search" id="mfSearch"></div>
        <button class="mf-filter" id="mfFilter" aria-label="필터·정렬">${mIco('filter', 18)}<span>필터</span><b class="badge" id="mfBadge" hidden>0</b></button>
      </div>
      <nav class="mf-cats" id="mfCats" aria-label="업종"></nav>
    </div>
    <div class="mbtns" id="mbtns">
      <button id="mbFull" aria-label="지도 전체보기">${mIco('full')}<small>전체</small></button>
      <button id="mbFit" aria-label="찾은 곳이 한눈에 들어오게">${mIco('fit')}<small>한눈에</small></button>
      <button id="mbMe" aria-label="내 위치로">${mIco('me')}<small>내 위치</small></button>
      <div class="mb-zoom"><button id="mbIn" aria-label="확대">＋</button><button id="mbOut" aria-label="축소">－</button></div>
    </div>
    <div class="mfullbar" id="mfullbar">
      <button id="mfList">${mIco('list', 18)}<span id="mfListTx">목록</span></button>
      <button id="mfShrink">${mIco('shrink', 18)}줄이기</button>
    </div>`);
  document.body.insertAdjacentHTML('beforeend', `
    <div class="pincard" id="pincard" hidden role="dialog" aria-label="업소 요약"></div>
    <div class="ab-dim" id="abDim"></div>`);
  $('.areabar').insertAdjacentHTML('afterbegin', `<div class="ab-head"><b>지역 · 기준 위치</b><button class="ab-x" id="abClose" aria-label="닫기">✕</button></div>`);
  $('.listhead #areaLabel').insertAdjacentHTML('afterend', '<span class="msort" id="mSortTx"></span>');

  $('#mfArea').onclick = () => { document.body.classList.add('areaopen'); mPush({ ov: 'area' }); };
  $('#abClose').onclick = $('#abDim').onclick = () => mCloseOv('area');
  $('#selSgg').addEventListener('change', () => { if (isMobile()) mCloseOv('area'); });
  $('#pinBtn').addEventListener('click', () => { if (isMobile() && S.pinMode) mCloseOv('area'); });
  $('#gpsBtn').addEventListener('click', () => { if (isMobile()) mCloseOv('area'); });
  $('#mfFilter').onclick = () => { renderFilterModal(); $('#filterModal').hidden = false; mPush({ ov: 'filter' }); };
  $('#resetFilter').addEventListener('click', () => {
    document.querySelectorAll('#filterBody [data-fq],#filterBody [data-fsub]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.fsub === '')));
    document.querySelectorAll('#fSort [data-fs]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.fs === 'dist')));
  });
  $('#mbFull').onclick = () => document.body.classList.contains('mapfull') ? history.back() : (setFull(true), mPush({ full: 1 }));
  $('#mfShrink').onclick = () => history.back();
  $('#mfList').onclick = () => { M.afterPop = () => setSheet('half'); history.back(); };
  $('#mbFit').onclick = () => fitMap();
  $('#mbMe').onclick = () => $('#gpsBtn').click();
  $('#mbIn').onclick = () => S.map && S.map.setLevel(S.map.getLevel() - 1, { animate: true });
  $('#mbOut').onclick = () => S.map && S.map.setLevel(S.map.getLevel() + 1, { animate: true });

  // 크기가 바뀌면: 목록 높이만큼 지도를 줄이고(카카오 로고가 목록에 가리지 않게), 위 두 줄 높이를 '다시 검색' 단추에 알린다
  const content = $('.content'), mp = $('.mappane');
  let raf = 0;
  const relayout = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => S.map && S.map.relayout()); };
  new ResizeObserver(() => {
    const lp = $('#listpane');
    content.style.setProperty('--sheet-h', (isMobile() && lp.offsetParent ? lp.getBoundingClientRect().height : 0) + 'px');
  }).observe($('#listpane'));
  new ResizeObserver(() => mp.style.setProperty('--mf-h', $('#mfloat').getBoundingClientRect().height + 'px')).observe($('#mfloat'));
  new ResizeObserver(() => { relayout(); fitBtns(); }).observe($('#map'));
  matchMedia('(max-width:760px)').addEventListener('change', placeMobile);
  placeMobile();
}
function fitBtns() {                              // 지도 높이가 모자라면(아주 크게·짧은 화면) 단추 글씨를 숨긴다
  const mb = $('#mbtns'); if (!mb || !isMobile()) return;
  mb.classList.remove('tight');
  const room = $('#map').getBoundingClientRect().bottom - $('#mfloat').getBoundingClientRect().bottom - 8;
  if (mb.offsetHeight + 12 > room) mb.classList.add('tight');
}
function placeMobile() {                           // 휴대폰 ↔ PC 너비가 바뀌면 검색창·안내·확대 단추를 제자리로
  const on = isMobile(), search = $('#q').closest('.search'), note = $('#smartNote');
  if (!M.ph) M.ph = $('#q').placeholder;
  if (on) { $('#mfSearch').appendChild(search); $('#mfloat').appendChild(note); $('#q').placeholder = '메뉴·업소 검색'; }
  else {
    if (S.upjong.includes(',')) { S.upjong = S.upjong.split(',')[0]; renderChips(); setTimeout(apply, 0); }   // PC 업종 줄은 하나만 고름
    $('.searchbar').insertBefore(search, $('.searchbar').firstChild); $('.searchbar').appendChild(note); $('#q').placeholder = M.ph; cardHide(); setFull(false); document.body.classList.remove('areaopen'); }
  if (S.map && S.zoomCtl) { if (on) S.map.removeControl(S.zoomCtl); else S.map.addControl(S.zoomCtl, kakao.maps.ControlPosition.RIGHT); }
  if (typeof setSheet === 'function') setSheet(on ? 'mini' : S.sheet || 'half');
  mAfterApply();
}

/* ── 지우고 다시 그리기(apply 뒤) ── */
function mAfterApply() {
  if (!M.built) return;
  const sido = (S.meta && S.meta.sido.find(x => x.code === S.sido) || {}).name || '';
  const refName = (S.refLabel || '지정한 위치').replace(/\(.*\)/, '').replace(/ 가까운 곳$/, '').trim();   // 홈과 같은 이름(내 위치·지정한 곳·공유 업소)
  $('#mfAreaTx').textContent = S.radius && S.my ? `${refName} ${S.radius}km`
    : sggName(S.sgg) || sido.replace(/(특별시|광역시|특별자치시|특별자치도|도)$/, '') || '지역';
  const n = S.fac.size + (S.maxPrice ? 1 : 0) + S.quick.size + (S.sub ? 1 : 0);
  $('#mfBadge').hidden = !n; $('#mfBadge').textContent = n;
  $('#mSortTx').textContent = '· ' + SORT_SHORT[effSort(S.my || S.center)];
  $('#mfListTx').textContent = `${S.filtered.length.toLocaleString('ko-KR')}곳 목록`;
  renderMCats();
  if (S.sheet === 'mini') miniHeight();
}
function renderMCats() {
  const picked = S.upjong ? S.upjong.split(',') : [];
  const order = ['', ...picked, ...UJ_ORDER.filter(g => !picked.includes(g))];
  const cnt = g => g ? (S.ujCnt && S.ujCnt[g]) || 0 : S.preN || 0;
  $('#mfCats').innerHTML = order.map(g => `<button class="mcat" data-mg="${g}" aria-pressed="${g ? picked.includes(g) : !picked.length}">
    ${ujIco(g)}<span>${g || '전체'}</span><small>${cnt(g).toLocaleString('ko-KR')}</small></button>`).join('');
  $('#mfCats').querySelectorAll('[data-mg]').forEach(b => b.onclick = () => {
    const g = b.dataset.mg; let list = S.upjong ? S.upjong.split(',') : [];
    if (!g) list = []; else list = list.includes(g) ? list.filter(x => x !== g) : [...list, g];
    S.upjong = list.join(','); S.sub = '';
    renderChips(); apply();
    $('#mfCats').scrollLeft = 0;
  });
}

/* ── 목록 시트: 작게 = '44곳 · 가까운 순' + 업소 한 곳 ── */
function miniHeight() {
  const lp = $('#listpane'); if (!isMobile()) { lp.style.height = ''; return; }
  const h = ['.sheet-handle', '.listhead'].reduce((a, s) => a + (lp.querySelector(s) || { offsetHeight: 0 }).offsetHeight, 0);
  if (!lp.offsetParent) return;                    // 지도 탭이 숨어 있으면 다음에
  const first = lp.querySelector('#list > li');
  lp.style.height = Math.round(h + (first ? first.offsetHeight : 0) + 2) + 'px';
}

/* ── 전체보기 ── */
function setFull(on) {
  if (document.body.classList.contains('mapfull') === !!on) return;
  document.body.classList.toggle('mapfull', !!on);
  const b = $('#mbFull');
  if (b) { b.innerHTML = on ? `${mIco('shrink')}<small>줄이기</small>` : `${mIco('full')}<small>전체</small>`; b.setAttribute('aria-label', on ? '전체보기 줄이기' : '지도 전체보기'); }
}

/* ── 핀 카드 ── */
function showPinCard(it) {
  const st = history.state || {};
  if (st.card) history.replaceState({ ...st, card: it.i }, '', location.href);
  else mPush({ card: it.i });
  cardUI(it);
}
function cardUI(it) {
  const el = $('#pincard'), m = it._sm || repMenu(it);
  M.cardId = it.i;
  el.classList.toggle('notel', !it.t);
  el.innerHTML = `<button class="pc-main" id="pcMain" aria-label="${it.n} 자세히 보기">
      <span class="pc-th">${upIcon(it.u)}${it.img ? `<img src="${thumb(it)}" alt="" onerror="this.remove()">` : ''}</span>
      <span class="pc-tx">${m ? `<span class="pc-pr"><b>${won(m[1])}</b>원 <span>${m[0]}</span></span>` : ''}
        <b class="pc-nm">${it.n}</b><small>${it._d != null && it.i !== S.refShop ? fmtDist(it._d) + ' · ' : ''}${catLabel(it)}</small></span></button>
    <div class="pc-acts">${it.t ? `<a class="call" href="tel:${it.t}">${ico(ICO.call)}전화</a>` : ''}<button class="navi" id="pcNavi">${ico(ICO.navi)}길찾기</button></div>
    <button class="pc-x" id="pcX" aria-label="카드 닫기">✕</button>`;
  el.hidden = false; document.body.classList.add('cardopen');
  requestAnimationFrame(() => {                   // 오른쪽 단추가 카드에 가리지 않게 카드 높이만큼 올림
    const mp = $('.mappane').getBoundingClientRect(), top = el.getBoundingClientRect().top;
    $('.mappane').style.setProperty('--card-up', Math.max(0, mp.bottom - top + 8) + 'px');
  });
  $('#pcMain').onclick = () => openDetail(it);
  $('#pcNavi').onclick = () => openNaviMenu(it);
  $('#pcX').onclick = closePinCard;
  highlightMarker(it.i);
}
function cardHide() {
  const el = $('#pincard'); if (!el || el.hidden) return;
  el.hidden = true; M.cardId = null; document.body.classList.remove('cardopen');
  if (!S.sel && S.selMarkerId && S.markerById[S.selMarkerId]) {
    const mk = S.markerById[S.selMarkerId]; mk.setImage(markerImage(mk.__g, false)); mk.setZIndex(1); S.selMarkerId = null;
  }
}
function closePinCard() {
  if (!M.cardId) return;
  if (history.state && history.state.card) history.back(); else cardHide();
}

/* ── 필터 안: 정렬·빠른 조건·세부 업종(휴대폰) ── */
function mFilterExtra() {
  const one = S.upjong && !S.upjong.includes(',') ? S.upjong : '', subs = one && subList(one);
  const cur = effSort(S.my || S.center);
  $('#filterBody').insertAdjacentHTML('afterbegin', `
    <div class="fgroup"><h4>정렬</h4><div class="fseg" id="fSort">${Object.keys(SORT_SHORT).map(k =>
      `<button data-fs="${k}" aria-pressed="${cur === k}">${SORT_SHORT[k]}</button>`).join('')}</div></div>
    <div class="fgroup"><h4>빠른 조건</h4><div class="chips">
      <button class="chip" data-fq="open" aria-pressed="${S.quick.has('open')}">지금 영업중</button>
      <button class="chip" data-fq="photo" aria-pressed="${S.quick.has('photo')}">사진 있음</button></div></div>
    ${subs ? `<div class="fgroup"><h4>${one} 세부 업종</h4><div class="chips">${[['', '전체'], ...subs].map(([v, t]) =>
      `<button class="chip" data-fsub="${v}" aria-pressed="${S.sub === v}">${t}</button>`).join('')}</div></div>` : ''}`);
  $('#fSort').onclick = e => { const b = e.target.closest('[data-fs]'); if (!b) return;
    document.querySelectorAll('#fSort [data-fs]').forEach(x => x.setAttribute('aria-pressed', String(x === b))); };
  $('#filterBody').querySelectorAll('[data-fq]').forEach(b => b.onclick = () => b.setAttribute('aria-pressed', String(b.getAttribute('aria-pressed') !== 'true')));
  $('#filterBody').querySelectorAll('[data-fsub]').forEach(b => b.onclick = () =>
    $('#filterBody').querySelectorAll('[data-fsub]').forEach(x => x.setAttribute('aria-pressed', String(x === b))));
}
function mFilterApply() {
  const s = document.querySelector('#fSort [aria-pressed="true"]');
  if (s && s.dataset.fs !== effSort(S.my || S.center)) { S.sort = s.dataset.fs; S.sortPicked = true; }
  S.quick = new Set([...document.querySelectorAll('#filterBody [data-fq][aria-pressed="true"]')].map(b => b.dataset.fq));
  document.querySelectorAll('[data-quick]').forEach(b => b.classList.toggle('on', S.quick.has(b.dataset.quick)));
  const sub = document.querySelector('#filterBody [data-fsub][aria-pressed="true"]');
  if (sub) { S.sub = sub.dataset.fsub; renderSub(); }
}
