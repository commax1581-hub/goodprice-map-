"""#60 회귀 — 지역 없는 주소를 카카오 주소검색이 전국에서 찾아 다른 도시에 꽂히지 않는지(화장실 T38과 같은 꼴).
실행: python test_fix_coords_region.py   (망 안 탐 — 카카오 결과는 가짜로 넣는다)
걸려야 할 것과 걸리면 안 될 것을 함께 본다(공통지식 모듈 7장 '0건은 통과가 아니라 시험 안 됨').
"""
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))
import fix_coords as F

if hasattr(sys.stdout, 'reconfigure'):
    sys.stdout.reconfigure(encoding='utf-8')
ok = fail = 0


def eq(got, want, what):
    global ok, fail
    if got == want:
        ok += 1
    else:
        fail += 1
        print(f'✗ {what}\n   받음 {got}\n   바람 {want}')


def fake(answers):
    """질의 → documents. 주소검색은 query 그대로, 장소검색은 'K:'+query 로 찾는다. 물은 것을 asked에 남긴다"""
    asked = []
    def search(kind, params):
        q = params['query']
        asked.append((kind, q))
        return answers.get(('K:' if kind == 'keyword.json' else '') + q, [])
    search.asked = asked
    return search


A = lambda addr, y='1', x='2': {'address_name': addr, 'y': y, 'x': x}
P = lambda name, addr, y='1', x='2': {'id': '9', 'place_name': name, 'road_address_name': addr, 'y': y, 'x': x}
GJ = {'시도': '전남광주통합특별시', '시군구': '동구', '업소명': '시험식당', '주소': '중앙로 358'}

# 1. 물을 주소 — 맨 주소에는 배정 지역을 붙이고, 이미 있으면 손대지 않는다
eq(F.queries(GJ, '중앙로 358'), ['전남광주통합특별시 동구 중앙로 358', '전남광주통합특별시 중앙로 358'], '맨 도로명에 시도+시군구, 다음 시도만')
eq(F.queries(GJ, '전남광주통합특별시 동구 중앙로 358'), ['전남광주통합특별시 동구 중앙로 358'], '정식 시도로 시작하면 그대로')
eq(F.queries(GJ, '광주광역시 동구 중앙로 358'), ['광주광역시 동구 중앙로 358'], '옛 시도 이름(광주광역시)도 이미 지역 — 두 번 안 붙임')
eq(F.queries({'시도': '경기도', '시군구': '수원시'}, '경기 수원시 팔달구 중앙로 1'), ['경기 수원시 팔달구 중앙로 1'], '짧은꼴 시도도 그대로')
eq(F.queries({'시도': '경상북도', '시군구': '포항시 남구'}, '포항시 남구 정몽주로 644'), ['경상북도 포항시 남구 정몽주로 644'], '시군구만 있으면 시도만 붙임')
eq(F.queries({'시도': '경상북도', '시군구': '포항시 남구'}, '경상북포 포항시 남구 정몽주로 644')[0], '경상북도 포항시 남구 정몽주로 644', '원천 오타(경상북포)는 깨진 시도로 보고 배정 시도로 바꿔 먼저 물음')
eq(F.queries(GJ, '중앙 로 358')[0], '전남광주통합특별시 동구 중앙 로 358', '둘째 낱말이 시군구가 아니면 오타 교체 안 함')
eq(F.queries({'시도': '', '시군구': ''}, '중앙로 1'), ['중앙로 1'], '배정 지역을 모르면 손대지 않음')
eq(F.queries(GJ, ''), [], '빈 주소')
F.set_sido_keys(['새로운특별시'])
eq(F.queries(GJ, '새로운특별시 ○○구 △△로 1'), ['새로운특별시 ○○구 △△로 1'], '자료에서 받은 새 시도명도 이미 지역으로 알아봄')

# 2. 지역 검사 — 코드로 비교
eq(F.region_ok(GJ, '중앙로 358', '경기 동두천시 중앙로 358', True), False, '★ 맨 주소가 딴 시도(동두천)로 잡히면 버림')
eq(F.region_ok(GJ, '전남광주통합특별시 동구 중앙로 358', '전남광주통합특별시 동구 중앙로 358', True), True, '같은 시도·시군구면 통과')
eq(F.region_ok(GJ, '전남광주통합특별시 동구 중앙로 358', '전남광주통합특별시 남구 중앙로 358', True), False, '★ 지역을 붙여 물었는데 같은 시도 다른 구 → 버림')
eq(F.region_ok({'시도': '인천광역시', '시군구': '동구', '주소': '인천광역시 동구 샛골로 173'}, '인천광역시 동구 샛골로 173',
               '인천 제물포구 샛골로 173', True), True, '인천 개편: 옛 동구 = 제물포구(이름이 달라도 코드로 같은 곳)')
eq(F.region_ok({'시도': '인천광역시', '시군구': '서구', '주소': ''}, '', '인천 서해구 거북로119번길 2', True), True, '인천 개편: 옛 서구 = 서해구·검단구')
eq(F.region_ok({'시도': '경기도', '시군구': '김포시', '주소': '서울특별시 강서구 하늘길 77'}, '서울특별시 강서구 하늘길 77',
               '서울 강서구 하늘길 77', False), True, '원본 주소가 다른 시도를 적었으면 주소를 따름(경계·관리 지자체 차이)')
eq(F.region_ok({'시도': '경기도', '시군구': '김포시', '주소': '경기도 김포시 ○○로 1'}, '경기도 김포시 ○○로 1',
               '경기 김포시 ○○로 1', False), True, '원본 주소 그대로 물은 결과는 시군구를 요구하지 않음')
eq(F.region_ok({'시도': '세종특별자치시', '시군구': '세종시', '주소': ''}, '', '세종특별자치시 조치원읍 섬김길 1', True), True, '세종은 단층 — 시도만 봄')
eq(F.region_ok(GJ, '전남광주통합특별시 동구 중앙로 358', '', True), False, '결과 주소가 비면 버림')

# 3. 고르기 — 한 업소 끝까지
s = fake({'전남광주통합특별시 동구 중앙로 358': [A('전남광주통합특별시 동구 중앙로 358', '35.14', '126.92')]})
hit, rej = F.pick(GJ, s)
eq((hit['좌표출처'], hit['위도'], rej), ('kakao_addr', '35.14', 0), '지역을 붙여 물어 맞게 찾음')
eq(s.asked[0], ('address.json', '전남광주통합특별시 동구 중앙로 358'), '★ 맨 주소를 그대로 묻지 않음')

s = fake({'전남광주통합특별시 동구 중앙로 358': [A('경기 동두천시 중앙로 358')], '전남광주통합특별시 중앙로 358': [A('경기 동두천시 중앙로 358')],
          'K:동구 시험식당': [P('시험식당', '전남광주통합특별시 동구 금남로 1', '35.15', '126.91')]})
hit, rej = F.pick(GJ, s)
eq((hit['좌표출처'], hit['위도'], rej), ('kakao_place', '35.15', 2), '주소검색이 다 지역 밖이면 버리고(2건) 장소검색으로')

s = fake({'K:동구 시험식당': [P('시험식당', '부산 동구 중앙대로 1'), P('시험식당', '대구 동구 동대구로 1')]})
hit, rej = F.pick(GJ, s)
eq((hit, rej), (None, 2), '★ 장소검색도 다른 시도의 같은 이름 구(부산·대구 동구)뿐이면 못 찾음 → 미확보(지도에서 뺌)')

s = fake({})
eq(F.pick(GJ, s), (None, 0), '아무것도 안 나오면 미확보')

ib = {'시도': '인천광역시', '시군구': '서구', '업소명': '시험분식', '주소': '인천광역시 서구 없는로 1'}
s = fake({'K:서구 시험분식': [P('시험분식', '인천 서해구 거북로119번길 2', '37.5', '126.6')]})
hit, _ = F.pick(ib, s)
eq(hit and hit['좌표출처'], 'kakao_place', '장소검색: 인천 서구 업소가 서해구 결과를 받아들임(옛 이름 비교로는 놓치던 것)')

# 4. 보정 기록 합치기 — 다시 본 업소만 바꾸고 나머지(수기 보정 기록 포함)는 그대로(실제 파일은 읽기만)
import pandas as pd
ovp = Path(__file__).parent / 'data/processed/coord_overrides.csv'
if ovp.exists():
    old = pd.read_csv(ovp, dtype=str).fillna('')
    first = old.iloc[0]['관리번호']
    new = pd.DataFrame([{**old.iloc[0].to_dict(), '비고': '다시 봄'}, {'관리번호': 'GP_TEST_NEW', '비고': '새로 봄'}])
    mg = F.merge_overrides(old, new)
    eq(len(mg), len(old) + 1, f'합치기: {len(old)}줄 + 새 업소 1줄 (다시 본 업소는 줄 수 그대로)')
    eq(mg[mg['관리번호'] == first]['비고'].tolist(), ['다시 봄'], '다시 본 업소는 새 줄로 바뀜(중복 없음)')
    keep = old[old['관리번호'] != first]
    eq(mg[mg['관리번호'].isin(keep['관리번호'])].sort_values('관리번호')['비고'].tolist(),
       keep.sort_values('관리번호')['비고'].tolist(), '★ 나머지 줄의 비고(수기 보정 기록)는 그대로')
eq(F.merge_overrides(pd.DataFrame(), pd.DataFrame([{'관리번호': 'A'}]))['관리번호'].tolist(), ['A'], '옛 파일이 없으면 새 줄만')

print(f'fix_coords 지역 검사 시험 {ok}개 통과' + (f', {fail}개 실패' if fail else ''))
sys.exit(1 if fail else 0)
