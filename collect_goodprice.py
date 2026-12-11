"""goodprice.go.kr 착한가격업소 좌표·ID 수집 (시도별 1회 요청, 요청 간 2초 대기)"""
import json, time, datetime, requests

BASE = 'https://www.goodprice.go.kr'
BBOX = {'swLat': 33, 'swLng': 124, 'neLat': 39, 'neLng': 132, 'level': 4}
KEEP = ['bsshSn', 'bsshNm', 'indutyCd', 'indutyNm', 'roadNmAddr', 'lat', 'lot',
        'menuNm', 'menuPc', 'fileCours1', 'thumnAtchFileOrginlNm1']

s = requests.Session()
s.headers['User-Agent'] = 'Mozilla/5.0 (personal-study; goodprice map mashup)'

sido = s.post(BASE + '/comm/sys/selectCommCodeList.json', data={'mastrCdId': 'COM02'}).json()['commCodeList']


def points(**q):
    """한 번에 점 501개까지만 준다(2026-12 확인, pointLimit) — 넘으면 'cluster'로 와서 업소가 빠진다."""
    time.sleep(2)
    r = s.post(BASE + '/bssh/selectMapData.json', data={**BBOX, **q}).json()
    return r['items'] if r.get('mode') == 'point' else None


rows = []
for c in sido:
    its = points(srchCtpvCd=c['codeId'])
    if its is None:                       # 큰 시도 → 시군구별로 나눠 받는다
        time.sleep(2)
        sggs = s.post(BASE + '/comm/sys/selectCommCodeList.json',
                      data={'mastrCdId': 'COM03', 'srchCdId': c['codeId']}).json()['commCodeList']
        its = []
        for g in sggs:
            part = points(srchCtpvCd=c['codeId'], srchSggCd=g['codeId'])
            if part is None:
                raise SystemExit(f"시군구도 501곳 넘음 — 범위를 더 쪼개야 함: {c['codeNm']} {g['codeNm']}")
            its += part
        print(f"  {c['codeNm']}: 시군구 {len(sggs)}개로 나눠 받음", flush=True)
    for it in its:
        row = {k: it.get(k, '') for k in KEEP}
        row['ctpvCd'], row['ctpvNm'] = c['codeId'], c['codeNm']
        rows.append(row)
    print(c['codeId'], c['codeNm'], len(its), flush=True)

stamp = datetime.date.today().isoformat()
with open(f'data/raw/goodprice_map_{stamp}.json', 'w', encoding='utf-8') as f:
    json.dump({'collected_at': stamp, 'source': BASE, 'count': len(rows), 'items': rows}, f, ensure_ascii=False)
print('total', len(rows))
