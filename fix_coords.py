"""좌표 미확보 업소 카카오 보정
1) 주소검색(도로명/지번) → 2) 실패 시 키워드검색(업소명+시군구)
결과: data/processed/coord_overrides.csv (검수용), goodprice_master.csv의 좌표 칸

지역 검사(버그이력 #60, 화장실 T38 — 공통지식 모듈 공공데이터-파이프라인 6-1):
  - 주소가 아는 시도 이름으로 시작하지 않으면 배정 시도·시군구를 앞에 붙여 묻는다(시도+시군구 먼저, 안 되면 시도만).
    맨 주소('중앙로 358')를 그대로 물으면 전국에서 같은 도로명을 찾아 첫 결과(동두천)를 준다.
    시도 이름 사전은 공통 regions.py 이름표에 자료의 시도 값을 더한다 — 이미 지역이 적힌 주소에는 두 번 붙이지 않는다.
  - 결과가 배정 지역 밖이면 버린다. 비교는 이름이 아니라 **행정구역 코드**(공통 regions.py — 인천 동구 → 제물포구 같은 개편을 같은 곳으로 본다).
    **시도**는 늘 본다. **시군구**는 우리가 지역을 붙여 물은 결과와 업소명(장소) 검색 결과에만 요구한다
    — 원본이 적은 주소는 경계·관리 지자체 차이로 시군구가 어긋나는 것이 정상인 행이 있다.
    원본 주소가 다른 시도를 적었으면 주소를 따른다.
  - 못 찾거나 버리면 '미확보'로 남긴다 → build_web_data.py가 지도·목록에서 뺀다(틀린 핀보다 없는 핀).
  - 버린 수·미확보로 남긴 수를 매번 찍는다(0이어도).
판정 함수(queries·region_ok·pick)는 망·파일 없이 시험한다: python test_fix_coords_region.py
"""
import os, re, sys, time
from pathlib import Path

ROOT = Path(__file__).parent
sys.path.insert(0, str((ROOT / '../공통지식/기준자료/행정구역').resolve()))
from regions import SIDO_FULL, SIDO_SHORT, codes_of, sido_code  # noqa: E402

BASE = 'https://dapi.kakao.com/v2/local/search/'
DELAY = 0.15
_sido_keys = set(SIDO_FULL) | set(SIDO_SHORT)      # 기본값 — 사전이 비면 '이미 지역이 적힌 주소'를 못 알아보고 지역을 두 번 붙인다


def set_sido_keys(vals):
    """자료에 나온 시도 이름을 사전에 더한다 — 새 시도명이 생겨도 코드를 안 고치게"""
    _sido_keys.update(str(v).strip() for v in vals if str(v).strip())


def clean_addr(a):
    a = re.sub(r'\([^)]*\)', ' ', a)
    a = re.sub(r',.*$', '', a)
    a = re.sub(r'\s*(지하)?\s*\d+층.*$', '', a)
    return re.sub(r'\s+', ' ', a).strip()


def starts_with_sido(q):
    head = str(q).split()[0] if str(q).split() else ''
    return head in _sido_keys


def queries(r, q):
    """물을 주소 목록. 시도로 시작하면 그대로, 아니면 배정 시도(+시군구)를 앞에 붙인다"""
    if not q:
        return []
    sido, sgg = str(r.get('시도', '')).strip(), str(r.get('시군구', '')).strip()
    if starts_with_sido(q) or not sido or sido in q:
        return [q]                                  # 이미 지역이 있거나 배정 시도를 모르면 손대지 않는다
    if re.search(r'[시군구]$', q.split()[0]):       # '포항시 남구 ○○로' — 시군구는 이미 있다
        return [f'{sido} {q}']
    parts = q.split()
    if len(parts) > 2 and re.search(r'[시군구]$', parts[1]):
        # '경상북포 포항시 남구 ○○로' — 첫 낱말은 깨진 시도(원천 오타)로 보고 배정 시도로 바꿔 먼저 묻는다(2026-12-11 원본 1행)
        return list(dict.fromkeys([f"{sido} {' '.join(parts[1:])}", f'{sido} {sgg} {q}'.replace('  ', ' ').strip(), f'{sido} {q}']))
    return list(dict.fromkeys([f'{sido} {sgg} {q}'.replace('  ', ' ').strip(), f'{sido} {q}']))


def _sgg_codes(text, sido_hint):
    return set(codes_of(text, 힌트=sido_hint)['시군구']) if text else set()


def region_ok(r, asked, kakao_addr, need_sgg):
    """결과 주소(kakao_addr)가 배정 지역 안인가. asked: 실제로 물은 주소, need_sgg: 시군구까지 요구할지"""
    ka = str(kakao_addr).split()
    want = sido_code(r.get('시도', ''))
    if not ka or not want:
        return bool(ka)                             # 결과 주소가 없으면 판단 못 함 → 버림, 배정 시도를 모르면 통과
    if starts_with_sido(asked) and sido_code(asked.split()[0]) not in ('', want) and asked == clean_addr(r.get('주소', '')):
        return True                                 # 원본 주소가 다른 시도를 적었다 → 주소를 따른다
    if sido_code(ka[0]) != want:
        return False
    if need_sgg and r.get('시군구') and want != '36':  # 세종은 시군구가 없는 단층(36110 하나)
        mine = _sgg_codes(str(r['시군구']), r.get('시도', ''))
        got = _sgg_codes(' '.join(ka[1:3]), ka[0])
        if mine and got:
            return bool(mine & got)                 # 코드로 — 개편 전 이름(인천 동구)도 새 구 묶음으로 맞춘다
        k = ''.join(ka[1:3]).replace(' ', '')       # 코드를 못 정하면 이름으로라도
        return str(r['시군구']).replace(' ', '') in k or ka[1] in str(r['시군구'])
    return True


def pick(r, search):
    """한 업소의 좌표를 고른다. search(kind, params) → 카카오 documents 목록(시험에서는 가짜를 넣는다)
    돌려줌: (결과 dict 또는 None, 버린 결과 수)"""
    rejected = 0
    base = clean_addr(r.get('주소', ''))
    for q in queries(r, base):
        docs = search('address.json', {'query': q, 'size': 3})
        we_added = q != base
        for d in docs:
            if region_ok(r, q, d.get('address_name', ''), need_sgg=we_added):
                return {'위도': d['y'], '경도': d['x'], '좌표출처': 'kakao_addr', '카카오주소': d['address_name'],
                        '조회주소': q, '검수필요': 'N'}, rejected
            rejected += 1
    docs = search('keyword.json', {'query': f"{r.get('시군구', '')} {r.get('업소명', '')}".strip(), 'size': 5})
    for d in docs:
        addr = d.get('road_address_name') or d.get('address_name') or ''
        if region_ok(r, '', addr, need_sgg=True):
            return {'위도': d['y'], '경도': d['x'], '좌표출처': 'kakao_place', '카카오장소ID': d['id'],
                    '카카오장소명': d['place_name'], '카카오주소': addr, '조회주소': '',
                    '검수필요': 'Y', '비고': '업소명 검색 결과 → 업소명 일치 여부 확인 필요'}, rejected
        rejected += 1
    return None, rejected


def merge_overrides(old, new):
    """보정 기록 합치기 — 이번에 다시 본 업소(new의 관리번호)의 줄만 바꾸고, 나머지 줄(수기 보정 기록 포함)은 그대로 둔다.
    전에는 미확보가 1곳만 있어도 파일을 통째로 새로 써 236줄의 비고·수기 보정이 사라질 수 있었다(2026-12-11)."""
    import pandas as pd
    if old is None or not len(old):
        return new.reset_index(drop=True)
    keep = old[~old['관리번호'].isin(set(new['관리번호']))]
    return pd.concat([keep, new], ignore_index=True).fillna('')


def main():
    import pandas as pd, requests
    key = dict(l.strip().split('=', 1) for l in open(ROOT / '.env', encoding='utf-8') if '=' in l)['KAKAO_REST_KEY']
    headers = {'Authorization': 'KakaoAK ' + key}

    def search(kind, params):
        for _ in range(3):
            res = requests.get(BASE + kind, headers=headers, params=params, timeout=10)
            time.sleep(DELAY)
            if res.status_code == 200:
                return res.json()['documents']
            if res.status_code == 429:
                time.sleep(2); continue
            return []
        return []

    m = pd.read_csv(ROOT / 'data/processed/goodprice_master.csv', dtype=str).fillna('')
    set_sido_keys(m['시도'].unique())
    target = m[m['좌표출처'] == '미확보'].copy()
    print('보정 대상', len(target))
    rows, rejected_total, kept_missing = [], 0, 0
    for n, (_, r) in enumerate(target.iterrows(), 1):
        res = {'관리번호': r['관리번호'], '업소명': r['업소명'], '주소': r['주소'], '시도': r['시도'], '시군구': r['시군구'],
               '위도': '', '경도': '', '좌표출처': '', '카카오장소ID': '', '카카오장소명': '', '카카오주소': '', '조회주소': '',
               '검수필요': 'Y', '비고': ''}
        hit, rej = pick(r, search)
        rejected_total += rej
        if hit:
            res.update(hit)
        else:
            kept_missing += 1
            res['비고'] = '주소·업소명 모두 배정 지역 안에서 못 찾음' + (f'(지역 밖 결과 {rej}건 버림)' if rej else '') + ' → 수동 확인, 지도에서 뺌'
        rows.append(res)
        if n % 50 == 0:
            print(n, flush=True)
    print(f'지역 검사: 배정 지역 밖 결과 버림 {rejected_total}건 · 미확보로 남김 {kept_missing}곳(지도에서 뺌)')   # 0이어도 찍는다(모듈 6-1 규칙 3)
    if not rows:
        print('보정할 업소 없음 — coord_overrides.csv는 그대로 둔다(수기 보정 기록 보존)')
        return
    ov = pd.DataFrame(rows)
    path = ROOT / 'data/processed/coord_overrides.csv'
    old = pd.read_csv(path, dtype=str).fillna('') if path.exists() else pd.DataFrame()
    merged = merge_overrides(old, ov)
    part = path.with_name(path.name + '.part')               # 다 쓰고 바꿔 넣기(공통지식 백업 규칙과 같은 꼴)
    merged.to_csv(part, index=False, encoding='utf-8-sig')
    os.replace(part, path)
    print(f'coord_overrides.csv: 이번에 다시 본 {len(ov)}줄 바꿈 · 그 밖의 {len(merged) - len(ov)}줄(수기 보정 기록 포함) 그대로')
    print(ov.좌표출처.replace('', '실패').value_counts().to_dict())
    idx = m.set_index('관리번호')
    for _, r in ov[ov.위도 != ''].iterrows():
        idx.loc[r['관리번호'], ['위도', '경도', '좌표출처']] = [r['위도'], r['경도'], r['좌표출처']]
    idx.reset_index().to_csv(ROOT / 'data/processed/goodprice_master.csv', index=False, encoding='utf-8-sig')
    print('좌표 현황', idx.좌표출처.value_counts().to_dict())


if __name__ == '__main__':
    main()
