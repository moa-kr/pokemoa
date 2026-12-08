/* =========================================================================
 * 포켓몬카드모아 — 상단 「이번 주 일정」 한 줄 뱃지 (v4.73)
 * 데이터: assets/data/pokemongo.json (포켓몬 GO) · assets/data/collabs.json (공식 콜라보)
 *
 *   날짜는 하나도 박아 두지 않습니다. 오늘(KST) 기준으로 가장 가까운 1~2건을 계산합니다.
 *     · 오늘 시작·오늘 종료하는 일정 → 「오늘」
 *     · 3일 안에 끝나는 진행 중 일정 → 「D-N」 + 「종료」
 *     · 7일 안에 시작하는 예정 일정 → 「D-N」 + 「시작/출시」
 *   알약마다 앞에 어느 쪽 일정인지 **GO**(포켓몬 GO) / **카드**(포켓몬 카드·콜라보) 라벨을 붙입니다.
 *   이번 주(7일 안 시작 · 3일 안 종료)에 드는 일정이 하나도 없으면 띠를 통째로 숨깁니다
 *   (먼 「다음 일정」으로 대신 채우지 않습니다 — v4.73).
 *   소식(news)·GO패스(pass)는 '일정'이 아니라서 뱃지 후보에서 뺍니다.
 *
 *   누르면 「일정·소식」 탭의 해당 칸(포켓몬 GO / 공식 콜라보)으로 바로 갑니다.
 *   탭 전환은 app.js 가 내보내는 window.PokeMoaTabs · window.PokeMoaScheduleTabs 를 씁니다.
 * ========================================================================= */
(function () {
  "use strict";

  var barEl = document.getElementById("weekBar");
  var listEl = document.getElementById("weekBarItems");
  if (!barEl || !listEl) return;

  var GO_URL = "assets/data/pokemongo.json";
  var COLLAB_URL = "assets/data/collabs.json";

  var HORIZON = 7;        /* 「이번 주」 = 7일 안에 시작 */
  var ONGOING_TAIL = 3;   /* 진행 중 일정은 끝나는 날이 3일 안일 때만 */
  var MAX_ITEMS = 2;

  var SKIP_GO_TYPES = { news: 1, pass: 1 };
  var GO_WEIGHT = { event: 0, max: 0, weekly: 0, raid: 1, season: 3 };
  var RECURRING_HEAD = { "레이드 아워": 1, "스포트라이트 아워": 1, "맥스 먼데이": 1 };
  var DOW = ["일", "월", "화", "수", "목", "금", "토"];

  /* ------------------------------------------------------------- 날짜 도구 */
  function pad(n) { return (n < 10 ? "0" : "") + n; }

  /* 오늘(KST) — 브라우저 시간대와 무관하게 UTC+9 로 계산합니다. */
  var k = new Date(Date.now() + 9 * 3600 * 1000);
  var today = k.getUTCFullYear() + "-" + pad(k.getUTCMonth() + 1) + "-" + pad(k.getUTCDate());
  var nowMin = k.getUTCHours() * 60 + k.getUTCMinutes();

  function dateOf(v) {
    return typeof v === "string" && v.length >= 10 ? v.slice(0, 10) : "";
  }
  function timeToMinutes(v) {
    if (typeof v !== "string" || v.indexOf(":") < 0) return null;
    var p = v.split(":");
    var h = Number(p[0]), m = Number(p[1]);
    if (!isFinite(h) || !isFinite(m)) return null;
    return h * 60 + m;
  }
  function daysBetween(fromKey, toKey) {
    var a = new Date(fromKey + "T00:00:00");
    var b = new Date(toKey + "T00:00:00");
    return Math.round((b - a) / 86400000);
  }
  /* 2026-12-01 → 12/1(화) — 해가 다르면 2027/1/2 */
  function dayLabel(key) {
    var d = new Date(key + "T00:00:00");
    var head = d.getFullYear() === k.getUTCFullYear() ? "" : d.getFullYear() + "/";
    return head + (d.getMonth() + 1) + "/" + d.getDate() + "(" + DOW[d.getDay()] + ")";
  }
  function escapeHtml(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  /* ------------------------------------------------------------- 상태 */
  /* pokemongo.js · collabs.js 와 같은 규칙 — 끝난 일정은 후보에서 뺍니다. */
  function statusOf(s, e, item) {
    if (e < today) return "ended";
    if (e === today) {
      var endMin = timeToMinutes(item.endTime);
      if (endMin != null && nowMin > endMin) return "ended";
    }
    if (s > today) return "upcoming";
    if (s === today) {
      var startMin = timeToMinutes(item.startTime);
      if (startMin != null && nowMin < startMin) return "upcoming";
    }
    return "ongoing";
  }

  /* ------------------------------------------------------- 후보 한 건 계산 */
  function buildCandidate(src, item) {
    if (!item) return null;
    if (src === "go") {
      if (SKIP_GO_TYPES[item.type]) return null;
      if (item.statusOverride) return null;
    }
    var s = dateOf(item.startDate);
    var e = dateOf(item.endDate);
    if (!s && !e) return null;
    if (!s) s = e;
    if (!e) e = s;

    var status = statusOf(s, e, item);
    if (status === "ended") return null;

    var kind, day, momentDate;
    if (s === today) {
      kind = "start"; day = 0; momentDate = today;
    } else if (e === today) {
      kind = "end"; day = 0; momentDate = today;
    } else if (status === "upcoming") {
      kind = "start"; day = daysBetween(today, s); momentDate = s;
    } else {
      kind = "end"; day = daysBetween(today, e); momentDate = e;
      /* 4일 넘게 남은 진행 중 일정은 '이번 주 핵심'이 아니어서 뺍니다. */
      if (day > ONGOING_TAIL) return null;
    }
    if (day < 0) return null;
    /* 7일 밖 일정은 이번 주가 아니라서 띠에 쓰지 않습니다(먼 「다음 일정」 대체 없음). */
    if (day > HORIZON) return null;
    /* 콜라보 마감은 대개 「재고 소진 시」라 날짜가 어림값입니다 — 뱃지에는 콜라보 「출시」만 씁니다. */
    if (src === "collab" && kind === "end") return null;

    var weight = src === "go"
      ? (GO_WEIGHT[item.type] != null ? GO_WEIGHT[item.type] : 2)
      : 0; /* 콜라보는 GO 이벤트와 같은 급으로 봅니다 */
    /* 시각이 비어 있으면 낮 12시로 놓고 순서만 정합니다(화면에 시각을 지어내지 않음). */
    var minutes = kind === "start"
      ? (timeToMinutes(item.startTime) != null ? timeToMinutes(item.startTime) : 12 * 60)
      : (timeToMinutes(item.endTime) != null ? timeToMinutes(item.endTime) : 12 * 60);

    return {
      src: src,
      item: item,
      kind: kind,
      day: day,
      weight: weight,
      minutes: minutes,
      momentDate: momentDate,
      momentKey: momentDate + "T" + minutes
    };
  }

  /* --------------------------------------------------------------- 이름 */
  function goTitle(item) {
    if (item.short) return String(item.short);
    var s = String(item.title || "");
    s = s.replace(/\s*\([^()]*\)\s*$/, "").replace(/\s*\([^()]*\)\s*$/, "").trim();
    s = s.replace(/^\d{4}년\s*(\d+월\s*)?/, "").trim();
    var parts = s.split(/\s+—\s+/);
    var head = (parts[0] || "").trim();
    var tail = parts.length > 1 ? parts[parts.length - 1].trim() : "";
    if (RECURRING_HEAD[head]) return head;
    if (!tail) return head;
    /* 「5성 레이드 — 테오키스…」처럼 앞이 유형 이름이면 뒤쪽 이름을 씁니다. */
    if (/레이드|맥스|아워|시즌|패스/.test(head) && !/^(이름은|시간|대상)/.test(tail) && !/미발표/.test(tail)) {
      return tail.split(/\s+·\s+/)[0].trim();
    }
    return head;
  }
  function titleOf(c) {
    if (c.src === "collab") {
      return String(c.item.brand || "").trim() || String(c.item.title || "").trim();
    }
    return goTitle(c.item) || "일정";
  }
  function kindWord(c) {
    if (c.src === "collab") return c.kind === "start" ? "출시" : "마감";
    return c.kind === "start" ? "시작" : "종료";
  }
  function ddayLabel(c) {
    return c.day === 0 ? "오늘" : "D-" + c.day;
  }
  function whenText(c) {
    var t = c.kind === "start" ? (c.item.startTime || "") : (c.item.endTime || "");
    return dayLabel(c.momentDate) + (t ? " " + t : "");
  }
  /* 알약 앞 라벨 — 포켓몬 GO / 포켓몬 카드·콜라보를 한눈에 가릅니다. */
  function kindLabel(c) { return c.src === "collab" ? "카드" : "GO"; }
  function kindClass(c) { return c.src === "collab" ? "wb-kind-card" : "wb-kind-go"; }
  function kindName(c) { return c.src === "collab" ? "포켓몬 카드·콜라보" : "포켓몬 GO"; }
  function sectionName(c) {
    return c.src === "collab" ? "일정·소식 공식 콜라보" : "일정·소식 포켓몬 GO";
  }

  /* ----------------------------------------------------------- 정렬·선택 */
  function cmp(a, b) {
    if (a.day !== b.day) return a.day - b.day;
    if (a.weight !== b.weight) return a.weight - b.weight;
    if (a.minutes !== b.minutes) return a.minutes - b.minutes;
    if (a.src !== b.src) return a.src === "go" ? -1 : 1;
    return 0;
  }

  function pick(list) {
    list.sort(cmp);
    var out = [];
    for (var i = 0; i < list.length && out.length < MAX_ITEMS; i++) {
      var c = list[i];
      /* 같은 순간에 시작·종료하는 일정이 여럿이면 하나만 — 같은 줄이 두 번 나오지 않게. */
      var dup = out.some(function (p) { return p.momentKey === c.momentKey && p.kind === c.kind; });
      if (dup) continue;
      out.push(c);
    }
    return out;
  }

  /* --------------------------------------------------------------- 그리기 */
  function itemHtml(c) {
    var title = titleOf(c);
    var word = kindWord(c);
    var when = whenText(c);
    /* 화면에는 알약 라벨(GO/카드)로 보이고, 읽어 주는 이름에는 풀어 씁니다. */
    var aria = kindName(c) + " · " + when + " " + title + " " + word + " — " + sectionName(c) + " 탭으로 이동";
    return '<button type="button" class="week-bar-item" data-week-target="' + escapeHtml(c.src) + '"' +
        ' aria-label="' + escapeHtml(aria) + '"' +
        ' title="' + escapeHtml(aria) + '">' +
        '<span class="wb-kind ' + kindClass(c) + '" aria-hidden="true">' + escapeHtml(kindLabel(c)) + "</span>" +
        '<span class="wb-dday">' + escapeHtml(ddayLabel(c)) + "</span>" +
        '<span class="wb-text"><b>' + escapeHtml(title) + "</b> " + escapeHtml(word) + "</span>" +
        '<span class="wb-when">' + escapeHtml(when) + "</span>" +
        '<span class="wb-go" aria-hidden="true">›</span>' +
      "</button>";
  }

  function track(name, params) {
    if (window.gtag) window.gtag("event", name, params);
  }

  /* 탭 전환 — app.js 가 내보낸 창구를 쓰고, 없으면 탭 버튼을 직접 누릅니다. */
  function openSection(target) {
    var main = target === "collab" ? "collab" : "go";
    if (window.PokeMoaTabs && typeof window.PokeMoaTabs.show === "function") {
      window.PokeMoaTabs.show("schedule");
    } else {
      var navBtn = document.querySelector('.main-nav [data-tab="schedule"]') ||
        document.querySelector('[data-tab="schedule"]');
      if (navBtn) navBtn.click();
    }
    if (window.PokeMoaScheduleTabs && typeof window.PokeMoaScheduleTabs.open === "function") {
      window.PokeMoaScheduleTabs.open(main);
    }
  }

  /* 이번 주 일정이 없으면(items 가 비면) 띠를 통째로 숨깁니다 — 빈 띠·빈 알약을 남기지 않습니다. */
  function render(items) {
    listEl.innerHTML = "";
    if (!items.length) {
      barEl.hidden = true;
      return;
    }
    listEl.innerHTML = items.map(itemHtml).join("");
    Array.prototype.forEach.call(listEl.querySelectorAll("[data-week-target]"), function (btn) {
      btn.addEventListener("click", function () {
        var target = btn.getAttribute("data-week-target") || "go";
        track("week_badge_click", { target: target });
        openSection(target);
      });
    });
    barEl.hidden = false;
  }

  /* ----------------------------------------------------------------- 로드 */
  function bust() {
    var d = new Date();
    return "" + d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate());
  }
  function getJson(url) {
    /* pokemongo.js·collabs.js 와 같은 파일을 받으므로 json-cache.js 의 공용 로더를 쓴다(2026-12-08). */
    var req = window.MoaJson ? window.MoaJson.load(url)
      : fetch(url + "?d=" + bust(), { cache: "no-cache" }).then(function (res) { if (!res.ok) throw new Error("HTTP " + res.status); return res.json(); });
    return req.catch(function () { return null; });
  }

  Promise.all([getJson(GO_URL), getJson(COLLAB_URL)]).then(function (res) {
    var go = res[0], collab = res[1];
    if (!go && !collab) return; /* 둘 다 못 읽으면 띠를 그리지 않습니다(처음부터 hidden). */
    var list = [];
    ((go && go.items) || []).forEach(function (it) {
      var c = buildCandidate("go", it);
      if (c) list.push(c);
    });
    ((collab && collab.items) || []).forEach(function (it) {
      var c = buildCandidate("collab", it);
      if (c) list.push(c);
    });
    /* 후보 자체가 이번 주(7일 안 시작 · 3일 안 종료) 일정만이라, 없으면 그대로 숨김. */
    render(pick(list));
  });
})();
