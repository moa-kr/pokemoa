/* =========================================================================
 * 포켓몬카드모아 — 포켓몬 GO 일정·소식 칸 (달력 + 목록)
 * 데이터: assets/data/pokemongo.json  (이 파일만 고치면 화면이 갱신됩니다)
 *   - 새 일정은 items 배열에 한 건 추가하면 달력·목록에 함께 반영됩니다.
 *   - 달력은 startDate / endDate 만 보고 그립니다(시각은 startTime·endTime).
 *     · 두 날짜가 같으면 하루 일정(칩), 8일 이상 이어지면 기간 일정(막대)입니다.
 *     · startDate 가 비어 있으면 endDate 하루에 "~종료"로 표시합니다.
 *     · 둘 다 비어 있는 안내성 항목(매주 루틴 등)은 달력에 넣지 않고 목록에만 둡니다.
 *   - 기간이 지나면 날짜로 상태가 자동으로 바뀝니다(진행 중 / 예정 / 종료).
 *   - 시각은 모두 한국시간(KST)이고, startTime·endTime 이 비어 있으면 날짜만 비교합니다.
 *   - sourceLabel: "공식" = pokemongo.com/ko 공지, "게임 내 공지" = 게임 안에서 안내되는 일정.
 * ========================================================================= */
(function () {
  "use strict";

  var sectionEl = document.getElementById("pgoSection");
  var listEl = document.getElementById("pgoList");
  if (!sectionEl || !listEl) return;

  var summaryEl = document.getElementById("pgoSummary");
  var statusRow = document.getElementById("pgoStatusRow");
  var typeRow = document.getElementById("pgoTypeRow");
  var srcEl = document.getElementById("pgoSrc");
  var calGrid = document.getElementById("pgoCalGrid");
  var calWrap = document.getElementById("pgoCalWrap");
  var dayPanel = document.getElementById("pgoDayPanel");
  var weekStrip = document.getElementById("pgoWeekStrip");
  var weekCards = document.getElementById("pgoWeekCards");
  var weekRange = document.getElementById("pgoWeekRange");
  var longBox = document.getElementById("pgoLongBox");
  var longLabel = document.getElementById("pgoLongLabel");
  var longList = document.getElementById("pgoLongList");
  var monthLabel = document.getElementById("pgoMonthLabel");
  var monthNav = document.getElementById("pgoMonthNav");
  var listView = document.getElementById("pgoListView");
  var viewBtns = sectionEl.querySelectorAll("[data-pgo-view]");
  var navBtns = sectionEl.querySelectorAll("[data-pgo-nav]");

  var DATA_URL = "assets/data/pokemongo.json";
  var DOW = ["일", "월", "화", "수", "목", "금", "토"];
  var TYPE_KEYS = { season: 1, event: 1, weekly: 1, raid: 1, max: 1, pass: 1, news: 1 };
  var LONG_SPAN_DAYS = 14; /* 14일 이상(시즌·패스·상시)은 달력 칸에서 빼고 달력 아래 접이식 영역으로 */
  var MAX_CHIPS = 2; /* 날짜 칸에 넣는 짧은 글자 칩 수 — 나머지는 +N */
  var WEEK_DAYS = 7; /* 상단 「오늘 · 이번 주 핵심」 범위(오늘~향후 7일) */

  var STATUS_LABEL = { ongoing: "진행 중", upcoming: "예정", ended: "종료" };
  var STATUS_ORDER = { ongoing: 0, upcoming: 1, ended: 2 };

  var state = {
    status: "all",
    type: "all",
    data: null,
    view: "calendar",
    month: "", /* YYYY-MM */
    day: "", /* YYYY-MM-DD */
    open: {} /* 「더 보기」로 펼친 카드 키 — 다시 그려도 펼침을 유지합니다. */
  };

  /* ------------------------------------------------------------ 날짜 도구 */
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function ymd(d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
  function todayKey() { return ymd(new Date()); }
  function nowMinutes() {
    var d = new Date();
    return d.getHours() * 60 + d.getMinutes();
  }
  function timeToMinutes(v) {
    if (typeof v !== "string" || v.indexOf(":") < 0) return null;
    var p = v.split(":");
    var h = Number(p[0]);
    var m = Number(p[1]);
    if (!isFinite(h) || !isFinite(m)) return null;
    return h * 60 + m;
  }
  function dateOnly(v) {
    return typeof v === "string" && v.length >= 10 ? v.slice(0, 10) : "";
  }
  function stamp(date, time) {
    var d = dateOnly(date);
    if (!d) return "";
    return d + "T" + (time || "00:00");
  }
  function addDays(key, n) {
    var d = new Date(key + "T00:00:00");
    d.setDate(d.getDate() + n);
    return ymd(d);
  }
  function daysBetween(fromKey, toKey) {
    var a = new Date(fromKey + "T00:00:00");
    var b = new Date(toKey + "T00:00:00");
    return Math.round((b - a) / 86400000);
  }
  function mmdd(key) {
    return key ? key.slice(5, 7) + "/" + key.slice(8, 10) : "";
  }
  function escapeHtml(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  /* ------------------------------------------------------------- 상태 */
  function statusOf(item, today, nowMin) {
    if (item.statusOverride) return item.statusOverride;
    var start = dateOnly(item.startDate);
    var end = dateOnly(item.endDate);
    if (end && end < today) return "ended";
    if (end && end === today) {
      var endMin = timeToMinutes(item.endTime);
      if (endMin != null && nowMin > endMin) return "ended";
    }
    if (start && start > today) return "upcoming";
    if (start && start === today) {
      var startMin = timeToMinutes(item.startTime);
      if (startMin != null && nowMin < startMin) return "upcoming";
    }
    return "ongoing";
  }

  function isToday(item, today) {
    var start = dateOnly(item.startDate);
    var end = dateOnly(item.endDate) || start;
    return start && start <= today && today <= end;
  }

  function statusChip(item, status, today) {
    var cls = "pgo-badge is-" + status;
    var label = STATUS_LABEL[status] || "진행 중";
    var tail = "";
    var start = dateOnly(item.startDate);
    var end = dateOnly(item.endDate);
    if (status === "ongoing" && end) {
      var left = daysBetween(today, end);
      tail = left > 0 ? '<span class="pgo-dday">D-' + left + "</span>" : '<span class="pgo-dday">오늘 종료</span>';
    } else if (status === "upcoming" && start) {
      var soon = daysBetween(today, start);
      if (soon > 0) tail = '<span class="pgo-dday">D-' + soon + "</span>";
    } else if (status === "ended" && end) {
      tail = '<span class="pgo-dday">' + escapeHtml(mmdd(end)) + " 종료</span>";
    }
    return '<span class="' + cls + '">' + escapeHtml(label) + tail + "</span>";
  }

  /* ------------------------------------------------------- 달력 범위 계산 */
  /* 달력에 그릴 기간(시작·끝). 날짜가 하나도 없으면 null(달력 제외). */
  function rangeOf(item) {
    var s = dateOnly(item.startDate);
    var e = dateOnly(item.endDate);
    if (!s && !e) return null;
    if (!s) s = e;
    if (!e) e = s;
    if (e < s) { var t = s; s = e; e = t; }
    return { start: s, end: e };
  }
  function spanDays(item) {
    var r = rangeOf(item);
    return r ? daysBetween(r.start, r.end) : 0;
  }
  function inRange(item, key) {
    var r = rangeOf(item);
    return !!r && r.start <= key && key <= r.end;
  }
  function typeClass(item) {
    var t = String(item.type || "");
    return TYPE_KEYS[t] ? "pgc-" + t : "pgc-news";
  }

  /* 날짜 칸에 넣을 짧은 이름 — 제목에서 꼬리 설명·연월을 덜어냅니다.
     (데이터에 short 필드가 있으면 그것을 먼저 씁니다) */
  var RECURRING_HEAD = { "레이드 아워": 1, "스포트라이트 아워": 1, "맥스 먼데이": 1 };
  function titleParts(item) {
    var s = String(item.title || "");
    s = s.replace(/\s*\([^()]*\)\s*$/, "");
    s = s.replace(/\s*\([^()]*\)\s*$/, "");
    s = s.replace(/^\d{4}년\s*(\d+월\s*)?/, "");
    var parts = s.split(/\s+—\s+/);
    return { head: (parts[0] || "").trim(), tail: parts.length > 1 ? parts[parts.length - 1].trim() : "" };
  }
  function trimSegment(s) {
    var seg = String(s || "").split(/\s+·\s+/)[0];
    return (seg || "").trim();
  }
  function shortLabel(item) {
    if (item.short) return String(item.short);
    var p = titleParts(item);
    /* 매주 반복되는 아워·먼데이는 사람이 부르는 이름 그대로 */
    if (p.tail && RECURRING_HEAD[p.head]) return p.head;
    /* "— 이름은 아직 미발표" 처럼 꼬리가 설명문이면 앞쪽 제목을 씁니다 */
    if (p.tail && !/^(이름은|시간|대상)/.test(p.tail) && !/미발표/.test(p.tail)) return trimSegment(p.tail);
    return trimSegment(p.head || p.tail);
  }
  function headLabel(item) {
    var p = titleParts(item);
    return RECURRING_HEAD[p.head] ? p.head : (p.head || trimSegment(p.tail));
  }

  /* --------------------------------------------- 글자 칩 이름 (C안, 2026-12-06)
     달력 칸에는 점·막대 대신 2~3글자 짧은 이름만 넣습니다(커데·아워·전설8).
     데이터의 short → 제목 머리/꼬리 순으로 고르고, 반복 일정은 사람이 부르는 이름을 씁니다. */
  var CHIP_RULES = [
    [/커뮤니티 데이/, "커데"],
    [/부화데이/, "부화"],
    [/스포트라이트 아워/, "아워"],
    [/레이드 아워/, "아워"],
    [/클론 스페셜 레이드 데이|클론 포켓몬/, "뮤츠"],
    [/맥스 먼데이|맥스배틀 데이|거다이맥스/, "맥스"],
    [/전설\s*8종/, "전설8"],
    [/GO배틀리그|배틀리그/, "배틀"],
    [/그림자 레이드|그림자/, "그림자"],
    [/메가 레이드/, "메가"],
    [/5성 레이드/, "5성"],
    [/GO패스/, "패스"],
    [/GO ?Tour/i, "알로라"],
    [/Champions/i, "챔피언"],
    [/Choose Your Path/i, "리서치"],
    [/열대낙원/, "열대"]
  ];
  /* 제목 앞머리가 '레이드'처럼 알맹이 없는 말이면 뒤 이름(보스)에서 칩 이름을 가져옵니다. */
  var GENERIC_HEAD = {
    "레이드": 1, "레이드 교체": 1, "5성 레이드": 1, "메가 레이드": 1, "그림자 레이드": 1,
    "맥스배틀": 1, "레이드 데이": 1, "이벤트": 1
  };
  function compactWord(s, max) {
    var t = String(s || "").replace(/\s+/g, " ").trim();
    if (!t) return "";
    if (t.length <= max) return t;
    var words = t.split(" ");
    if (words.length > 1 && words[0].length <= max) return words[0];
    return t.slice(0, max).trim();
  }
  function chipLabel(item) {
    var probe = String(item.title || "") + " " + String(item.short || "");
    for (var i = 0; i < CHIP_RULES.length; i++) {
      if (CHIP_RULES[i][0].test(probe)) return CHIP_RULES[i][1];
    }
    var p = titleParts(item);
    var pick = p.head && !GENERIC_HEAD[p.head] ? p.head : (p.tail || p.head);
    pick = pick || item.short || item.title;
    var lab = compactWord(pick, 4);
    if (!lab && item.short) lab = compactWord(item.short, 4);
    return lab || "일정";
  }
  /* 상단 카드에 쓰는 제목 — 레이드처럼 머리가 밋밋하면 보스·이벤트 이름을 씁니다. */
  function stripTitle(item) {
    var p = titleParts(item);
    var head = p.head || "";
    var tail = p.tail || "";
    var base = head && !GENERIC_HEAD[head] ? head : (tail || head);
    var s = String(item.short || "").trim();
    var dateLike = /^\d/.test(s) || /^레이드\s*\d/.test(s);
    if (!dateLike && s.length >= 2 && (GENERIC_HEAD[head] || base.length > 14)) base = s;
    return (base || item.title || "").trim();
  }

  /* ---------------------------------------- 장기 일정 판별 (C안)
     시즌·패스·상시 소식처럼 14일 이상 이어지는 항목은 달력 칸과 칩에서 빼고,
     달력 아래 접이식 「진행 중인 시즌·패스·상시 소식」으로 보냅니다. */
  function isLong(item) {
    return spanDays(item) >= LONG_SPAN_DAYS;
  }

  /* ---------------------------------------------- 접기/펼치기 (v4.83)
     목록·날짜 패널 모두 처음에는 「날짜 + 큰 제목 + 핵심 한 줄」만 보이고,
     「더 보기」를 누를 때만 기간 전체·요약 본문·특징 목록·원문 링크가 펼쳐집니다.
     펼친 카드는 state.open 에 키를 남겨 다시 그려도(필터·월 이동) 그대로 펼쳐 둡니다. */
  function dowOf(key) {
    var d = new Date(key + "T00:00:00");
    return isFinite(d.getTime()) ? DOW[d.getDay()] : "";
  }
  /* 제목 위에 다는 짧은 날짜 — 12/02(수) 10:00~23:59 · 12/02(수)~12/07(월) · ~12/07(월) */
  function whenShort(item) {
    var s = dateOnly(item.startDate);
    var e = dateOnly(item.endDate);
    var st = item.startTime || "";
    var et = item.endTime || "";
    if (s && e && s === e) {
      var same = st && et ? st + "~" + et : st ? st + "부터" : et ? et + "까지" : "";
      return mmdd(s) + "(" + dowOf(s) + ")" + (same ? " " + same : "");
    }
    if (s && e) return mmdd(s) + "(" + dowOf(s) + ")~" + mmdd(e) + "(" + dowOf(e) + ")";
    if (s) return mmdd(s) + "(" + dowOf(s) + ")부터" + (st ? " " + st : "");
    if (e) return "~" + mmdd(e) + "(" + dowOf(e) + ")" + (et ? " " + et : "");
    return "";
  }
  /* 접힌 카드에는 요약 한 줄을 두지 않습니다(v4.84 — 사용자 요청).
     접힌 상태는 「배지 · 날짜 · 큰 제목 · 더 보기」뿐이고, 요약 본문·특징·링크는
     「더 보기」를 눌렀을 때만 펼쳐집니다. */
  /* 제목 끝에 붙은 날짜 괄호((11/25~12/1))는 바로 위 날짜 줄과 겹치므로 화면에서만 덜어 냅니다.
     데이터(item.title)는 그대로 두고, 제목 전문은 title 속성에 남깁니다. */
  function cleanTitle(item) {
    var t = String((item && item.title) || "");
    return t.replace(/\s*\(\s*\d{1,2}\/\d{1,2}\s*[~\-–]\s*\d{1,2}\/\d{1,2}\s*\)\s*$/, "").trim() || t;
  }
  function isOpen(key) { return !!state.open[key]; }
  function toggleState(key) {
    if (state.open[key]) delete state.open[key];
    else state.open[key] = 1;
    return !!state.open[key];
  }
  function moreLabel(open) { return open ? "접기" : "더 보기"; }

  /* ---------------------------------------------------------- 필터 칩 */
  function chipRow(rowEl, items, current, onPick) {
    if (!rowEl) return;
    var label = rowEl.getAttribute("data-label") || "";
    rowEl.innerHTML = (label ? '<span class="pgo-filter-label">' + escapeHtml(label) + "</span>" : "") +
      items.map(function (it) {
        var on = it.key === current;
        return '<button type="button" class="pgo-chip' + (it.soft ? " is-soft" : "") + (on ? " is-on" : "") +
          '" data-pick="' + escapeHtml(it.key) + '" aria-pressed="' + on + '">' + escapeHtml(it.label) + "</button>";
      }).join("");
    rowEl.querySelectorAll("[data-pick]").forEach(function (b) {
      b.addEventListener("click", function () {
        onPick(b.getAttribute("data-pick"));
      });
    });
  }

  function buildFilters() {
    chipRow(statusRow, [
      { key: "all", label: "전체" },
      { key: "ongoing", label: "진행 중" },
      { key: "upcoming", label: "예정" },
      { key: "ended", label: "종료" }
    ], state.status, function (key) {
      state.status = key;
      buildFilters();
      render();
      track("pgo_status", { status: key });
    });

    var types = [{ key: "all", label: "전체", soft: true }].concat((state.data.categories || []).map(function (c) {
      return { key: c.key, label: c.label, soft: true };
    }));
    chipRow(typeRow, types, state.type, function (key) {
      state.type = key;
      buildFilters();
      render();
      track("pgo_type", { type: key });
    });
  }

  /* ------------------------------------------------------------ 필터 적용 */
  function filteredItems(today, nowMin) {
    return (state.data.items || []).filter(function (it) {
      var s = statusOf(it, today, nowMin);
      if (state.status !== "all" && s !== state.status) return false;
      if (state.type !== "all" && it.type !== state.type) return false;
      return true;
    });
  }
  function itemsOnDay(items, key) {
    return items.filter(function (it) { return inRange(it, key); });
  }

  /* ------------------------------------------------------------ 카드(목록) */
  function cardHtml(item, today, nowMin) {
    var status = statusOf(item, today, nowMin);
    var key = "l-" + String(item.id || item.title || "");
    var open = isOpen(key);
    var when = whenShort(item);
    var highlights = (item.highlights || []).map(function (h) {
      return "<li>" + escapeHtml(h) + "</li>";
    }).join("");
    var links = (item.links || []).map(function (l) {
      return '<a href="' + escapeHtml(l.url) + '" target="_blank" rel="noopener">' + escapeHtml(l.label) + " ↗</a>";
    }).join("");
    var todayTag = isToday(item, today) && status !== "ended" ? '<span class="pgo-today">오늘</span>' : "";

    /* 접힌 상태에서도 기간은 한 줄로 남깁니다(요약이 없거나 짧은 일정은 이 줄이 핵심 정보). */
    var detail =
      (item.summary ? '<p class="pgo-summary-text">' + escapeHtml(item.summary) + "</p>" : "") +
      (highlights ? '<ul class="pgo-points">' + highlights + "</ul>" : "") +
      (links ? '<div class="pgo-links">' + links + "</div>" : "");
    var hasDetail = !!(item.summary || highlights.length || links.length);

    var head =
      '<button type="button" class="pgo-head" data-pgo-toggle="' + escapeHtml(key) + '"' +
        ' aria-expanded="' + (open ? "true" : "false") + '" aria-controls="pgol-' + escapeHtml(key) + '">' +
        (when ? '<span class="pgo-when">' + escapeHtml(when) + "</span>" : "") +
        '<span class="pgo-title" title="' + escapeHtml(item.title) + '">' + escapeHtml(cleanTitle(item)) + "</span>" +
        (hasDetail ? '<span class="pgo-more">' + moreLabel(open) + ' <i aria-hidden="true">' + (open ? "▲" : "▼") + "</i></span>" : "") +
      "</button>";

    return '<li class="pgo-card is-' + status + '" data-status="' + status + '" data-type="' + escapeHtml(item.type || "") + '">' +
      '<div class="pgo-top">' +
        '<span class="pgo-type">' + escapeHtml(item.typeLabel || "") + "</span>" +
        todayTag +
        '<span class="pgo-src is-' + (item.sourceLabel === "공식" ? "official" : "notice") + '">' +
          escapeHtml(item.sourceLabel || "공식") + "</span>" +
        statusChip(item, status, today) +
      "</div>" +
      head +
      (hasDetail
        ? '<div class="pgo-detail" id="pgol-' + escapeHtml(key) + '"' + (open ? "" : " hidden") + ">" +
            '<p class="pgo-period">' + escapeHtml(item.periodLabel || "") + "</p>" + detail +
          "</div>"
        : "") +
      "</li>";
  }

  function sortKey(item, today, nowMin) {
    var status = statusOf(item, today, nowMin);
    var start = stamp(item.startDate, item.startTime) || "9999-99-99T99:99";
    var end = stamp(item.endDate, item.endTime) || "9999-99-99T99:99";
    return { status: status, start: start, end: end };
  }

  function renderList(list, today, nowMin) {
    if (!list.length) {
      listEl.innerHTML = '<li class="pgo-empty">조건에 맞는 일정이 없습니다. 다른 필터를 눌러 보세요.</li>';
    } else {
      listEl.innerHTML = list.map(function (it) { return cardHtml(it, today, nowMin); }).join("");
    }
    /* v4.83 — 원문 링크 추적은 목록 전체 클릭 처리(handleToggleClick 옆)에서 한 번만 합니다. */
  }

  function renderSummary(all, today, nowMin) {
    if (!summaryEl || !state.data) return;
    var counts = { ongoing: 0, upcoming: 0, ended: 0 };
    all.forEach(function (it) {
      var s = statusOf(it, today, nowMin);
      counts[s] = (counts[s] || 0) + 1;
    });
    /* C안 — 숫자-단위가 줄바꿈으로 끊기지 않도록 묶음(.pgo-stat)마다 white-space: nowrap. */
    summaryEl.innerHTML =
      '<span class="pgo-stat">진행 중 <b>' + counts.ongoing + '</b>건</span>' +
      '<span class="pgo-stat">예정 <b>' + counts.upcoming + '</b>건</span>' +
      '<span class="pgo-stat">종료 <b>' + counts.ended + '</b>건</span>' +
      '<span class="pgo-stat is-meta">기준 ' + escapeHtml(mmdd(state.data.basisDate || today)) + ' · 한국시간</span>';
  }

  /* ================================================================ C안 (2026-12-06)
     1) 달력 바로 위 「오늘 · 이번 주 핵심」 가로 카드 — 오늘~향후 7일 안에 시작·마감하는 단기 일정
     2) 달력 칸은 점·막대 대신 2~3글자 글자 칩(최대 2개 + N)
     3) 시즌·패스·상시 소식(14일 이상)은 달력 아래 접이식 목록으로 분리
     ================================================================= */
  var TYPE_WEIGHT = { event: 3, raid: 3, max: 3, weekly: 3, pass: 2, news: 1, season: 0 };

  /* 상단 카드로 올릴 항목 — 단기 일정 중 7일 안에 시작/마감이 있는 것만. */
  function weekEntries(items, today, nowMin) {
    var endKey = addDays(today, WEEK_DAYS);
    var picked = [];
    items.forEach(function (it) {
      if (isLong(it)) return;
      if (statusOf(it, today, nowMin) === "ended") return;
      var r = rangeOf(it);
      if (!r || r.start > endKey || r.end < today) return;
      var starts = r.start >= today && r.start <= endKey;
      var ends = r.end >= today && r.end <= endKey;
      if (!starts && !ends) return;
      var day = starts ? r.start : r.end;
      var kind = starts && r.start === r.end ? "both" : starts ? "start" : "end";
      var dday = daysBetween(today, day);
      var weight = (TYPE_WEIGHT[it.type] || 1) * 10;
      if (/커뮤니티 데이|레이드 데이|부화데이|맥스배틀 데이|GO ?Tour/i.test(it.title || "")) weight += 40;
      if (starts) weight += 12;
      if (kind === "end") weight += dday <= 3 ? 14 : 4;
      weight -= dday * 1.5;
      picked.push({ day: day, kind: kind, dday: dday, weight: weight, items: [it] });
    });
    picked.sort(function (a, b) { return b.weight - a.weight || (a.day < b.day ? -1 : 1); });
    /* 같은 날 같은 종류(예: 5성·메가 레이드 동시 마감)는 한 장으로 묶어 카드 자리를 아깁니다. */
    var out = [], seen = {};
    picked.forEach(function (e) {
      var key = e.day + "|" + (e.kind === "start" ? "s" : e.kind === "end" ? "e" : "b") + "|" + e.items[0].type;
      if (seen[key]) { seen[key].items.push(e.items[0]); return; }
      seen[key] = e;
      out.push(e);
    });
    return out.slice(0, 5);
  }

  function renderWeekStrip(items, today, nowMin) {
    if (!weekStrip || !weekCards) return;
    if (state.view === "list") { weekStrip.hidden = true; return; }
    var entries = weekEntries(items, today, nowMin);
    if (!entries.length) {
      weekStrip.hidden = true;
      weekCards.innerHTML = "";
      return;
    }
    weekStrip.hidden = false;
    if (weekRange) weekRange.textContent = mmdd(today) + "~" + mmdd(addDays(today, WEEK_DAYS));
    weekCards.innerHTML = entries.map(function (e) {
      var it = e.items[0];
      var when = e.kind === "end"
        ? (e.dday === 0 ? "오늘 마감" : "D-" + e.dday + " 마감")
        : e.kind === "start"
          ? (e.dday === 0 ? "오늘 시작" : "D-" + e.dday + " 시작")
          : (e.dday === 0 ? "오늘" : "D-" + e.dday);
      var title = e.items.length > 1
        ? e.items.slice(0, 3).map(chipLabel).join(" · ")
        : stripTitle(it);
      return '<button type="button" class="pgo-week-card ' + typeClass(it) + (state.day === e.day ? " is-on" : "") + '"' +
        ' data-week-day="' + e.day + '" aria-label="' + escapeHtml(when + " " + title + " — " + mmdd(e.day) + " 그날 보기") + '">' +
        '<span class="pgo-week-when">' + escapeHtml(when) + '</span>' +
        '<span class="pgo-week-title">' + escapeHtml(title) + '</span>' +
        '<span class="pgo-week-meta">' + escapeHtml(mmdd(e.day) + "(" + dowOf(e.day) + ") " + (it.typeLabel || "")) + '</span>' +
        '</button>';
    }).join("");
  }

  function renderLongBox(items, today, nowMin) {
    if (!longBox || !longList) return;
    if (state.view === "list") { longBox.hidden = true; return; }
    var ongoing = [], upcoming = [];
    items.forEach(function (it) {
      if (!isLong(it)) return;
      var st = statusOf(it, today, nowMin);
      if (st === "ongoing") ongoing.push(it);
      else if (st === "upcoming") upcoming.push(it);
    });
    ongoing.sort(function (a, b) { return rangeOf(a).end < rangeOf(b).end ? -1 : 1; });
    upcoming.sort(function (a, b) { return rangeOf(a).start < rangeOf(b).start ? -1 : 1; });
    var list = ongoing.concat(upcoming);
    if (!list.length) {
      longBox.hidden = true;
      longList.innerHTML = "";
      return;
    }
    longBox.hidden = false;
    if (longLabel) {
      longLabel.textContent = "진행 중인 시즌·패스·상시 소식 " + ongoing.length + "건" +
        (upcoming.length ? " · 예정 " + upcoming.length + "건" : "");
    }
    longList.innerHTML = list.map(function (it) {
      var r = rangeOf(it);
      var st = statusOf(it, today, nowMin);
      var meta;
      if (!r) meta = "날짜 없음 · 목록 보기에서 확인";
      else if (st === "upcoming") meta = mmdd(r.start) + " 시작";
      else meta = mmdd(r.end) + "까지 · D-" + daysBetween(today, r.end);
      return '<li class="' + typeClass(it) + '">' +
        '<span class="pgo-long-type">' + escapeHtml(it.typeLabel || "") + '</span>' +
        '<span class="pgo-long-title" title="' + escapeHtml(it.title) + '">' + escapeHtml(cleanTitle(it)) + '</span>' +
        '<span class="pgo-long-meta">' + escapeHtml(meta) + '</span>' +
        '</li>';
    }).join("");
  }

  /* -------------------------------------------------------------- 달력 */
  function monthKeyOf(d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1); }
  function shiftMonth(key, delta) {
    var y = Number(key.slice(0, 4));
    var m = Number(key.slice(5, 7)) - 1 + delta;
    return monthKeyOf(new Date(y, m, 1));
  }
  function monthDays(key) {
    var y = Number(key.slice(0, 4));
    var m = Number(key.slice(5, 7)) - 1;
    var first = new Date(y, m, 1);
    var startDow = first.getDay();
    var daysInMonth = new Date(y, m + 1, 0).getDate();
    var total = Math.ceil((startDow + daysInMonth) / 7) * 7;
    var out = [];
    for (var i = 0; i < total; i++) {
      var d = new Date(y, m, 1 - startDow + i);
      out.push({ key: ymd(d), day: d.getDate(), dow: d.getDay(), inMonth: d.getMonth() === m });
    }
    return out;
  }
  function monthTitle(key) {
    return Number(key.slice(0, 4)) + "년 " + Number(key.slice(5, 7)) + "월";
  }

  function firstDayWithEvents(key, items) {
    var days = monthDays(key);
    for (var i = 0; i < days.length; i++) {
      if (days[i].inMonth && itemsOnDay(items, days[i].key).length) return days[i].key;
    }
    return "";
  }
  function pickDay(key, items, today) {
    if (key === today.slice(0, 7)) return today;
    return firstDayWithEvents(key, items) || key + "-01";
  }

  /* 그날 "경계"인지 — 하루 일정 0, 시작 1, 마지막 날 2, 종료만 있는 항목 3, 기간 중 4. */
  function dayRank(item, key) {
    var r = rangeOf(item);
    if (!r) return 4;
    var hasStart = !!dateOnly(item.startDate);
    if (!hasStart) return 3;
    if (r.start === r.end) return 0;
    if (r.start === key) return 1;
    if (r.end === key) return 2;
    return 4;
  }
  function isBoundary(item, key) {
    return dayRank(item, key) < 4;
  }
  function dayItemsSorted(items, key) {
    var list = itemsOnDay(items, key);
    list.sort(function (a, b) {
      var ra = dayRank(a, key), rb = dayRank(b, key);
      if (ra !== rb) return ra - rb;
      var ta = timeToMinutes(a.startTime);
      var tb = timeToMinutes(b.startTime);
      if (ta != null && tb != null && ta !== tb) return ta - tb;
      if (ta == null && tb != null) return -1;
      if (ta != null && tb == null) return 1;
      var ga = rangeOf(a), gb = rangeOf(b);
      if (ga.start !== gb.start) return ga.start < gb.start ? -1 : 1;
      return 0;
    });
    return list;
  }

  function cellHtml(cell, items, today, allDayItems) {
    var active = dayItemsSorted(items, cell.key).filter(function (it) { return !isLong(it); });
    var dayCount = allDayItems ? itemsOnDay(allDayItems, cell.key).length : active.length;
    /* C안 — 그날 시작·마감하는 일정은 진한 칩, 이어지는 일정은 흐린 칩으로.
       글자를 넣어 안 눌러봐도 무슨 날인지 알 수 있게 합니다. */
    var solid = [], soft = [];
    active.forEach(function (it) { (isBoundary(it, cell.key) ? solid : soft).push(it); });
    solid.sort(function (a, b) {
      var wa = TYPE_WEIGHT[a.type] || 1, wb = TYPE_WEIGHT[b.type] || 1;
      if (wa !== wb) return wb - wa;
      return 0;
    });
    soft.sort(function (a, b) {
      var wa = TYPE_WEIGHT[a.type] || 1, wb = TYPE_WEIGHT[b.type] || 1;
      if (wa !== wb) return wb - wa;
      var ea = rangeOf(a).end, eb = rangeOf(b).end;
      return ea < eb ? -1 : ea > eb ? 1 : 0;
    });
    var chipsSrc = solid.concat(soft);
    var shown = chipsSrc.slice(0, MAX_CHIPS);
    var rest = chipsSrc.length - shown.length;
    var isTodayCell = cell.key === today;
    var isSel = cell.key === state.day;

    var used = {};
    var chips = shown.map(function (it) {
      var lab = chipLabel(it);
      /* 같은 날 같은 이름이 두 번 나오면(예: 5성·메가 로테이션) 앞부분으로 구분합니다. */
      if (used[lab]) lab = lab + "·" + (TYPE_WEIGHT[it.type] ? (it.typeLabel || "").slice(0, 1) : "");
      used[lab] = 1;
      var isSoft = !isBoundary(it, cell.key);
      return '<span class="pgcal-chip ' + typeClass(it) + (isSoft ? " is-soft" : "") + '" title="' + escapeHtml(it.title) + '">' +
        '<span class="pgcal-chip-t">' + escapeHtml(lab) + "</span></span>";
    }).join("");

    var label = Number(cell.key.slice(5, 7)) + "월 " + Number(cell.key.slice(8, 10)) + "일 " +
      DOW[cell.dow] + "요일" + (isTodayCell ? ", 오늘" : "") +
      (dayCount ? ", 일정 " + dayCount + "건" : ", 일정 없음");

    return '<button type="button" class="pgcal-cell' +
      (cell.inMonth ? "" : " is-out") +
      (cell.dow === 0 ? " is-sun" : cell.dow === 6 ? " is-sat" : "") +
      (isTodayCell ? " is-today" : "") +
      (isSel ? " is-sel" : "") +
      (active.length ? " has-ev" : "") +
      '" data-day="' + cell.key + '" aria-pressed="' + (isSel ? "true" : "false") + '" aria-label="' +
      escapeHtml(label) + '">' +
      '<span class="pgcal-daynum">' + cell.day + "</span>" +
      (rest > 0 ? '<span class="pgcal-more">+' + rest + "</span>" : "") +
      (chips ? '<span class="pgcal-chips">' + chips + "</span>" : "") +
      "</button>";
  }

  function renderCalendar(items, today, allDayItems) {
    if (!calGrid) return;
    if (monthLabel) monthLabel.textContent = monthTitle(state.month);
    calGrid.innerHTML = monthDays(state.month).map(function (cell) {
      return cellHtml(cell, items, today, allDayItems);
    }).join("");
  }

  /* ---------------------------------------------------- 선택한 날짜 상세 */
  function whenLabel(item, key) {
    var r = rangeOf(item);
    if (!r) return escapeHtml(item.periodLabel || "");
    var st = item.startTime || "";
    var et = item.endTime || "";
    if (r.start === r.end) {
      if (st && et) return st + " ~ " + et;
      if (st) return st + " 시작";
      if (et) return et + " 종료";
      return "시간 미정";
    }
    if (key === r.start) return mmdd(r.start) + " " + (st || "") + " 시작";
    if (key === r.end) return mmdd(r.end) + " " + (et || "") + " 종료";
    return mmdd(r.start) + " ~ " + mmdd(r.end) + " 진행 중";
  }

  function eventHtml(item, key, today, nowMin, compact) {
    var status = statusOf(item, today, nowMin);
    var r = rangeOf(item);
    var points = (item.highlights || []).map(function (h) {
      return "<li>" + escapeHtml(h) + "</li>";
    }).join("");
    var links = (item.links || []).map(function (l) {
      return '<a href="' + escapeHtml(l.url) + '" target="_blank" rel="noopener">' + escapeHtml(l.label) + " ↗</a>";
    }).join("");
    var dayTag = "";
    if (r && r.start === r.end) dayTag = "하루";
    else if (r && key === r.start) dayTag = "시작일";
    else if (r && key === r.end) dayTag = "마지막 날";
    else dayTag = "기간 중";

    /* v4.83 — 날짜를 눌렀을 때 펼쳐지는 카드도 「제목 + 한 줄」만 먼저 보이고,
       「더 보기」로 요약 본문·특징·원문 링크를 폅니다. 이어서 진행 중(compact) 카드는 원래 짧아 그대로 둡니다. */
    var tkey = "d-" + String(item.id || item.title || "");
    var open = isOpen(tkey);
    var detail =
      (item.summary ? '<p class="pgcal-ev-sum">' + escapeHtml(item.summary) + "</p>" : "") +
      (points ? '<ul class="pgcal-ev-points">' + points + "</ul>" : "") +
      (links ? '<div class="pgcal-ev-links">' + links + "</div>" : "");
    var hasDetail = !!(item.summary || points || links);

    return '<article class="pgcal-ev ' + typeClass(item) + (compact ? " is-compact" : "") + '">' +
      '<div class="pgcal-ev-top">' +
        '<span class="pgcal-ev-type">' + escapeHtml(item.typeLabel || "") + "</span>" +
        '<span class="pgcal-ev-state is-' + status + '">' + escapeHtml(STATUS_LABEL[status] || "") + "</span>" +
        '<span class="pgcal-ev-when">' + whenLabel(item, key) + "</span>" +
      "</div>" +
      '<h4 class="pgcal-ev-title" title="' + escapeHtml(item.title) + '">' + escapeHtml(cleanTitle(item)) + "</h4>" +
      (compact
        ? '<p class="pgcal-ev-meta">' + escapeHtml(item.periodLabel || "") + " · " + escapeHtml(dayTag) +
            " · " + escapeHtml(item.sourceLabel || "공식") + "</p>" +
          (item.summary ? '<p class="pgcal-ev-sum">' + escapeHtml(item.summary) + "</p>" : "") +
          (links ? '<div class="pgcal-ev-links">' + links + "</div>" : "")
        : (hasDetail
            ? '<button type="button" class="pgcal-ev-more" data-pgo-toggle="' + escapeHtml(tkey) + '"' +
                ' aria-expanded="' + (open ? "true" : "false") + '" aria-controls="pgod-' + escapeHtml(tkey) + '">' +
                moreLabel(open) + ' <i aria-hidden="true">' + (open ? "▲" : "▼") + "</i></button>" +
              '<div class="pgcal-ev-detail" id="pgod-' + escapeHtml(tkey) + '"' + (open ? "" : " hidden") + ">" +
                '<p class="pgcal-ev-meta">' + escapeHtml(item.periodLabel || "") + " · " + escapeHtml(dayTag) +
                  " · " + escapeHtml(item.sourceLabel || "공식") + "</p>" +
                detail + "</div>"
            : '<p class="pgcal-ev-meta">' + escapeHtml(item.periodLabel || "") + " · " + escapeHtml(dayTag) +
                " · " + escapeHtml(item.sourceLabel || "공식") + "</p>")) +
      "</article>";
  }

  function nextEventFor(items, key) {
    var best = null;
    items.forEach(function (it) {
      var r = rangeOf(it);
      if (!r || r.start <= key) return;
      if (!best || r.start < best.start) best = { start: r.start, item: it };
    });
    return best;
  }

  function renderDayPanel(items, today, nowMin) {
    if (!dayPanel) return;
    var key = state.day;
    if (!key) {
      dayPanel.innerHTML = "";
      return;
    }
    var list = dayItemsSorted(items, key);
    var d = new Date(key + "T00:00:00");    var head = Number(key.slice(5, 7)) + "월 " + Number(key.slice(8, 10)) + "일 (" + DOW[d.getDay()] + ")";
    if (d.getFullYear() !== new Date().getFullYear()) head = d.getFullYear() + "년 " + head;

    var html = '<div class="pgcal-day-head">' +
      '<strong>' + escapeHtml(head) + "</strong>" +
      (key === today ? '<span class="pgcal-day-today">오늘</span>' : "") +
      '<span class="pgcal-day-count">' + (list.length ? "일정 " + list.length + "건" : "일정 없음") + "</span>" +
      "</div>";

    if (!list.length) {
      html += '<p class="pgcal-empty">이 날짜에 등록된 일정이 없습니다.</p>';
      var next = nextEventFor(items, key);
      if (next) {
        html += '<div class="pgcal-next"><span>다음 일정</span> ' + escapeHtml(mmdd(next.start)) +
          "(" + DOW[new Date(next.start + "T00:00:00").getDay()] + ") " +
          escapeHtml(shortLabel(next.item)) +
          ' <button type="button" class="pgcal-goto" data-goto="' + next.start + '">그날 보기</button></div>';
      }
    } else {
      var boundary = list.filter(function (it) { return isBoundary(it, key); });
      var ongoing = list.filter(function (it) { return !isBoundary(it, key); });
      /* C안 — 이어서 진행 중 카드는 그날 중요한 것(이벤트·레이드)부터, 장기 시즌·상시 소식은 뒤로. */
      ongoing.sort(function (a, b) {
        var la = isLong(a) ? 1 : 0, lb = isLong(b) ? 1 : 0;
        if (la !== lb) return la - lb;
        var wa = TYPE_WEIGHT[a.type] || 1, wb = TYPE_WEIGHT[b.type] || 1;
        if (wa !== wb) return wb - wa;
        var ea = (rangeOf(a) || {}).end || "", eb = (rangeOf(b) || {}).end || "";
        return ea < eb ? -1 : ea > eb ? 1 : 0;
      });
      html += boundary.map(function (it) { return eventHtml(it, key, today, nowMin, false); }).join("");
      if (ongoing.length) {
        html += '<div class="pgcal-sub">이 날 이어서 진행 중 · ' + ongoing.length + "건</div>";
        html += ongoing.map(function (it) { return eventHtml(it, key, today, nowMin, true); }).join("");
      }
    }
    dayPanel.innerHTML = html;
  }

  /* --------------------------------------------------------------- 보기 전환 */
  function applyView() {
    var isCal = state.view !== "list";
    viewBtns.forEach(function (b) {
      var on = b.getAttribute("data-pgo-view") === (isCal ? "calendar" : "list");
      b.classList.toggle("is-on", on);
      b.setAttribute("aria-pressed", on ? "true" : "false");
    });
    if (calWrap) calWrap.hidden = !isCal;
    if (monthNav) monthNav.hidden = !isCal;
    if (listView) listView.hidden = isCal;
    if (!isCal) {
      if (weekStrip) weekStrip.hidden = true;
      if (longBox) longBox.hidden = true;
    }
  }

  /* ---------------------------------------------------------------- 전체 렌더 */
  /* 달력·칸에 그릴 항목 — 장기(14일 이상) 항목은 칸에서 빼고 아래 접이식 목록으로 보냅니다. */
  function calendarItems(today, nowMin) {
    return filteredItems(today, nowMin).filter(function (it) { return !isLong(it); });
  }

  function render() {
    var data = state.data;
    if (!data) return;
    var today = todayKey();
    var nowMin = nowMinutes();
    var all = data.items || [];
    var items = filteredItems(today, nowMin);
    var calItems = items.filter(function (it) { return !isLong(it); });

    if (!state.month) state.month = today.slice(0, 7);
    if (!state.day) state.day = pickDay(state.month, calItems, today);
    if (state.day.slice(0, 7) !== state.month) state.day = pickDay(state.month, calItems, today);

    renderSummary(all, today, nowMin);
    renderWeekStrip(items, today, nowMin);

    renderCalendar(calItems, today, items);
    renderDayPanel(items, today, nowMin);
    renderLongBox(all, today, nowMin);

    var list = items.slice();
    list.sort(function (a, b) {
      var ka = sortKey(a, today, nowMin);
      var kb = sortKey(b, today, nowMin);
      var r = (STATUS_ORDER[ka.status] || 0) - (STATUS_ORDER[kb.status] || 0);
      if (r) return r;
      if (ka.status === "ongoing") return ka.end < kb.end ? -1 : ka.end > kb.end ? 1 : 0;
      if (ka.status === "upcoming") return ka.start < kb.start ? -1 : ka.start > kb.start ? 1 : 0;
      return ka.end > kb.end ? -1 : ka.end < kb.end ? 1 : 0;
    });
    renderList(list, today, nowMin);

    if (srcEl) {
      srcEl.innerHTML = "출처: Pokémon GO 공식 알림(pokemongo.com/ko)과 게임 내 공지. 시각은 한국시간 기준이며 " +
        "이벤트는 사정에 따라 변경·중단될 수 있습니다. 달력은 데이터의 시작·종료 날짜만 보고 그리며, " +
        "날짜가 없는 안내성 항목은 목록 보기에서 확인할 수 있습니다. " +
        (data.updatedAt ? "데이터 갱신 " + escapeHtml(String(data.updatedAt).slice(0, 10)) + "." : "");
    }
  }

  function track(name, params) {
    if (window.gtag) window.gtag("event", name, params);
  }

  /* ------------------------------------------------------------ 이벤트 연결 */
  /* 「더 보기 / 접기」 — 목록 카드와 날짜 패널 카드가 같은 규칙을 씁니다.
     누른 카드의 aria-controls 대상만 열고 닫으며, 펼침은 state.open 에 남겨 재그리기에도 유지됩니다. */
  function paintToggle(btn, open) {
    var host = btn.classList && btn.classList.contains("pgo-head") ? btn.querySelector(".pgo-more") : btn;
    if (!host) return;
    var arrow = host.querySelector("i");
    host.textContent = moreLabel(open) + " ";
    if (arrow) {
      arrow.textContent = open ? "▲" : "▼";
      host.appendChild(arrow);
    }
  }
  function handleToggleClick(e) {
    var btn = e.target && e.target.closest ? e.target.closest("[data-pgo-toggle]") : null;
    if (!btn) return false;
    var key = btn.getAttribute("data-pgo-toggle");
    if (!key) return false;
    var panel = document.getElementById(btn.getAttribute("aria-controls") || "");
    var open = toggleState(key);
    if (panel) {
      if (open) panel.removeAttribute("hidden");
      else panel.setAttribute("hidden", "");
    }
    btn.setAttribute("aria-expanded", open ? "true" : "false");
    paintToggle(btn, open);
    track("pgo_toggle", { open: open, id: key });
    return true;
  }

  if (listEl) {
    listEl.addEventListener("click", function (e) {
      if (handleToggleClick(e)) return;
      var a = e.target && e.target.closest ? e.target.closest("a[href]") : null;
      if (a) track("pgo_outbound", { link: a.getAttribute("href") });
    });
  }

  /* 현재 달·선택 날짜만 다시 그리기 — 달 이동·날짜 선택·주간 카드가 함께 씁니다. */
  function refresh() {
    if (!state.data) return;
    var today = todayKey();
    var nowMin = nowMinutes();
    var items = filteredItems(today, nowMin);
    var calItems = items.filter(function (it) { return !isLong(it); });
    renderCalendar(calItems, today, items);
    renderDayPanel(items, today, nowMin);
    renderWeekStrip(items, today, nowMin);
    renderLongBox(state.data.items || [], today, nowMin);
  }

  viewBtns.forEach(function (b) {
    b.addEventListener("click", function () {
      state.view = b.getAttribute("data-pgo-view") || "calendar";
      applyView();
      if (state.view !== "list") refresh();
      track("pgo_view", { view: state.view });
    });
  });

  navBtns.forEach(function (b) {
    b.addEventListener("click", function () {
      if (!state.data) return;
      var act = b.getAttribute("data-pgo-nav");
      var today = todayKey();
      var items = calendarItems(today, nowMinutes());
      if (act === "today") {
        state.month = today.slice(0, 7);
        state.day = today;
      } else {
        state.month = shiftMonth(state.month || today.slice(0, 7), act === "prev" ? -1 : 1);
        state.day = pickDay(state.month, items, today);
      }
      refresh();
      track("pgo_month", { month: state.month });
    });
  });

  if (calGrid) {
    calGrid.addEventListener("click", function (e) {
      var cell = e.target.closest ? e.target.closest("[data-day]") : null;
      if (!cell || !state.data) return;
      var key = cell.getAttribute("data-day");
      if (!key) return;
      state.day = key;
      if (key.slice(0, 7) !== state.month) state.month = key.slice(0, 7);
      refresh();
      track("pgo_day", { day: key });
    });
  }

  if (weekCards) {
    weekCards.addEventListener("click", function (e) {
      var b = e.target.closest ? e.target.closest("[data-week-day]") : null;
      if (!b || !state.data) return;
      var key = b.getAttribute("data-week-day");
      if (!key) return;
      state.month = key.slice(0, 7);
      state.day = key;
      refresh();
      if (dayPanel && dayPanel.scrollIntoView) {
        dayPanel.scrollIntoView({ behavior: "smooth", block: "nearest" });
      }
      track("pgo_week_card", { day: key });
    });
  }

  if (dayPanel) {
    dayPanel.addEventListener("click", function (e) {
      if (handleToggleClick(e)) return;
      var t = e.target.closest ? e.target.closest("[data-goto]") : null;
      if (t && state.data) {
        var key = t.getAttribute("data-goto");
        state.month = key.slice(0, 7);
        state.day = key;
        refresh();
        return;
      }
      var a = e.target.closest ? e.target.closest("a[href]") : null;
      if (a) track("pgo_outbound", { link: a.getAttribute("href") });
    });
  }

  /* ------------------------------------------------------------ 로드 */
  function load() {
    // 하루 단위 캐시 무효화 — 데이터만 바꿔도 다음 날 새로 받습니다.
    var d = new Date();
    var bust = "" + d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate());
    /* week-badge.js 와 같은 파일을 받으므로 공용 로더(json-cache.js)로 요청을 합칩니다(2026-12-08). */
    var req = window.MoaJson ? window.MoaJson.load(DATA_URL)
      : fetch(DATA_URL + "?d=" + bust, { cache: "no-cache" }).then(function (res) { if (!res.ok) throw new Error("HTTP " + res.status); return res.json(); });
    req
      .then(function (data) {
        state.data = data;
        buildFilters();
        applyView();
        render();
      })
      .catch(function () {
        sectionEl.setAttribute("data-pgo-error", "1");
        listEl.innerHTML = '<li class="pgo-empty">포켓몬 GO 일정을 불러오지 못했습니다. 잠시 뒤 새로고침해 주세요.</li>';
        if (calGrid) calGrid.innerHTML = '<p class="pgcal-empty">달력을 불러오지 못했습니다. 잠시 뒤 새로고침해 주세요.</p>';
        if (dayPanel) dayPanel.innerHTML = "";
      });
  }

  load();
})();
