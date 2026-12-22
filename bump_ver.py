"""판 번호 올리기 — app/index.html의 ?v=·GP_BUILD와 각 JS(GPV)·CSS(--gpv) 판 번호를 한꺼번에 같은 값으로.
배포 중 옛 파일과 새 파일이 섞이면 index.html의 점검이 판 번호로 알아챈다(버그이력 #71·#77). 하나라도 빠지면 그 파일을 늘 '섞임'으로 본다.
사용: python bump_ver.py        (지금 번호 + 1)
      python bump_ver.py --check (바꾸지 않고 모두 같은지 확인, 다르면 종료코드 1)"""
import re, sys, pathlib
APP = pathlib.Path(__file__).with_name('app')
FILES = ['index.html', 'tabs.js', 'home.js', 'mobile.js', 'mapm.js', 'pc.js', 'intro.js', 'app.js', 'app.css', 'pc.css']
PAT = {  # 파일마다 판 번호가 들어가야 하는 자리(개수)
    'index.html': [(r"\?v=(\d{10})", 9), (r"GP_BUILD = '(\d{10})'", 1)],
    'app.css': [(r'--gpv:"(\d{10})"', 1)], 'pc.css': [(r'--gpv-pc:"(\d{10})"', 1)],
}
def spots(name):
    return PAT.get(name) or [(r"\(window\.GPV = window\.GPV \|\| \{\}\)\.\w+ = '(\d{10})'", 1)]
def scan():
    found = {}
    for n in FILES:
        t = (APP / n).read_text(encoding='utf-8')
        for pat, cnt in spots(n):
            vals = re.findall(pat, t)
            if len(vals) != cnt: print(f'  {n}: {pat} {len(vals)}곳(기대 {cnt})')
            for v in vals: found.setdefault(v, []).append(n)
    return found
found = scan()
if '--check' in sys.argv:
    print('판 번호:', {k: len(v) for k, v in found.items()})
    sys.exit(0 if len(found) == 1 else 1)
if len(found) != 1: sys.exit(f'판 번호가 섞여 있음 {found} — 먼저 맞춘 뒤 올린다')
old = next(iter(found)); new = str(int(old) + 1)
for n in FILES:
    p = APP / n; t = p.read_text(encoding='utf-8')
    for pat, _ in spots(n):
        t = re.sub(pat, lambda m: m.group(0).replace(old, new), t)
    p.write_text(t, encoding='utf-8', newline='')
found = scan()
print(f'{old} → {new}', '맞음' if list(found) == [new] else f'어긋남 {found}')
sys.exit(0 if list(found) == [new] else 1)
