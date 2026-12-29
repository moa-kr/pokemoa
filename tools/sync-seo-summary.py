#!/usr/bin/env python3
"""포켓몬카드모아 — index.html 초기 HTML '최신 요약'(SEO_SUMMARY) 동기화.

무엇을 하나
  index.html 의 카드 소식·포켓몬 GO·공식 콜라보·주목 카드 TOP 5 는 자바스크립트가
  데이터 파일을 읽어 화면 탭에 그립니다. 그래서 자바스크립트를 실행하지 않는 검색·광고
  봇(애드센스 심사 크롤러 등)이 읽는 초기 HTML 에는 이 네 영역이 비어 있었습니다.
  이 스크립트는 index.html 의 <!-- SEO_SUMMARY_START --> 와 <!-- SEO_SUMMARY_END -->
  마커 사이에 들어 있는 <noscript> 요약 블록을 저장소 데이터에서 직접 계산해 다시 씁니다.

  · 화면 UI·레이아웃·동작은 바뀌지 않습니다 — <noscript> 안은 자바스크립트가 실행되는
    브라우저가 해석·렌더하지 않습니다(숨김 스타일·display:none 같은 속임수 없음).
  · 값은 모두 이 저장소의 데이터에서 계산합니다(지어내지 않음).
      최신 카드 소식   assets/data/cardnews.json   (진행·예정 소식, pin → 최신 날짜 순)
      포켓몬 GO 일정   assets/data/pokemongo.json  (진행 중·예정 중 다음 변화가 가까운 순)
      공식 콜라보      assets/data/collabs.json    (진행 중 → 예정 순, 최신 시작일 순)
      주목 카드 TOP 5  assets/js/kream-data.js     (checked · movers, 최근 체결가 높은 순)
  · '진행 중·예정·지난' 판정은 화면 스크립트와 같은 규칙이되 날짜(KST)만 봅니다.
    하루 안에서는 몇 시에 돌려도 같은 결과가 나옵니다(결정론적).
  · 추가로 tools/build-static.py 가 다시 쓰는 DATA_BRIEF 마커는 건드리지 않습니다.

실행 방법 (06:00 아침 루틴 · 월 07:30 시세 루틴)
  # 1) 데이터(cardnews.json · pokemongo.json · collabs.json · news.json 또는 kream-data.js)를 갱신·푸시한 뒤
  python3 tools/sync-seo-summary.py          # 오늘(KST) 기준으로 index.html 갱신 (바뀐 게 없으면 그대로 둠)
  python3 tools/sync-seo-summary.py --check  # 쓰지 않고 최신 여부만 확인 (어긋나면 종료 코드 1)
  python3 tools/sync-seo-summary.py --date 2026-12-29   # 기준일을 직접 지정(검증용)

  # 2) 검증 (셋 다 0 이어야 함)
  python3 tools/sync-seo-summary.py --check
  python3 tools/build-static.py --check
  python3 tools/check-pages.py

  # 3) index.html 을 데이터 커밋과 함께(또는 바로 이어) origin/main 에 푸시하면 GitHub Pages 가 반영합니다.
  #    .github/workflows/build-static-news.yml 도 데이터 파일(cardnews · pokemongo · collabs ·
  #    kream-data · news)이 푸시되면 이 스크립트를 자동으로 돌려 index.html 을 커밋합니다.

확인
  python3 tools/sync-seo-summary.py --check   → "index.html 최신 요약: 최신"
  라이브: curl -sL https://pokemoa.co.kr/ | grep -c SEO_SUMMARY_START
"""
import argparse
import datetime
import html
import json
import pathlib
import re
import sys
from zoneinfo import ZoneInfo

ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from jsparse import extract  # noqa: E402

KST = ZoneInfo("Asia/Seoul")
INDEX = ROOT / "index.html"
CARDNEWS = ROOT / "assets/data/cardnews.json"
POKEMONGO = ROOT / "assets/data/pokemongo.json"
COLLABS = ROOT / "assets/data/collabs.json"
KREAM_JS = ROOT / "assets/js/kream-data.js"

START = "<!-- SEO_SUMMARY_START -->"
END = "<!-- SEO_SUMMARY_END -->"
TOP_N = 5
EXCERPT_LIMIT = 170


# ------------------------------------------------------------------ 유틸
def e(s):
    return html.escape("" if s is None else str(s), quote=True)


def won(n):
    return f"{int(n):,}원"


def d10(v):
    return v[:10] if isinstance(v, str) and len(v) >= 10 else ""


def first_sentence(text, limit=EXCERPT_LIMIT):
    """본문 첫 문장만 짧게 — 목록 요약용. 길면 단어 경계에서 자르고 '…'."""
    t = re.sub(r"\s+", " ", str(text or "")).strip()
    if not t:
        return ""
    m = re.search(r"[.!?。](?=\s|$)", t)
    s = t[: m.end()].strip() if m else t
    if len(s) > limit:
        cut = s[:limit]
        sp = cut.rfind(" ")
        s = (cut[:sp] if sp > limit // 3 else cut).rstrip(" ,·") + "…"
    return s


def load_json(path):
    return json.loads(path.read_text(encoding="utf-8"))


def item_status(it, today):
    """화면 스크립트(statusOf)와 같은 규칙 · 날짜(KST)만 본다."""
    ov = it.get("statusOverride")
    if ov:
        return str(ov)
    s = d10(it.get("startDate"))
    end = d10(it.get("endDate"))
    if end and end < today:
        return "ended"
    if s and s > today:
        return "upcoming"
    return "ongoing"


# ------------------------------------------------------------------ 카드 소식
def cardnews_live(items, today):
    """cardnews.js 와 같은 규칙 — 마감·기간 경과는 지난 소식, 나머지는 pin → 날짜 내림차순."""
    live, past = [], []
    for it in items:
        tag = str(it.get("tag") or "").strip()
        end = d10(it.get("endDate"))
        date = d10(it.get("date"))
        is_past = (
            tag == "마감"
            or (bool(end) and end < today)
            or (not end and not it.get("ongoing") and bool(date) and date < today)
        )
        (past if is_past else live).append(it)
    live.sort(key=lambda it: d10(it.get("date")), reverse=True)   # 안정 정렬
    live.sort(key=lambda it: 0 if it.get("pin") else 1)           # pin 먼저
    return live, past


def first_http_link(it):
    for l in it.get("links") or []:
        u = str((l or {}).get("url") or "")
        if u.startswith("http://") or u.startswith("https://"):
            return u
    return ""


def cardnews_rows(live, today):
    out = []
    for it in live[:TOP_N]:
        date = d10(it.get("date"))
        end = d10(it.get("endDate"))
        tag = str(it.get("tag") or "").strip()
        period = f"{end}까지" if end else ("상시" if it.get("ongoing") else "")
        meta = " · ".join(x for x in [e(tag), e(period)] if x)
        link = first_http_link(it)
        excerpt = first_sentence(it.get("body"))
        row = f'<time datetime="{e(date)}">{e(date)}</time>'
        if meta:
            row += f" · {meta}"
        row += f" · <strong>{e(it.get('title'))}</strong>"
        if excerpt:
            row += f" — {e(excerpt)}"
        if link:
            row += f' <a href="{e(link)}" rel="noopener">원문</a>'
        out.append(row)
    return out


# ------------------------------------------------------------------ 포켓몬 GO
def pgo_counts(items, today):
    c = {"ongoing": 0, "upcoming": 0, "ended": 0}
    for it in items:
        c[item_status(it, today)] = c.get(item_status(it, today), 0) + 1
    return c


def pgo_pick(items, today, n=TOP_N):
    """진행 중·예정 중 '다음 변화'가 가까운 순.

    진행 중 → 오늘 시작한 일정은 시작일(오늘), 그 밖에는 종료일. 예정 → 시작일.
    (날짜가 없는 상시 항목은 맨 뒤로.)"""
    rows = []
    for it in items:
        st = item_status(it, today)
        if st == "ended":
            continue
        s = d10(it.get("startDate"))
        end = d10(it.get("endDate"))
        if st == "ongoing":
            nxt = s if (s and s == today) else (end or "9999-99-99")
        else:
            nxt = s or end or "9999-99-99"
        rows.append((nxt, 0 if st == "ongoing" else 1, it))
    rows.sort(key=lambda r: (r[0], r[1]))
    return [r[2] for r in rows[:n]]


def pgo_rows(picks, today):
    out = []
    for it in picks:
        st = item_status(it, today)
        s = d10(it.get("startDate"))
        end = d10(it.get("endDate"))
        status_ko = "진행 중" if st == "ongoing" else "예정"
        if st == "ongoing":
            when = f"{end}까지" if end else (f"{s} 시작" if s else "기간 미정")
        else:
            when = f"{s} 시작" if s else (f"{end}" if end else "기간 미정")
        tlabel = str(it.get("typeLabel") or "").strip()
        meta = " · ".join(x for x in [e(status_ko), e(tlabel), e(when)] if x)
        excerpt = first_sentence(it.get("summary"))
        row = f"<strong>{e(it.get('title'))}</strong> · {meta}"
        if excerpt:
            row += f" — {e(excerpt)}"
        link = first_http_link(it)
        if link:
            row += f' <a href="{e(link)}" rel="noopener">원문</a>'
        out.append(row)
    return out


# ------------------------------------------------------------------ 공식 콜라보
def collab_counts(items, today):
    c = {"ongoing": 0, "upcoming": 0, "ended": 0, "global": 0}
    for it in items:
        st = item_status(it, today)
        if it.get("region") == "global":
            c["global"] += 1
        else:
            c[st] = c.get(st, 0) + 1
    return c


COLLAB_ORDER = {"ongoing": 0, "upcoming": 1, "global": 2, "ended": 3}


def collab_pick(items, today, n=TOP_N):
    """collabs.js 기본 목록과 같은 순서 — 진행 중 → 예정 → 해외, 같은 상태는 시작일 내림차순."""
    rows = []
    for it in items:
        st = item_status(it, today)
        if st == "ended":
            continue
        bucket = "global" if it.get("region") == "global" else st
        rows.append((COLLAB_ORDER.get(bucket, 9), d10(it.get("startDate")), it))
    rows.sort(key=lambda r: r[0])
    rows.sort(key=lambda r: r[1], reverse=True)  # 안정 정렬: 같은 날은 파일 순서 유지
    return [r[2] for r in rows[:n]]


def collab_rows(picks, today):
    out = []
    for it in picks:
        st = item_status(it, today)
        status_ko = "해외 · " + ("진행 중" if st == "ongoing" else "예정") if it.get("region") == "global" else (
            "진행 중" if st == "ongoing" else "예정"
        )
        brand = str(it.get("brand") or "").strip()
        cat = str(it.get("categoryLabel") or "").strip()
        period = str(it.get("periodLabel") or "").strip()
        meta = " · ".join(x for x in [e(status_ko), e(cat), e(brand), e(period)] if x)
        row = f"<strong>{e(it.get('title'))}</strong> · {meta}"
        goods = it.get("goods") or []
        if goods:
            row += f" — {e(first_sentence(goods[0], 100))}"
        price = str(it.get("price") or "").strip()
        if price:
            row += f" · 가격 {e(price)}"
        link = first_http_link(it)
        if link:
            row += f' <a href="{e(link)}" rel="noopener">원문</a>'
        out.append(row)
    return out


# ------------------------------------------------------------------ 주목 카드 TOP 5
def kream_load():
    src = KREAM_JS.read_text(encoding="utf-8")
    cache = {}
    checked = extract(src, "checked", cache) or {}
    movers = extract(src, "movers", cache) or []
    return checked, movers


def price_rows(movers):
    """app.js 기본 모드(price)와 같은 순서 — 최근 체결가(lastPrice) 높은 순 TOP 5."""
    rows = [m for m in movers if m and isinstance(m.get("lastPrice"), (int, float)) and m["lastPrice"] > 0]
    rows.sort(key=lambda m: m["lastPrice"], reverse=True)
    out = []
    for m in rows[:TOP_N]:
        direction = m.get("dir") if m.get("dir") in ("up", "down", "flat") else "na"
        if direction == "na":
            delta = "비교 불가"
        elif direction == "flat":
            delta = "보합"
        else:
            pct = m.get("pct")
            pct_txt = "" if pct is None else (f"{abs(float(pct)):.1f}".rstrip("0").rstrip(".") + "%")
            delta = ("▲ " if direction == "up" else "▼ ") + pct_txt
        opt = str(m.get("lastOpt") or "").strip()
        num = str(m.get("num") or "").strip()
        rarity = str(m.get("rarity") or "").strip()
        who = f"{num} · {rarity}" if num and rarity else (num or rarity)
        meta = " · ".join(x for x in [e(who), e(opt), f"최근 체결 {e(won(m['lastPrice']))} ({e(d10(m.get('lastWhen')))})",
                                       f"직전 체결 대비 {e(delta)}", f"거래 {int(m.get('trades') or 0)}건"] if x)
        name = e(m.get("name"))
        url = str(m.get("url") or "")
        if url.startswith("https://") or url.startswith("http://"):
            name = f'<a href="{e(url)}" rel="noopener">{name}</a>'
        out.append(f"{name} · {meta}")
    return out


# ------------------------------------------------------------------ 블록 조립
def build_block(today):
    cn = load_json(CARDNEWS)
    pg = load_json(POKEMONGO)
    cb = load_json(COLLABS)
    checked, movers = kream_load()

    cn_live, cn_past = cardnews_live(cn.get("items") or [], today)
    pg_cnt = pgo_counts(pg.get("items") or [], today)
    pg_pick = pgo_pick(pg.get("items") or [], today)
    cb_cnt = collab_counts(cb.get("items") or [], today)
    cb_pick = collab_pick(cb.get("items") or [], today)
    prices = price_rows(movers)

    cn_basis = d10(cn.get("basisDate")) or today
    pg_basis = d10(pg.get("basisDate")) or today
    cb_basis = d10(cb.get("basisDate")) or today
    kream_date = d10(checked.get("date")) or ""
    kream_time = str(checked.get("time") or "").strip()
    kream_checked = (kream_date + (" " + kream_time if kream_time else "")).strip()

    lines = []
    lines.append("  <noscript>")
    lines.append('    <section class="wrap seo-summary" aria-label="포케모아 최신 요약">')
    lines.append(f"      <h2>포케모아 최신 요약 — {e(today)} (KST) 기준</h2>")
    lines.append(
        "      <p>자바스크립트 없이 열린 경우를 위해 오늘 기준 최신 카드 소식·포켓몬 GO 일정·공식 콜라보·"
        "주목 카드 시세를 한데 정리했습니다. 값은 포케모아가 공식 1차 출처에서 확인해 데이터에 "
        "반영한 내용과 같습니다.</p>"
    )

    if len(cn_live) > TOP_N:
        cn_head = f"최신 카드 소식: 진행·예정 {len(cn_live)}건 중 최신 {TOP_N}건 (기준일 {e(cn_basis)})"
    else:
        cn_head = f"최신 카드 소식: 진행·예정 {len(cn_live)}건 (기준일 {e(cn_basis)})"
    lines.append(f"      <h3>{cn_head}</h3>")
    if cn_live:
        lines.append("      <ul>")
        for r in cardnews_rows(cn_live, today):
            lines.append(f"        <li>{r}</li>")
        lines.append("      </ul>")
    else:
        lines.append("      <p>지금은 진행 중인 카드 소식이 없습니다.</p>")

    lines.append(
        f"      <h3>포켓몬 GO 일정·소식: 진행 중 {pg_cnt['ongoing']}건 · 예정 {pg_cnt['upcoming']}건 · 다음 변화가 가까운 일정 {len(pg_pick)}건 (기준일 {e(pg_basis)})</h3>"
    )
    if pg_pick:
        lines.append("      <ul>")
        for r in pgo_rows(pg_pick, today):
            lines.append(f"        <li>{r}</li>")
        lines.append("      </ul>")
    else:
        lines.append("      <p>지금은 진행 중이거나 예정된 포켓몬 GO 일정이 없습니다.</p>")

    lines.append(
        f"      <h3>공식 콜라보: 진행 중 {cb_cnt['ongoing']}건 · 해외 {cb_cnt['global']}건 · 마감 {cb_cnt['ended']}건 · 최신 {len(cb_pick)}건 (기준일 {e(cb_basis)})</h3>"
    )
    if cb_pick:
        lines.append("      <ul>")
        for r in collab_rows(cb_pick, today):
            lines.append(f"        <li>{r}</li>")
        lines.append("      </ul>")
    else:
        lines.append("      <p>지금은 진행 중이거나 예정된 공식 콜라보가 없습니다.</p>")

    lines.append(
        f"      <h3>주목 카드 시세 TOP 5: KREAM 한글판 · 최근 체결가 높은 순 (확인 {e(kream_checked)} KST)</h3>"
    )
    if prices:
        lines.append("      <ol>")
        for r in prices:
            lines.append(f"        <li>{r}</li>")
        lines.append("      </ol>")
    else:
        lines.append("      <p>확인된 최근 체결 시세가 없습니다.</p>")
    lines.append(
        "      <p>시세는 KREAM 한글판 비로그인 공개 최근 체결가이고 수수료·배송비는 별도입니다. "
        "확인 시점 값이라 지금과 다를 수 있습니다.</p>"
    )
    lines.append("    </section>")
    lines.append("  </noscript>")
    return "\n".join(lines)


def replace_region(src, block):
    if START not in src or END not in src:
        raise SystemExit(f"index.html 에 {START} / {END} 마커가 없습니다")
    head, rest = src.split(START, 1)
    _old, tail = rest.split(END, 1)
    return f"{head}{START}\n{block}\n  {END}{tail}"


def current_region(src):
    if START not in src or END not in src:
        return None
    head, rest = src.split(START, 1)
    _old, tail = rest.split(END, 1)
    return f"{START}\n{_old}{END}"


def main():
    ap = argparse.ArgumentParser(description="index.html 초기 HTML 최신 요약(SEO_SUMMARY) 동기화")
    ap.add_argument("--check", action="store_true", help="파일을 쓰지 않고 최신 여부만 확인(어긋나면 종료 1)")
    ap.add_argument("--date", help="기준일 고정 YYYY-MM-DD (기본: 오늘 KST)")
    args = ap.parse_args()

    today = args.date or datetime.datetime.now(KST).date().isoformat()
    if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", today):
        raise SystemExit(f"--date 형식이 잘못됐습니다: {today} (YYYY-MM-DD)")

    src = INDEX.read_text(encoding="utf-8")
    block = build_block(today)
    new_src = replace_region(src, block)

    if args.check:
        same = new_src == src
        print(f"index.html 최신 요약: {'최신' if same else '어긋남 — python3 tools/sync-seo-summary.py 를 실행하세요'}")
        if not same:
            return 1
        return 0

    if new_src == src:
        print("index.html 최신 요약: 변경 없음 (이미 최신)")
        return 0
    INDEX.write_text(new_src, encoding="utf-8")
    print("index.html 최신 요약: 갱신 완료")
    return 0


if __name__ == "__main__":
    sys.exit(main())
