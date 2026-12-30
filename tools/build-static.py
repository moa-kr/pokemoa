#!/usr/bin/env python3
"""포켓몬카드모아 — 정적 상세 페이지(확장팩 도감·가이드)와 sitemap.xml 생성기.

단일 페이지 앱(assets/js/data.js)의 실제 데이터만 읽어 HTML을 만듭니다.
새 값(시세·카드·정가)을 data.js에서 고친 뒤 이 스크립트를 다시 돌리면
도감 페이지와 sitemap.xml이 같은 값으로 갱신됩니다.

    python3 tools/build-static.py          # 생성 + sitemap 갱신
    python3 tools/build-static.py --check  # 생성 결과를 쓰지 않고 검사만

출력 경로
    sets/index.html, sets/{set_id}.html
    guides/index.html, guides/{guide}.html
    index.html (푸터 「소식」 목록 — 마커 사이만 다시 씀)
    sitemap.xml
"""
import argparse
import html
import json
import pathlib
import re
import subprocess
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from jsparse import extract  # noqa: E402
from content_guides import EXTRA_GUIDES, UPDATED as GUIDES_UPDATED  # noqa: E402

ROOT = pathlib.Path(__file__).resolve().parent.parent
BASE = "https://pokemoa.co.kr"
SITE_NAME = "포켓몬카드모아"
KREAM_CHECKED = "2026-11-17"      # KREAM 리셀 시세 확인일 — data.js SITE.kreamCheckedAt 과 같아야 한다
KREAM_CHECKED_KO = "11월 17일"     # 위 날짜의 화면 표기
# KREAM 공개 체결 시세 파일 — 홈·시세 가이드만 이 파일을 읽는다(2026-12-11 분리).
# load_data() 가 모듈 로드 중에 불리므로 상수는 여기에서 정의한다.
KREAM_DATA_JS = "assets/js/kream-data.js"
LAST_MOD = "2026-12-30"           # 이번에 생성한 정적 페이지의 lastmod
GA_ID = "G-LWRMBRD0X9"
CSS_V = "11"
NEWS_CSS_V = "6"
SET_NOTES_FILE = "assets/data/set-notes.json"
MAGAZINE_FILE = "assets/data/magazine.json"
CALENDAR_UPDATED = "2026-12-30"   # calendar.html — 이벤트 캘린더 페이지를 처음 연 날(lastmod 기본값)

# 운영자(E-E-A-T) — about.html 의 운영자 소개와 JSON-LD author 가 같은 값을 쓴다.
# 실명·연락처는 공개하지 않고, 사이트에서 이미 공개한 활동 채널(@acewoni_)로만 밝힌다.
OPERATOR = {
    "name": "acewoni",
    "handle": "@acewoni_",
    "instagram": "https://www.instagram.com/acewoni_/",
    "blog": "https://blog.naver.com/y__woni",
    "email": "acewoni3717@gmail.com",
    "description": (
        "포켓몬카드모아를 운영하며, 포켓몬 카드를 직접 모으고 새 세트가 나올 때마다 "
        "정가와 KREAM 한글판 리셀 시세를 확인해 왔습니다."
    ),
    "updated": "2026-12-30",
    "updated_ko": "2026년 12월 30일 (수)",
}

# 사업자·운영자 표기 (2026-12-13 — 구글 애드센스 재심사 대비, 주인님 승인 #12484).
# 복지모아(bokjimoa.com) 푸터와 같은 표기에서 사업장 주소만 뺀 형태다 — 포케모아는 상품을
# 직접 판매하지 않는 정보 사이트라 주소까지 공개할 이유가 없고, 심사자가 확인할 수 있는
# 상호·대표·사업자등록번호·문의 메일만 전 페이지 푸터에 같은 문구로 적는다.
BUSINESS = {
    "name": "모아",            # 상호(개인사업자)
    "ceo": "여조원",           # 대표
    "reg_no": "241-32-01765",  # 사업자등록번호
    "email": "acewoni3717@gmail.com",
}


def business_line(sep=" · "):
    """전 페이지 공통 푸터에 넣는 사업자·운영자 한 줄(주소 제외)."""
    b = BUSINESS
    return (
        f"운영 <b>{b['name']}</b>{sep}대표 <b>{b['ceo']}</b>{sep}사업자등록번호 <span class=\"biz-no\">{b['reg_no']}</span>"
        f"{sep}문의 <a href=\"mailto:{b['email']}\">{b['email']}</a>"
    )


# Google AdSense — 게시자 ID ca-pub-2702295880931505 (2026-11-18 발급).
# 정적 페이지는 화면이 단순해 스크립트를 늦게 붙일 이유가 없으므로 head 에서 바로 불러옵니다.
# (첫 화면이 무거운 index.html 만 load/2.5초 뒤에 붙이는 별도 방식을 씁니다.)
# 단, noindex, follow 로 둔 얇은 카드 페이지(90종)에는 로더를 넣지 않습니다 — 색인도 광고도
# 없는 페이지라 광고 심사·정책상 로더 자체가 필요 없고, bokjimoa.com 의 noindex 기업 페이지와
# 같은 규칙(색인 페이지 head 에만 1회)으로 맞춥니다. head() 가 robots 를 보고 판단합니다.
ADSENSE_CLIENT = "ca-pub-2702295880931505"
ADSENSE_SNIPPET = (
    '<link rel="preconnect" href="https://pagead2.googlesyndication.com" crossorigin>\n'
    f'<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client={ADSENSE_CLIENT}" crossorigin="anonymous"></script>\n'
)

# 하단 애드센스 수동 광고 슬롯 (2026-12-14, 주인님 승인) — 콘텐츠 하단·푸터 바로 위.
# 승인 심사 중에는 화면에 아무것도 그리지 않습니다(config 기본값 OFF).
#   assets/js/ads-config.js  enabled:false · bottomSlot:""  →  assets/js/ads-slot.js 가 이 div 를 DOM 에서 지움
#   자바스크립트가 돌지 못하는 환경에서도 CSS(.ad-slot-bottom:empty)가 숨겨 빈 박스·여백이 남지 않습니다.
# 승인 뒤에는 ads-config.js 의 두 값(enabled:true, bottomSlot)만 채우면 이 자리에 광고가 그려집니다.
# noindex 페이지(얇은 카드 페이지 등)에는 광고 로더와 함께 이 슬롯도 넣지 않습니다 — check-pages.py 규칙 그대로.
AD_SLOT_BOTTOM = (
    '<!-- 하단 애드센스 자리 — assets/js/ads-config.js 의 enabled:true + bottomSlot 이 채워질 때만 그려집니다.\n'
    '     승인 전에는 ads-slot.js 가 이 div 를 지우고, 스크립트가 없어도 CSS(:empty)가 숨깁니다. -->\n'
    '<div class="ad-slot ad-slot-bottom" data-moa-ad="bottom"></div>\n'
)


def ad_scripts(r):
    """하단 광고 슬롯 스크립트 — 설정(ads-config.js)을 먼저, 슬롯(ads-slot.js)은 defer 로."""
    return (
        f'<script src="{r}assets/js/ads-config.js?v=3"></script>\n'
        f'<script src="{r}assets/js/ads-slot.js?v=3" defer></script>\n'
    )

# 구조화 데이터에 쓰는 실제 자산 URL(라이브에서 200으로 열리는 파일만)
SITE_HOME = BASE + "/"
OG_IMAGE = BASE + "/assets/img/og-image.png"       # 1200x630 대표 이미지
SITE_LOGO = BASE + "/assets/img/icons/icon-512.png"  # 512x512 로고
PUBLISHED_AT = "2026-11-26T10:16:00+09:00"   # 최초 생성 시각(KST, 파일 타임스탬프)
MODIFIED_AT = "2026-11-27T14:35:00+09:00"    # 이번 생성 시각(KST)

FAVICON = (
    "data:image/svg+xml,%3Csvg%20xmlns='http://www.w3.org/2000/svg'%20viewBox='0%200%2032%2032'%3E"
    "%3Crect%20width='32'%20height='32'%20rx='9'%20fill='%23F5B301'/%3E"
    "%3Crect%20x='7.0'%20y='7.0'%20width='7.5'%20height='7.5'%20rx='2.2'%20fill='%23FFFFFF'/%3E"
    "%3Crect%20x='17.5'%20y='7.0'%20width='7.5'%20height='7.5'%20rx='2.2'%20fill='%23FFFFFF'%20opacity='.55'/%3E"
    "%3Crect%20x='7.0'%20y='17.5'%20width='7.5'%20height='7.5'%20rx='2.2'%20fill='%23FFFFFF'%20opacity='.55'/%3E"
    "%3Cpath%20d='M22.02%2017.46L18.30%2021.59L20.83%2021.59L20.37%2025.04L24.20%2020.91L21.67%2020.91Z'%20fill='%23FFFFFF'/%3E"
    "%3C/svg%3E"
)

# 헤더 로고 — 사이트 패밀리 마크(금색 배경 + 흰 2×2 그리드 + 번개). 12-05 통일 이후 규격이며
# 페이지마다 그라데이션 id가 겹치지 않도록 uid를 끼워 쓴다.
BRAND_MARK = (
    '<svg viewBox="0 0 32 32" width="24" height="24" aria-hidden="true" focusable="false">'
    '<defs><linearGradient id="{uid}" x1="0" y1="0" x2="1" y2="1">'
    '<stop offset="0" stop-color="#FFC400"/><stop offset="1" stop-color="#E08800"/>'
    '</linearGradient></defs><rect width="32" height="32" rx="9" fill="url(#{uid})"/>'
    '<rect x="7" y="7" width="7.5" height="7.5" rx="2.2" fill="#fff"/>'
    '<rect x="17.5" y="7" width="7.5" height="7.5" rx="2.2" fill="#fff" opacity=".55"/>'
    '<rect x="7" y="17.5" width="7.5" height="7.5" rx="2.2" fill="#fff" opacity=".55"/>'
    '<path d="M22.02 17.46L18.30 21.59L20.83 21.59L20.37 25.04L24.20 20.91L21.67 20.91Z" fill="#fff"/>'
    "</svg>"
)


def brand_mark(path):
    uid = "moaMarkPoke" + re.sub(r"[^a-z0-9]", "", (path or "index.html").lower())[:10] + "1"
    return BRAND_MARK.format(uid=uid)

e = html.escape


# ------------------------------------------------------------------ 유틸
def won(n):
    return f"{n:,}원"


def pct(base, value):
    if not base:
        return ""
    d = (value - base) / base * 100
    sign = "+" if d > 0 else ""
    return f"{sign}{d:.1f}%"


def rel(path):
    """페이지 위치(path)에서 사이트 안 다른 경로로 가는 상대 링크."""
    depth = path.count("/")
    return "../" * depth


def head(title, desc, path, og_title=None, og_desc=None, extra_head="", og_type="article",
         og_image=None, og_image_alt=None, robots="index, follow"):
    r = rel(path)
    # 루트 바로 아래 페이지(about.html)는 rel() 이 "" 라서 그대로 쓰면 href="#map" 이 된다 —
    # 그 페이지 안에 해당 id 가 없어 눌러도 아무 일도 일어나지 않는다(2026-12-11 발견).
    # 내비게이션·브랜드 링크는 항상 "" 이 아닌 경로(./ 또는 ../)로 만든다.
    nav_r = r or "./"
    url = page_url(path)
    og_img = og_image or OG_IMAGE
    if og_image:
        og_img_extra = ""
    else:
        og_img_extra = (
            '<meta property="og:image:type" content="image/png">\n'
            '<meta property="og:image:width" content="1200">\n'
            '<meta property="og:image:height" content="630">\n'
        )
    og_img_alt = og_image_alt or f"{SITE_NAME} — 포켓몬 카드 정가 구매처·편의점 재고·확장팩 도감"
    # 색인 대상(index, follow) 페이지만 광고 로더를 <head> 에 1회 넣는다.
    ads = ADSENSE_SNIPPET if not robots.lstrip().startswith("noindex") else ""
    return f"""<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>{e(title)}</title>
<meta name="description" content="{e(desc)}">
<meta name="robots" content="{robots}">
<meta name="author" content="{SITE_NAME}">
<link rel="canonical" href="{url}">
<meta property="og:type" content="{og_type}">
<meta property="og:site_name" content="{SITE_NAME}">
<meta property="og:title" content="{e(og_title or title)}">
<meta property="og:description" content="{e(og_desc or desc)}">
<meta property="og:url" content="{url}">
<meta property="og:locale" content="ko_KR">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="{e(og_title or title)}">
<meta name="twitter:description" content="{e(og_desc or desc)}">
<meta name="twitter:image" content="{og_img}">
<meta property="og:image" content="{og_img}">
{og_img_extra}<meta property="og:image:alt" content="{e(og_img_alt)}">
<meta name="theme-color" content="#101f3c">
<meta name="application-name" content="{SITE_NAME}">
<link rel="icon" href="{FAVICON}">
<link rel="stylesheet" href="{r}assets/css/static.css?v={CSS_V}">
<!-- Google tag (gtag.js) -->
<script async src="https://www.googletagmanager.com/gtag/js?id={GA_ID}"></script>
<script>
  window.dataLayer = window.dataLayer || [];
  function gtag(){{dataLayer.push(arguments);}}
  gtag('js', new Date());
  gtag('config', '{GA_ID}');
</script>
{ads}{extra_head}</head>
<body>
<header class="site-head">
  <div class="wrap">
    <a class="brand" href="{nav_r}">
      {brand_mark(path)}
      <span><strong>{SITE_NAME}</strong><span>POKEMON CARD MOA</span></span>
    </a>
    <nav class="site-nav" aria-label="주 메뉴">
      <a href="{nav_r}#map">동네에서 찾기</a>
      <a href="{nav_r}#home">정가 구매처</a>
      <a href="{nav_r}#schedule">일정·소식</a>
      <a href="{r}calendar.html">일정 캘린더</a>
      <a href="{r}sets/">확장팩 도감</a>
      <a href="{r}cards/">카드 도감</a>
      <a href="{r}guides/">가이드</a>
      <a href="{r}magazine/">매거진</a>
      <a href="{r}news/">소식</a>
    </nav>
  </div>
</header>
<main>
  <div class="wrap">
"""


def crumbs(items):
    """items: [(label, href or None)]"""
    parts = []
    for label, href in items:
        if href:
            parts.append(f'<a href="{href}">{e(label)}</a>')
        else:
            parts.append(f'<span aria-current="page">{e(label)}</span>')
    return '<nav class="crumbs" aria-label="현재 위치">' + '<span class="sep">›</span>'.join(parts) + "</nav>\n"


def foot(path, ads=True):
    r = rel(path)
    slot = AD_SLOT_BOTTOM if ads else ""
    ad_js = ad_scripts(r) if ads else ""
    set_links = "".join(
        f'<li><a href="{r}sets/{s["id"]}.html">{e(s["short"])}</a></li>' for s in SETS
    )
    guide_links = "".join(
        f'<li><a href="{r}guides/{g["slug"]}.html">{e(g["nav"])}</a></li>' for g in GUIDES
    )
    news_links = "".join(
        f'<li><a href="{r}news/{n["slug"]}.html">{e(n["title"].split(" — ")[0])}</a></li>'
        for n in NEWS_SORTED[:3]
    )
    mag_links = "".join(
        f'<li><a href="{r}magazine/{m["slug"]}.html">{e(m["title"].split(" — ")[0])}</a></li>'
        for m in MAGAZINE_SORTED[:3]
    )
    return f"""  </div>
</main>
{slot}<footer class="site-foot">
  <div class="wrap">
    <h5>확장팩 도감</h5>
    <ul>{set_links}<li><a href="{r}sets/">전체 보기</a></li><li><a href="{r}cards/">카드 도감 {len(ALL_CARDS)}종</a></li></ul>
    <h5>가이드</h5>
    <ul>{guide_links}</ul>
    <h5>소식</h5>
    <ul>{news_links}<li><a href="{r}news/">소식 아카이브 전체 보기</a></li></ul>
    <h5>매거진 · 일정</h5>
    <ul>{mag_links}<li><a href="{r}magazine/">매거진 전체 보기</a></li><li><a href="{r}calendar.html">일정 캘린더</a></li></ul>
    <p class="fine">
      {SITE_NAME}는 포켓몬·포켓몬코리아와 무관한 비공식 정보 사이트입니다. 가격·일정은 공개 자료를 정리한 값이고, 리셀 시세는 확인 시점을 기준으로 적었습니다.
      매장 위치는 카카오맵, 편의점 재고는 각 사 앱 조회값입니다. 구매 판단과 결과는 이용자에게 있습니다.<br>
      <span class="biz-line">{business_line()}</span><br>
      <a href="{r}">홈</a> · <a href="{r}about.html">사이트 소개</a> · <a href="{r}privacy.html">개인정보처리방침</a> · <a href="{r}terms.html">이용약관</a> · <a href="{r}sitemap.xml">사이트맵</a>
    </p>
  </div>
</footer>
{ad_js}</body>
</html>
"""


def page(path, title, desc, crumb_items, body, jsonld=None, og_type="article", og_image=None,
         og_image_alt=None, robots="index, follow"):
    extra = ""
    if jsonld:
        extra = (
            '<script type="application/ld+json">'
            + json.dumps(jsonld, ensure_ascii=False, separators=(",", ":"))
            + "</script>\n"
        )
    return (
        head(
            title,
            desc,
            path,
            extra_head=extra,
            og_type=og_type,
            og_image=og_image,
            og_image_alt=og_image_alt,
            robots=robots,
        )
        + crumbs(crumb_items)
        + body
        + foot(path, ads=not robots.lstrip().startswith("noindex"))
    )


def page_url(path):
    """페이지의 canonical 주소. 폴더형 index(news/index.html 등)는 폴더 주소(/news/)로 통일한다.
    GitHub Pages 는 /news/ 를 index.html 로 서빙하므로, 두 주소가 같이 canonical 이 되면
    같은 내용이 두 URL 로 갈라진다. 내부 링크가 이미 /news/ 형태이므로 폴더 주소를 정본으로 쓴다."""
    if path == "index.html":
        return BASE + "/"
    if path.endswith("/index.html"):
        return BASE + "/" + path[: -len("index.html")]
    return BASE + "/" + path


def publisher_ld():
    return {
        "@type": "Organization",
        "@id": SITE_HOME + "#organization",
        "name": SITE_NAME,
        "url": SITE_HOME,
        "logo": {"@type": "ImageObject", "url": SITE_LOGO, "width": 512, "height": 512},
    }


def operator_ld():
    """사이트 운영자 — E-E-A-T용 Person. 공개한 활동 채널로만 연결한다."""
    return {
        "@type": "Person",
        "@id": SITE_HOME + "#operator",
        "name": OPERATOR["name"],
        "alternateName": OPERATOR["handle"],
        "url": BASE + "/about.html#operator",
        "description": OPERATOR["description"],
        "sameAs": [OPERATOR["instagram"], OPERATOR["blog"]],
    }


# 구조화 데이터 dateModified — 「그 내용을 실제로 확인·수정한 날」.
# 2026-12-16 애드센스 보완(#749·#758): 카드·세트·가이드 구조화 데이터가 전부
# 2026-11-27 에 멈춰 있는데 본문에는 2026-12-10 공식 DB 확인·12-11 KREAM 확인이
# 들어 있던 불일치를 고쳤습니다. 내용별 확인일을 쓰고, 일괄로 오늘 날짜를 넣지 않습니다.
#   · 카드 도감·심층 카드 ← 공식 카드 DB 확인일(card-deep.json checked)
#   · 얇은 카드           ← 문구를 다시 쓴 날(2026-12-16)
#   · 세트·세트 도감       ← 정가·구성·시세 표기를 마지막으로 확인한 날(2026-12-11)
#   · 가이드              ← KREAM 시세 확인일(2026-12-11), FAQ는 문구를 고친 날(2026-12-16)
# 사이트맵 lastmod(내용 출처의 커밋일)와는 다른 값일 수 있습니다 — 둘은 뜻이 다릅니다.
#
# 2026-12-16 #810 리나 검수 2번 — dateModified 가 그 내용을 담은 커밋 시각보다 앞서면 안 됩니다.
# 09:00 은 이 사이트가 쓰는 「그날 작업 시각」 표기인데, 앞 커밋(f57037a, 04:35 KST)보다 뒤라
# 미래 표기로 보였습니다. 지금은 아래처럼 나눕니다.
#   · 얇은 카드·소식 목록 ← 이번 커밋에서 문구를 다시 쓰는 시각(TODAY_FIX, 12-16 09:00 KST).
#     이 수정을 담은 커밋은 09:00 뒤에 올라가므로 미래가 아닙니다.
#   · FAQ               ← 문구를 실제로 고친 f57037a 커밋 시각(12-16 04:35 KST).
TODAY_FIX = "2026-12-16T09:00:00+09:00"
THIN_CARD_UPDATED = TODAY_FIX
NEWS_INDEX_UPDATED = TODAY_FIX      # 12-16 소식 1편이 목록에 붙은 날
SET_UPDATED = "2026-12-30T07:30:00+09:00"
GUIDE_UPDATED = "2026-12-30T07:30:00+09:00"
FAQ_CHANGED = "2026-12-28"          # guides/faq.html 문구를 고친 날(사이트맵 lastmod 에도 같이 쓴다)
FAQ_UPDATED = "2026-12-28T07:41:00+09:00"   # 카드 체결 확인일(12-28)을 FAQ 문구에 반영한 시각


def default_modified(path):
    """페이지 종류별 dateModified. 얇은 카드는 card_page 가 따로 넘깁니다."""
    if path.startswith("cards/"):          # 카드 도감·심층 카드 — 공식 카드 DB 확인일 + 수집 메모 보강일
        return DEEP_UPDATED + "T07:30:00+09:00"
    if path.startswith("sets/"):
        return SET_UPDATED
    if path == "news/index.html":         # 소식 목록 — 새 소식이 붙은 날
        return NEWS_INDEX_UPDATED
    if path == "guides/faq.html":
        return FAQ_UPDATED
    if path.startswith("guides/"):
        return GUIDE_UPDATED
    return MODIFIED_AT


def article_ld(path, headline, description, section=None, author=None, date_modified=None):
    """가이드·도감 페이지의 글 정보.

    포켓몬카드모아는 직접 판매하지 않는 정보 사이트이므로 Product/Offer 스키마와
    평점·리뷰·배송·반품 같은 판매 조건은 넣지 않는다.
    """
    url = page_url(path)
    d = {
        "@context": "https://schema.org",
        "@type": "Article",
        "@id": url + "#article",
        "headline": headline,
        "description": description,
        "url": url,
        "image": [OG_IMAGE],
        "datePublished": PUBLISHED_AT,
        "dateModified": date_modified or default_modified(path),
        "inLanguage": "ko-KR",
        "author": author or {"@type": "Organization", "name": SITE_NAME, "url": SITE_HOME},
        "publisher": publisher_ld(),
        "isPartOf": {
            "@type": "WebSite",
            "@id": SITE_HOME + "#website",
            "url": SITE_HOME,
            "name": SITE_NAME,
        },
        "mainEntityOfPage": {"@type": "WebPage", "@id": url},
    }
    if section:
        d["articleSection"] = section
    return d


def collection_ld(path, name, description, list_items, about_name=None, date_modified=None):
    """목록·도감 페이지 정보. list_items는 ListItem dict 목록."""
    url = page_url(path)
    d = {
        "@context": "https://schema.org",
        "@type": "CollectionPage",
        "@id": url + "#collection",
        "url": url,
        "name": name,
        "description": description,
        "inLanguage": "ko-KR",
        "isPartOf": {
            "@type": "WebSite",
            "@id": SITE_HOME + "#website",
            "url": SITE_HOME,
            "name": SITE_NAME,
        },
        "primaryImageOfPage": {
            "@type": "ImageObject",
            "url": OG_IMAGE,
            "width": 1200,
            "height": 630,
        },
        "datePublished": PUBLISHED_AT,
        "dateModified": date_modified or default_modified(path),
        "publisher": publisher_ld(),
        "mainEntity": {
            "@type": "ItemList",
            "name": name,
            "numberOfItems": len(list_items),
            "itemListElement": list_items,
        },
    }
    if about_name:
        d["about"] = {"@type": "Thing", "name": about_name}
    return d


def breadcrumb_ld(path, crumb_items):
    items = []
    for i, (label, href) in enumerate(crumb_items, start=1):
        # 2026-12-30 — href is None 은 현재 페이지. 폴더형 index(/guides/ 등)는
        # page_url 로 canonical(폴더 주소)과 맞춘다(예전에는 /guides/index.html 이 나옴).
        url = page_url(path) if href is None else (
            BASE + "/" if href == "../" else BASE + "/" + href.replace("../", "")
        )
        items.append({"@type": "ListItem", "position": i, "name": label, "item": url})
    return {"@context": "https://schema.org", "@type": "BreadcrumbList", "itemListElement": items}


# ------------------------------------------------------------------ 데이터
def load_data():
    src = (ROOT / "assets/js/data.js").read_text(encoding="utf-8")
    # KREAM 시세는 2026-12-11 에 assets/js/kream-data.js 로 분리했습니다(시세만 고쳐도
    # 세트·가이드·카드 페이지의 lastmod 가 통째로 밀리지 않게). 없으면 예전처럼 data.js 에서 찾습니다.
    kream_src = (ROOT / KREAM_DATA_JS).read_text(encoding="utf-8") if (ROOT / KREAM_DATA_JS).exists() else src
    cache = {}
    d = {
        "sets": extract(src, "SETS", cache),
        "channels": extract(src, "channels", cache),
        "weekday": extract(src, "weekdayGuide", cache),
        "faq": extract(src, "faq", cache),
        "facts": extract(src, "facts", cache),
        "shortcuts": extract(src, "shortcuts", cache),
        "pop": extract(src, "popTools", cache),
        "movers": extract(kream_src, "movers", cache) if kream_src is not src else extract(src, "kreamMovers", cache),
        "kream_checked": extract(kream_src, "checked", cache) if kream_src is not src else extract(src, "KREAM_CHECKED", cache),
        "new_releases": extract(src, "newReleases", cache),
        "toysrus": extract(src, "toysrusBranches", cache),
        "site": extract(src, "SITE", cache),
        "card_img": extract(src, "CARD_IMG", cache),
    }
    cfg = json.loads((ROOT / "assets/config/site-config.json").read_text(encoding="utf-8"))
    d["copy"] = cfg["copy"]
    return d


DATA = load_data()
SETS = DATA["sets"]
# 카드 한 장 단위 페이지(cards/*.html)의 모수 — 대표 카드만 실린 SETS[].cards 를 그대로 쓴다.
ALL_CARDS = [(s, c) for s in SETS for c in s.get("cards", [])]
CARD_IMG_IDS = set(DATA.get("card_img") or {})

# 카드 심층 분석(검색 수요 상위 30종) — assets/data/card-deep.json.
# 여기 있는 카드만 index, follow + sitemap 등재 + 카드 이미지(웹 압축·출처 표기)를 갖습니다.
# 나머지 카드 페이지는 noindex, follow 로 두고 sitemap.xml 에서 빼되 cards/index.html 의
# 링크와 내부 이동은 그대로 둡니다(robots.txt 로 /cards/ 를 막지 않는다는 원칙).
DEEP_FILE = ROOT / "assets/data/card-deep.json"
DEEP = json.loads(DEEP_FILE.read_text(encoding="utf-8")) if DEEP_FILE.exists() else {"cards": []}
DEEP_BY_ID = {c["id"]: c for c in DEEP.get("cards", [])}
DEEP_CHECKED = DEEP.get("checked") or "2026-12-10"
# 2026-12-30 — 심층 카드에 「수집·시세·보관 메모」를 붙인 날(card-deep.json updatedAt).
DEEP_UPDATED = DEEP.get("updatedAt") or DEEP_CHECKED
# 같은 이름으로 여러 사양·세트에 수록된 카드 묶음(예: 뮤 ex FUR / 뮤 ex SAR / 뮤 RGB).
NAMESAKES = {}
for _s, _c in ALL_CARDS:
    NAMESAKES.setdefault(_c["name"], []).append((_s, _c))

# 2026-12-11 확인: pokeconv.shop 은 배포가 멈춰 있습니다(Vercel 「Deployment Paused」·HTTP 402).
# 「매장 재고·위치를 확인하는 곳」 바로가기에서 빼되, data.js 의 shortcuts 는 다른 화면도 읽고
# 그 파일을 고치면 cards/sets/guides 의 sitemap lastmod 가 통째로 밀리므로 여기서만 걸러 냅니다.
# 다른 바로가기와 마찬가지로 그 URL 이 다시 열리면 이 집합에서 빼면 됩니다.
RETIRED_SHORTCUTS = {"pokeconv"}

GUIDES = [
    {
        "slug": "price-channels",
        "nav": "정가 구매처",
        "title": "포켓몬 카드 정가 구매처 비교 — 포켓몬스토어·SSG·G마켓·티씨지박스·마트·편의점",
        "short": "30th CELEBRATION 기준 6개 채널의 가격·배송비·구매 조건과 총액 계산",
    },
    {
        "slug": "cvs-stock",
        "nav": "편의점 재고·입고 요일",
        "title": "편의점 포켓몬 카드 재고 확인법 — GS25·CU·세븐일레븐·이마트24와 참고 입고 요일",
        "short": "4사 앱에서 재고를 확인하는 방법, 숫자의 의미, 채널별 참고 입고 요일",
    },
    {
        "slug": "market-pop",
        "nav": "시세·팝수 읽기",
        "title": "포켓몬 카드 시세·팝수 읽는 법 — KREAM 체결가와 PSA·BRG 팝 리포트",
        "short": "정가 대비 시세 계산, 슈링크·논슈링크 차이, 카드 번호로 팝수 조회하는 순서",
    },
    {
        "slug": "faq",
        "nav": "자주 묻는 질문",
        "title": "포켓몬 카드 자주 묻는 질문 — 정가·구성·추첨·미개봉·리셀 판단 기준",
        "short": "정가와 구성, 추첨 결제, 박스 수집 가능성, 재포장 구별 등 8문 8답",
    },
] + [
    # 2026-12-30 애드센스 반려(가치가 별로 없는 콘텐츠) 대응 — 신규 가이드 8편.
    # 본문·제목은 tools/content_guides.py 에 있고, 목록·푸터·sitemap 에는 여기 GUIDES 를 따른다.
    {k: g[k] for k in ("slug", "nav", "title", "short")} for g in EXTRA_GUIDES
]
GUIDES_BY_SLUG = {g["slug"]: g for g in GUIDES}
EXTRA_GUIDE_BY_SLUG = {g["slug"]: g for g in EXTRA_GUIDES}

# 세트 페이지 고유 해설 — assets/data/set-notes.json (2026-12-30).
_set_notes_path = ROOT / SET_NOTES_FILE
SET_NOTES = json.loads(_set_notes_path.read_text(encoding="utf-8")) if _set_notes_path.exists() else {}

# 매거진 — 인스타그램 @acewoni_ 카드뉴스·릴스를 웹 기사로 다시 정리한 아카이브 (2026-12-30).
_mag_path = ROOT / MAGAZINE_FILE
MAGAZINE_DOC = json.loads(_mag_path.read_text(encoding="utf-8")) if _mag_path.exists() else {"items": []}
MAGAZINE = MAGAZINE_DOC.get("items", [])
MAGAZINE_SORTED = sorted(MAGAZINE, key=lambda m: (m["date"], m["slug"]), reverse=True)
MAGAZINE_BY_SLUG = {m["slug"]: m for m in MAGAZINE}

# 소식 아카이브 — 발매·대회·이벤트를 1차 출처로 확인해 글로 남긴 정적 페이지.
# 글은 assets/data/news.json 에 적고, 이 스크립트가 news/index.html 과 news/{slug}.html 을 만든다.
NEWS_DOC = json.loads((ROOT / "assets/data/news.json").read_text(encoding="utf-8"))
NEWS = NEWS_DOC["items"]
NEWS_BY_SLUG = {n["slug"]: n for n in NEWS}
NEWS_SORTED = sorted(NEWS, key=lambda n: (n["date"], n["slug"]), reverse=True)


# ------------------------------------------------------------------ 세트 페이지
def set_fact_grid(s):
    box_cards = s["packsPerBox"] * s["cardsPerPack"]
    if s["id"] == "starter":
        rows = [
            ("발매일", s["release"]),
            ("상품 종류", "구축덱(스타터 세트)"),
            ("가격", won(s["packPrice"])),
            ("구성", "카드 60장 + 데미지 카운터·동전·플레이매트"),
            ("수록", s["total"]),
            ("시리즈", s["series"]),
        ]
    else:
        rows = [
            ("발매일", s["release"]),
            ("1팩 정가", f'{won(s["packPrice"])} <small>· {s["cardsPerPack"]}장</small>'),
            ("1박스 정가", f'{won(s["boxPrice"])} <small>· {s["packsPerBox"]}팩</small>'),
            ("박스 수록", f'{box_cards}장 <small>(팩당 {s["cardsPerPack"]}장)</small>'),
            ("총 카드", s["total"]),
            ("시리즈", s["series"]),
        ]
    cells = "".join(
        f'<div><span class="k">{e(k)}</span><span class="v">{v}</span></div>' for k, v in rows
    )
    return f'<div class="facts">{cells}</div>'


def price_section(s):
    out = ['<h2>정가와 현재 시세</h2>']
    if s["id"] == "starter":
        out.append(
            f'<p>구축덱이라 팩 단가 대신 세트 가격으로 비교합니다. 정가 {won(s["packPrice"])} 기준으로 '
            f'KREAM 한글판 최근 체결은 {won(s["kream"][0]["price"])}입니다.</p>'
        )
    else:
        out.append(
            f'<p>1팩 {won(s["packPrice"])}, 1박스({s["packsPerBox"]}팩) {won(s["boxPrice"])}이 정가 기준선입니다. '
            f'박스를 살 때 팩당 단가가 정가와 같은지(={won(s["packPrice"])})로 판단하면 리셀 프리미엄을 바로 알 수 있습니다.</p>'
        )
    rows = [
        f'<tr><td>공식 정가 · 박스</td><td class="num right">{won(s["boxPrice"] if s["id"] != "starter" else s["packPrice"])}</td><td class="num right">기준</td></tr>'
    ]
    for k in s.get("kream", []):
        rows.append(
            f'<tr><td>{e(k["label"])}</td><td class="num right">{won(k["price"])}</td>'
            f'<td class="num right">{pct(s["boxPrice"] if s["id"] != "starter" else s["packPrice"], k["price"])}</td></tr>'
        )
    for x in s.get("extra", []):
        rows.append(
            f'<tr><td>{e(x["label"])}<br><small style="color:var(--muted)">{e(x.get("note",""))}</small></td>'
            f'<td class="num right">{won(x["price"])}</td><td class="num right">—</td></tr>'
        )
    out.append(
        '<div class="table-scroll"><table><caption>미개봉 박스(구축덱은 세트) 기준 · 정가 대비 = 정가를 0%로 본 차이</caption>'
        '<thead><tr><th>채널</th><th class="num right">가격</th><th class="num right">정가 대비</th></tr></thead><tbody>'
        + "".join(rows)
        + "</tbody></table></div>"
    )
    out.append(
        '<p class="note">시세는 KREAM 한글판 공개 최근 체결가(확인 시점 기준)이고 배송비·수수료는 빠진 값입니다. '
        "박스를 뜯을지, 원하는 카드 1장을 싱글카드로 살지 계산할 때 이 표를 기준선으로 쓰세요.</p>"
    )
    return "".join(out)


def card_table(s):
    cards = s["cards"]
    hot_tags = {"fur", "mur", "bwr", "sar", "classic"}
    rows = []
    for c in cards:
        rarity = c.get("rarity", "")
        cls = ' class="chip hot"' if c.get("tag") in hot_tags else ' class="chip"'
        illus = c.get("illus")
        note = c.get("note", "")
        if illus:
            note = f'{note} <small style="color:var(--muted)">일러스트 {e(illus)}</small>'
        rows.append(
            "<tr>"
            f'<td class="num">{e(c.get("num") or "—")}</td>'
            f'<td><strong><a href="../cards/{c["id"]}.html">{e(c["name"])}</a></strong></td>'
            f'<td><span{cls}>{e(rarity)}</span></td>'
            f"<td>{note}</td>"
            "</tr>"
        )
    label = "대표 카드" if len(cards) < 15 else "수록 카드"
    return (
        f'<h2>{label} {len(cards)}종 정리</h2>'
        f'<p>{e(s.get("dexNote", ""))}</p>'
        '<div class="table-scroll"><table><caption>번호·이름·레어도·한 줄 설명 · 세트 전체 카드가 아니라 대표 카드만 실었습니다 · 카드 이름을 누르면 카드별 페이지로 이동합니다</caption>'
        '<thead><tr><th class="num">번호</th><th>카드</th><th>레어도</th><th>설명</th></tr></thead><tbody>'
        + "".join(rows)
        + "</tbody></table></div>"
        f'<p><a class="cta ghost" href="../cards/">카드 도감 {len(ALL_CARDS)}종에서 한 장씩 보기</a></p>'
    )


def set_page(s, idx):
    sid = s["id"]
    path = f"sets/{sid}.html"
    box_cards = s["packsPerBox"] * s["cardsPerPack"]
    if sid == "starter":
        desc = (
            f'{s["name"]} — {s["release"]} 발매, {won(s["packPrice"])}. 카드 60장 구성과 대표 카드, '
            f'KREAM 한글판 시세({won(s["kream"][0]["price"])})를 정리했습니다.'
        )
        title = f'{s["short"]} (스타터 세트) — 가격 {won(s["packPrice"])}·수록 카드 | {SITE_NAME}'
    else:
        desc = (
            f'{s["short"]}({s["code"]}) — {s["release"]} 발매, 1팩 {won(s["packPrice"])}·1박스 {won(s["boxPrice"])}, '
            f'{s["total"]}. 대표 카드 {len(s["cards"])}종의 레어도와 KREAM 한글판 시세({won(s["kream"][0]["price"])})를 한 페이지에 정리했습니다.'
        )
        title = f'{s["short"]} ({s["code"]}) 정가 {won(s["packPrice"])}·대표 카드 {len(s["cards"])}종 | {SITE_NAME}'

    siblings = [x for x in SETS if x["id"] != sid]
    # 같은 시리즈를 먼저, 그 안에서 최신 발매순
    siblings.sort(key=lambda x: (x["series"] == s["series"], x["release"]), reverse=True)
    rel_cards = "".join(
        f'<a class="card-link" href="{x["id"]}.html"><span class="t">{e(x["short"])} ({e(x["code"])})</span>'
        f'<span class="s">발매 {x["release"]} · 1팩 {won(x["packPrice"])} · KREAM {won(x["kream"][0]["price"])}</span></a>'
        for x in siblings[:3]
    )

    links = []
    if s.get("official"):
        links.append(f'<a class="cta" href="{e(s["official"])}" target="_blank" rel="noopener">공식 카드 목록 보기</a>')
    if s.get("extraLink"):
        links.append(
            f'<a class="cta ghost" href="{e(s["extraLink"]["url"])}" target="_blank" rel="noopener">{e(s["extraLink"]["label"])}</a>'
        )
    for k in s.get("kream", []):
        links.append(
            f'<a class="cta ghost" href="{e(k["url"])}" target="_blank" rel="noopener">{e(k["label"])} 시세</a>'
        )

    # 2026-12-30 — 세트 고유 해설(assets/data/set-notes.json). 세트마다 2~4문단.
    notes = (SET_NOTES.get("sets") or {}).get(sid) or {}
    notes_html = ""
    if notes.get("paras"):
        notes_html = (
            f'<h2>{e(notes.get("heading") or "이 세트의 수집 노트")}</h2>\n'
            + "\n".join(f"<p>{e(p)}</p>" for p in notes["paras"])
            + "\n"
        )

    body = f"""<h1>{e(s["name"])}<span class="code">{e(s["code"])}</span></h1>
<p class="lead">{e(s["summary"])}</p>
{set_fact_grid(s)}
<div class="panel">
  <h3 style="margin-top:4px">이 세트가 눈에 띄는 이유</h3>
  <p>{e(s["summary"])}</p>
  <p>{e(s.get("dexNote", ""))}</p>
  <p style="margin-bottom:12px">한국어판 기준 <strong>{e(s["total"])}</strong>{"" if sid == "starter" else f", 박스 1개에 {box_cards}장"}이 들어 있습니다.
  정가는 공식 페이지와 정가 구매처에서 같은 값이므로, 이 값보다 비싸게 부르는 곳은 배송비·구성 차이를 확인하세요.</p>
</div>
{price_section(s)}
{notes_html}{card_table(s)}
<h2>확인처와 바로가기</h2>
<p>가격·구성은 아래 공식 페이지에서 다시 확인하세요. 시세는 하루에도 바뀌므로 카드 1장 단가로 계산하는 편이 안전합니다.</p>
<p>{''.join(links)}</p>
<p><a class="cta ghost" href="../guides/price-channels.html">정가 구매처 비교 보기</a>
<a class="cta ghost" href="../guides/market-pop.html">시세·팝수 읽는 법</a>
<a class="cta ghost" href="../#home">홈에서 실시간 정가 보드</a></p>
<h2>함께 보는 확장팩</h2>
<div class="cards">{rel_cards}
<a class="card-link" href="./"><span class="t">확장팩 도감 전체</span><span class="s">9개 세트의 발매일·정가·시세를 한 표로</span></a></div>
<p class="note">이 페이지의 숫자는 공개 자료를 정리한 값이고, 리셀 시세는 확인 시점 기준입니다. 카드 수록 정보는 공식 카드 목록이 최종 기준입니다.</p>
"""
    ld = [
        breadcrumb_ld(path, [("포켓몬카드모아", "../"), ("확장팩 도감", "sets/"), (s["short"], None)]),
        collection_ld(
            path,
            f'{s["short"]} 확장팩 도감 — 정가·구성·대표 카드',
            desc,
            [
                {"@type": "ListItem", "position": i, "name": c["name"]}
                for i, c in enumerate(s["cards"], start=1)
            ],
            about_name=s["name"],
        ),
        article_ld(
            path,
            f'{s["short"]} 확장팩 정리 — 발매일·정가·대표 카드·시세',
            desc,
            section="확장팩 도감",
        ),
    ]
    return path, page(
        path,
        title,
        desc,
        [("포켓몬카드모아", "../"), ("확장팩 도감", "./"), (s["short"], None)],
        body,
        jsonld=ld,
    )


def sets_index_page():
    path = "sets/index.html"
    rows = []
    for s in SETS:
        box = s["boxPrice"] if s["id"] != "starter" else s["packPrice"]
        rows.append(
            "<tr>"
            f'<td><a href="{s["id"]}.html" aria-label="{e(s["short"])} 상세 페이지"><strong>{e(s["short"])}</strong></a><br>'
            f'<small style="color:var(--muted)">{e(s["code"])}</small></td>'
            f'<td class="num">{s["release"]}</td>'
            f'<td class="num">{e(s["total"])}</td>'
            f'<td class="num right">{won(s["packPrice"])}</td>'
            f'<td class="num right">{won(box)}</td>'
            f'<td class="num right">{won(s["kream"][0]["price"])}</td>'
            f'<td class="num right">{pct(box, s["kream"][0]["price"])}</td>'
            "</tr>"
        )
    cards = "".join(
        f'<a class="card-link" href="{s["id"]}.html"><span class="t">{e(s["short"])} ({e(s["code"])})</span>'
        f'<span class="s">{e(s["total"])} · 발매 {s["release"]} · 1팩 {won(s["packPrice"])}</span></a>'
        for s in SETS
    )
    # 2026-12-30 — 도감 목록 고유 해설(set-notes.json 의 index).
    _idx = SET_NOTES.get("index") or {}
    idx_html = ""
    if _idx.get("paras"):
        idx_html = (
            f'<h2>{e(_idx.get("heading") or "세트를 고를 때 먼저 보는 세 가지")}</h2>\n'
            + "\n".join(f"<p>{e(p)}</p>" for p in _idx["paras"])
            + "\n"
        )
    body = f"""<h1>포켓몬 카드 확장팩 도감 — 발매일·정가·시세 비교</h1>
<p class="lead">포켓몬카드모아가 정리한 9개 확장팩(30th CELEBRATION·어비스아이·블랙볼트·로켓단의 영광·열풍의 아레나·배틀 파트너즈·테라스탈 페스타 ex·초전 브레이커·스타터 세트)의 발매일, 팩·박스 정가, 수록 카드 수, KREAM 한글판 시세를 한 표에 모았습니다. 세트 이름을 누르면 대표 카드와 레어도, 세트별 특징을 볼 수 있습니다.</p>

<div class="panel">
  <h3 style="margin-top:4px">세트를 고르는 기준 세 가지</h3>
  <ol>
    <li><strong>정가 대비 시세</strong> — 박스 정가와 KREAM 체결가의 차이가 곧 프리미엄입니다. 정가보다 낮으면 뜯을 맛이 있고, 크게 붙었으면 원하는 카드만 싱글카드로 사는 편이 쌉니다.</li>
    <li><strong>수록 카드와 레어도</strong> — SAR·UR·BWR·MUR·FUR처럼 상위 레어도가 몇 종인지에 따라 박스 기대값이 달라집니다.</li>
    <li><strong>팩 구성</strong> — 1팩 5장·1박스 30팩인 세트와 1팩 7장·1박스 20팩인 세트는 팩당 단가가 다릅니다. 아래 표의 1팩 정가로 비교하세요.</li>
  </ol>
</div>

<h2>9개 세트 비교표</h2>
<div class="table-scroll"><table>
<caption>정가 대비 = 박스 정가를 0%로 본 KREAM 한글판 최근 체결 차이 · 좁은 화면에서는 표를 좌우로 넘겨 보세요</caption>
<thead><tr><th>세트</th><th class="num">발매일</th><th class="num">수록</th><th class="num right">1팩 정가</th><th class="num right">1박스 정가</th><th class="num right">KREAM</th><th class="num right">정가 대비</th></tr></thead>
<tbody>{''.join(rows)}</tbody></table></div>
<p class="note">스타터 세트는 팩이 아니라 카드 60장이 고정된 구축덱이라 ‘1박스 정가’ 칸에 세트 가격을 적었습니다.</p>

{idx_html}<h2>세트별 상세 페이지</h2>
<div class="cards">{cards}</div>

<h2>같이 보면 좋은 가이드</h2>
<div class="cards">
<a class="card-link" href="../guides/price-channels.html"><span class="t">정가 구매처 비교</span><span class="s">포켓몬스토어·SSG·G마켓·티씨지박스·마트·편의점</span></a>
<a class="card-link" href="../guides/cvs-stock.html"><span class="t">편의점 재고·입고 요일</span><span class="s">4사 앱에서 재고 확인하는 방법</span></a>
<a class="card-link" href="../guides/market-pop.html"><span class="t">시세·팝수 읽기</span><span class="s">KREAM 체결가와 PSA·BRG 팝 리포트</span></a>
<a class="card-link" href="../guides/faq.html"><span class="t">자주 묻는 질문</span><span class="s">정가·추첨·미개봉·리셀 판단</span></a>
</div>
<p><a class="cta" href="../#map">내 주변 편의점 재고 찾기</a><a class="cta ghost" href="../#guide">홈 도감·시세 탭</a></p>
"""
    ld = [
        breadcrumb_ld(path, [("포켓몬카드모아", "../"), ("확장팩 도감", None)]),
        collection_ld(
            path,
            "포켓몬 카드 확장팩 도감 — 발매일·정가·시세 비교",
            "포켓몬카드모아가 정리한 9개 확장팩의 발매일, 팩·박스 정가, 수록 카드 수, KREAM 한글판 시세 비교 목록입니다.",
            [
                {
                    "@type": "ListItem",
                    "position": i,
                    "name": s["name"],
                    "url": f"{BASE}/sets/{s['id']}.html",
                }
                for i, s in enumerate(SETS, start=1)
            ],
            about_name="포켓몬 카드 게임 확장팩",
        ),
    ]
    return path, page(
        path,
        f"포켓몬 카드 확장팩 도감 9종 — 발매일·정가·시세 비교 | {SITE_NAME}",
        "포켓몬 카드 확장팩 9종(30th CELEBRATION·어비스아이·블랙볼트·로켓단의 영광·열풍의 아레나·배틀 파트너즈·테라스탈 페스타 ex·초전 브레이커·스타터 세트)의 발매일, 1팩·1박스 정가, 수록 카드, KREAM 시세를 한 표로 비교합니다.",
        [("포켓몬카드모아", "../"), ("확장팩 도감", None)],
        body,
        jsonld=ld,
        og_type="website",
    )


# ------------------------------------------------------------------ 가이드 페이지
def _region_label(addr):
    """주소 첫 토막을 지역명으로 — 2026년 통합된 전남광주통합특별시는 짧게 광주로 적는다."""
    head = (addr or "").split(" ")[0]
    return "광주" if head.startswith("전남광주") else head


def guide_price():
    path = "guides/price-channels.html"
    ch = DATA["channels"]
    rows = "".join(
        f'<tr><td><strong>{e(c["name"])}</strong><br><small style="color:var(--muted)">{e(c["kindLabel"])} · {e(c["badge"])}</small></td>'
        f'<td class="num">{e(c["price"])}<br><small style="color:var(--muted)">{e(c["priceNote"])}</small></td>'
        f'<td><ul style="margin:0;padding-left:16px">{"".join(f"<li>{e(f)}</li>" for f in c["features"])}</ul></td>'
        "</tr>"
        for c in ch
    )
    def _channel_block(c):
        feats = "".join("<li>%s</li>" % e(f) for f in c["features"])
        links = "".join(
            '<a class="cta ghost" href="%s" target="_blank" rel="noopener">%s</a>'
            % (e(link["url"]), e(link["label"]))
            for link in c["links"]
        )
        return (
            '<h3>%s</h3><p><strong>%s</strong> · %s</p><ul>%s</ul>'
            '<p class="note">%s</p><p>%s</p>'
            % (e(c["name"]), e(c["price"]), e(c["priceNote"]), feats, e(c["tip"]), links)
        )

    detail = "".join(_channel_block(c) for c in ch)
    toys = DATA.get("toysrus") or []
    toy_rows = "".join(
        "<tr><td><strong>%s</strong></td><td>%s</td><td>%s</td><td>%s</td></tr>"
        % (
            _region_label(t.get("addr") or ""),
            e(t["name"]),
            e(t.get("place") or "—"),
            e(t.get("addr") or ""),
        )
        for t in toys
    )
    body = f"""<h1>포켓몬 카드 정가 구매처 비교 — 30th CELEBRATION 기준 6개 채널</h1>
<p class="lead">같은 박스라도 채널마다 배송비·판매 단위·추첨 조건이 다릅니다. 30th CELEBRATION(1팩 3,500원·1박스 70,000원)을 기준으로 포켓몬스토어, SSG, G마켓, 티씨지박스, 이마트·롯데마트 등 마트, 편의점 4사의 조건을 정리했습니다.</p>

<div class="panel">
  <h3 style="margin-top:4px">먼저 정가를 외우세요</h3>
  <p>30th CELEBRATION은 1팩 <strong>3,500원</strong>, 1박스(20팩) <strong>70,000원</strong>이 정가입니다. 1팩에 6장, 1박스에 120장이 들어갑니다. 이 두 숫자만 기억하면 어떤 채널이 비싼지 바로 판단할 수 있습니다.</p>
  <ul>
    <li>박스 73,000원 = 정가 + 배송비 3,000원 (정상)</li>
    <li>낱팩 4,000원 = 팩당 +500원 (편의점·카드샵에서 흔함)</li>
    <li>박스 76,000원 = +8.6% (2026-11 KREAM 미개봉 슈링크 시세 수준)</li>
  </ul>
</div>

<h2>6개 채널 한눈에</h2>
<div class="table-scroll"><table>
<caption>가격은 30th CELEBRATION 박스 1개 기준</caption>
<thead><tr><th>채널</th><th class="num">가격</th><th>조건</th></tr></thead>
<tbody>{rows}</tbody></table></div>

<h2>채널별 자세히</h2>
{detail}

<h2>토이저러스 매장 — 전국 {len(toys)}곳</h2>
<p>토이저러스는 롯데마트 계열이라 매장 목록·재고를 롯데마트 모바일 도와센터에서 같이 볼 수 있습니다. 아래는 도와센터 매장 목록(2026-11-26)과 카카오 장소 검색으로 주소·좌표를 확인한 전국 {len(toys)}곳입니다. 같은 건물에 롯데마트가 있으면 「동네에서 찾기」 지도에서 마커가 하나로 묶이고 매장 카드에 두 점포 재고가 나란히 나오며, 아울렛·몰처럼 롯데마트가 없는 건물은 토이저러스 단독 매장으로 표시됩니다.</p>
<div class="table-scroll"><table>
<caption>도와센터 매장 목록 기준 · 위치는 2026-11-26 확인</caption>
<thead><tr><th>지역</th><th>매장</th><th>같은 건물</th><th>주소</th></tr></thead>
<tbody>{toy_rows}</tbody></table></div>
<p class="note">매장은 생기거나 없어질 수 있고, 같은 건물 표기도 건물 사정에 따라 달라집니다. 방문 전 토이저러스·롯데마트 고객센터로 영업 여부를 확인하세요. 포켓몬 카드 재고는 「동네에서 찾기」 지도에서 점포별로 조회합니다.</p>

<h2>상황별로 고르는 법</h2>
<dl class="defs">
  <dt>박스를 정가로 사고 싶다면</dt>
  <dd>포켓몬스토어 추첨이 1순위입니다. 다만 응모가 끝난 회차는 기다려야 하므로, SSG·G마켓 공식인증샵에서 정가 70,000원 + 배송비 3,000원을 내는 편이 현실적입니다.</dd>
  <dt>오늘 바로 뜯고 싶다면</dt>
  <dd>편의점 낱팩과 이마트·롯데마트·토이저러스가 가장 빠릅니다. 낱팩은 팩당 단가가 정가보다 높으므로 몇 팩 살지 먼저 정하세요.</dd>
  <dt>원하는 카드 1장이 정해져 있다면</dt>
  <dd>박스보다 싱글카드가 쌉니다. 박스 1개 값(70,000원)으로 원하는 SAR 1장을 사는 계산을 먼저 해보고, 남는 예산으로 낱팩을 사는 쪽이 만족도가 높습니다.</dd>
</dl>

<h2>함께 보는 페이지</h2>
<div class="cards">
<a class="card-link" href="../sets/m6a.html"><span class="t">30th CELEBRATION 도감</span><span class="s">정가·구성·수록 카드 34종</span></a>
<a class="card-link" href="../guides/cvs-stock.html"><span class="t">편의점 재고·입고 요일</span><span class="s">GS25·CU·세븐일레븐·이마트24</span></a>
<a class="card-link" href="../guides/market-pop.html"><span class="t">시세·팝수 읽기</span><span class="s">KREAM 체결가와 PSA·BRG</span></a>
<a class="card-link" href="../sets/"><span class="t">확장팩 도감 전체</span><span class="s">9개 세트 정가·시세 비교</span></a>
</div>
<p><a class="cta" href="../#home">홈에서 정가 보드 보기</a><a class="cta ghost" href="../#map">내 주변 매장 찾기</a></p>
<p class="note">판매 조건·가격은 채널 사정에 따라 바뀝니다. 결제 전 장바구니 총액(배송비 포함)과 판매자명을 꼭 확인하세요.</p>
"""
    ld = [
        breadcrumb_ld(path, [("포켓몬카드모아", "../"), ("가이드", "guides/"), ("정가 구매처 비교", None)]),
        article_ld(
            path,
            "포켓몬 카드 정가 구매처 비교 — 30th CELEBRATION 기준 6개 채널",
            "30th CELEBRATION 기준 포켓몬스토어 추첨, SSG·G마켓 공식인증샵, 티씨지박스, 이마트·롯데마트 등 마트, 편의점의 가격·배송비·구매 조건과 총액 계산법입니다.",
            section="가이드",
        ),
    ]
    return path, page(
        path,
        f"포켓몬 카드 정가 구매처 비교 — 포켓몬스토어·SSG·G마켓·티씨지박스·마트·편의점 | {SITE_NAME}",
        "30th CELEBRATION(1팩 3,500원·1박스 70,000원) 기준으로 포켓몬스토어 추첨, SSG·G마켓 공식인증샵, 티씨지박스, 이마트·롯데마트 등 마트, 편의점의 가격·배송비·구매 조건과 총액 계산법을 비교합니다.",
        [("포켓몬카드모아", "../"), ("가이드", "./"), ("정가 구매처 비교", None)],
        body,
        jsonld=ld,
    )


def guide_cvs():
    path = "guides/cvs-stock.html"
    copy = DATA["copy"]
    wd = DATA["weekday"]
    wd_rows = "".join(
        f'<tr><td><strong>{e(w["day"])}</strong></td><td>{e(w["focus"])}</td><td>{e(w["place"])}</td><td>{e(w["detail"])}</td></tr>'
        for w in wd
    )
    arrival = [
        ("아트박스", copy["arrivalArtDays"]),
        ("세븐일레븐", copy["arrivalSevenDays"]),
        ("GS25 · 이마트", copy["arrivalMartDays"]),
        ("롯데마트", copy["arrivalLotteDays"]),
        ("공인 카드샵", copy["arrivalShopDays"]),
    ]
    arr_rows = "".join(f"<tr><td><strong>{e(n)}</strong></td><td>{e(d)}</td></tr>" for n, d in arrival)
    toys = DATA.get("toysrus") or []
    mart_rows = "".join(
        f"<tr><td><strong>{e(n)}</strong></td><td>{e(how)}</td><td>{e(shown)}</td></tr>"
        for n, how, shown in [
            (
                "이마트",
                "이마트 앱이 쓰는 점포 재고 API를 같은 방식으로 직접 조회",
                "카드 상품 9종의 점포별 수량·품절·수량 비공개·오늘 휴무",
            ),
            (
                "롯데마트",
                "롯데마트 모바일 도와센터(점포 전산)를 중계 서버로 조회",
                "점포별 포켓몬 상품 재고 — 카드(TCG) 상품이 있으면 이름·가격·수량, 없으면 ‘카드 상품 없음’",
            ),
            (
                "토이저러스",
                f"같은 도와센터(롯데마트 계열) 점포 전산 + 확인한 전국 {len(toys)}곳 좌표",
                "같은 건물에 롯데마트가 있으면 한 마커에 ‘토이저러스 함께’, 없으면 단독 매장으로 표시",
            ),
            (
                "홈플러스",
                "공개된 점포 재고 API 없음",
                "매장 위치만 — 방문 전 매장 고객센터로 확인",
            ),
        ]
    )
    sc = [s for s in DATA["shortcuts"] if s.get("id") not in RETIRED_SHORTCUTS]
    sc_cards = "".join(
        f'<a class="card-link" href="{e(s["url"])}" target="_blank" rel="noopener"><span class="t">{e(s["label"])}</span>'
        f'<span class="s">{e(s["desc"])}</span></a>'
        for s in sc
    )
    body = f"""<h1>편의점 포켓몬 카드 재고 확인법 — GS25·CU·세븐일레븐·이마트24</h1>
<p class="lead">편의점 재고는 본사 앱에서 매장별로 조회할 수 있습니다. 4사마다 조회 방식과 표시되는 정보가 다르고, 세븐일레븐은 정책상 재고를 제공하지 않습니다. 재고 숫자의 의미와 채널별 참고 입고 요일을 정리했습니다.</p>

<div class="panel">
  <h3 style="margin-top:4px">숫자를 읽는 법</h3>
  <ul>
    <li><strong>재고 있음 N개</strong> — 앱에서 확인된 실제 수량입니다. 조회 시점 기준이므로 방문 전 다시 확인하세요.</li>
    <li><strong>없음</strong> — 조회 결과 0으로 확인된 매장입니다. 품절과 같은 뜻입니다.</li>
    <li><strong>미조회</strong> — 응답을 받지 못한 매장입니다. 품절이 아니라 ‘아직 모른다’는 뜻이니 방문 전 전화로 확인하세요.</li>
  </ul>
  <p style="margin-bottom:12px">포켓몬카드모아는 추정·샘플 수량을 쓰지 않고, 편의점 앱에서 받은 실제 값만 표시합니다.</p>
</div>

<h2>4사별 조회 방식</h2>
<div class="table-scroll"><table>
<thead><tr><th>브랜드</th><th>확인 방법</th><th>표시되는 것</th></tr></thead>
<tbody>
<tr><td><strong>GS25</strong></td><td>우리동네GS 앱 → 상품 검색 → 매장 재고</td><td>매장별 실재고 수량</td></tr>
<tr><td><strong>CU</strong></td><td>포켓CU 앱 → 상품 → 재고 있는 매장</td><td>매장별 실재고 수량</td></tr>
<tr><td><strong>이마트24</strong></td><td>이마트24 앱에서 상품·매장 확인</td><td>재고·품절, 수량 비공개 매장은 ‘매장 문의’</td></tr>
<tr><td><strong>세븐일레븐</strong></td><td>매장 위치만 안내(재고 미지원)</td><td>재고 없음 — 방문 전 매장 전화</td></tr>
</tbody></table></div>
<p class="note">세븐일레븐은 정책상 재고 조회를 제공하지 않아 포켓몬카드모아도 <strong>매장 위치만</strong> 보여 줍니다. 이마트는 30주년 기념팩·어비스아이·인페르노X·닌자스피너·니힐제로·메가심포니아·메가브레이브·로켓단의 영광·열풍의 아레나 9종의 점포별 재고를 확인합니다.</p>

<h2>대형마트·토이저러스는 어떻게 확인하나</h2>
<div class="table-scroll"><table>
<thead><tr><th>채널</th><th>확인 방법</th><th>포켓몬카드모아 표시</th></tr></thead>
<tbody>{mart_rows}</tbody></table></div>
<p class="note">롯데마트·토이저러스는 로그인 없이 열리는 <strong>롯데마트 모바일 도와센터(점포 전산)</strong>를 중계 서버가 대신 읽어 점포별 재고를 보여 줍니다. 도와센터는 해외 IP를 막아 한국 네트워크 중계가 필요하고, 조회한 포켓몬 상품 중 카드(TCG) 상품이 없으면 ‘카드 상품 없음’과 함께 완구·문구 등 재고 수만 적습니다(2026-11-26 서울·경기 점포 실측 — 부스터 상품은 아직 없고 완구·카드용품만 있습니다). 토이저러스는 카카오 업종 검색(대형마트)에 잡히지 않아 <strong>확인한 전국 {len(toys)}곳 좌표</strong>로 표시하고, 롯데마트·롯데몰·아울렛 안에 있으면 같은 건물의 롯데마트 마커에 <strong>‘토이저러스 함께’</strong>로 묶어 하나의 매장 카드에서 두 점포 재고를 나란히 보여 줍니다.</p>

<h2>채널별 참고 입고 요일</h2>
<p>{e(copy["arrivalLead"])} 아래 요일은 현장 제보를 정리한 참고값입니다.</p>
<div class="table-scroll"><table>
<thead><tr><th>채널</th><th>참고 요일</th></tr></thead>
<tbody>{arr_rows}</tbody></table></div>
<p class="note">{e(copy["arrivalNote"])}</p>

<h2>요일별로 움직이는 법</h2>
<div class="table-scroll"><table>
<thead><tr><th>요일</th><th>노릴 곳</th><th>장소</th><th>요령</th></tr></thead>
<tbody>{wd_rows}</tbody></table></div>

<h2>공식 확인처 바로가기</h2>
<div class="cards">{sc_cards}</div>

<h2>함께 보는 페이지</h2>
<div class="cards">
<a class="card-link" href="../sets/m6a.html"><span class="t">30th CELEBRATION 도감</span><span class="s">정가·구성·대표 카드</span></a>
<a class="card-link" href="../guides/price-channels.html"><span class="t">정가 구매처 비교</span><span class="s">6개 채널 가격·배송비</span></a>
<a class="card-link" href="../guides/faq.html"><span class="t">자주 묻는 질문</span><span class="s">박스 판매·재고 표시 기준</span></a>
</div>
<p><a class="cta" href="../#map">내 주변 매장 재고 조회</a><a class="cta ghost" href="../#schedule">입고·발매 일정 보기</a></p>
<p class="note">재고·요일은 조회 시점과 매장 사정에 따라 달라집니다. 방문 전 각 사 앱과 매장 전화로 확인하세요.</p>
"""
    ld = [
        breadcrumb_ld(path, [("포켓몬카드모아", "../"), ("가이드", "guides/"), ("편의점 재고·입고 요일", None)]),
        article_ld(
            path,
            "편의점 포켓몬 카드 재고 확인법 — GS25·CU·세븐일레븐·이마트24",
            "GS25·CU·세븐일레븐·이마트24에서 포켓몬 카드 재고를 확인하는 방법과 재고 숫자의 의미, 채널별 참고 입고 요일입니다.",
            section="가이드",
        ),
    ]
    return path, page(
        path,
        f"편의점 포켓몬 카드 재고 확인법 — GS25·CU·세븐일레븐·이마트24 재고·입고 요일 | {SITE_NAME}",
        "GS25·CU·세븐일레븐·이마트24에서 포켓몬 카드 재고를 확인하는 방법과 재고 숫자의 의미(재고 있음·없음·미조회), 채널별 참고 입고 요일을 정리했습니다. 세븐일레븐은 정책상 재고를 제공하지 않습니다.",
        [("포켓몬카드모아", "../"), ("가이드", "./"), ("편의점 재고·입고 요일", None)],
        body,
        jsonld=ld,
    )


def guide_market():
    path = "guides/market-pop.html"
    movers = DATA["movers"]
    kc = DATA["kream_checked"]
    pop = DATA["pop"]
    def _mover_row(m):
        diff = m.get("diff")
        pct_v = m.get("pct")
        if pct_v is None:
            change = "—"
        else:
            sign = "+" if (diff or 0) > 0 else ""
            change = f"{sign}{pct_v}%"
        # KREAM 은 카드라도 옵션(등급·언어)마다 값이 따로 붙는다 — 가격 옆에 옵션과 체결일을 같이 적는다.
        # 상대 시간("7시간 전")은 쓰지 않는다(2026-12-11).
        prev_meta = " · ".join(x for x in (m.get("prevOpt") or "", m.get("prevWhen") or "") if x)
        last_meta = " · ".join(x for x in (m.get("lastOpt") or "", m.get("lastWhen") or "") if x)
        return (
            f'<tr><td class="num">{e(m.get("num") or "—")}</td>'
            f'<td><strong>{e(m["name"])}</strong><br><small style="color:var(--muted)">{e(m.get("set",""))} · {e(m.get("rarity",""))}</small></td>'
            f'<td class="num right">{won(m["prevPrice"])}<br><small style="color:var(--muted)">{e(prev_meta)}</small></td>'
            f'<td class="num right">{won(m["lastPrice"])}<br><small style="color:var(--muted)">{e(last_meta)}</small></td>'
            f'<td class="num right">{change}</td>'
            f'<td class="num right">{m.get("trades", 0)}건</td></tr>'
        )

    rows = "".join(_mover_row(m) for m in movers)
    body = f"""<h1>포켓몬 카드 시세·팝수 읽는 법 — KREAM 체결가와 PSA·BRG</h1>
<p class="lead">포켓몬 카드의 ‘현재 값’은 정가와 시세가 다릅니다. 정가는 공식 판매가, 시세는 실제 거래된 값입니다. 카드 1장을 살지 박스를 뜯을지 판단하려면 두 값을 나란히 놓고 봐야 합니다. 시세를 읽는 순서와 팝수(감정 등급별 매수) 조회 방법을 정리했습니다.</p>

<div class="panel">
  <h3 style="margin-top:4px">세 가지만 구분하면 됩니다</h3>
  <dl class="defs">
    <dt>정가</dt>
    <dd>제조사가 정한 판매가. 30th CELEBRATION은 1팩 3,500원·1박스 70,000원입니다. 이 값은 잘 바뀌지 않습니다.</dd>
    <dt>시세(체결가)</dt>
    <dd>KREAM처럼 거래가 기록되는 마켓에서 실제로 체결된 가격입니다. 같은 박스라도 <strong>슈링크(미개봉 비닐 유지)</strong>가 논슈링크보다 비쌉니다.</dd>
    <dt>팝수</dt>
    <dd>PSA·BRG 같은 감정사가 등급별로 몇 장을 감정했는지 센 숫자입니다. 팝수가 적은 카드는 같은 등급에서도 희소성이 높게 평가됩니다.</dd>
  </dl>
</div>

<h2>정가 대비 시세 계산</h2>
<p>박스 가격은 팩 수로 나눠 팩당 단가로 바꾸면 낱팩과 비교하기 쉽습니다.</p>
<ul>
  <li>박스 70,000원 ÷ 20팩 = <strong>팩당 3,500원</strong>(정가)</li>
  <li>슈링크 76,000원 ÷ 20팩 = 팩당 3,800원 (+8.6%)</li>
  <li>논슈링크 72,000원 ÷ 20팩 = 팩당 3,600원 (+2.9%)</li>
</ul>
<p>카드 1장이 목표라면 박스 대신 싱글카드 가격과 비교하세요. 박스 1개 값으로 원하는 SAR 1장이 산다면 싱글카드가 합리적입니다.</p>

<h2>KREAM에서 최근에 많이 움직인 카드</h2>
<div class="table-scroll"><table>
<caption>{e(kc["label"])} · 확인 {e(kc["date"])} {e(kc["time"])} · 같은 옵션의 최근 두 체결 비교</caption>
<thead><tr><th class="num">번호</th><th>카드</th><th class="num right">직전</th><th class="num right">최근</th><th class="num right">변동</th><th class="num right">거래</th></tr></thead>
<tbody>{rows}</tbody></table></div>
<p class="note">KREAM 화면의 ‘시세’는 최근 체결값이고, 실제 구매가는 배송비·수수료가 더해집니다. 같은 카드라도 한글판·일본판·영문판이 따로 거래되니 판본을 확인하세요. 가격 옆에 적힌 것이 그 체결의 옵션(등급·언어)과 체결일입니다 — 예전처럼 “7시간 전” 같은 상대 시간은 스냅숏이 멈춘 뒤에도 최신처럼 읽혀서 쓰지 않고, 확인 시점 기준 날짜로 적습니다. 같은 옵션의 직전 체결이 공개 목록에 없는 카드는 변동률을 비워 두었습니다(서로 다른 등급을 같은 선으로 비교하지 않기 위해서입니다).</p>

<h2>카드 번호로 팝수 조회하기</h2>
<p>{e(pop["note"])}</p>
<ol>
  <li>카드 아래쪽의 <strong>번호(예: 126/103)</strong>와 세트 이름을 확인합니다.</li>
  <li>PSA Pop Report에서 세트·카드 번호로 검색해 등급별 감정 수량을 봅니다.</li>
  <li>BRG 팝 리포트에서 국내 감정(BRG) 등급별 수량을 함께 봅니다.</li>
  <li>같은 카드의 KREAM 체결가와 비교해, 팝수가 적은데 가격이 낮게 형성됐는지 확인합니다.</li>
</ol>
<div class="cards">
<a class="card-link" href="{e(pop["psa"]["url"])}" target="_blank" rel="noopener"><span class="t">{e(pop["psa"]["label"])}</span><span class="s">공식 팝 리포트 검색</span></a>
<a class="card-link" href="{e(pop["brg"]["url"])}" target="_blank" rel="noopener"><span class="t">{e(pop["brg"]["label"])}</span><span class="s">BRG 등급별 감정 수량</span></a>
<a class="card-link" href="{e(pop["pricecharting"])}" target="_blank" rel="noopener"><span class="t">PriceCharting</span><span class="s">해외 판본 시세 참고</span></a>
</div>

<h2>미개봉 박스를 살 때 확인할 것</h2>
<ul>
  <li>박스 외부 비닐(슈링크)이 원형이고 접힘선이 자연스러운지</li>
  <li>비닐 이중 포장, 테이프 자국, 모서리 눌림 등 재포장 흔적이 없는지</li>
  <li>판매자 평가와 반품 조건, 개봉 후 교환 불가 여부</li>
  <li>한글판·일본판·영문판 중 무엇인지(가격과 수집 수요가 다릅니다)</li>
</ul>

<h2>함께 보는 페이지</h2>
<div class="cards">
<a class="card-link" href="../sets/m6a.html"><span class="t">30th CELEBRATION 도감</span><span class="s">FUR·SAR·AR 수록 카드</span></a>
<a class="card-link" href="../sets/"><span class="t">확장팩 도감 전체</span><span class="s">9개 세트 정가·시세 비교</span></a>
<a class="card-link" href="../guides/price-channels.html"><span class="t">정가 구매처 비교</span><span class="s">정가로 사는 6개 채널</span></a>
<a class="card-link" href="../guides/faq.html"><span class="t">자주 묻는 질문</span><span class="s">리셀가 판단·미개봉 구별</span></a>
</div>
<p><a class="cta" href="../#trends">홈 팝수 조회 탭</a><a class="cta ghost" href="{e(kc["collection"])}" target="_blank" rel="noopener">KREAM 한글판 시세 모음</a></p>
<p class="note">시세·팝수는 확인 시점 기준입니다. 투자 판단의 근거로 쓰기 전에 공식 사이트에서 다시 확인하세요.</p>
"""
    ld = [
        breadcrumb_ld(path, [("포켓몬카드모아", "../"), ("가이드", "guides/"), ("시세·팝수 읽기", None)]),
        article_ld(
            path,
            "포켓몬 카드 시세·팝수 읽는 법 — KREAM 체결가와 PSA·BRG 팝 리포트",
            "포켓몬 카드 정가와 시세의 차이, KREAM 슈링크·논슈링크 체결가 읽는 법, 박스 가격을 팩당 단가로 바꾸는 계산, 카드 번호로 팝수를 조회하는 순서입니다.",
            section="가이드",
            # 시세 표는 kream-data.js 의 확인 시각을 그대로 쓴다(다른 가이드의 GUIDE_UPDATED 와 달리 매주 바뀜).
            date_modified=kc.get("date", GUIDE_UPDATED[:10]) + "T" + kc.get("time", "09:00") + ":00+09:00",
        ),
    ]
    return path, page(
        path,
        f"포켓몬 카드 시세·팝수 읽는 법 — KREAM 체결가·PSA·BRG 팝 리포트 | {SITE_NAME}",
        "포켓몬 카드 정가와 시세의 차이, KREAM 슈링크·논슈링크 체결가 읽는 법, 박스 가격을 팩당 단가로 바꾸는 계산, 카드 번호로 PSA·BRG 팝수를 조회하는 순서를 정리했습니다.",
        [("포켓몬카드모아", "../"), ("가이드", "./"), ("시세·팝수 읽기", None)],
        body,
        jsonld=ld,
    )


# 2026-12-16 애드센스 보완 — FAQ 문답 문구 교체분(본문·JSON-LD 에 같이 적용됩니다).
#  ① 재고 안내: 홈('GS25·CU·이마트24 조회, 세븐일레븐은 매장 위치만')과 같은 표기로.
#  ② 리셀가: KREAM 확인일을 데이터셋별로 밝힙니다 — 미개봉 박스 즉시구매는 2026-11-17,
#     카드별 최근 체결은 kream-data.js 의 checked.date 를 그대로 씁니다(시세·팝수 가이드의 표와 같은 날).
#     두 값을 한 날짜로 적으면 11-17 에 확인한 박스 값을 카드 체결 확인일로 속이게 됩니다.
KREAM_CARD_CHECKED = (DATA.get("kream_checked") or {}).get("date") or "2026-12-11"
FAQ_ANSWER_FIXES = {
    "포켓몬카드모아에 보이는 재고는 실제인가요?": (
        "매장 위치·이름은 카카오맵 실제 장소 데이터입니다. 재고는 GS25·CU·이마트24 앱에서 "
        "조회한 실제 수량만 표시하고, 세븐일레븐은 정책상 재고를 제공하지 않아 매장 위치만 "
        "안내합니다. 재고가 0으로 확인되면 「없음」, 수량을 받지 못한 매장은 「미조회」로 "
        "표시합니다. 샘플·추정 수량은 쓰지 않습니다. 조회 시점 기준이므로 방문 전에는 "
        "각 편의점 공식 앱과 매장 전화로 확인하세요."
    ),
    "리셀가는 어느 정도면 비싼 건가요?": (
        "정가 기준으로 계산하세요. 박스 70,000원은 팩당 3,500원입니다. KREAM 미개봉 박스 "
        "즉시구매가는 슈링크 76,000원(팩당 3,800원, +9%), 논슈링크 72,000원(팩당 3,600원, +3%)이고 "
        "배송비는 별도입니다(2026-11-17 확인). 카드 한 장의 최근 체결가는 "
        f"{KREAM_CARD_CHECKED} 확인 값을 "
        "시세·팝수 가이드에 따로 정리해 두었습니다. 배송비를 더한 박스 총액은 정가보다 약 7~16% "
        "높습니다. 가이드 탭의 계산기에 금액을 넣으면 바로 환산됩니다."
    ),
}


def guide_faq():
    path = "guides/faq.html"
    # 2026-12-16 애드센스 보완(#749·#760): FAQ만 재고를 '이마트24·CU·세븐일레븐 실시간 조회'로
    # 적어 홈('GS25·CU·이마트24 조회, 세븐일레븐은 매장 위치만')과 어긋났습니다. 홈과 같은 표기로
    # 바로잡습니다. 이 문답의 정본은 data.js 의 faq 이지만, data.js 는 카드·세트·가이드의 lastmod
    # 내용 출처라 한 줄만 고쳐도 47개 URL 의 lastmod 가 통째로 밀립니다. 그래서 문구만 여기서 바꿉니다.
    # (다음에 FAQ를 data.js 밖 assets/data/faq.json 으로 옮길 때 정본을 하나로 합치면 됩니다.)
    faq = [
        {**q, "a": FAQ_ANSWER_FIXES.get(q["q"], q["a"])}
        for q in DATA["faq"]
    ]
    facts = DATA["facts"]
    items = "".join(
        f"<details class=\"qa\"{' open' if i < 2 else ''}><summary>{e(q['q'])}</summary><p>{e(q['a'])}</p></details>"
        for i, q in enumerate(faq)
    )
    src = "".join(
        f'<li>{e(f["label"])} — {e(f["text"])} <a href="{e(f["url"])}" target="_blank" rel="noopener">출처</a></li>'
        for f in facts
    )
    body = f"""<h1>포켓몬 카드 자주 묻는 질문 8가지 — 정가·구성·추첨·리셀</h1>
<p class="lead">30th CELEBRATION을 중심으로 정가와 구성, 편의점 구매, 재고 표시 기준, 추첨 결제, 박스 수집, 미개봉 구별, 리셀가 판단에 대해 가장 많이 나오는 질문을 모았습니다.</p>
{items}

<h2>정가·구성 요약</h2>
<div class="table-scroll"><table>
<thead><tr><th>항목</th><th>값</th></tr></thead>
<tbody>
<tr><td>1팩 정가</td><td>3,500원 · 카드 6장</td></tr>
<tr><td>1박스 정가</td><td>70,000원 · 20팩 · 120장</td></tr>
<tr><td>세트 수록</td><td>176종(기본 103종)</td></tr>
<tr><td>확정 봉입</td><td>팩마다 30주년 피카츄 1장 + 기본 에너지 1장</td></tr>
<tr><td>피카츄 30종</td><td>017~046번 · 30명의 일러스트레이터</td></tr>
<tr><td>KREAM 미개봉</td><td>슈링크 76,000원 · 논슈링크 72,000원 (박스 {KREAM_CHECKED} 확인)</td></tr>
</tbody></table></div>
<p class="note">KREAM 확인일은 값마다 다릅니다 — 미개봉 박스 즉시구매가는 {KREAM_CHECKED}, 카드별 최근 체결가는 {KREAM_CARD_CHECKED}(시세·팝수 가이드의 표)에 확인한 값입니다.</p>

<h2>이 답의 근거</h2>
<ul>{src}</ul>

<h2>함께 보는 페이지</h2>
<div class="cards">
<a class="card-link" href="../sets/m6a.html"><span class="t">30th CELEBRATION 도감</span><span class="s">수록 카드·레어도·정가</span></a>
<a class="card-link" href="../guides/price-channels.html"><span class="t">정가 구매처 비교</span><span class="s">6개 채널 조건과 총액</span></a>
<a class="card-link" href="../guides/cvs-stock.html"><span class="t">편의점 재고·입고 요일</span><span class="s">재고 숫자의 의미</span></a>
<a class="card-link" href="../guides/market-pop.html"><span class="t">시세·팝수 읽기</span><span class="s">리셀가 판단 기준</span></a>
</div>
<p><a class="cta" href="../#home">홈에서 정가 보드 보기</a><a class="cta ghost" href="../#guide">수록 카드 검색</a></p>
"""
    ld = [
        breadcrumb_ld(path, [("포켓몬카드모아", "../"), ("가이드", "guides/"), ("자주 묻는 질문", None)]),
        {
            "@context": "https://schema.org",
            "@type": "FAQPage",
            "inLanguage": "ko",
            # 2026-12-16 애드센스 보완 — 이 페이지의 문답을 마지막으로 고친 날.
            "dateModified": FAQ_UPDATED,
            "mainEntity": [
                {
                    "@type": "Question",
                    "name": q["q"],
                    "acceptedAnswer": {"@type": "Answer", "text": q["a"]},
                }
                for q in faq
            ],
        },
    ]
    return path, page(
        path,
        f"포켓몬 카드 자주 묻는 질문 8가지 — 정가·구성·추첨·미개봉·리셀 | {SITE_NAME}",
        "30th CELEBRATION 정가(1팩 3,500원·1박스 70,000원)와 구성, 편의점 박스 판매, 재고 표시 기준, 포켓몬스토어 추첨 결제 기한, 박스로 피카츄 30종 수집 가능성, 미개봉 구별, 리셀가 판단 기준을 정리했습니다.",
        [("포켓몬카드모아", "../"), ("가이드", "./"), ("자주 묻는 질문", None)],
        body,
        jsonld=ld,
    )


def guide_extra(g):
    """추가 가이드(tools/content_guides.py) 한 편을 페이지로 만듭니다."""
    slug = g["slug"]
    path = f"guides/{slug}.html"
    title = f"{g['title']} | {SITE_NAME}"
    # 화면 브레드크럼의 「./」는 guides/ 폴더 기준 상대주소라 그대로 JSON-LD 에 쓰면
    # https://pokemoa.co.kr/./ 가 된다(2026-12-30 수정). 구조화 데이터에는 정본 주소를 쓴다.
    crumbs = [("포켓몬카드모아", "../"), ("가이드", "./"), (g["nav"], None)]
    crumbs_ld = [("포켓몬카드모아", "../"), ("가이드", "guides/"), (g["nav"], None)]
    ld = [
        breadcrumb_ld(path, crumbs_ld),
        article_ld(path, g["h1"], g["desc"], section="가이드", date_modified=GUIDES_UPDATED),
    ]
    # 2026-12-30 — 신규 가이드가 본문 제목(<h1>) 없이 <p class="lead"> 로 시작하던 결함 수정.
    body = f'<h1>{e(g["h1"])}</h1>\n' + g["body"]
    return path, page(path, title, g["desc"], crumbs, body, jsonld=ld)


def guides_index_page():
    path = "guides/index.html"
    cards = "".join(
        f'<a class="card-link" href="./{g["slug"]}.html"><span class="t">{e(g["nav"])}</span><span class="s">{e(g["short"])}</span></a>'
        for g in GUIDES
    )
    body = f"""<h1>포켓몬 카드 가이드 — 정가·재고·시세·수집을 판단하는 기준</h1>
<p class="lead">포켓몬카드모아가 정리한 가이드 {len(GUIDES)}편입니다. 정가로 사는 법과 편의점 재고 확인, 시세·팝 리포트 읽기, 자주 묻는 질문뿐 아니라 처음 시작하는 분을 위한 초보 수집 가이드, 카드 보관법, 그레이딩 비교, 구매 채널 비교, 가품·리실 구별, 레어도·번호 읽기까지 한곳에 모았습니다. 30th CELEBRATION을 기준으로 쓰였지만 다른 확장팩에도 같은 기준을 적용할 수 있습니다.</p>
<div class="cards">{cards}</div>

<h2>먼저 읽을 세 줄</h2>
<ul>
  <li><strong>정가는 1팩 3,500원·1박스 70,000원</strong> — 이 값보다 비싸면 배송비인지 프리미엄인지 확인하세요.</li>
  <li><strong>재고는 앱 조회값</strong> — 없음은 품절, 미조회는 ‘모른다’입니다. 세븐일레븐은 재고를 제공하지 않습니다.</li>
  <li><strong>시세는 체결가</strong> — 슈링크·논슈링크, 판본(한글판·일본판·영문판)을 구분해 비교하세요.</li>
</ul>

<h2>확장팩 도감·일정·매거진</h2>
<p>세트별 발매일·정가·수록 카드·시세는 도감에서, 포켓몬 GO·콜라보·카드 대회 일정은 이벤트 캘린더에서, 인스타그램 카드뉴스·릴스는 매거진에서 볼 수 있습니다.</p>
<p><a class="cta" href="../sets/">확장팩 도감 전체 보기</a><a class="cta ghost" href="../calendar.html">이벤트 캘린더</a><a class="cta ghost" href="../magazine/">매거진</a><a class="cta ghost" href="../">포켓몬카드모아 홈</a></p>
"""
    ld = [
        breadcrumb_ld(path, [("포켓몬카드모아", "../"), ("가이드", None)]),
        collection_ld(
            path,
            "포켓몬 카드 가이드 — 정가·재고·시세·FAQ",
            "포켓몬 카드 정가 구매처 비교, 편의점 4사 재고·입고 요일 확인법, KREAM 시세와 팝수 읽는 법, 자주 묻는 질문, 초보 수집 가이드, 카드 보관법, 그레이딩 비교, 구매 채널 비교, 가품·리실 구별, 레어도·번호 읽기를 한곳에 모은 가이드 목록입니다.",
            [
                {
                    "@type": "ListItem",
                    "position": i,
                    "name": g["nav"],
                    "url": f"{BASE}/guides/{g['slug']}.html",
                }
                for i, g in enumerate(GUIDES, start=1)
            ],
            about_name="포켓몬 카드 구매·시세 가이드",
        ),
    ]
    return path, page(
        path,
        f"포켓몬 카드 가이드 — 정가 구매처·초보 수집·보관·그레이딩·시세·FAQ | {SITE_NAME}",
        "포켓몬 카드 정가 구매처 비교, 편의점 4사 재고·입고 요일 확인법, KREAM 시세와 PSA·BRG 팝수 읽는 법, 자주 묻는 질문, 초보 수집 가이드, 카드 보관법, 그레이딩 비교, 구매 채널 비교, 가품·리실 구별, 레어도·번호 읽기를 한곳에 모은 가이드 목록입니다.",
        [("포켓몬카드모아", "../"), ("가이드", None)],
        body,
        jsonld=ld,
        og_type="website",
    )


# ------------------------------------------------------------------ 사이트 소개
def about_page():
    """심사·이용자 모두가 보는 사이트 정체성 페이지 — 무엇을, 어떤 자료로, 어떤 원칙으로 쓰는지."""
    path = "about.html"
    src_rows = "".join(
        f'<tr><td>{e(f["label"])}</td><td>{e(f["text"])}</td>'
        f'<td><a href="{e(f["url"])}" target="_blank" rel="noopener">출처 열기</a></td></tr>'
        for f in DATA.get("facts") or []
    )
    shop_rows = "".join(
        f'<tr><td>{e(x["label"])}</td><td>{e(x["desc"])}</td>'
        f'<td><a href="{e(x["url"])}" target="_blank" rel="noopener">열기</a></td></tr>'
        for x in DATA.get("shortcuts") or []
        if x.get("id") not in RETIRED_SHORTCUTS
    )
    desc = (
        f"{SITE_NAME}는 포켓몬 카드의 정가·구성·수록 카드·주변 매장 재고를 공개 자료로 정리하는 비공식 정보 사이트입니다. "
        "운영자 소개와 데이터 출처, 업데이트 주기, 검수 절차, 면책 기준, 문의처를 안내합니다."
    )
    body = f"""<h1>사이트 소개</h1>
<p class="lead">{SITE_NAME}는 포켓몬 카드를 살 때 필요한 숫자를 한자리에 모으는 비공식 정보 사이트입니다. 카드를 팔지 않고, 공개된 자료를 정리해 비교할 수 있게 합니다.</p>
<p class="byline">운영 {BUSINESS['name']} · 대표 {BUSINESS['ceo']} · 사업자등록번호 {BUSINESS['reg_no']} · 최종 수정: {OPERATOR['updated_ko']}</p>
<div class="panel">
  <h3 style="margin-top:4px">무엇을 하는 사이트인가</h3>
  <p>확장팩별 정가(1팩·1박스)와 수록 카드, KREAM 한글판 리셀 시세, 편의점 4사(GS25·CU·세븐일레븐·이마트24)의 조회 가능한 재고를 한 화면에 모아 보여 줍니다. 정가와 리셀가가 얼마나 벌어졌는지, 지금 사는 게 나은지 기다리는 게 나은지 스스로 판단할 기준을 만드는 것이 목적입니다.</p>
  <p>확장팩 도감 {len(SETS)}세트와 카드 도감 {len(ALL_CARDS)}종, 가이드 {len(GUIDES)}편, 소식 아카이브 {len(NEWS)}편, 매거진 {len(MAGAZINE)}편은 앱 화면 밖에서도 검색으로 찾아올 수 있도록 정적 페이지로 따로 만들었습니다. 이벤트 캘린더에는 포켓몬 GO·공식 콜라보·카드 대회·신제품 일정을 모았습니다. 카드 도감은 세트마다 확인된 대표 카드만 실었고, 카드 번호·레어도는 공식 카드 목록과 대조해 표기했습니다.</p>
  <p>{SITE_NAME}는 포켓몬·포켓몬코리아와 무관합니다. '포켓몬', '포켓몬 카드 게임' 등 명칭과 카드 이미지의 권리는 각 권리자에게 있습니다.</p>
</div>
<h2 id="operator">운영자 소개</h2>
<p>포켓몬카드모아는 <strong>{BUSINESS['ceo']}</strong>(상호 <strong>{BUSINESS['name']}</strong>, 활동명 <strong>{OPERATOR['name']}</strong> · {OPERATOR['handle']})가 혼자 운영하는 사이트입니다. 포켓몬 카드를 직접 모으면서 새 세트가 나올 때마다 1팩·1박스 정가와 KREAM 한글판 리셀 시세를 확인해 왔고, 그때 확인한 값과 판단 기준을 이 사이트에 정리합니다. 카드샵·편의점·포켓몬스토어의 판매 조건이 서로 달라 생기는 혼동을 줄이는 것이 목적입니다.</p>
<p>사이트 밖에서는 같은 내용을 다음 채널에 먼저 올립니다. 사이트에 없는 최근 사진·현장 사진은 이 채널들에 있습니다.</p>
<dl class="defs">
  <dt>인스타그램 {OPERATOR['handle']}</dt>
  <dd>포켓몬 카드 신제품·콜라보·포켓몬 GO 소식을 카드뉴스와 릴스로 정리합니다. <a href="{OPERATOR['instagram']}" target="_blank" rel="noopener me">인스타그램에서 보기</a></dd>
  <dt>네이버 블로그 y__woni</dt>
  <dd>카드 구매·보관처럼 글로 길게 남겨야 하는 내용을 올립니다. <a href="{OPERATOR['blog']}" target="_blank" rel="noopener me">블로그에서 보기</a></dd>
  <dt>문의 메일</dt>
  <dd><a href="mailto:{OPERATOR['email']}">{OPERATOR['email']}</a> — 정정 요청·제보는 이 주소로 받습니다.</dd>
</dl>
<p>카드를 대신 사 주거나 되팔지 않고, 재고를 예약해 두지도 않습니다. 사이트에 적힌 숫자는 확인 시점의 공개 자료이고, 구매 판단은 이용자에게 있습니다.</p>
<p class="note"><strong>사업자 정보</strong> — {business_line()} (포켓몬카드모아는 상품을 직접 판매·배송하지 않는 정보 안내 사이트입니다)</p>
<h2>자료의 출처</h2>
<p>가격·일정·구성은 아래 공개 자료를 기준으로 정리합니다. 숫자는 확인 시점을 함께 적고, 확인되지 않은 값은 비워 두거나 '미확인'으로 표시합니다.</p>
<div class="table-scroll"><table><caption>30th CELEBRATION 기준 정가·일정·시세 항목의 출처 — 세트가 바뀌면 data.js의 facts를 고쳐 다시 생성합니다</caption>
<thead><tr><th>항목</th><th>근거</th><th>링크</th></tr></thead><tbody>{src_rows}</tbody></table></div>
<div class="table-scroll"><table><caption>매장 재고·위치를 확인하는 곳</caption>
<thead><tr><th>서비스</th><th>쓰임</th><th>링크</th></tr></thead><tbody>{shop_rows}</tbody></table></div>
<h2>편집 원칙</h2>
<dl class="defs">
  <dt>추정값을 실제 재고처럼 쓰지 않습니다</dt>
  <dd>편의점 재고는 각 사 앱에서 실제로 조회된 수량만 표시합니다. 수량이 0으로 확인되면 '없음', 응답을 받지 못하면 '미조회'로 나눠 적습니다.</dd>
  <dt>확인 시점을 밝힙니다</dt>
  <dd>리셀 시세는 확인 날짜를 함께 적습니다. 시세는 하루에도 바뀌므로, 구매 직전에 원문 링크에서 다시 확인하는 것을 전제로 정리했습니다.</dd>
  <dt>공식 자료와 다르면 공식이 우선입니다</dt>
  <dd>카드 번호·레어도·수록 정보는 공식 카드 목록이 최종 기준입니다. 이 사이트의 표기가 공식과 다르면 알려 주시면 바로 고칩니다.</dd>
  <dt>광고와 정보를 구분합니다</dt>
  <dd>Google AdSense·쿠팡 파트너스 등 제휴 수수료를 받을 수 있지만, 정리한 가격·수치는 제휴 여부와 무관하게 공개 자료를 그대로 적습니다. 광고비를 받고 특정 판매처를 추천하지 않습니다.</dd>
  <dt>소식은 확인한 날짜와 함께 남깁니다</dt>
  <dd><a href="news/">소식 아카이브</a>의 글은 포켓몬코리아·포켓몬 카드 게임·포켓몬 GO의 공식 공지와 보도를 확인해 적습니다. 지난 일정도 지우지 않고 날짜를 그대로 두어, 다음 시즌을 준비할 때 비교할 수 있게 합니다.</dd>
</dl>
<h2 id="updates">업데이트 주기 — 언제 무엇이 바뀌나</h2>
<p>{SITE_NAME}의 숫자는 한 번 적고 끝내지 않고, 공식 자료가 바뀔 때마다 다시 확인해 고칩니다. 갱신은 사람이 공식 페이지를 확인하는 작업과 빌드 스크립트(<code>tools/build-static.py</code>)가 정적 페이지를 다시 만드는 작업으로 나뉩니다.</p>
<div class="table-scroll"><table>
<caption>항목별 업데이트 주기 — 날짜는 마지막으로 확인한 시점 기준</caption>
<thead><tr><th>무엇</th><th>언제 갱신하나</th><th>어떻게</th></tr></thead>
<tbody>
<tr><td><strong>카드 소식·포켓몬 GO 일정·공식 콜라보</strong></td><td>매일 아침 공식 소스 점검</td><td>포켓몬코리아·포켓몬 카드 게임·포켓몬 GO 공지와 보도를 확인해 데이터를 고치고, 이벤트 캘린더와 소식 아카이브를 다시 만듭니다.</td></tr>
<tr><td><strong>KREAM 박스 시세</strong></td><td>매주 월요일 (주간 시세 루틴)</td><td>KREAM 상품 페이지의 최근 체결 내역을 직접 확인해 값을 바꿉니다. 마지막 확인일은 시세 표에 적습니다(박스 2026-11-17 · 카드 2026-12-28).</td></tr>
<tr><td><strong>카드 번호·레어도·기술</strong></td><td>심층 카드 30종을 공식 카드 DB에서 확인하고, 확인일을 적습니다</td><td>포켓몬 카드 게임 공식 카드 DB(pokemoncard.co.kr) 원문과 대조합니다(2026-12-10 확인).</td></tr>
<tr><td><strong>정가·구성</strong></td><td>새 세트 발매 공지가 올라올 때</td><td>공식 제품 페이지의 1팩·1박스 가격, 팩당 장수, 총 수록 종수를 그대로 옮깁니다.</td></tr>
<tr><td><strong>가이드·매거진</strong></td><td>내용을 고치거나 새 글을 올린 날</td><td>가이드는 생성기 안에 본문을 직접 쓰고, 매거진은 인스타그램 @acewoni_ 카드뉴스·릴스를 웹 기사로 다시 정리해 올립니다.</td></tr>
</tbody></table></div>

<h2 id="standards">시세·수치의 기준</h2>
<dl class="defs">
  <dt>정가</dt>
  <dd>제조사·공식 판매처가 정한 가격입니다. 30th CELEBRATION은 1팩 3,500원·1박스 70,000원이고, 세트마다 다릅니다. 이 사이트에서 모든 비교의 기준선으로 씁니다.</dd>
  <dt>시세(체결가)</dt>
  <dd>KREAM처럼 거래 기록이 남는 마켓에서 실제로 체결된 가격입니다. 같은 카드라도 옵션(등급·언어)과 봉인 상태(슈링크·논슈링크)에 따라 값이 달라 번호·옵션·체결일을 함께 적습니다. 배송비·수수료는 빠진 값입니다.</dd>
  <dt>재고</dt>
  <dd>편의점·마트·롯데마트 앱에서 실제로 조회한 값만 씁니다. 수량이 0으로 확인되면 ‘없음’, 응답을 받지 못하면 ‘미조회’로 나눠 적고, 추정·샘플 수량은 쓰지 않습니다.</dd>
  <dt>화면 수치와 원문이 다를 때</dt>
  <dd>카드 번호·레어도·수록 정보는 공식 카드 목록이, 가격·일정은 공식 판매 페이지와 공지가 최종 기준입니다. 이 사이트의 표기가 원문과 다르면 알려 주시면 바로 고칩니다.</dd>
</dl>

<h2 id="disclaimer">면책·이용 기준</h2>
<p>{SITE_NAME}는 포켓몬·포켓몬코리아와 무관한 개인이 운영하는 비공식 정보 사이트입니다. 카드를 직접 팔거나 사지 않고, 재고를 예약해 두지도 않습니다. 사이트에 적힌 단가는 확인 시점의 공개 자료이고, 시세는 하루에도 바뀝니다. 구매·투자 판단과 그 결과는 이용자 본인에게 있습니다.</p>
<p>정가 구매처·마켓·카드샵·해외 사이트로 연결되는 링크는 참고용이며, 해당 서비스의 가격·약관·재고는 그쪽 공지가 우선합니다. Google AdSense·쿠팡 파트너스 등 제휴 수수료를 받을 수 있지만, 그 여부와 무관하게 가격·수치를 정리합니다.</p>
<p>본문과 표의 내용을 인용할 때는 출처로 {SITE_NAME}(pokemoa.co.kr)와 그 글의 주소를 적어 주세요. 정정·제보·인용 문의는 아래 메일로 받습니다.</p>
<h2>검수 절차 — 1차 출처 확인 → 대조 → 2단계 분리 검수 → 발행</h2>
<p>소식과 도감의 숫자는 아래 순서를 거쳐 올립니다. 사실 확인과 화면 확인은 한 번에 묶지 않고 두 번에 나누어 보는데, 앞 단계에서 맞힌 값도 화면에서 잘려 보이면 소용이 없기 때문입니다.</p>
<div class="table-scroll"><table class="proc"><caption>글·표를 발행할 때 거치는 순서</caption>
<thead><tr><th>단계</th><th>하는 일</th><th>남기는 것</th></tr></thead><tbody>
<tr><td class="num">1. 1차 출처 확인</td><td>포켓몬코리아·포켓몬 카드 게임·포켓몬 GO의 공식 공지, 포켓몬스토어 상품 페이지, 카드샵·편의점의 공식 앱과 공지를 원문에서 직접 엽니다. 보도는 공식 발표를 확인할 때만 근거로 씁니다.</td><td>원문 링크</td></tr>
<tr><td class="num">2. 대조</td><td>가격·일정·구성은 원문에 적힌 값만 쓰고, 카드 번호·레어도·수록 세트는 공식 카드 목록과 맞춰 봅니다. 원문에 없는 값은 비우거나 '미확인'으로 남깁니다.</td><td>확인한 날짜</td></tr>
<tr><td class="num">3. 2단계 분리 검수</td><td>① 팩트·문구 검수 — 숫자와 출처가 원문과 같은지, 확인하지 않은 것을 단정하는 문장이 없는지 봅니다. ② 화면 검수 — 원본 크기와 모바일(390px) 화면에서 표·그림이 잘리거나 가로로 넘치지 않는지 눈으로 봅니다.</td><td>검수 완료 표시</td></tr>
<tr><td class="num">4. 발행</td><td>두 검수를 통과한 글만 올리고, 글마다 확인한 날짜와 최종 수정일을 함께 적습니다. 발행 뒤 오류가 나오면 고친 날짜를 덧붙입니다.</td><td>발행일·최종 수정일</td></tr>
</tbody></table></div>
<h2>문의·정정 요청</h2>
<p>잘못된 가격, 바뀐 일정, 새로 나온 세트, 매장 재고 제보는 이메일로 보내 주시면 확인 후 반영합니다. 답변은 순서대로 드리고, 처리한 내용은 사이트에 반영합니다.</p>
<p>이메일 <a href="mailto:acewoni3717@gmail.com">acewoni3717@gmail.com</a></p>
<p><a class="cta ghost" href="./">홈에서 정가·재고 보기</a>
<a class="cta ghost" href="news/">소식 아카이브 {len(NEWS)}편</a>
<a class="cta ghost" href="magazine/">매거진 {len(MAGAZINE)}편</a>
<a class="cta ghost" href="calendar.html">이벤트 캘린더</a>
<a class="cta ghost" href="cards/">카드 도감 {len(ALL_CARDS)}종</a>
<a class="cta ghost" href="sets/">확장팩 도감 {len(SETS)}세트</a>
<a class="cta ghost" href="guides/">가이드 {len(GUIDES)}편</a></p>
<p class="note">{SITE_NAME}는 개인이 운영하는 비공식 정보 사이트입니다. 구매 판단과 그 결과는 이용자에게 있습니다.</p>
"""
    ld = [
        article_ld(
            path,
            f"{SITE_NAME} 사이트 소개 — 운영자·검수 절차·데이터 출처",
            desc,
            section="사이트 안내",
            author=operator_ld(),
            date_modified=OPERATOR["updated"] + "T07:30:00+09:00",
        ),
        {
            "@context": "https://schema.org",
            "@type": "AboutPage",
            "@id": page_url(path) + "#about",
            "name": f"{SITE_NAME} 소개",
            "url": page_url(path),
            "description": desc,
            "inLanguage": "ko-KR",
            "author": operator_ld(),
            "mainEntity": operator_ld(),
            "datePublished": PUBLISHED_AT,
            "dateModified": OPERATOR["updated"] + "T07:30:00+09:00",
            "publisher": publisher_ld(),
        },
    ]
    return path, page(
        path,
        f"사이트 소개 — 운영자·검수 절차·데이터 출처 | {SITE_NAME}",
        desc,
        [(SITE_NAME, "./"), ("사이트 소개", None)],
        body,
        jsonld=ld,
    )


# ------------------------------------------------------------------ 카드 페이지
# 카드 한 장 단위 정적 페이지(cards/{id}.html).
#
# 심사 대응의 핵심은 "크롤러가 첫 응답에서 읽을 수 있는, 페이지마다 다른 설명"이다.
# 그래서 문장을 통째로 복사하지 않고 카드 자신의 속성(이름·레어도·번호·일러스트·
# 수록 세트·정가·세트 내 위치)에서 조합한다. 레어도 풀네임이 확인되지 않은 표기는
# 확장자를 지어내지 않고 "표기"로만 설명한다.
# 레어도 설명(무엇인지)과 수집 조언(어떻게 볼지)을 나눠 둡니다.
# 2026-12-16 애드센스 보완: 두 사전이 같은 말을 되풀이해 한 카드 페이지 안에서
# 「세트 완성 때 마지막에 남는다」 같은 문장이 두 번 나오던 문제를 고쳤습니다.
#   · RARITY_GLOSS — 그 등급이 무엇인지(정의). 한 문장.
#   · TAG_POINT   — 그 카드를 살 때·모을 때 무엇을 볼지(조언). 정의와 겹치지 않게.
RARITY_GLOSS = {
    "RR": ("더블 레어", "박스 하나에서 여러 장이 나오는 기본 상위 등급입니다."),
    "SR": ("슈퍼 레어", "풀아트 일러스트를 넣은 사양으로, 같은 이름의 일반 카드와 그림이 다릅니다."),
    "SAR": ("스페셜 아트 레어", "일반 사양과 다른 그림을 크게 넣은 수집용 사양입니다."),
    "AR": ("아트 레어", "카드 한 장에 일러스트를 크게 넣은 사양입니다."),
    "UR": ("울트라 레어", "골드·에칭 계열로 마감한 상위 사양입니다."),
    "MUR": ("메가 시리즈 최상위 등급", "「어비스아이」에서 1종만 쓰인 등급입니다."),
    "BWR": ("「블랙볼트」 계열 최상위 등급", "이 세트에서 가장 높은 등급입니다."),
    "FUR": ("30주년 세트에서 처음 쓰인 등급", "이 세트에 2종만 수록됐습니다."),
    "RGB": ("30주년 세트 전용 표기", "뮤 3종에만 붙는 표기입니다."),
    "복각": ("복각 카드", "원본 세트에 있던 카드를 이 세트에 다시 넣은 사양입니다."),
    "에너지": ("기본 에너지 카드", "덱을 짜려면 반드시 들어가는 카드입니다."),
    "피카츄 30종": ("피카츄 30종", "017~046번으로 나뉘어 있습니다."),
    "덱": ("구축덱 고정 구성 카드", "팩에서 랜덤으로 나오지 않는 카드입니다."),
}

TAG_POINT = {
    "fur": "박스에서 마주치기 어려운 표기라, 구할 때는 싱글 매물을 먼저 보게 됩니다.",
    "mur": "박스를 여러 개 열어도 만나기 어려워 싱글 위주로 거래됩니다.",
    "bwr": "세트 최고가로 꼽히는 카드라, 싱글 시세를 먼저 확인하는 편이 좋습니다.",
    "sar": "같은 포켓몬의 일반 사양과 그림이 달라, 성능과 별개로 수집 수요가 붙습니다.",
    "ar": "그림을 보려고 모으는 카드라, 세트를 완성할 때 마지막까지 남는 경우가 많습니다.",
    "sr": "같은 이름의 카드라도 RR 사양과 가격대가 갈리므로, 살 때 사양 표기를 먼저 확인하세요.",
    "ur": "대표 카드 기준으로도 세트당 1~3종만 실려 물량이 적습니다.",
    "rr": "원하는 1장만 필요하다면 박스를 뜯기보다 싱글로 구하는 쪽이 빠를 때가 많습니다.",
    "classic": "원본 세트를 구하지 못했을 때 대안이 되지만, 원판과 가격은 따로 봐야 합니다.",
    "pika": "시리즈 단위로 모으는 카드라, 원하는 작가의 한 장만 골라 사는 방법도 있습니다.",
    "energy": "덱을 새로 짜거나 카드가 모자랄 때 채우는 용도로 찾습니다.",
    "deck": "레어도보다 어떤 카드가 들어 있는지가 구매 기준이 됩니다.",
}

# 카드 문장은 템플릿을 돌려쓰지 않고, 그 카드·그 세트에서 실제로 계산되는 값으로만 만든다.
# (같은 문장을 120장에 복사하면 페이지마다 다른 설명이라는 심사 기준을 스스로 무너뜨린다.)


def josa_wa(word):
    """받침에 따라 「와/과」를 고릅니다(카드 이름 뒤에 붙일 때). 한글이 아니면 「과」."""
    word = (word or "").strip()
    if not word:
        return "과"
    code = ord(word[-1])
    if 0xAC00 <= code <= 0xD7A3:
        return "과" if (code - 0xAC00) % 28 else "와"
    return "과"


def _clip(text, limit):
    text = (text or "").strip()
    if len(text) <= limit:
        return text
    cut = text[:limit]
    for mark in ("다.", "요.", "."):
        idx = cut.rfind(mark)
        if idx > limit * 0.5:
            return cut[: idx + len(mark)]
    return cut.rstrip() + "…"


def card_page(s, c):
    cid = c["id"]
    name = c["name"]
    rar = (c.get("rarity") or "").strip()
    sid = s["id"]
    short = s["short"]
    code = s["code"]
    path = f"cards/{cid}.html"
    box_cards = s["packsPerBox"] * s["cardsPerPack"]
    rep_total = len(s["cards"])
    order = [x["id"] for x in s["cards"]].index(cid) + 1
    same_rar = [x for x in s["cards"] if (x.get("rarity") or "") == rar]
    rar_label, rar_gloss = RARITY_GLOSS.get(
        rar, ("카드 표기", "이 사이트가 정리한 대표 카드 가운데 한 장입니다.")
    )
    note = (c.get("note") or "").strip()
    num = c.get("num")
    illus = c.get("illus")
    deep = DEEP_BY_ID.get(cid)
    img_id = cid if cid in CARD_IMG_IDS else None
    img_url = f"/assets/cards/{img_id}.webp" if img_id else None
    r = rel(path)
    kream = (s.get("kream") or [None])[0]
    base_price = s["packPrice"] if sid == "starter" else s["boxPrice"]
    per_card = round(base_price / box_cards) if box_cards else 0

    if rar:
        lead = f"{short}({code}) {s['release']} 발매 세트에 수록된 {e(rar)} 카드입니다."
    else:
        lead = f"{short}({code}) {s['release']} 발매 세트에 수록된 카드입니다."

    # 표기 이름과 풀네임이 같으면「…표기는 …입니다」를 한 번만 써서 같은 말이 두 번 나오지 않게 합니다.
    if rar_label and rar_label != rar:
        rar_p = f"<strong>{e(rar)}</strong> 표기는 {rar_label}입니다. {rar_gloss}"
    else:
        rar_p = f"<strong>{e(rar)}</strong>은 {rar_gloss}"

    if sid == "starter":
        price_line = (
            f"구축덱 상품이라 낱팩 단가가 없습니다. 세트 정가는 {won(s['packPrice'])}이고, "
            f"카드 60장에 데미지 카운터·동전·플레이매트가 함께 들어 있습니다."
        )
    else:
        price_line = (
            f"1팩 {won(s['packPrice'])}({s['cardsPerPack']}장), 1박스 {won(s['boxPrice'])}({s['packsPerBox']}팩)입니다. "
            f"박스 한 개면 카드 {box_cards}장이라 장당 약 {won(per_card)}꼴입니다."
        )

    if kream:
        kream_line = (
            f'<p class="note">KREAM 최근 체결가는 {e(kream["label"])} {won(kream["price"])}'
            f"(정가 대비 {pct(base_price, kream['price'])})입니다. 배송비·수수료는 빠진 값이고 확인 시점 기준입니다.</p>\n"
        )
    else:
        kream_line = ""

    namesakes = [(x, y) for x, y in NAMESAKES.get(name, []) if y["id"] != cid]
    if namesakes:
        ns_links = "".join(
            f'<a class="card-link" href="{y["id"]}.html"><span class="t">{e(y["name"])} · {e(y.get("rarity") or "")}</span>'
            f'<span class="s">{e(x["short"])}'
            f'{" · " + e(y["num"]) if y.get("num") else ""} · 1팩 {won(x["packPrice"])}</span></a>'
            for x, y in namesakes
        )
        namesake_html = (
            '<h2>같은 이름의 다른 사양</h2>\n'
            f'<p>이 사이트가 <strong>{e(name)}</strong> 이름으로 정리한 카드는 이 페이지 말고 {len(namesakes)}장이 더 있습니다. '
            "이름이 같아도 레어도와 수록 세트가 다르면 가격이 크게 갈리므로, 살 때는 사양 표기와 세트를 함께 확인하세요.</p>\n"
            f'<div class="cards">{ns_links}</div>\n'
        )
    else:
        namesake_html = ""
    # 두 번째 문단은 그 카드·그 세트에서만 계산되는 값으로 만듭니다(도감 순번·같은 등급 이웃).
    # 90장이 같은 문장을 복사하지 않게, 순번과 이웃 카드 이름이 페이지마다 달라집니다.
    # 레어도 칸이 등급명이 아닌 카드(덱·복각·에너지·피카츄 30종·RGB)는 「등급」이라는 말을 쓰지 않습니다.
    rar_kind = "분류" if rar in ("덱", "복각", "에너지", "피카츄 30종", "RGB") else "등급"
    neighbors = [x["name"] for x in same_rar if x["id"] != cid][:2]
    if len(same_rar) > 1:
        point_p = (
            f"이 카드는 {e(short)} 대표 {rep_total}종 가운데 {order}번째로 실었고, "
            f"같은 {e(rar)} {rar_kind} {len(same_rar)}종 중에서는 "
            + "·".join(e(n) for n in neighbors)
            + josa_wa(neighbors[-1] if neighbors else "")
            + " 나란히 놓입니다."
        )
    else:
        point_p = f"이 카드는 {e(short)} 대표 {rep_total}종 가운데 {order}번째로 실었습니다."
    point_p += " " + TAG_POINT.get(c.get("tag"), "세트 안에서 한 장씩 확인할 때 함께 보면 좋은 카드입니다.")

    siblings = [x for x in s["cards"] if x["id"] != cid]
    siblings.sort(key=lambda x: ((x.get("rarity") or "") == rar, x.get("num") or ""), reverse=True)
    sib_html = "".join(
        f'<a class="card-link" href="{x["id"]}.html"><span class="t">{e(x["name"])}</span>'
        f'<span class="s">{e(x.get("rarity") or "")} · {(e(x["num"]) + " · ") if x.get("num") else ""}{short}</span></a>'
        for x in siblings[:4]
    )

    facts = [
        ("수록 세트", f'<a href="../sets/{sid}.html">{e(short)}</a> <small>· {e(code)}</small>'),
        ("레어도", f'<span class="chip">{e(rar)}</span>'),
        ("카드 번호", e(num) if num else "공식 표기 미확인"),
        ("발매일", s["release"]),
    ]
    if sid == "starter":
        facts.append(("세트 정가", won(s["packPrice"])))
    else:
        facts.append(("1팩 정가", f'{won(s["packPrice"])} <small>· {s["cardsPerPack"]}장</small>'))
        facts.append(("1박스 정가", f'{won(s["boxPrice"])} <small>· {s["packsPerBox"]}팩</small>'))
    if illus:
        facts.append(("일러스트", e(illus)))
    facts.append(("대표 카드", f"{order} / {rep_total}"))
    if deep and deep.get("official"):
        off = deep["official"]
        if off.get("num"):
            facts[2] = ("카드 번호", f'{e(off["num"])} <small>· 공식 카드 DB</small>')
        if off.get("illus"):
            facts = [f for f in facts if f[0] != "일러스트"]
            facts.insert(4, ("일러스트", e(off["illus"])))
        if off.get("hp"):
            facts.insert(5, ("HP", str(off["hp"])))
    elif deep and (deep.get("image") or {}).get("num"):
        facts[2] = ("카드 번호", e(deep["image"]["num"]))
    fact_html = "".join(
        f'<div><span class="k">{e(k)}</span><span class="v">{v}</span></div>' for k, v in facts
    )

    # 카드 이미지 — 저장소의 assets/cards/<카드 id>.webp (도감·퀴즈·TOP5 와 같은 파일).
    # 심층 카드는 카드마다 출처(공식 카드 DB 상세 URL)를 함께 적고, 이미지가 없는 카드는 그리지 않는다.
    deep_img = (deep or {}).get("image") or {}
    img_file = deep_img.get("file")
    img_credit_url = deep_img.get("credit_url")
    if img_file and not (ROOT / "assets/cards" / img_file).exists():
        img_file = None
    if img_file:
        num_lbl = (deep_img.get("num") or (deep.get("official") or {}).get("num") or "").strip()
        if img_credit_url:
            credit = f'<a href="{img_credit_url}" target="_blank" rel="noopener">포켓몬 카드 게임 공식 카드 DB</a>'
        else:
            credit = e(deep_img.get("credit") or "공식 카드 이미지")
        alt = deep_img.get("alt") or f"{name} {rar} 카드 — {short} 수록"
        hero = (
            '<div class="card-hero has-img">'
            f'<figure class="card-shot"><img src="{r}assets/cards/{img_file}" '
            f'alt="{e(alt)}" width="245" height="342" loading="lazy" decoding="async">'
            f"<figcaption>{e(num_lbl + ' · ' if num_lbl else '')}사진 = {credit} · 카드 이미지 권리는 각 권리자에게 있습니다.</figcaption></figure>"
            f'<div class="facts">{fact_html}</div>'
            "</div>"
        )
        og_image_url = f"{BASE}/assets/cards/{img_file}"
    elif deep_img.get("skip"):
        hero = f'<div class="card-hero"><div class="facts">{fact_html}</div></div>'
        og_image_url = None
    elif img_url:
        hero = (
            '<div class="card-hero has-img">'
            f'<figure class="card-shot"><img src="{img_url}" alt="{e(name)} {e(rar)} 카드 — {e(short)} 수록" '
            'width="245" height="342" loading="lazy" decoding="async">'
            f"<figcaption>{e(short)} 수록 · 카드 이미지는 각 권리자에게 있습니다.</figcaption></figure>"
            f'<div class="facts">{fact_html}</div>'
            "</div>"
        )
        og_image_url = BASE + img_url
    else:
        hero = f'<div class="card-hero"><div class="facts">{fact_html}</div></div>'
        og_image_url = None

    if deep:
        deep_paras = "\n".join(f"  <p>{e(p)}</p>" for p in deep.get("paras", []))
        # 2026-12-30 — 「수집·시세·보관」 고유 해설(card-deep.json 의 extra). 카드마다 2~4문단.
        extra_html = ""
        if deep.get("extra"):
            extra_paras = "\n".join(f"  <p>{e(p)}</p>" for p in deep["extra"])
            extra_html = f"\n  <h3>수집·시세·보관 메모</h3>\n{extra_paras}"
        desc = _clip(deep["paras"][0] if deep.get("paras") else note, 150)
    else:
        deep_paras = ""
        extra_html = ""
        # 메타 설명·og·JSON-LD 설명도 본문처럼 그 카드에서만 나오는 값으로 씁니다(#810 4번).
        # 예전에는 90장이 「레어도와 세트 정가, 세트 안에서의 위치를 정리했습니다.」를 그대로
        # 복사했는데, 이제는 도감 순번·카드 번호가 들어가 카드마다 다른 문장이 됩니다.
        num_txt = f"카드 번호 {num} · " if num else ""
        note_txt = (_clip(note, 70) + " ") if note else ""
        rar_txt = f"({rar})" if rar else ""
        price_txt = (f"세트 정가 {won(s['packPrice'])}." if sid == "starter"
                     else f"발매 {s['release']} · 1팩 {won(s['packPrice'])}.")
        desc = (
            f"{short} 대표 {rep_total}종 가운데 {order}번째로 실은 {name}{rar_txt} 카드. "
            f"{note_txt}{num_txt}{price_txt}"
        )
    title = f"{name} ({rar}) — {short} 수록 카드·레어도·정가 | {SITE_NAME}"

    intro_p = f"<p>{lead} {e(note)}</p>" if not deep else ""
    detail_html = deep_paras if deep else f"<p>{rar_p}</p>\n  <p>{point_p}</p>"
    deep_source = (
        f'<p class="note">카드 번호·레어도·기술 문구는 포켓몬 카드 게임 공식 카드 DB에서 {DEEP_CHECKED} 확인했습니다. '
        "카드 이미지를 눌러 나오는 원본도 같은 공식 DB이며, 이미지 저작권은 각 권리자에게 있습니다.</p>\n"
        if deep else ""
    )

    body = f"""<h1>{e(name)}<span class="code">{e(rar)}</span></h1>
{hero}
<div class="panel">
  <h3 style="margin-top:4px">이 카드</h3>
  {intro_p}
  {detail_html}{extra_html}
</div>
<h2>수록 세트와 값</h2>
<p>{price_line}</p>
{kream_line}<p><a class="cta ghost" href="../sets/{sid}.html">{e(short)} 페이지 보기</a>
<a class="cta ghost" href="../guides/price-channels.html">정가 구매처 비교</a>
<a class="cta ghost" href="../guides/market-pop.html">시세·팝수 읽는 법</a></p>
<h2>같은 세트의 다른 카드</h2>
<p>{e(short)} 대표 카드 {rep_total}종 가운데 이 카드와 레어도가 가까운 순서로 실었습니다. 카드를 누르면 레어도·정가·세트 위치가 이어집니다.</p>
<div class="cards">{sib_html}
<a class="card-link" href="./"><span class="t">카드 도감 전체 {len(ALL_CARDS)}종</span><span class="s">확장팩별 대표 카드를 한 페이지에서</span></a></div>
{namesake_html}{deep_source}"""

    ld = [
        {
            "@context": "https://schema.org",
            "@type": "BreadcrumbList",
            "itemListElement": [
                {"@type": "ListItem", "position": 1, "name": SITE_NAME, "item": BASE + "/"},
                {"@type": "ListItem", "position": 2, "name": "카드 도감", "item": BASE + "/cards/"},
                {"@type": "ListItem", "position": 3, "name": short, "item": f"{BASE}/sets/{sid}.html"},
                {"@type": "ListItem", "position": 4, "name": name, "item": page_url(path)},
            ],
        },
        article_ld(
            path,
            f"{name} — {short} {rar} 카드 정리",
            desc,
            section="카드 도감",
            date_modified=None if deep else THIN_CARD_UPDATED,
        ),
    ]

    # 카드 한 장의 사실 정보는 Article.about(Thing)으로 붙인다.
    # 이 사이트는 카드를 판매하지 않으므로 Product/Offer 스키마를 쓰지 않는다 — Product는
    # offers(또는 review·aggregateRating)가 있어야 Google 제품 스니펫 검사를 통과하는데,
    # 판매하지 않는 페이지에 offer를 지어내면 구조화 데이터 가이드라인 위반이 된다.
    # Thing 은 isPartOf 를 갖지 않으므로 세트 연결은 additionalProperty 로만 남긴다
    # (schema.org validator 의 UNKNOWN_FIELD 경고를 피하려는 것).
    card_about = {
        "@type": "Thing",
        "@id": page_url(path) + "#card",
        "name": f"{name} ({rar})",
        "description": desc,
        "image": og_image_url or OG_IMAGE,
        "additionalProperty": [
            {"@type": "PropertyValue", "name": "분류", "value": "포켓몬 카드"},
            {"@type": "PropertyValue", "name": "레어도", "value": rar},
            {"@type": "PropertyValue", "name": "수록 세트", "value": s["name"]},
            {"@type": "PropertyValue", "name": "발매일", "value": s["release"]},
        ]
        + ([{"@type": "PropertyValue", "name": "카드 번호", "value": num}] if num else [])
        + ([{"@type": "PropertyValue", "name": "일러스트", "value": illus}] if illus else []),
    }
    ld[1]["about"] = card_about

    return path, page(
        path,
        title,
        desc,
        [
            (SITE_NAME, "../"),
            ("카드 도감", "./"),
            (short, f"../sets/{sid}.html"),
            (name, None),
        ],
        body,
        jsonld=ld,
        og_image=og_image_url,
        og_image_alt=f"{name} {rar} 카드 — {short} 수록" if og_image_url else None,
        robots="index, follow" if deep else "noindex, follow",
    )


def cards_index_page():
    path = "cards/index.html"
    total = len(ALL_CARDS)
    groups = []
    for s in SETS:
        rows = []
        for c in s["cards"]:
            deep = DEEP_BY_ID.get(c["id"])
            deep_chip = f' <span class="chip deep">심층 {deep["rank"]}</span>' if deep else ""
            off = (deep or {}).get("official") or {}
            num_txt = off.get("num") or c.get("num") or "—"
            illus_txt = off.get("illus") or c.get("illus") or "—"
            rows.append(
                "<tr>"
                f'<td><a href="{c["id"]}.html"><strong>{e(c["name"])}</strong></a>{deep_chip}</td>'
                f'<td><span class="chip">{e(c.get("rarity") or "")}</span></td>'
                f'<td class="num">{e(num_txt)}</td>'
                f'<td>{e(illus_txt)}</td>'
                f'<td>{e(_clip(c.get("note") or "", 60))}</td>'
                "</tr>"
            )
        groups.append(
            f'<h2>{e(s["short"])} ({e(s["code"])})</h2>\n'
            f'<p class="lead" style="margin-bottom:10px">{s["release"]} 발매 · 대표 카드 {len(s["cards"])}종 · '
            f'{e(s["total"])} · '
            + ("세트 " + won(s["packPrice"]) if s["id"] == "starter"
               else f'1팩 {won(s["packPrice"])} · 1박스 {won(s["boxPrice"])}')
            + "</p>\n"
            '<div class="table-scroll"><table>'
            "<caption>카드 이름을 누르면 레어도·수록 세트·정가를 정리한 카드 페이지로 이동합니다</caption>"
            '<thead><tr><th>카드</th><th>레어도</th><th class="num">번호</th><th>일러스트</th><th>한 줄 설명</th></tr></thead><tbody>'
            + "".join(rows)
            + "</tbody></table></div>\n"
            f'<p><a class="cta ghost" href="../sets/{s["id"]}.html">{e(s["short"])} 페이지 보기</a></p>'
        )

    desc = (
        f"포켓몬 카드 확장팩 9세트의 대표 카드 {total}종을 한 페이지에 모았습니다. "
        "카드별 레어도·번호·일러스트·수록 세트 정가와 세트 안에서의 위치를 정리했습니다."
    )
    body = f"""<h1>카드 도감 — 대표 카드 {total}종</h1>
<p class="lead">확장팩 9세트에서 수록 카드 목록으로 확인한 대표 카드를 한 장씩 정리했습니다. 카드 이름을 누르면 그 카드의 레어도·수록 세트·정가·같은 세트 카드까지 이어집니다.</p>
<div class="panel">
  <h3 style="margin-top:4px">이 도감을 읽는 법</h3>
  <p>세트마다 전 카드를 싣지는 않았습니다. 공식 카드 목록·TCGHeart·리치몬에서 번호와 레어도를 대조해 확인된 대표 카드만 골라 실었고, 그래서 세트별 수록 수가 세트 전체 수록 수보다 적습니다.</p>
  <p>레어도는 카드 오른쪽 아래에 인쇄된 표기를 그대로 적었습니다. 같은 포켓몬이라도 RR·SR·SAR처럼 사양이 나뉘면 가격이 크게 달라지므로, 카드 이름만 보고 판단하지 말고 표기를 함께 확인하세요.</p>
  <p>정가는 1팩·1박스 공식 가격입니다. 박스 정가를 수록 장수로 나눈 장당 가격은 카드 1장을 살 때의 기준선으로 쓸 수 있지만, 인기 카드의 실제 시세는 이 값과 무관하게 형성됩니다.</p>
  <p><span class="chip deep">심층</span> 표기가 붙은 {len(DEEP_BY_ID)}종은 검색 수요가 큰 카드로, 공식 카드 DB에서 확인한 번호·레어도·기술과 세트 안에서의 위치, 카드 이미지(공식 DB 출처 표기)를 함께 정리했습니다. 나머지 카드는 기본 정보만 담은 짧은 페이지입니다.</p>
</div>
<p><a class="cta ghost" href="../sets/">확장팩 도감 9세트 비교표</a>
<a class="cta ghost" href="../guides/price-channels.html">정가 구매처 비교</a>
<a class="cta ghost" href="../guides/market-pop.html">시세·팝수 읽는 법</a>
<a class="cta ghost" href="../guides/faq.html">자주 묻는 질문</a></p>
{''.join(groups)}
<p class="note">이 사이트는 카드를 판매하지 않습니다. 카드 번호·레어도·수록 정보는 공식 카드 목록이 최종 기준이고, 가격은 공개 자료를 정리한 값입니다.</p>
"""

    items = [
        {
            "@type": "ListItem",
            "position": i,
            "name": f"{c['name']} ({c.get('rarity') or ''} · {s['short']})",
            "url": f"{BASE}/cards/{c['id']}.html",
        }
        for i, (s, c) in enumerate(ALL_CARDS, start=1)
    ]
    ld = [
        {
            "@context": "https://schema.org",
            "@type": "BreadcrumbList",
            "itemListElement": [
                {"@type": "ListItem", "position": 1, "name": SITE_NAME, "item": BASE + "/"},
                {"@type": "ListItem", "position": 2, "name": "카드 도감", "item": BASE + "/cards/"},
            ],
        },
        collection_ld(path, f"포켓몬 카드 도감 — 대표 카드 {total}종", desc, items, about_name="포켓몬 카드"),
        article_ld(path, f"포켓몬 카드 도감 — 대표 카드 {total}종 정리", desc, section="카드 도감"),
    ]
    return path, page(
        path,
        f"포켓몬 카드 도감 — 대표 카드 {total}종 레어도·수록 세트 | {SITE_NAME}",
        desc,
        [(SITE_NAME, "../"), ("카드 도감", None)],
        body,
        jsonld=ld,
    )


# ------------------------------------------------------------------ 소식 아카이브
# /news/index.html · /news/{slug}.html — 아이보리 종이·검은 잉크·딱 한 가지 붉은 강조색만 쓰는
# 라이트 매거진 톤. 색과 글꼴은 assets/css/news.css 에서만 정의한다(style.css 를 물려받지 않는다).
def ko_date(iso):
    import datetime
    d = datetime.date.fromisoformat(iso)
    return f"{d.year}년 {d.month}월 {d.day}일 ({'월화수목금토일'[d.weekday()]})"


def news_head(path, title, desc, hero_url=None, jsonld=None, og_type="article", active="news"):
    r = rel(path)
    url = page_url(path)
    og_img = hero_url or OG_IMAGE
    # 2026-12-30 — 매거진·일정 캘린더를 추가하고, 현재 섹션에 aria-current 를 답니다.
    _cur = ' aria-current="true"'
    _nav = "".join(
        f'<a href="{u}"{_cur if k == active else ""}>{lbl}</a>'
        for k, u, lbl in (
            ("news", f"{r}news/", "소식"),
            ("magazine", f"{r}magazine/", "매거진"),
            ("calendar", f"{r}calendar.html", "일정"),
            ("sets", f"{r}sets/", "확장팩 도감"),
            ("cards", f"{r}cards/", "카드 도감"),
            ("guides", f"{r}guides/", "가이드"),
            ("home", f"{r}", "재고·정가 찾기"),
        )
    )
    extra = ""
    if jsonld:
        extra = (
            '<script type="application/ld+json">'
            + json.dumps(jsonld, ensure_ascii=False, separators=(",", ":"))
            + "</script>\n"
        )
    return f"""<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>{e(title)}</title>
<meta name="description" content="{e(desc)}">
<meta name="robots" content="index, follow, max-image-preview:large">
<meta name="author" content="{SITE_NAME}">
<link rel="canonical" href="{url}">
<meta property="og:type" content="{og_type}">
<meta property="og:site_name" content="{SITE_NAME}">
<meta property="og:title" content="{e(title)}">
<meta property="og:description" content="{e(desc)}">
<meta property="og:url" content="{url}">
<meta property="og:locale" content="ko_KR">
<meta property="og:image" content="{og_img}">
<meta property="og:image:alt" content="{e(title)}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="{e(title)}">
<meta name="twitter:description" content="{e(desc)}">
<meta name="twitter:image" content="{og_img}">
<meta name="theme-color" content="#f7f3ea">
<link rel="icon" href="{FAVICON}">
<!-- 글꼴은 기기에 있는 Noto Sans KR(안드로이드·크롬OS 기본)을 먼저 쓰고, 없으면 시스템 한글 글꼴로 내려갑니다.
     웹 글꼴을 받아 오지 않아 첫 화면이 글꼴 대기(FOIT)로 비지 않습니다. -->
<link rel="stylesheet" href="{r}assets/css/news.css?v={NEWS_CSS_V}">
<!-- Google tag (gtag.js) -->
<script async src="https://www.googletagmanager.com/gtag/js?id={GA_ID}"></script>
<script>
  window.dataLayer = window.dataLayer || [];
  function gtag(){{dataLayer.push(arguments);}}
  gtag('js', new Date());
  gtag('config', '{GA_ID}');
</script>
{ADSENSE_SNIPPET}{extra}</head>
<body class="news">
<header class="masthead">
  <div class="wrap">
    <a class="mh-brand" href="{r}">{SITE_NAME}<span>POKEMON CARD MOA</span></a>
    <nav class="mh-nav" aria-label="소식 메뉴">
      {_nav}
    </nav>
  </div>
</header>
<main class="wrap">
"""


def news_foot(path, ads=True):
    r = rel(path)
    slot = AD_SLOT_BOTTOM if ads else ""
    ad_js = ad_scripts(r) if ads else ""
    return f"""{slot}</main>
<footer class="news-foot">
  <div class="wrap">
    <p class="fine">{SITE_NAME}는 포켓몬·포켓몬코리아와 무관한 비공식 정보 사이트입니다. 가격·일정은 공개 자료를 정리한 값이고, 카드 이미지의 권리는 각 권리자에게 있습니다. 구매 판단과 결과는 이용자에게 있습니다.</p>
    <p class="fine biz-line">{business_line()}</p>
    <p class="foot-links"><a href="{r}">홈</a><a href="{r}news/">소식</a><a href="{r}magazine/">매거진</a><a href="{r}calendar.html">일정 캘린더</a><a href="{r}guides/">가이드</a><a href="{r}about.html">사이트 소개</a><a href="{r}privacy.html">개인정보처리방침</a><a href="{r}terms.html">이용약관</a><a href="{r}sitemap.xml">사이트맵</a></p>
    <p class="fine">© 2026 {SITE_NAME}</p>
  </div>
</footer>
{ad_js}</body>
</html>
"""


def news_article_ld(n, path):
    url = page_url(path)
    hero = n.get("hero") or {}
    d = {
        "@context": "https://schema.org",
        "@type": "NewsArticle",
        "@id": url + "#article",
        "headline": n["title"],
        "description": n["deck"],
        "url": url,
        "image": [BASE + "/" + (hero.get("og") or hero["src"])] if hero.get("src") else [OG_IMAGE],
        "datePublished": n["date"] + "T09:00:00+09:00",
        "dateModified": (n.get("updated") or n["date"]) + "T09:00:00+09:00",
        "inLanguage": "ko-KR",
        "articleSection": n.get("kicker"),
        "author": {"@type": "Organization", "name": SITE_NAME, "url": SITE_HOME},
        "publisher": publisher_ld(),
        "isPartOf": {"@type": "WebSite", "@id": SITE_HOME + "#website", "url": SITE_HOME, "name": SITE_NAME},
        "mainEntityOfPage": {"@type": "WebPage", "@id": url},
    }
    bc = {
        "@context": "https://schema.org",
        "@type": "BreadcrumbList",
        "itemListElement": [
            {"@type": "ListItem", "position": 1, "name": SITE_NAME, "item": BASE + "/"},
            {"@type": "ListItem", "position": 2, "name": "소식", "item": BASE + "/news/"},
            {"@type": "ListItem", "position": 3, "name": n["title"], "item": url},
        ],
    }
    return [bc, d]


def news_page(n):
    slug = n["slug"]
    path = f"news/{slug}.html"
    hero = n.get("hero") or {}
    og_src = hero.get("og") or hero.get("src")
    hero_url = (BASE + "/" + og_src) if og_src else None

    blocks = []
    for sec in n["sections"]:
        paras = "".join(f"<p>{p}</p>" for p in sec.get("paras", []))
        items = sec.get("list") or []
        ul = "<ul>" + "".join(f"<li>{x}</li>" for x in items) + "</ul>" if items else ""
        blocks.append(f"<h2>{e(sec['h'])}</h2>\n{paras}\n{ul}")
    body_html = "\n".join(blocks)

    facts = "".join(
        f'<div class="fr"><dt>{e(k)}</dt><dd>{v}</dd></div>' for k, v in n.get("facts", [])
    )
    sources = "".join(
        f'<li><a href="{e(s["url"])}" target="_blank" rel="noopener">{e(s["label"])}</a></li>'
        for s in n.get("sources", [])
    )
    related = "".join(
        f'<li><a href="{e(x["href"])}">{e(x["label"])}</a></li>' for x in n.get("related", [])
    )

    order = [x["slug"] for x in NEWS_SORTED]
    i = order.index(slug)
    newer = NEWS_SORTED[i - 1] if i > 0 else None
    older = NEWS_SORTED[i + 1] if i + 1 < len(NEWS_SORTED) else None
    pager = [
        f'<a class="pg prev" href="{older["slug"]}.html"><span>이전 소식</span>{e(older["title"].split(" — ")[0])}</a>'
        if older else '<span></span>',
        f'<a class="pg next" href="{newer["slug"]}.html"><span>다음 소식</span>{e(newer["title"].split(" — ")[0])}</a>'
        if newer else '<span></span>',
    ]

    title = f"{n['title']} | {SITE_NAME} 소식"
    desc = n["deck"]
    crumb = (
        '<nav class="crumbs" aria-label="현재 위치">'
        f'<a href="../">{e(SITE_NAME)}</a><span aria-hidden="true">›</span>'
        '<a href="./">소식</a><span aria-hidden="true">›</span>'
        f'<span aria-current="page">{e(n["kicker"])}</span></nav>'
    )

    body = f"""{crumb}
<article class="piece">
  <p class="kicker">{e(n['kicker'])}</p>
  <h1>{e(n['title'])}</h1>
  <p class="deck">{e(n['deck'])}</p>
  <p class="byline"><time datetime="{n['date']}">{ko_date(n['date'])}</time> · {SITE_NAME} 편집</p>
  <figure class="hero-shot">
    <img src="../{e(hero['src'])}" alt="{e(hero.get('alt') or n['title'])}" width="{hero.get('w', 1080)}" height="{hero.get('h', 1350)}" loading="eager" decoding="async">
    <figcaption>{e(hero.get('caption') or '')}</figcaption>
  </figure>
  <div class="body">
{body_html}
  </div>
  <section class="factbox" aria-labelledby="facts-h">
    <h2 id="facts-h">한눈에 보기</h2>
    <dl>{facts}</dl>
  </section>
  <section class="sources" aria-labelledby="src-h">
    <h2 id="src-h">확인한 자료</h2>
    <ul>{sources}</ul>
    <p class="fine">금액·기간은 각 원문이 공지한 값이고, 확인한 날짜는 이 글의 날짜와 같습니다. 원문과 이 글이 다를 때는 원문이 우선이며, 알려 주시면 바로 고칩니다.</p>
  </section>
  <aside class="related" aria-labelledby="rel-h">
    <h2 id="rel-h">이어서 볼 페이지</h2>
    <ul>{related}</ul>
  </aside>
  <nav class="pager" aria-label="다른 소식">{pager[0]}{pager[1]}</nav>
</article>
"""
    return path, news_head(
        path, title, desc, hero_url=hero_url, jsonld=news_article_ld(n, path), og_type="article"
    ) + body + news_foot(path)


def news_index_page():
    path = "news/index.html"
    cards = []
    for n in NEWS_SORTED:
        hero = n.get("hero") or {}
        tw = 480
        th = round(tw * hero.get("h", 1350) / hero.get("w", 1080)) if hero.get("w") else 600
        thumb = (
            f'<img src="../{e(hero.get("thumb") or hero["src"])}" alt="{e(hero.get("alt") or n["title"])}" '
            f'width="{tw}" height="{th}" loading="lazy" decoding="async">'
            if hero.get("src") else ""
        )
        cards.append(
            f'<li class="feed-item">'
            f'<a class="thumb" href="{n["slug"]}.html" tabindex="-1" aria-hidden="true">{thumb}</a>'
            f'<div class="txt"><p class="kicker">{e(n["kicker"])} · <time datetime="{n["date"]}">{ko_date(n["date"])}</time></p>'
            f'<h2><a href="{n["slug"]}.html">{e(n["title"])}</a></h2>'
            f'<p class="sum">{e(n["deck"])}</p></div></li>'
        )

    items = [
        {"@type": "ListItem", "position": i, "name": n["title"], "url": page_url(f"news/{n['slug']}.html")}
        for i, n in enumerate(NEWS_SORTED, start=1)
    ]
    ld = [
        {
            "@context": "https://schema.org",
            "@type": "BreadcrumbList",
            "itemListElement": [
                {"@type": "ListItem", "position": 1, "name": SITE_NAME, "item": BASE + "/"},
                {"@type": "ListItem", "position": 2, "name": "소식", "item": BASE + "/news/"},
            ],
        },
        collection_ld(path, "포켓몬카드모아 소식 아카이브", NEWS_DOC["lead"], items, about_name="포켓몬 카드"),
    ]
    title = f"소식 아카이브 — 발매·대회·이벤트를 1차 출처로 정리 | {SITE_NAME}"
    body = f"""<header class="archive-head">
  <p class="kicker">ARCHIVE</p>
  <h1>{e(NEWS_DOC['title'])}</h1>
  <p class="deck">{e(NEWS_DOC['lead'])}</p>
  <p class="byline">최근 정리 {len(NEWS_SORTED)}편 · 기준일 {ko_date(NEWS_DOC['updatedAt'])}</p>
</header>
<ul class="feed">
{''.join(cards)}
</ul>
<section class="how">
  <h2>이 아카이브를 만드는 법</h2>
  <p>새 소식은 포켓몬코리아·포켓몬 카드 게임·포켓몬 GO의 공식 공지와 보도를 확인해 적습니다. 가격·기간·구성은 원문에 적힌 값만 쓰고, 확인되지 않은 값은 비우거나 '미확인'으로 남깁니다.</p>
  <p>이미 지난 일정은 지우지 않고 날짜를 그대로 둡니다. 발매일이 지난 글은 '무엇이 있었는지'를 남기는 기록이 되고, 다음 시즌을 준비할 때 비교 기준이 됩니다.</p>
  <p>잘못된 값이나 바뀐 일정을 발견하시면 <a href="../about.html">사이트 소개</a>에 적힌 메일로 알려 주세요. 확인 후 이 글에 반영하고, 고친 날짜를 함께 남깁니다.</p>
</section>
"""
    return path, news_head(path, title, NEWS_DOC["lead"], jsonld=ld, og_type="website") + body + news_foot(path)


# ------------------------------------------------------------------ 이벤트 캘린더
# /calendar.html — 포켓몬 GO(pokemongo.json)·공식 콜라보(collabs.json)·카드 소식(cardnews.json)·
# 신제품(newReleases)을 날짜 하나로 합쳐 보여 주는 정기 갱신 페이지(2026-12-30).
# 데이터 파일이 바뀌어 빌드를 다시 돌릴 때마다 이 페이지도 자동으로 최신이 된다.

def _kst_now():
    import datetime
    from zoneinfo import ZoneInfo
    return datetime.datetime.now(ZoneInfo("Asia/Seoul"))


def _d10(v):
    return v[:10] if isinstance(v, str) and len(v) >= 10 else ""


def _cal_trim(text, limit=130):
    t = re.sub(r"\s+", " ", str(text or "")).strip()
    if len(t) <= limit:
        return t
    cut = t[:limit]
    for mark in ("다.", "요.", "."):
        i = cut.rfind(mark)
        if i > limit * 0.5:
            return cut[: i + len(mark)]
    return cut.rstrip() + "…"


def _cal_load(name):
    return json.loads((ROOT / "assets/data" / name).read_text(encoding="utf-8"))


def calendar_items():
    """캘린더에 세울 일정 목록 — 네 데이터 파일을 같은 모양으로 합칩니다."""
    items = []
    for it in _cal_load("pokemongo.json").get("items", []):
        links = it.get("links") or []
        items.append({
            "kind": "pogo", "kind_label": "포켓몬 GO",
            "title": it.get("title", ""), "start": _d10(it.get("startDate")), "end": _d10(it.get("endDate")),
            "summary": _cal_trim(it.get("summary") or it.get("short") or ""),
            "url": links[0].get("url", "") if links else "",
            "sub": it.get("typeLabel") or "",
        })
    for it in _cal_load("collabs.json").get("items", []):
        links = it.get("links") or []
        items.append({
            "kind": "collab", "kind_label": "공식 콜라보",
            "title": it.get("title", ""), "start": _d10(it.get("startDate")), "end": _d10(it.get("endDate")),
            "summary": _cal_trim(it.get("note") or (it.get("price") or "")),
            "url": links[0].get("url", "") if links else "",
            "sub": it.get("categoryLabel") or it.get("brand") or "",
        })
    for it in _cal_load("cardnews.json").get("items", []):
        links = it.get("links") or []
        items.append({
            "kind": "card", "kind_label": "카드 소식",
            "title": it.get("title", ""), "start": _d10(it.get("date")), "end": _d10(it.get("endDate")),
            "summary": _cal_trim(it.get("body") or ""),
            "url": links[0].get("url", "") if links else "",
            "sub": it.get("tag") or "",
        })
    for r in DATA.get("new_releases") or []:
        info = " · ".join(x for x in (r.get("type"), r.get("price")) if x)
        items.append({
            "kind": "release", "kind_label": "신제품",
            "title": r.get("name", ""), "start": _d10(r.get("date")), "end": "",
            "summary": _cal_trim((info + " · " + (r.get("config") or "")).strip(" ·")),
            "url": r.get("url") or "",
            "sub": "발매",
        })
    return [i for i in items if i["start"]]


def _cal_status(it, today):
    if it["end"] and it["end"] < today:
        return "ended"
    if it["start"] > today:
        return "upcoming"
    return "ongoing"


def _cal_period(it):
    s, en = it["start"], it["end"]
    if en and en != s:
        return f"{s[5:]} ~ {en[5:]}"
    return s[5:]


def _cal_month_label(ym):
    y, m = ym.split("-")
    return f"{int(y)}년 {int(m)}월"


def calendar_page():
    path = "calendar.html"
    today = _kst_now().date().isoformat()
    items = calendar_items()
    for it in items:
        it["status"] = _cal_status(it, today)
    ongoing = sorted([it for it in items if it["status"] == "ongoing"],
                     key=lambda x: (x["end"] or "9999-12-31", x["start"]))
    upcoming = sorted([it for it in items if it["status"] == "upcoming"],
                      key=lambda x: (x["start"], x["title"]))
    ended = sorted([it for it in items if it["status"] == "ended"],
                   key=lambda x: (x["end"] or x["start"]), reverse=True)

    def row(it):
        title = e(it["title"])
        if it["url"]:
            title = f'<a href="{e(it["url"])}" target="_blank" rel="noopener">{title}</a>'
        sub = f'<span class="chip">{e(it["sub"])}</span> ' if it.get("sub") else ""
        return (
            f'<tr><td class="num">{e(_cal_period(it))}</td>'
            f'<td><strong>{e(it["kind_label"])}</strong></td>'
            f'<td>{title}<br><small style="color:var(--muted)">{sub}{e(it["summary"])}</small></td></tr>'
        )

    def table(rows, caption=""):
        cap = f"<caption>{e(caption)}</caption>" if caption else ""
        return (
            '<div class="table-scroll"><table>' + cap +
            '<thead><tr><th class="num">기간</th><th>종류</th><th>일정</th></tr></thead><tbody>'
            + "".join(row(it) for it in rows) + "</tbody></table></div>"
        )

    cur_month = today[:7]
    live_months = sorted({it["start"][:7] for it in (ongoing + upcoming)})
    live_months = [m for m in live_months if m >= cur_month]
    month_blocks = []
    for ym in live_months:
        m_start = ym + "-01"
        rows = [it for it in (ongoing + upcoming)
                if it["start"][:7] == ym or (it["start"] < m_start and (not it["end"] or it["end"] >= m_start))]
        rows.sort(key=lambda x: (x["start"], x["title"]))
        if not rows:
            continue
        month_blocks.append(
            f'<h2>{e(_cal_month_label(ym))} <small style="font-weight:400;color:var(--muted)">· {len(rows)}건</small></h2>\n'
            + table(rows) + "\n"
        )

    basis = max(
        _cal_load("pokemongo.json").get("basisDate") or "",
        _cal_load("collabs.json").get("basisDate") or "",
        _cal_load("cardnews.json").get("basisDate") or "",
    ) or today
    desc = (
        "포켓몬 GO 이벤트와 레이드, 공식 콜라보, 카드 대회·신제품 발매 일정을 한 달력에 모았습니다. "
        f"한국시간 기준이며 {basis} 공식 소스 점검을 반영했습니다."
    )
    body = f"""<h1>이벤트 캘린더 — 포켓몬 GO·공식 콜라보·카드 일정</h1>
<p class="lead">포켓몬 GO 이벤트와 레이드, 편의점·브랜드 공식 콜라보, 카드 대회와 신제품 발매 일정을 날짜 하나로 모았습니다. 날짜는 한국시간 기준이고, 진행 중·예정은 오늘 날짜({e(today)})로 자동으로 나뉩니다. 공식 소스가 갱신되면 이 페이지도 다시 만들어집니다.</p>
<div class="panel">
  <h3 style="margin-top:4px">이 페이지를 쓰는 법</h3>
  <ul>
    <li><strong>지금 진행 중</strong> — 오늘 날짜가 기간 안에 있는 일정을 마감이 가까운 순으로 실었습니다.</li>
    <li><strong>월별 일정</strong> — 이번 달부터 시작하는 일정을 달마다 나눠 보여 줍니다. 제목을 누르면 원문 링크가 열립니다.</li>
    <li>카드 게임 대회처럼 현장 준비가 필요한 일정은 <a href="news/">소식 아카이브</a>에 상세 글을 따로 정리합니다.</li>
  </ul>
</div>

<h2>지금 진행 중 <small style="font-weight:400;color:var(--muted)">· {len(ongoing)}건</small></h2>
{table(ongoing) if ongoing else '<p>오늘 기준으로 진행 중인 일정이 없습니다.</p>'}

{''.join(month_blocks) if month_blocks else '<p>예정된 일정이 아직 없습니다.</p>'}

<h2>최근에 끝난 일정</h2>
{table(ended[:12], "참고용 — 이미 기간이 지난 최근 일정(최대 12건)")}

<h2>일정을 직접 확인하는 곳</h2>
<p>날짜·보상·사은품은 각 공식 발표가 최종 기준입니다. 이 캘린더가 다루지 않는 세부 내용은 아래 공식 페이지에서 확인하세요.</p>
<div class="cards">
<a class="card-link" href="https://pokemongo.com/ko/news" target="_blank" rel="noopener"><span class="t">포켓몬 GO 공식 소식</span><span class="s">이벤트·레이드·리서치 공지</span></a>
<a class="card-link" href="https://pokemoncard.co.kr/news" target="_blank" rel="noopener"><span class="t">포켓몬 카드 게임 새소식</span><span class="s">대회·발매·특전 공지</span></a>
<a class="card-link" href="https://pokemonkorea.co.kr/" target="_blank" rel="noopener"><span class="t">포켓몬코리아</span><span class="s">콜라보·전시·이벤트</span></a>
<a class="card-link" href="news/"><span class="t">소식 아카이브</span><span class="s">발매·대회·이벤트를 1차 출처로 정리</span></a>
</div>
<p><a class="cta" href="news/">소식 아카이브 보기</a><a class="cta ghost" href="guides/release-cycle.html">발매·입고 일정 읽기</a><a class="cta ghost" href="magazine/">매거진 보기</a></p>
<p class="note">기준일 {e(basis)} · 포켓몬카드모아는 포켓몬·포켓몬코리아와 무관한 비공식 정보 사이트입니다. 일정은 공지에 따라 바뀔 수 있으니 방문 전 원문을 다시 확인하세요.</p>
"""
    ld = [
        # 2026-12-30 — 화면 브레드크럼의 「./」를 JSON-LD 에 그대로 쓰면 https://pokemoa.co.kr/./ 가 되던 것 수정.
        breadcrumb_ld(path, [(SITE_NAME, "../"), ("이벤트 캘린더", None)]),
        collection_ld(
            path, "포켓몬 카드·포켓몬 GO 이벤트 캘린더", desc,
            [
                {"@type": "ListItem", "position": i, "name": it["title"],
                 "url": it["url"] or page_url(path)}
                for i, it in enumerate((ongoing + upcoming)[:40], start=1)
            ],
            about_name="포켓몬 카드·포켓몬 GO 일정",
            date_modified=basis + "T07:00:00+09:00",
        ),
        article_ld(path, "포켓몬 카드·포켓몬 GO 이벤트 캘린더", desc, section="일정",
                   date_modified=basis + "T07:00:00+09:00"),
    ]
    return path, page(
        path,
        f"이벤트 캘린더 — 포켓몬 GO·공식 콜라보·카드 일정 | {SITE_NAME}",
        desc,
        [(SITE_NAME, "./"), ("이벤트 캘린더", None)],
        body,
        jsonld=ld,
        og_type="website",
    )


# ------------------------------------------------------------------ 매거진
# /magazine/ — 인스타그램 @acewoni_ 카드뉴스·릴스를 웹 기사로 다시 정리한 아카이브(2026-12-30).
# 소식(/news/)이 공식 공지를 1차 출처로 남기는 기록이라면, 매거진은 카드뉴스·릴스에서
# 한 장으로 정리했던 내용을 슬라이드·캡션과 함께 글로 읽도록 옮긴 것입니다.

def magazine_index_page():
    path = "magazine/index.html"
    cards = []
    for m in MAGAZINE_SORTED:
        cover = m["images"][0]
        kind_lbl = "릴스" if m.get("kind") == "reels" else "카드뉴스"
        cards.append(
            f'<li class="feed-item">'
            f'<a class="thumb" href="{m["slug"]}.html" tabindex="-1" aria-hidden="true">'
            f'<img src="../{e(cover["src"])}" alt="{e(cover.get("alt") or m["title"])}" loading="lazy" decoding="async"></a>'
            f'<div class="txt"><p class="kicker">{e(m.get("kicker", ""))} · {kind_lbl} · '
            f'<time datetime="{m["date"]}">{ko_date(m["date"])}</time></p>'
            f'<h2><a href="{m["slug"]}.html">{e(m["title"])}</a></h2>'
            f'<p class="sum">{e(m["deck"])}</p></div></li>'
        )
    items = [
        {"@type": "ListItem", "position": i, "name": m["title"], "url": page_url(f"magazine/{m['slug']}.html")}
        for i, m in enumerate(MAGAZINE_SORTED, start=1)
    ]
    desc = MAGAZINE_DOC.get("lead") or "인스타그램 카드뉴스·릴스를 웹 기사로 정리한 매거진입니다."
    ld = [
        breadcrumb_ld(path, [(SITE_NAME, "../"), ("매거진", None)]),
        collection_ld(path, "포켓몬카드모아 매거진 — 인스타그램 카드뉴스·릴스 아카이브", desc, items,
                      about_name="포켓몬 카드·포켓몬 GO",
                      date_modified=(MAGAZINE_DOC.get("updatedAt") or CALENDAR_UPDATED) + "T07:30:00+09:00"),
    ]
    title = f"매거진 — 인스타그램 카드뉴스·릴스 아카이브 | {SITE_NAME}"
    body = f"""<header class="archive-head">
  <p class="kicker">MAGAZINE</p>
  <h1>매거진 — 인스타그램 카드뉴스·릴스 아카이브</h1>
  <p class="deck">{e(desc)}</p>
  <p class="byline">최근 정리 {len(MAGAZINE_SORTED)}편 · 기준일 {ko_date(MAGAZINE_DOC.get('updatedAt') or CALENDAR_UPDATED)}</p>
</header>
<ul class="feed">
{''.join(cards)}
</ul>
<section class="how">
  <h2>이 매거진을 만드는 법</h2>
  <p>포켓몬카드모아는 인스타그램 <a href="{OPERATOR['instagram']}" target="_blank" rel="noopener me">{OPERATOR['handle']}</a>에 카드뉴스와 릴스를 올립니다. 매거진은 그중에 한 장으로 정리했던 내용을 슬라이드 그림과 함께 글로 다시 옮긴 것입니다. 릴스는 영상을 그대로 싣지 않고, 대본과 표지 이미지를 바탕으로 글로 바꿔 적었습니다.</p>
  <p>소식(<a href="../news/">/news/</a>)이 공식 공지와 보도를 1차 출처로 남기는 기록이라면, 매거진은 한눈에 보기 좋은 편을 목표로 합니다. 같은 행사라도 글을 읽는 목적이 다르면 설명 순서와 표가 달라집니다.</p>
  <p>날짜·보상·가격은 각 글 아래 “확인한 자료”에 링크한 공식 발표가 최종 기준입니다. 글마다 확인한 날짜와 수정일을 함께 남깁니다.</p>
</section>
"""
    return path, news_head(path, title, desc, jsonld=ld, og_type="website", active="magazine") + body + news_foot(path)


def magazine_page(m):
    slug = m["slug"]
    path = f"magazine/{slug}.html"
    imgs = m["images"]
    cover = imgs[0]
    kind_lbl = "릴스" if m.get("kind") == "reels" else "카드뉴스"
    hero_url = BASE + "/" + cover["src"]

    blocks = []
    for sec in m.get("sections", []):
        paras = "".join(f"<p>{p}</p>" for p in sec.get("paras", []))
        ul = ""
        if sec.get("list"):
            ul = "<ul>" + "".join(f"<li>{x}</li>" for x in sec["list"]) + "</ul>"
        blocks.append(f"<h2>{e(sec['h'])}</h2>\n{paras}{ul}")
    body_html = "\n".join(blocks)

    slides_html = ""
    if len(imgs) > 1:
        figs = "".join(
            f'<figure><img src="../{e(im["src"])}" alt="{e(im.get("alt") or m["title"])}" loading="lazy" decoding="async">'
            f'<figcaption>{e(im.get("caption") or (str(i) + "번째 장"))}</figcaption></figure>'
            for i, im in enumerate(imgs[1:], start=2)
        )
        slides_html = (
            '<h2>카드뉴스 슬라이드</h2>\n'
            '<p class="fine">인스타그램 카드뉴스의 2번째 장부터 마지막 장까지입니다. 표지를 포함한 모든 그림은 포켓몬카드모아(@acewoni_)가 직접 만든 카드뉴스입니다.</p>\n'
            f'<div class="mag-slides">{figs}</div>\n'
        )

    facts = "".join(
        f'<div class="fr"><dt>{e(k)}</dt><dd>{e(v)}</dd></div>' for k, v in m.get("facts", [])
    )
    sources = "".join(
        f'<li><a href="{e(s["url"])}" target="_blank" rel="noopener">{e(s["label"])}</a></li>'
        for s in m.get("sources", [])
    )
    related = "".join(
        f'<li><a href="{e(x["href"])}">{e(x["label"])}</a></li>' for x in m.get("related", [])
    )

    order = [x["slug"] for x in MAGAZINE_SORTED]
    i = order.index(slug)
    newer = MAGAZINE_SORTED[i - 1] if i > 0 else None
    older = MAGAZINE_SORTED[i + 1] if i + 1 < len(MAGAZINE_SORTED) else None
    pager = [
        f'<a class="pg prev" href="{older["slug"]}.html"><span>이전 글</span>{e(older["title"])}</a>'
        if older else "<span></span>",
        f'<a class="pg next" href="{newer["slug"]}.html"><span>다음 글</span>{e(newer["title"])}</a>'
        if newer else "<span></span>",
    ]

    title = f"{m['title']} | {SITE_NAME} 매거진"
    desc = m["deck"]
    crumb = (
        '<nav class="crumbs" aria-label="현재 위치">'
        f'<a href="../">{e(SITE_NAME)}</a><span aria-hidden="true">›</span>'
        '<a href="./">매거진</a><span aria-hidden="true">›</span>'
        f'<span aria-current="page">{e(m.get("kicker", "매거진"))}</span></nav>'
    )
    pub_iso = m["date"] + "T11:00:00+09:00"
    mod_iso = (m.get("updated") or m["date"]) + "T11:00:00+09:00"
    ld = [
        {
            "@context": "https://schema.org",
            "@type": "BreadcrumbList",
            "itemListElement": [
                {"@type": "ListItem", "position": 1, "name": SITE_NAME, "item": BASE + "/"},
                {"@type": "ListItem", "position": 2, "name": "매거진", "item": BASE + "/magazine/"},
                {"@type": "ListItem", "position": 3, "name": m["title"], "item": page_url(path)},
            ],
        },
        {
            "@context": "https://schema.org",
            "@type": "Article",
            "@id": page_url(path) + "#article",
            "headline": m["title"],
            "description": desc,
            "url": page_url(path),
            "image": [hero_url],
            "datePublished": pub_iso,
            "dateModified": mod_iso,
            "inLanguage": "ko-KR",
            "articleSection": "매거진",
            "author": operator_ld(),
            "publisher": publisher_ld(),
            "isPartOf": {"@type": "WebSite", "@id": SITE_HOME + "#website", "url": SITE_HOME, "name": SITE_NAME},
            "mainEntityOfPage": {"@type": "WebPage", "@id": page_url(path)},
        },
    ]
    body = f"""{crumb}
<article class="piece mag-{e(m.get('kind', 'cardnews'))}">
  <p class="kicker">{e(m.get('kicker', '매거진'))} · {'릴스' if m.get('kind') == 'reels' else '카드뉴스'}</p>
  <h1>{e(m['title'])}</h1>
  <p class="deck">{e(m['deck'])}</p>
  <p class="byline"><time datetime="{m['date']}">{ko_date(m['date'])}</time> · {SITE_NAME} 매거진 · 인스타그램 {OPERATOR['handle']} {kind_lbl}를 글로 다시 정리</p>
  <figure class="hero-shot">
    <img src="../{e(cover['src'])}" alt="{e(cover.get('alt') or m['title'])}" loading="eager" decoding="async">
    <figcaption>{e(cover.get('caption') or (kind_lbl + ' 표지 · 포켓몬카드모아 @acewoni_'))}</figcaption>
  </figure>
  <div class="body">
{body_html}
  {slides_html}</div>
  <section class="factbox" aria-labelledby="facts-h">
    <h2 id="facts-h">한눈에 보기</h2>
    <dl>{facts}</dl>
  </section>
  <section class="sources" aria-labelledby="src-h">
    <h2 id="src-h">확인한 자료</h2>
    <ul>{sources}</ul>
    <p class="fine">금액·기간은 각 원문이 공지한 값이고, 확인한 날짜는 이 글의 날짜와 같습니다. 원문과 이 글이 다를 때는 원문이 우선이며, 알려 주시면 바로 고칩니다.</p>
  </section>
  <aside class="related" aria-labelledby="rel-h">
    <h2 id="rel-h">이어서 볼 카드·세트</h2>
    <ul>{related}</ul>
  </aside>
  <nav class="pager" aria-label="다른 매거진 글">{pager[0]}{pager[1]}</nav>
</article>
"""
    return path, news_head(path, title, desc, hero_url=hero_url, jsonld=ld, og_type="article", active="magazine") + body + news_foot(path)


# ------------------------------------------------------------------ 빌드
# ── sitemap.xml <lastmod> ──────────────────────────────────────────────────
# lastmod 는 「그 페이지 내용을 마지막으로 바꾼 날」이다. 예전에는 생성된 HTML 이 한 글자라도
# 달라지면 그 페이지를 오늘로 올렸기 때문에, static.css 버전만 올린 빌드에서 색인 59 URL 이
# 모두 같은 날짜(2026-12-10)로 덮어써졌다. 이제는 페이지마다 내용의 출처를 정해 두고 그
# 출처의 마지막 커밋 날짜(git log -1 --format=%cs)를 쓴다. 레이아웃(헤더·푸터·CSS 버전·
# 광고 로더)만 고친 커밋은 아래 출처 파일을 건드리지 않으므로 날짜가 흔들리지 않는다.
#   · 세트·가이드   ← assets/js/data.js (정가·구성·판매처·재고 기준 데이터)
#   · 카드          ← assets/data/card-deep.json + assets/js/data.js (심층 분석글·카드 정보)
#   · 홈            ← data.js · news.json · collabs.json · pokemongo.json · cardnews.json + index.html
#   · 소식 글       ← news.json 의 글마다 date/updated
#   · about         ← ABOUT_UPDATED (소개·검수 절차 글은 생성기 안에 직접 쓰므로 고칠 때 올린다)
#   · privacy/terms ← LEGAL_UPDATED · TERMS_UPDATED
# JSON 데이터 파일이 스스로 밝히는 기준일(updatedAt·checked)도 함께 쓴다 — CI 의 얕은 클론
# 에서도 홈·소식 목록의 날짜가 따라간다.
# git 이 없거나 얕은 클론(depth 1)이라 날짜를 못 구하면 이전 sitemap.xml 의 값을 그대로 지킨다.
#  · GitHub Actions 의 checkout 은 기본이 depth 1 이고, 얕은 경계 커밋은 모든 파일을 「추가」한
#    것처럼 보여 모든 데이터 파일이 오늘 바뀐 것으로 계산된다. 그래서 얕은 클론에서는 git 날짜를
#    믿지 않고 이전 값을 지킨다(빌드가 날짜를 거짓으로 올리는 것보다 안전하다). 전체 기록을 받은
#    클론에서 빌드하면 날짜가 정확히 계산된다.
DATA_JS = "assets/js/data.js"
CARD_DEEP_DATA = "assets/data/card-deep.json"
NEWS_DATA = "assets/data/news.json"
HOME_DATA_FILES = [
    DATA_JS, NEWS_DATA, "assets/data/collabs.json",
    "assets/data/pokemongo.json", "assets/data/cardnews.json",
    KREAM_DATA_JS,
]
ABOUT_UPDATED = "2026-12-30"   # about.html — 데이터 출처·업데이트 주기·면책 보강(2026-12-30)
LEGAL_UPDATED = "2026-11-18"   # privacy.html 본문
# terms.html 은 2026-12-11 에 3항 문구만 고쳤습니다(제보·샘플 → 편의점 앱 조회값).
# 두 문서의 수정일이 다르므로 privacy 의 lastmod 까지 함께 밀리지 않게 따로 둔다.
TERMS_UPDATED = "2026-12-11"

_GIT_DATES = {}
_SHALLOW = None


def is_shallow():
    """저장소가 얕은 클론인지. 얕은 경계 커밋은 모든 파일이 바뀐 것처럼 보여 날짜를 믿을 수 없다."""
    global _SHALLOW
    if _SHALLOW is None:
        try:
            r = subprocess.run(["git", "rev-parse", "--is-shallow-repository"],
                               cwd=ROOT, capture_output=True, text=True, timeout=20)
            _SHALLOW = (r.stdout or "").strip() != "false"
        except (OSError, subprocess.SubprocessError):
            _SHALLOW = True
    return _SHALLOW


def content_date(relpath):
    """저장소 파일 relpath 의 내용 기준일(YYYY-MM-DD). 아직 커밋하지 않은 변경이 있으면 오늘.
    얕은 클론·git 없음처럼 기록을 믿을 수 없으면 None — 부르는 쪽이 이전 sitemap 값을 지킨다."""
    if relpath in _GIT_DATES:
        return _GIT_DATES[relpath]
    date = None
    try:
        dirty = subprocess.run(["git", "status", "--porcelain", "--", relpath],
                               cwd=ROOT, capture_output=True, text=True, timeout=20)
        if dirty.returncode == 0 and (dirty.stdout or "").strip():
            date = LAST_MOD
        elif not is_shallow():
            log = subprocess.run(["git", "log", "-1", "--format=%cs", "--", relpath],
                                 cwd=ROOT, capture_output=True, text=True, timeout=20)
            s = (log.stdout or "").strip()
            if log.returncode == 0 and re.fullmatch(r"\d{4}-\d{2}-\d{2}", s):
                date = s
    except (OSError, subprocess.SubprocessError):
        date = None
    _GIT_DATES[relpath] = date
    return date


def content_sources(path):
    """그 페이지의 내용을 결정하는 파일들 — 이 파일들의 마지막 커밋이 곧 페이지 수정일."""
    if path == "index.html":
        return HOME_DATA_FILES + ["index.html"]
    if path == "calendar.html":
        return ["assets/data/pokemongo.json", "assets/data/collabs.json",
                "assets/data/cardnews.json", DATA_JS, "tools/build-static.py"]
    if path.startswith("magazine/"):
        return [MAGAZINE_FILE, "tools/build-static.py"]
    if path.startswith("cards/"):
        return [CARD_DEEP_DATA, DATA_JS]
    # 시세 표(KREAM 최근 체결)가 들어가는 가이드만 시세 파일의 날짜를 따라간다.
    if path == "guides/market-pop.html":
        return [DATA_JS, KREAM_DATA_JS, "tools/build-static.py"]
    if path.startswith("guides/"):
        # 가이드 본문은 생성기(build-static.py·content_guides.py) 안에 직접 쓴다.
        return [DATA_JS, "tools/build-static.py", "tools/content_guides.py"]
    if path.startswith("sets/"):
        # 세트 고유 해설은 assets/data/set-notes.json 에 있다.
        return [DATA_JS, SET_NOTES_FILE, "tools/build-static.py"]
    if path.startswith("news/"):
        return [NEWS_DATA]
    return []


_DECLARED = {}


def declared_date(relpath):
    """JSON 데이터 파일이 스스로 밝히는 기준일(updatedAt·checked·basisDate). 없으면 None.
    git 기록을 못 쓰는 환경(CI 의 얕은 클론)에서도 홈·소식 목록의 날짜가 따라가게 한다."""
    if not relpath.endswith(".json"):
        return None
    if relpath in _DECLARED:
        return _DECLARED[relpath]
    date = None
    try:
        doc = json.loads((ROOT / relpath).read_text(encoding="utf-8"))
        for key in ("updatedAt", "checked", "basisDate"):
            val = doc.get(key)
            if isinstance(val, str) and re.fullmatch(r"\d{4}-\d{2}-\d{2}", val):
                date = val
                break
    except (OSError, ValueError):
        date = None
    _DECLARED[relpath] = date
    return date


def lastmod_for(path):
    """페이지 하나의 lastmod(YYYY-MM-DD). 정할 수 없으면 None."""
    if path == "guides/faq.html":
        # 2026-12-16 애드센스 보완 — 재고 안내·KREAM 확인일 문구를 이 날 고쳤습니다.
        return FAQ_CHANGED
    if path == "about.html":
        return ABOUT_UPDATED
    if path == "privacy.html":
        return LEGAL_UPDATED
    if path == "terms.html":
        return TERMS_UPDATED
    if path == "magazine/index.html":
        return MAGAZINE_DOC.get("updatedAt") or CALENDAR_UPDATED
    if path.startswith("magazine/"):
        entry = MAGAZINE_BY_SLUG.get(path[len("magazine/"):-len(".html")]) or {}
        own = entry.get("updated") or entry.get("date")
        if own:
            return own
    if path.startswith("news/") and path != "news/index.html":
        entry = NEWS_BY_SLUG.get(path[len("news/"):-len(".html")]) or {}
        own = entry.get("updated") or entry.get("date")
        if own:
            return own
    dates = []
    for src in content_sources(path):
        dates += [d for d in (content_date(src), declared_date(src)) if d]
    return max(dates) if dates else None


def old_lastmods():
    """이전 sitemap.xml 의 loc → lastmod. git 으로 날짜를 못 구할 때 지킬 값으로 쓴다."""
    p = ROOT / "sitemap.xml"
    if not p.exists():
        return {}
    txt = p.read_text(encoding="utf-8")
    return dict(re.findall(r"<loc>([^<]+)</loc>\s*<lastmod>([^<]+)</lastmod>", txt))


def sitemap(paths):
    """paths: 이번에 만든 페이지. 색인 대상이 아닌 카드(noindex)는 부르는 쪽에서 이미 빼고 넘긴다.
    lastmod 는 페이지마다 그 내용의 출처(데이터 파일·글 날짜)를 따라간다 — 레이아웃만 바뀐
    빌드는 어떤 URL 의 날짜도 건드리지 않는다."""
    prev = old_lastmods()

    def lm_for(path):
        return lastmod_for(path) or prev.get(page_url(path)) or LAST_MOD

    fixed = [
        ("", lm_for("index.html"), "daily", "1.0"),
        ("privacy.html", LEGAL_UPDATED, "yearly", "0.3"),
        ("terms.html", TERMS_UPDATED, "yearly", "0.3"),
    ]
    entries = []
    for loc, lm, cf, pr in fixed:
        entries.append((BASE + "/" + loc, lm, cf, pr))
    for p in sorted(paths):
        cf = "weekly"
        loc = page_url(p)
        lm = lm_for(p)
        if p in ("sets/index.html", "guides/index.html", "cards/index.html", "about.html",
                 "calendar.html", "magazine/index.html"):
            pr = "0.8"
        elif p == "news/index.html":
            pr = "0.8"
        elif p.startswith("magazine/"):
            pr, cf = "0.7", "monthly"
        elif p == "calendar.html":
            pr, cf = "0.8", "weekly"
        elif p.startswith("news/"):
            pr, cf = "0.7", "monthly"
        elif p.startswith("sets/m6a"):
            pr = "0.9"
        elif p.startswith("cards/"):
            # 카드 한 장 페이지 — 내용은 세트 데이터를 따라가므로 monthly.
            pr, cf = "0.6", "monthly"
        else:
            pr = "0.7"
        entries.append((loc, lm, cf, pr))
    out = ['<?xml version="1.0" encoding="UTF-8"?>', '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">']
    for loc, lm, cf, pr in entries:
        out.append("  <url>")
        out.append(f"    <loc>{loc}</loc>")
        out.append(f"    <lastmod>{lm}</lastmod>")
        out.append(f"    <changefreq>{cf}</changefreq>")
        out.append(f"    <priority>{pr}</priority>")
        out.append("  </url>")
    out.append("</urlset>")
    return "\n".join(out) + "\n"


def report_lastmods(lastmods):
    """lastmod 분포를 찍는다. 전부 같은 날짜면 경고 — 내용 출처 없이 덮어쓴 신호다."""
    counts = {}
    for d in lastmods:
        counts[d] = counts.get(d, 0) + 1
    line = " · ".join(f"{d} {n}건" for d, n in sorted(counts.items(), reverse=True)) or "(없음)"
    print(f"sitemap lastmod {line}")
    if len(counts) == 1:
        print("warning: 모든 URL 의 lastmod 가 같은 날짜입니다 — 페이지별 내용 출처를 확인하세요",
              file=sys.stderr)


# ── 홈(index.html) 푸터 「소식」 목록 ─────────────────────────────────────────
# 첫 화면 푸터의 「소식」 6줄은 손으로 적지 않는다. index.html 의 아래 마커 사이를
# assets/data/news.json 의 최신 6편으로 이 스크립트가 다시 채운다. 레이아웃·클래스는
# 그대로 두고 <li> 줄만 갈아끼우므로 news.json 한 개만 바뀌어도 홈 푸터가 따라온다.
HOME_FILE = "index.html"
HOME_NEWS_COUNT = 6
HOME_NEWS_START = "<!-- NEWS_FOOTER_START -->"
HOME_NEWS_END = "<!-- NEWS_FOOTER_END -->"
HOME_NEWS_INDENT = "        "
HOME_NEWS_MORE = "<li><a href=\"news/\">소식 아카이브 전체 보기</a></li>"

# ── 홈(index.html) 확인된 데이터 요약 띠 ──────────────────────────────────────
# 첫 화면 본문의 “표시 중 0곳 / 불러오는 중…” 같은 빈 상태 문구를 걷어내고,
# JS 가 돌기 전에도 크롤러와 사람이 읽을 수 있는 실제 숫자 한 줄과 최신 소식 3편 링크를
# 마커 사이에 채운다. 숫자는 모두 이 저장소의 데이터에서 계산한다(지어내지 않는다).
HOME_BRIEF_START = "<!-- DATA_BRIEF_START -->"
HOME_BRIEF_END = "<!-- DATA_BRIEF_END -->"
HOME_BRIEF_NEWS = 3


def osm_store_count():
    """assets/js/data-osm.js 의 내장 좌표 스냅샷에 든 편의점 매장 수(브랜드별 항목 수)."""
    p = ROOT / "assets/js/data-osm.js"
    if not p.exists():
        return None
    src = p.read_text(encoding="utf-8")
    brands = re.findall(r'brand:\s*"([a-z0-9]+)"', src)
    return len(brands) or None


def home_data_brief_block():
    stores = osm_store_count()
    bits = []
    if stores:
        bits.append(f"편의점 4사 매장 <b>{stores:,}곳</b> 좌표")
    bits.append(f"카드 도감 <b>{len(ALL_CARDS)}종</b>(심층 분석 {len(DEEP_BY_ID)}종)")
    bits.append(f"확장팩 <b>{len(SETS)}세트</b>")
    bits.append("재고는 편의점 앱에서 조회한 값만")
    news = "".join(
        f'<li><a href="news/{n["slug"]}.html">{e(n["title"].split(" — ")[0])}</a></li>'
        for n in NEWS_SORTED[:HOME_BRIEF_NEWS]
    )
    return (
        '        <p class="db-line"><b>포케모아 한눈에 보기</b><span>' + " · ".join(bits) + "</span></p>\n"
        '        <ul class="db-news" aria-label="최신 소식">' + news + "</ul>"
    )


def home_with_data_brief(src):
    if HOME_BRIEF_START not in src or HOME_BRIEF_END not in src:
        return None
    head, rest = src.split(HOME_BRIEF_START, 1)
    _old, tail = rest.split(HOME_BRIEF_END, 1)
    return f"{head}{HOME_BRIEF_START}\n{home_data_brief_block()}\n        {HOME_BRIEF_END}{tail}"


def home_news_footer_block():
    lines = [
        f'{HOME_NEWS_INDENT}<li><a href="news/{n["slug"]}.html">{e(n["title"].split(" — ")[0])}</a></li>'
        for n in NEWS_SORTED[:HOME_NEWS_COUNT]
    ]
    lines.append(HOME_NEWS_INDENT + HOME_NEWS_MORE)
    return "\n".join(lines)


def home_with_news_footer(src):
    """마커 사이를 최신 소식 6편으로 바꿔 돌려준다. 마커가 없으면 None."""
    if HOME_NEWS_START not in src or HOME_NEWS_END not in src:
        return None
    head, rest = src.split(HOME_NEWS_START, 1)
    _old, tail = rest.split(HOME_NEWS_END, 1)
    return (
        f"{head}{HOME_NEWS_START}\n"
        f"{home_news_footer_block()}\n"
        f"{HOME_NEWS_INDENT}{HOME_NEWS_END}{tail}"
    )


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--check", action="store_true", help="파일을 쓰지 않고 결과만 확인")
    args = ap.parse_args()

    pages = {}
    pages.update({p: h for p, h in [sets_index_page(), guides_index_page(), cards_index_page(), about_page()]})
    for i, s in enumerate(SETS):
        p, h = set_page(s, i)
        pages[p] = h
    for fn in (guide_price, guide_cvs, guide_market, guide_faq):
        p, h = fn()
        pages[p] = h
    # 2026-12-30 — 신규 가이드 8편 + 이벤트 캘린더 + 매거진(인덱스·개별 글)
    for g in EXTRA_GUIDES:
        p, h = guide_extra(g)
        pages[p] = h
    p, h = calendar_page()
    pages[p] = h
    p, h = magazine_index_page()
    pages[p] = h
    for _m in MAGAZINE_SORTED:
        p, h = magazine_page(_m)
        pages[p] = h
    for s, c in ALL_CARDS:
        p, h = card_page(s, c)
        pages[p] = h
    pages[news_index_page()[0]] = news_index_page()[1]
    for n in NEWS_SORTED:
        p, h = news_page(n)
        pages[p] = h

    # sitemap 에는 색인 대상만 넣는다 — 심층 분석이 없는 카드 페이지는 noindex, follow.
    # lastmod 는 페이지별 내용 출처(데이터 파일·글 날짜)에서 나오므로 레이아웃만 바뀐
    # 빌드(예: static.css 버전만 올림)는 어떤 URL 의 날짜도 바꾸지 않는다.
    indexable = [p for p in pages if not p.startswith("cards/") or p == "cards/index.html" or p[len("cards/"):-len(".html")] in DEEP_BY_ID]
    sm = sitemap(indexable)
    lastmods = re.findall(r"<lastmod>([^<]+)</lastmod>", sm)

    home_path = ROOT / HOME_FILE
    home_src = home_path.read_text(encoding="utf-8")
    home_new = home_with_news_footer(home_src)
    if home_new is None:
        print(f"warning: {HOME_FILE} 에 {HOME_NEWS_START} / {HOME_NEWS_END} 마커가 없어 푸터 소식은 건너뜁니다", file=sys.stderr)
    else:
        brief = home_with_data_brief(home_new)
        if brief is None:
            print(f"warning: {HOME_FILE} 에 {HOME_BRIEF_START} / {HOME_BRIEF_END} 마커가 없어 데이터 요약은 건너뜁니다", file=sys.stderr)
        else:
            home_new = brief

    if args.check:
        for p in sorted(pages):
            print(f"{p:34s} {len(pages[p]):>7d} bytes")
        print(f"sitemap.xml                        {len(sm):>7d} bytes, {sm.count('<url>')} urls")
        print(f"색인 페이지 {len(indexable)} · noindex 카드 {len(pages) - len(indexable)} · 심층 카드 {len(DEEP_BY_ID)}")
        report_lastmods(lastmods)
        if home_new is not None:
            state = "최신" if home_new == home_src else "어긋남 — 다시 돌려 주세요"
            print(f"{HOME_FILE} 푸터 소식 {HOME_NEWS_COUNT}편: {state}")
        return

    for p, t in pages.items():
        dest = ROOT / p
        dest.parent.mkdir(parents=True, exist_ok=True)
        dest.write_text(t, encoding="utf-8")
    (ROOT / "sitemap.xml").write_text(sm, encoding="utf-8")
    footer_written = home_new is not None and home_new != home_src
    if footer_written:
        home_path.write_text(home_new, encoding="utf-8")
    print(
        f"wrote {len(pages)} pages + sitemap.xml ({sm.count('<url>')} urls)"
        + (" + index.html 푸터 소식·데이터 요약" if footer_written else "")
    )
    report_lastmods(lastmods)


if __name__ == "__main__":
    main()
