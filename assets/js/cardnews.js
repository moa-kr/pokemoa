/* =========================================================================
 * 포켓몬카드모아 — 카드 게임 소식 칸 (v4.83)
 * 데이터: assets/data/cardnews.json  (이 파일만 고치면 화면이 갱신됩니다)
 *
 *   items[] 한 건의 칸
 *     id        고유 키(중복 금지)
 *     date      소식 기준일 YYYY-MM-DD (공지·보도일)
 *     endDate   이 소식이 화면에 남는 마지막 날 YYYY-MM-DD
 *               · 이벤트 종료일·응모 마감일을 적습니다.
 *               · null 이고 ongoing 이 true 면 계속 남습니다(상시 운영·소진 시 종료).
 *               · null 이고 ongoing 이 없으면 date 가 지난 날 접힙니다.
 *     ongoing   true 면 endDate 가 없어도 지난 소식으로 넘기지 않습니다.
 *     tag       목록 왼쪽 꼬리표 글자 (예: 이벤트 · 추첨 · 대회 · 발매 · 콜라보 · 시세)
 *     kind      색 구분 — urgent / release / event / collab / market / etc
 *     title     제목
 *     body      본문(2~4문장)
 *     links[]   { label, url } 원문 링크
 *
 *   지난 소식 처리 (2026-12-01 v4.79 → v4.83 규칙 유지·확장)
 *     · tag 가 "마감" 이거나
 *     · endDate 가 오늘(KST)보다 앞서거나
 *     · endDate 가 없고 ongoing 이 아닌데 date 가 오늘보다 앞서면
 *     → 아래 접힌 목록(#issuePastList)으로 보내고 「지난 소식 보기 (N건)」 버튼으로만 폅니다.
 *
 *   제목의 연·월
 *     h2(#issuesTitle) 의 문구는 모아 어드민이 data-copy="issuesTitle" 로 바꿀 수 있어,
 *     이 스크립트가 「{monthLabel} {어드민 제목}」 으로 앞에 연·월만 붙입니다.
 *     monthLabel 이 비면 basisDate 에서 만듭니다.
 * ========================================================================= */
(function () {
  "use strict";

  var listEl = document.getElementById("issueList");
  if (!listEl) return;

  var pastListEl = document.getElementById("issuePastList");
  var pastToggle = document.getElementById("issuePastToggle");
  var emptyEl = document.getElementById("issueEmpty");
  var sectionEl = document.getElementById("issueSection");
  var titleEl = document.getElementById("issues-title");

  var DATA_URL = "assets/data/cardnews.json";
  var BASE_ATTR = "data-news-base-title";

  var state = { data: null, pastOpen: false };

  /* ------------------------------------------------------------ 날짜 도구 */
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function todayKey() {
    var d = new Date();
    return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  }
  function dateOnly(v) {
    return typeof v === "string" && v.length >= 10 ? v.slice(0, 10) : "";
  }
  function isYmd(v) { return /^\d{4}-\d{2}-\d{2}$/.test(v); }
  function escapeHtml(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  /* ------------------------------------------------------------ 제목의 연·월 */
  function monthLabelOf(data) {
    if (data && typeof data.monthLabel === "string" && data.monthLabel.trim()) return data.monthLabel.trim();
    var basis = dateOnly(data && data.basisDate);
    if (!isYmd(basis)) return "";
    return basis.slice(0, 4) + "년 " + Number(basis.slice(5, 7)) + "월";
  }

  function applyTitle() {
    if (!titleEl) return;
    var data = state.data || {};
    var base = titleEl.getAttribute(BASE_ATTR);
    if (!base) {
      /* 어드민 문구가 오기 전 첫 그리기 — 지금 글자를 기준 문구로 기억합니다. */
      base = (titleEl.textContent || "").trim();
      if (base) titleEl.setAttribute(BASE_ATTR, base);
    }
    if (!base) return;
    var month = monthLabelOf(data);
    titleEl.textContent = month ? month + " " + base : base;
  }

  /* 어드민이 제목 문구를 바꾸면 기준 문구를 새 값으로 갱신하고 연·월을 다시 붙입니다. */
  document.addEventListener("moa:site-config-applied", function (e) {
    var cfg = e && e.detail;
    var v = cfg && cfg.copy ? cfg.copy.issuesTitle : null;
    if (typeof v !== "string" || !v.trim()) return;
    if (titleEl) titleEl.setAttribute(BASE_ATTR, v.trim());
    applyTitle();
  });

  /* ---------------------------------------------------------------- 카드 */
  function issueCardHtml(it) {
    var links = (it.links || []).map(function (l) {
      return '<a href="' + escapeHtml(l.url) + '" target="_blank" rel="noopener" data-issue-out="' +
        escapeHtml(it.tag) + '">' + escapeHtml(l.label) + " ↗</a>";
    }).join("");
    return '<li class="issue-item is-' + escapeHtml(it.kind || "etc") + '">' +
      '<div class="issue-side"><span class="issue-date">' + escapeHtml(it.date) + "</span>" +
        '<span class="issue-tag">' + escapeHtml(it.tag) + "</span></div>" +
      '<div class="issue-body"><h3>' + escapeHtml(it.title) + "</h3>" +
        "<p>" + escapeHtml(it.body) + "</p>" +
        '<div class="issue-links">' + links + "</div></div>" +
    "</li>";
  }

  /* 지난 소식인가 — 마감 꼬리표 / 종료일 경과 / (종료일 없이) 기준일 경과 */
  function isPastIssue(it, today) {
    if (!it) return false;
    if (String(it.tag || "").trim() === "마감") return true;
    var end = dateOnly(it.endDate);
    if (isYmd(end)) return end < today;
    if (it.ongoing) return false;
    var date = dateOnly(it.date);
    if (!isYmd(date)) return false;
    return date < today;
  }

  function pastLabel(expanded, count) {
    return (expanded ? "지난 소식 접기" : "지난 소식 보기") + (count ? " (" + count + "건)" : "");
  }

  function trackIssues(root) {
    Array.prototype.forEach.call(root.querySelectorAll("[data-issue-out]"), function (a) {
      a.addEventListener("click", function () {
        if (window.gtag) window.gtag("event", "issue_outbound", { tag: a.getAttribute("data-issue-out") });
      });
    });
  }

  function render() {
    var data = state.data;
    if (!data) return;
    var today = todayKey();
    var live = [];
    var past = [];
    (data.items || []).forEach(function (it) {
      (isPastIssue(it, today) ? past : live).push(it);
    });
    /* 진행 중 목록은 ① pin(마감 임박·중요) 먼저, ② 그다음 최신 소식 순서입니다.
       지난 소식은 파일에 적힌 순서를 그대로 둡니다. */
    live.sort(function (a, b) {
      var pa = a.pin ? 1 : 0;
      var pb = b.pin ? 1 : 0;
      if (pa !== pb) return pb - pa;
      var da = dateOnly(a.date);
      var db = dateOnly(b.date);
      if (da === db) return 0;
      return db < da ? -1 : 1;
    });

    listEl.innerHTML = live.map(issueCardHtml).join("");
    if (pastListEl) pastListEl.innerHTML = past.map(issueCardHtml).join("");

    if (pastListEl) pastListEl.hidden = !state.pastOpen || !past.length;

    if (emptyEl) {
      var showEmpty = live.length === 0 && past.length > 0;
      emptyEl.hidden = !showEmpty;
      if (showEmpty) {
        var newest = past.reduce(function (acc, it) {
          var d = dateOnly(it.date);
          return d > acc ? d : acc;
        }, "");
        var when = isYmd(newest) ? Number(newest.slice(5, 7)) + "월 " + Number(newest.slice(8, 10)) + "일" : "";
        emptyEl.textContent = "지금은 진행 중인 소식이 없습니다. " +
          (when ? "가장 최근 소식은 " + when + " · " : "") +
          "지난 소식 " + past.length + "건은 아래 「지난 소식 보기」에서 확인할 수 있습니다.";
      }
    }

    if (pastToggle) {
      pastToggle.hidden = past.length === 0;
      pastToggle.setAttribute("aria-expanded", state.pastOpen && past.length ? "true" : "false");
      pastToggle.textContent = pastLabel(state.pastOpen && past.length > 0, past.length);
    }

    trackIssues(listEl);
    if (pastListEl) trackIssues(pastListEl);
  }

  if (pastToggle && pastListEl) {
    pastToggle.addEventListener("click", function () {
      state.pastOpen = !state.pastOpen;
      render();
      if (window.gtag) {
        window.gtag("event", "issue_past_toggle", { open: state.pastOpen, count: pastListEl.children.length });
      }
    });
  }

  /* ---------------------------------------------------------------- 로드 */
  function load() {
    /* 하루 단위 캐시 무효화 — 데이터만 바꿔도 다음 날 새로 받습니다. */
    var d = new Date();
    var bust = "" + d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate());
    fetch(DATA_URL + "?d=" + bust, { cache: "no-cache" })
      .then(function (res) {
        if (!res.ok) throw new Error("HTTP " + res.status);
        return res.json();
      })
      .then(function (data) {
        state.data = data;
        applyTitle();
        render();
      })
      .catch(function () {
        if (sectionEl) sectionEl.setAttribute("data-news-error", "1");
        listEl.innerHTML = '<li class="issue-empty">카드 게임 소식을 불러오지 못했습니다. 잠시 뒤 새로고침해 주세요.</li>';
        if (pastListEl) pastListEl.hidden = true;
        if (pastToggle) pastToggle.hidden = true;
      });
  }

  applyTitle();
  load();
})();
