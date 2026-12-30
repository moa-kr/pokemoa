#!/usr/bin/env python3
"""포켓몬카드모아 — 생성된 HTML/JSON-LD 구조 검사.

광고 심사·검색 색인 전에 페이지가 갖춰야 할 최소 구조를 한 번에 확인합니다.
  · <title>·<meta name="description">·canonical·robots 가 페이지마다 정확히 하나
  · canonical 이 자기 주소(폴더형 index 는 폴더 주소)를 가리키고 다른 페이지와 겹치지 않음
  · <script type="application/ld+json"> 이 모두 올바른 JSON
  · 브레드크럼 JSON-LD item 주소에 /./ · /index.html 이 없음(정본 주소)
  · 생성 페이지는 <h1> 이 정확히 1개(홈은 별도)
  · 태그 짝이 맞음(html.parser 스택 검사)
  · 카드 페이지: 심층 카드만 index, follow + sitemap 등재, 나머지는 noindex, follow + 제외
  · 광고 로더: 색인 페이지는 <head> 에 1회, noindex 페이지는 0회
  · 색인 대상이 아닌 곁다리 페이지(ig·nb·offline·preview 스냅샷)는 noindex + 광고 로더 0회
  · sitemap.xml: 대응하는 색인 페이지가 없는 URL 이 없는지
  · sitemap.xml: lastmod 가 전부 같은 날짜가 아닌지(레이아웃 빌드가 덮어쓴 신호)
  · index.html: 애드센스 스크립트 1회, 빈 상태·로딩 문구(「표시 중 0곳」「불러오는 중」「확인하는 중」) 없음
  · ig.html·nb.html·offline.html: 광고 로더 규칙만 따로 확인(검사 수치에 포함되지 않음)

    python3 tools/check-pages.py        # 검사만
종료 코드 0 = 오류 없음, 1 = 오류 있음.
"""
import json
import pathlib
import re
import sys
from html.parser import HTMLParser

ROOT = pathlib.Path(__file__).resolve().parent.parent
BASE = "https://pokemoa.co.kr"
VOID = {"area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta",
        "param", "source", "track", "wbr"}
OPTIONAL = {"p", "li", "td", "th", "tr", "option", "dt", "dd"}

errors = []
warns = []


class Stack(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.stack = []
        self.mismatch = []
        self.ids = []

    def handle_starttag(self, tag, attrs):
        if tag in VOID:
            a = dict(attrs)
            if a.get("id"):
                self.ids.append(a["id"])
            return
        self.stack.append(tag)

    def handle_endtag(self, tag):
        if tag in VOID:
            return
        if tag in self.stack:
            while self.stack and self.stack[-1] != tag:
                dropped = self.stack.pop()
                if dropped not in OPTIONAL:
                    self.mismatch.append(f"<{dropped}> 닫히지 않음 (</{tag}> 앞)")
            if self.stack:
                self.stack.pop()
        # 닫는 태그만 있고 여는 태그가 없으면 무시(브라우저도 무시)


def one(pattern, text):
    m = re.findall(pattern, text, flags=re.S)
    return m


def breadcrumb_items(obj, out):
    """JSON-LD 안의 BreadcrumbList item 주소를 모두 모은다(2026-12-30 검사 추가)."""
    if isinstance(obj, dict):
        if obj.get("@type") == "BreadcrumbList" or "itemListElement" in obj:
            for it in obj.get("itemListElement", []):
                if isinstance(it, dict) and isinstance(it.get("item"), str):
                    out.append(it["item"])
        for v in obj.values():
            breadcrumb_items(v, out)
    elif isinstance(obj, list):
        for v in obj:
            breadcrumb_items(v, out)


def check_page(path):
    rel = path.relative_to(ROOT).as_posix()
    html = path.read_text(encoding="utf-8")
    stack = Stack()
    stack.feed(html)
    for m in stack.mismatch:
        errors.append(f"{rel}: 태그 짝 {m}")
    for t in stack.stack:
        if t not in OPTIONAL:
            errors.append(f"{rel}: <{t}> 가 닫히지 않음")

    titles = one(r"<title>(.*?)</title>", html)
    if len(titles) != 1 or not titles[0].strip():
        errors.append(f"{rel}: <title> {len(titles)}개")
    desc = one(r'<meta name="description" content="(.*?)">', html)
    if len(desc) != 1 or not desc[0].strip():
        errors.append(f"{rel}: meta description {len(desc)}개")
    canon = one(r'<link rel="canonical" href="(.*?)">', html)
    if len(canon) != 1:
        errors.append(f"{rel}: canonical {len(canon)}개")
    robots = one(r'<meta name="robots" content="(.*?)">', html)
    if len(robots) != 1:
        errors.append(f"{rel}: robots {len(robots)}개")

    for i, block in enumerate(one(r'<script type="application/ld\+json">(.*?)</script>', html)):
        try:
            data = json.loads(block)
        except json.JSONDecodeError as e:
            errors.append(f"{rel}: JSON-LD #{i + 1} 파싱 실패 — {e}")
            continue
        # 2026-12-30 — 브레드크럼 item 주소가 https://pokemoa.co.kr/./ 나 /index.html 로
        # 나오던 결함(guide_extra·calendar·인덱스 3페이지)이 다시 생기지 않게 검사한다.
        bc_items = []
        breadcrumb_items(data, bc_items)
        for url in sorted(set(bc_items)):
            if "/./" in url or url.endswith("/index.html"):
                errors.append(f"{rel}: JSON-LD 브레드크럼 URL 이 정본 주소가 아님 — {url}")

    # 2026-12-30 — 신규 가이드 8편에 <h1> 이 없던 결함 검사. 홈(index.html)은 별도 정리
    # 항목으로 남겨 두어(현재 h1 5개) 생성 페이지에만 1개를 요구한다.
    h1s = one(r"<h1[\s>]", html)
    if rel == "index.html":
        if not h1s:
            errors.append(f"{rel}: <h1> 이 없음")
    elif len(h1s) != 1:
        errors.append(f"{rel}: <h1> {len(h1s)}개 (1개여야 함)")

    # 광고 로더 — 색인 페이지는 <head> 에 1회, noindex, follow 페이지에는 없어야 한다.
    # 2026-12-13 예외: 정책 문서(privacy·terms)는 색인은 유지하되 얇은 안내 페이지라
    # 광고 로더를 두지 않는다(애드센스 재심사 대비, 주인님 승인 #12484).
    robots_txt = robots[0] if robots else ""
    ads = len(re.findall(r'<script[^>]+src="[^"]*adsbygoogle\.js\?client=ca-pub-', html))
    head_txt = html.split("</head>", 1)[0]
    policy_no_ads = rel in ("privacy.html", "terms.html")
    if "noindex" in robots_txt:
        if "ca-pub-" in html or "adsbygoogle" in html:
            errors.append(f"{rel}: noindex 페이지에 광고 로더/ID 가 남아 있음")
    elif policy_no_ads:
        if ads or "adsbygoogle" in html:
            errors.append(f"{rel}: 정책 문서에는 광고 로더를 두지 않음({ads}회 남음)")
    elif ads != 1:
        errors.append(f"{rel}: 애드센스 로더 {ads}회 (색인 페이지는 1회여야 함)")
    elif "adsbygoogle.js" not in head_txt:
        errors.append(f"{rel}: 애드센스 로더가 <head> 에 없음")

    # 하단 수동 광고 슬롯 (2026-12-14) — 색인 페이지는 자리 1개 + 설정/슬롯 스크립트,
    # noindex 페이지(얇은 카드)와 정책 문서에는 자리도 스크립트도 없다.
    slot = len(re.findall(r'<div class="ad-slot ad-slot-bottom" data-moa-ad="bottom"></div>', html))
    slot_js = "assets/js/ads-config.js" in html and "assets/js/ads-slot.js" in html
    if "noindex" in robots_txt or policy_no_ads:
        if slot or slot_js:
            errors.append(f"{rel}: 광고를 두지 않는 페이지에 하단 슬롯/스크립트가 있음({slot}개)")
    else:
        if slot != 1:
            errors.append(f"{rel}: 하단 광고 자리 {slot}개 (색인 페이지는 1개여야 함)")
        if not slot_js:
            errors.append(f"{rel}: 하단 광고 설정·슬롯 스크립트가 없음")

    dup = {i for i in stack.ids if stack.ids.count(i) > 1}
    if dup:
        warns.append(f"{rel}: id 중복 {sorted(dup)[:5]}")
    return rel, (canon[0] if canon else None), (robots[0] if robots else None)


def check_ads_config():
    """하단 광고 설정 파일이 규칙대로 있는지 — 애드센스 게시자 ID·슬롯 키와 애드핏(투트랙) 블록."""
    p = ROOT / "assets/js/ads-config.js"
    if not p.exists():
        errors.append("assets/js/ads-config.js: 파일 없음")
        return
    txt = p.read_text(encoding="utf-8")
    if not re.search(r'client: *"ca-pub-\d{10,}"', txt):
        errors.append('assets/js/ads-config.js: client(ca-pub-…) 값이 없음')
    for key in ('enabled', 'bottomSlot'):
        if not re.search(rf"\b{key}:", txt):
            errors.append(f"assets/js/ads-config.js: {key} 키가 없음")
    # 카카오 애드핏(AdFit) 투트랙 대비 — 2026-12-21 v4.113. 기본 OFF(adfit.enabled:false) 블록이 있어야 한다.
    afit = re.search(r"adfit:\s*\{([^}]*)\}", txt, flags=re.S)
    if not afit:
        errors.append("assets/js/ads-config.js: adfit(애드핏) 설정 블록이 없음")
    else:
        block = afit.group(1)
        for key in ('enabled', 'unitId', 'width', 'height'):
            if not re.search(rf"\b{key}:", block):
                errors.append(f"assets/js/ads-config.js: adfit.{key} 키가 없음")
        if not re.search(r"\benabled:\s*false\b", block):
            warns.append("assets/js/ads-config.js: adfit.enabled 가 기본 OFF(false)가 아님 — 승인 전인지 확인")
    slot_js = ROOT / "assets/js/ads-slot.js"
    if not slot_js.exists():
        errors.append("assets/js/ads-slot.js: 파일 없음")
    else:
        js = slot_js.read_text(encoding="utf-8")
        for needle, label in (("kakao_ad_area", "애드핏 ins(kakao_ad_area)"),
                              ("t1.kakaocdn.net/kas/static/ba.min.js", "애드핏 SDK(ba.min.js)"),
                              ("DAN-[A-Za-z0-9]+", "애드핏 단위 코드 형식(DAN-…)")):
            if needle not in js:
                errors.append(f"assets/js/ads-slot.js: {label} 처리 없음")
    ads_txt = ROOT / "ads.txt"
    if not ads_txt.exists():
        errors.append("ads.txt: 파일 없음")
    else:
        first = [line.strip() for line in ads_txt.read_text(encoding="utf-8").splitlines()
                 if line.strip() and not line.strip().startswith("#")]
        if "google.com, pub-2702295880931505, DIRECT, f08c47fec0942fa0" not in first:
            errors.append("ads.txt: Google AdSense 레코드가 없음")


def main():
    check_ads_config()
    files = [ROOT / "index.html", ROOT / "about.html", ROOT / "privacy.html",
             ROOT / "terms.html", ROOT / "404.html", ROOT / "calendar.html"]
    # 2026-12-30 — 매거진(/magazine/) 추가: 카드뉴스·릴스 아카이브도 같은 구조 검사를 받는다.
    for sub in ("cards", "sets", "guides", "news", "magazine"):
        files += sorted((ROOT / sub).glob("*.html"))
    seen = {}
    robots_by = {}
    for f in files:
        if not f.exists():
            errors.append(f"{f.name}: 파일 없음")
            continue
        rel, canon, robots = check_page(f)
        if canon:
            seen.setdefault(canon, []).append(rel)
        robots_by[rel] = robots

    # 색인 대상이 아닌 곁다리 페이지(ig 리다이렉트 허브·nb·offline·preview 스냅샷)도
    # 광고 로더 규칙은 같이 지킨다 — noindex 인데 광고 스크립트가 남아 있으면
    # 광고 심사에서 「색인도 안 되는 중복 페이지에 광고」로 보인다(2026-12-11 preview 에서 발견).
    side_names = [n for n in ("ig.html", "nb.html", "offline.html", "pokemoa-preview.html")
                  if (ROOT / n).exists()]
    for name in ("404.html",) + tuple(side_names):
        f = ROOT / name
        if not f.exists():
            continue
        html = f.read_text(encoding="utf-8")
        r = re.search(r'<meta name="robots" content="([^"]*)"', html)
        rtxt = r.group(1) if r else ""
        if "noindex" not in rtxt:
            errors.append(f"{name}: noindex 가 아님 — 색인 대상이면 목록·sitemap 에 넣어야 함")
        if "ca-pub-" in html or "adsbygoogle" in html:
            errors.append(f"{name}: noindex 페이지에 광고 로더/ID 가 남아 있음")

    seen_pages = list(seen.items())
    for canon, pages in seen_pages:
        if len(pages) > 1:
            errors.append(f"canonical 중복: {canon} ← {pages}")

    # canonical 이 자기 파일 주소와 맞는지(폴더형 index 는 폴더 주소가 정본)
    for canon, pages in seen.items():
        for rel in pages:
            if rel == "index.html":
                expect = BASE + "/"
            elif rel.endswith("/index.html"):
                expect = BASE + "/" + rel[: -len("index.html")]
            else:
                expect = BASE + "/" + rel
            if canon != expect:
                errors.append(f"{rel}: canonical 이 자기 주소가 아님 — {canon} (기대 {expect})")

    # sitemap 과 색인 상태
    sm = (ROOT / "sitemap.xml").read_text(encoding="utf-8")
    locs = set(re.findall(r"<loc>(.*?)</loc>", sm))
    known = set()
    for rel in robots_by:
        if rel == "index.html":
            known.add(BASE + "/")
        elif rel.endswith("/index.html"):
            known.add(BASE + "/" + rel[: -len("index.html")])
        else:
            known.add(BASE + "/" + rel)
    for loc in sorted(locs - known):
        errors.append(f"sitemap: 대응하는 색인 페이지가 없는 URL — {loc}")
    for rel, robots in robots_by.items():
        url = BASE + "/" + ("" if rel == "index.html" else rel)
        if rel.endswith("/index.html"):
            url = BASE + "/" + rel[: -len("index.html")]
        if robots and "noindex" in robots:
            if url in locs:
                errors.append(f"{rel}: noindex 인데 sitemap 에 있음")
        elif url not in locs:
            warns.append(f"{rel}: index 페이지인데 sitemap 에 없음")

    # lastmod 가 전부 같은 날짜면 레이아웃만 바뀐 빌드가 페이지별 수정일을 덮어쓴 신호다.
    lms = re.findall(r"<lastmod>([^<]+)</lastmod>", sm)
    if len(lms) > 3 and len(set(lms)) == 1:
        warns.append(f"sitemap.xml: 모든 URL 의 lastmod 가 {lms[0]} 하나 — 페이지별 수정일이 지켜지는지 확인")

    # index.html 전용
    home = (ROOT / "index.html").read_text(encoding="utf-8")
    ads = home.count("pagead2.googlesyndication.com/pagead/js/adsbygoogle.js")
    if ads != 1:
        errors.append(f"index.html: 애드센스 스크립트 {ads}회 (1회여야 함)")
    for bad in ("표시 중 <b>0</b>곳", "실제 지도와 주변 매장 위치를 불러오는 중", "주변 매장을 불러오는 중", "확인하는 중"):
        if bad in home:
            errors.append(f"index.html: 빈 상태 문구 남음 — {bad}")
    if "DATA_BRIEF_START" not in home:
        errors.append("index.html: 데이터 요약 마커 없음")

    print(f"검사한 페이지 {len(files)} · sitemap URL {len(locs)}")
    # 2026-12-16 #810 리나 검수 4번 — 154·158·161 처럼 숫자가 달라 보이는 건 측정 범위가 달라서입니다.
    # 검사 수치를 내놓을 때 범위를 같이 찍어 두 문장이 같은 것을 세고 있는지 바로 보이게 합니다.
    per = {"cards": 0, "news": 0, "sets": 0, "guides": 0}
    for f in files:
        top = f.relative_to(ROOT).parts[0] if f.parent != ROOT else "(root)"
        if top in per:
            per[top] += 1
    idx = sum(1 for r in robots_by.values() if r and "noindex" not in r)
    noi = len(robots_by) - idx
    per["magazine"] = sum(1 for f in files if f.parent.name == "magazine")
    print(
        f"  측정 범위  검사 {len(files)} = 색인 {idx} + noindex {noi}"
        f" · 생성기 산출 {len(files) - 5} (홈 1·카드 {per['cards']}·소식 {per['news']}"
        f"·세트 {per['sets']}·가이드 {per['guides']}·매거진 {per['magazine']}·캘린더 1) + about·privacy·terms·404 4"
        f" / 색인 {idx} = sitemap {len(locs)}"
        f" · 여기에 곁다리 {len(side_names)}페이지(ig·nb·offline 등, 규칙만 확인)를 더하면 "
        f"{len(files) + len(side_names)}"
    )
    for w in warns:
        print(f"  warn  {w}")
    for e in errors:
        print(f"  ERROR {e}")
    print("오류 0건" if not errors else f"오류 {len(errors)}건")
    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(main())
