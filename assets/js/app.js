/* =========================================================================
 * 포켓몬카드모아 — 화면 동작 (탭 · 지도 연동 · 도감 검색 · 모달 · 계산기)
 * ========================================================================= */
(function () {
  "use strict";
  var D = window.POKEMOA_DATA;
  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  /* ------------------------------------------------------- GA4 이벤트 */
  /* gtag(GA4)가 없는 경우(스크립트 차단·오프라인·단일 파일 미리보기) 조용히 넘어간다. */
  function trackEvent(name, params) {
    if (typeof window.gtag === "function") window.gtag("event", name, params || {});
  }

  /* ------------------------------------------------- SPA 탭 전환 페이지뷰 (v4.97)
     GA4 는 페이지를 처음 열 때 page_view 를 한 번 자동으로 보냅니다. 이 사이트는 탭을
     바꿔도 주소만 #해시로 바뀌고 새 문서를 받지 않으므로, 탭 전환은 GA4 에 아무 기록도
     남기지 않았습니다(어느 탭에서 머물렀는지 알 수 없음). 탭을 바꿀 때마다 page_view 를
     직접 보내 page_path 를 /#guide 처럼 해시 경로로 남깁니다.
     첫 화면(initial)은 자동 page_view 와 겹치므로 보내지 않습니다. */
  var TAB_PAGE_TITLES = {
    map: "동네에서 찾기 — 주변 편의점·오프라인 매장 재고",
    home: "정가 구매처 — 포켓몬 카드 정가",
    schedule: "일정·소식 — 카드·포켓몬 GO 일정",
    guide: "도감·시세 — 수록 카드 도감과 리셀 시세",
    trends: "팝수 조회 — 등급별 팝 리포트"
  };
  function trackPageView(pagePath, pageTitle) {
    if (typeof window.gtag !== "function") return;
    var path = pagePath || "/";
    var title = pageTitle || "";
    try {
      window.gtag("event", "page_view", {
        page_path: path,
        page_location: (location.origin || "") + path,
        page_title: title,
        page_referrer: document.referrer || ""
      });
    } catch (e) { /* 측정이 막혀도 화면은 그대로 */ }
  }

  /* ------------------------------------------------- 구매처 로고 (v4.79)
     외부 이미지·핫링크 없이 인라인 SVG 로 그립니다(깨질 일 없고 다크·라이트·폰 폭 모두 같습니다).
     배지 배경은 브랜드 컬러(--logo / --brand), 글자는 --logo-ink / --brand-ink 를 따릅니다.
     글자만으로 된 표식(G·S·L 등)은 SVG text 로 그려 시스템 폰트가 달라도 모양이 유지됩니다. */
  function logoLetter(ch, size) {
    return '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><text x="12" y="12.8" ' +
      'text-anchor="middle" font-size="' + (size || 15) + '" fill="currentColor">' + ch + "</text></svg>";
  }
  var STORE_LOGOS = {
    pokemonstore: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="9.4" fill="#fff"/><path d="M2.6 12a9.4 9.4 0 0 1 18.8 0z" fill="#ee1515"/><rect x="2.6" y="11.1" width="18.8" height="1.9" fill="#1b2b4b"/><circle cx="12" cy="12" r="3.3" fill="#fff" stroke="#1b2b4b" stroke-width="1.8"/><circle cx="12" cy="12" r="1.1" fill="#1b2b4b"/></svg>',
    naver: logoLetter("N"),
    gmarket: logoLetter("G"),
    ssg: logoLetter("S"),
    tcgbox: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><rect x="9.8" y="7.6" width="10.4" height="13.8" rx="2" fill="currentColor" opacity=".45"/><rect x="4" y="3.8" width="10.4" height="14.2" rx="2" fill="none" stroke="currentColor" stroke-width="1.9"/></svg>',
    lotteon: logoLetter("L"),
    toysrus: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 3.4l2.6 5.4 5.9.8-4.3 4.1 1.1 5.9-5.3-2.9-5.3 2.9 1.1-5.9L3.5 9.6l5.9-.8z" fill="currentColor"/></svg>',
    cvs: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="8.6" cy="8.6" r="3.5" fill="#00a0e9"/><circle cx="15.4" cy="8.6" r="3.5" fill="#652d90"/><circle cx="8.6" cy="15.4" r="3.5" fill="#008061"/><circle cx="15.4" cy="15.4" r="3.5" fill="#ea002c"/></svg>'
  };
  function storeLogoHtml(id, fallback) {
    return STORE_LOGOS[id] || escapeHtml(fallback == null ? "" : String(fallback));
  }
  /* 마크업에 미리 둔 글자 배지를 SVG 로 바꿔 끼웁니다(JS 가 없으면 글자 배지로 남습니다). */
  function paintStoreLogos(root) {
    $$("[data-logo]", root || document).forEach(function (el) {
      if (el.getAttribute("data-logo-done") === "1") return;
      var svg = STORE_LOGOS[el.getAttribute("data-logo")];
      if (!svg) return;
      el.innerHTML = svg;
      el.setAttribute("data-logo-done", "1");
    });
  }

  /* ------------------------------------------------------------ 공통 UI */
  var toastEl = $("#toast");
  var toastTimer = null;
  function toast(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.add("is-show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(hideToast, 2600);
  }
  /* 토스트를 닫고 문구도 비운다 — 사라진 뒤에도 “반경 3km 매장을 찾습니다” 같은 옛 문구가
     DOM·화면 낭독기에 남아 있던 문제(2026-12-08). 탭을 옮길 때도 바로 닫는다. */
  function hideToast() {
    if (!toastEl) return;
    clearTimeout(toastTimer);
    toastTimer = null;
    toastEl.classList.remove("is-show");
    setTimeout(function () {
      if (toastEl && !toastEl.classList.contains("is-show")) toastEl.textContent = "";
    }, 260);
  }

  function escapeHtml(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }

  /* ------------------------------------------------- 쿠팡 파트너스 위젯 지연 로딩 (v4.62 → v4.95)
     iframe 3개(coupa.ng)가 각 4~5초 걸려 첫 로딩(load 이벤트)을 8~9초대로 늘리던 문제.
     `loading="lazy"` 만으로는 화면에서 멀어도 먼저 받아 버려서, src 를 data-aff-src 로
     미뤄 두고 IntersectionObserver 로 화면 200px 앞에 왔을 때만 붙인다.
     탭을 바꿔 패널이 보이면 브라우저가 교차 상태를 다시 계산하므로 따로 호출할 필요가 없다.

     v4.95 (2026-12-13) — 「빈 흰 박스 3개」 대응. 해외·데이터센터 IP 에서 coupa.ng 가
     iframe 안에 「Access Denied」(Akamai) 페이지를 그려 주는데, iframe 의 load 이벤트는
     그 오류 페이지에도 발생해 성공·실패를 가릴 수 없다. 그래서 판정을 쿠팡 위젯이 부모 창으로
     보내는 postMessage(adLoaded·adDisplayed)로 바꿨다 — 위젯 스크립트가 실제로 돈 프레임만
     신호를 보낸다. 슬롯에는 「쿠팡에서 보기」 타일이 기본으로 깔려 있고, 신호가 온 슬롯만
     배너로 덮인다. 한 카드의 세 슬롯이 모두 신호를 주지 않으면(.is-failed) 슬롯을 접고
     텍스트 링크 카드로 바꾼다. 국내에서는 예전처럼 배너 3개가 그대로 보인다.
     ※ 해외 접속은 한 번 더 앞에서 거른다 — 같은 사이트 앞단(Cloudflare)의 /cdn-cgi/trace
       가 알려 주는 loc 국가 코드가 KR 이 아니면 iframe 을 아예 붙이지 않는다. */
  (function affiliateLazyLoad() {
    var frames = $$("iframe[data-aff-src]");
    if (!frames.length) return;
    var AFF_SIGNAL_WAIT = 6000;   /* load 뒤 이만큼 기다려도 위젯 신호가 없으면 실패로 본다 */
    var AFF_TIMEOUT = 14000;      /* src 를 붙인 뒤의 전체 상한 */
    var cards = [];
    var liveFrames = [];          /* src 를 붙인 프레임 — postMessage 의 source 와 맞춰 본다 */

    function cardOf(f) {
      var n = f.parentNode;
      while (n && n.nodeType === 1) {
        if (n.classList && n.classList.contains("affiliate")) return n;
        n = n.parentNode;
      }
      return null;
    }
    function register(card) {
      if (!card) return null;
      if (cards.indexOf(card) < 0) {
        cards.push(card);
        card.__aff = { total: card.querySelectorAll("[data-affiliate-slot]").length, done: 0 };
      }
      return card.__aff;
    }
    function fallback(card, why) {
      if (!card || card.getAttribute("data-aff-settled")) return;
      card.setAttribute("data-aff-settled", why || "fallback");
      card.classList.add("is-failed");
      trackEvent("affiliate_widget_fallback", { why: why || "", slots: card.querySelectorAll("[data-affiliate-slot]").length });
    }
    function settle(card) {
      if (!card || card.getAttribute("data-aff-settled")) return;
      if (card.querySelectorAll(".affiliate-slot.is-loaded").length) return;
      fallback(card, "timeout");
    }
    function tick(card) {
      var st = register(card);
      if (!st) return;
      st.done += 1;
      if (st.done >= st.total) settle(card);
    }
    /* 쿠팡 위젯 → 부모 창 신호. e.source 가 어느 iframe 인지로 슬롯을 가린다. */
    function onFrameMessage(e) {
      if (!e || !e.source) return;
      for (var i = 0; i < liveFrames.length; i++) {
        var f = liveFrames[i];
        var same = false;
        try { same = f.contentWindow === e.source; } catch (err) { same = false; }
        if (same && f.__reveal) { f.__reveal(); return; }
      }
    }
    if (window.addEventListener) window.addEventListener("message", onFrameMessage, false);

    function hydrate(f) {
      var src = f.getAttribute("data-aff-src");
      if (!src || f.getAttribute("src")) return;
      f.removeAttribute("data-aff-src");
      var slot = f.parentNode;
      var card = cardOf(f);
      var resolved = false;
      register(card);
      liveFrames.push(f);
      function resolve(good) {
        if (resolved) return;
        resolved = true;
        if (good && slot && slot.classList) slot.classList.add("is-loaded");
        tick(card);
      }
      f.__reveal = function () { resolve(true); };
      f.addEventListener("load", function () {
        setTimeout(function () { resolve(false); }, AFF_SIGNAL_WAIT);
      });
      f.addEventListener("error", function () { resolve(false); });
      setTimeout(function () { resolve(false); }, AFF_TIMEOUT);
      f.setAttribute("src", src);
    }
    /* 세 슬롯을 동시에 받으면 쿠팡 쪽 봇 차단에 걸리기 쉬워 0.6초 간격으로 하나씩 붙인다. */
    var queue = [], pumpTimer = null;
    function pump() {
      if (pumpTimer) return;
      pumpTimer = setTimeout(function () {
        pumpTimer = null;
        var next = queue.shift();
        if (!next) return;
        hydrate(next);
        pump();
      }, 600);
    }
    function enqueue(f) { queue.push(f); pump(); }
    function startHydrating() {
      if (!("IntersectionObserver" in window)) {
        frames.forEach(enqueue);
        return;
      }
      var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) {
          if (!en.isIntersecting && !en.intersectionRatio) return;
          enqueue(en.target);
          io.unobserve(en.target);
        });
      }, { rootMargin: "200px 0px", threshold: 0.01 });
      frames.forEach(function (f) { io.observe(f); });
    }
    /* 국가 확인 → 국내만 위젯, 그 밖은 링크 카드 */
    var decided = false;
    function decide(domestic) {
      if (decided) return;
      decided = true;
      if (domestic) {
        startHydrating();
      } else {
        frames.forEach(function (f) { f.removeAttribute("data-aff-src"); });
        $$(".affiliate").forEach(function (c) { fallback(c, "region"); });
      }
    }
    function askRegion() {
      var guard = setTimeout(function () { decide(true); }, 1500);
      try {
        fetch("/cdn-cgi/trace", { cache: "no-store", credentials: "omit" })
          .then(function (r) { return r.ok ? r.text() : ""; })
          .then(function (t) {
            clearTimeout(guard);
            var m = /(?:^|\n)loc=([A-Z]{2})/.exec(t || "");
            decide(!!m && m[1] === "KR");
          })
          .catch(function () { clearTimeout(guard); decide(true); });
      } catch (e) {
        clearTimeout(guard);
        decide(true);
      }
    }
    $$(".affiliate").forEach(register);
    askRegion();
  })();

  /* ------------------------------- 지도 머리글 「숨기기 ▲ / 자세히 보기 ▼」(v4.62 → v4.65 → v4.77)
     v4.77 — 기본값을 접힘으로 바꿨다(2026-12-01 사용자 요청: 처음엔 숨김 + 설명글 줄바꿈 정리).
     index.html 의 상세(#mapBriefDetail)는 hidden 으로 시작하고, 「자세히 보기」로 펼친 선택만
     localStorage 에 남겨 다시 열어도 펼친 채로 시작한다. 첫 페인트 전 처리는
     index.html 의 작은 인라인 스크립트가 맡고, 여기서는 이후 토글·기억을 맡는다. */
  (function mapBriefToggleInit() {
    var btn = $("#mapBriefToggle");
    var detail = $("#mapBriefDetail");
    if (!btn || !detail) return;
    var label = btn.querySelector(".map-brief-toggle-label");
    var icon = btn.querySelector("i");
    var KEY = "pokemoa.mapBriefOpen";
    function storedOpen() {
      try { return window.localStorage.getItem(KEY) === "1"; } catch (e) { return false; }
    }
    function remember(open) {
      try {
        if (open) window.localStorage.setItem(KEY, "1");
        else window.localStorage.removeItem(KEY);
      } catch (e) {}
    }
    function apply(open) {
      if (open) detail.removeAttribute("hidden");
      else detail.setAttribute("hidden", "");
      btn.setAttribute("aria-expanded", open ? "true" : "false");
      if (label) label.textContent = open ? "숨기기" : "자세히 보기";
      if (icon) icon.textContent = open ? "▲" : "▼";
    }
    btn.addEventListener("click", function () {
      var open = detail.hasAttribute("hidden");
      apply(open);
      remember(open);
      trackEvent(open ? "map_brief_open" : "map_brief_close", { place: "map_head" });
    });
    apply(storedOpen());
  })();

  /* --------------------------------------------------------------- 탭 */
  var panels = {
    home: $("#panel-home"),
    map: $("#panel-map"),
    schedule: $("#panel-schedule"),
    guide: $("#panel-guide"),
    trends: $("#panel-trends")
  };
  var navBtns = $$(".nav-btn");
  var currentTab = "map";
  var tabBooted = false;
  function showTab(name, opts) {
    if (!panels[name]) name = "map";
    /* v4.115 — 첫 페인트 전 탭 패널을 가리던 style(index.html #moa-prepaint-tab)을 걷어냅니다.
       이제 HTML 의 .tab-panel 에는 hidden 이 없으므로, 아래 panels[k].hidden 대입이 탭 표시를 맡습니다. */
    var prepaintTab = document.getElementById("moa-prepaint-tab");
    if (prepaintTab) prepaintTab.remove();
    /* v4.115 — 홈 기본 숨김 토글(data-home-hidden="true")의 첫 페인트 전 숨김을 풉니다. */
    document.documentElement.setAttribute("data-moa-tabs-ready", "true");
    var prevTab = currentTab;
    hideToast(); /* 다른 탭으로 옮기면 지도 안내 토스트가 따라오지 않게 */
    Object.keys(panels).forEach(function (k) {
      if (panels[k]) panels[k].hidden = k !== name;
    });
    navBtns.forEach(function (b) {
      b.classList.toggle("is-active", b.getAttribute("data-tab") === name);
    });
    currentTab = name;
    /* v4.84 — 이 탭을 처음 열 때 그 탭의 렌더링을 한 번 돌린다(첫 로딩에서는 건너뛴다) */
    bootTab(name);
    /* 첫 화면 진입과 탭 전환을 구분해 보낸다(페이지뷰·체류 시간 해석용) */
    var tabEntry = tabBooted ? "switch" : "initial";
    tabBooted = true;
    trackEvent("tab_view", { tab: name, entry: tabEntry });
    /* 탭 전환을 GA4 페이지뷰로 남깁니다(첫 화면은 자동 page_view 가 이미 보냄).
       지금 보고 있는 탭을 다시 눌렀을 때는 화면이 바뀌지 않으므로 보내지 않습니다. */
    if (tabEntry === "switch" && name !== prevTab) {
      trackPageView("/" + (name === "map" ? "" : "#" + name),
        (TAB_PAGE_TITLES[name] || name) + " | 포켓몬카드모아");
    }
    if (name === "map") {
      ensureMap();
      if (mapReady && window.PokeMoaMap) {
        setTimeout(function () { window.PokeMoaMap.invalidate(); }, 80);
      }
    }
    if (!opts || !opts.keepScroll) {
      window.scrollTo({ top: 0, behavior: "auto" });
    }
    /* v4.85 — 탭을 눌러 「동네에서 찾기」로 돌아올 때는 화면을 위(0)로만 올린다.
       v4.69~v4.84 는 여기서 진행률 패널(#brandProgress)로 스크롤해, PC 1280 에서 지역 선택
       (시·도·동네 검색)이 화면 위로 밀려나고 진행률 패널이 맨 위에 걸렸다(실측 y=419).
       재고 조회를 시작한 쪽은 pokemoa:search-start 가 origin !== "map" 일 때
       bpScrollIntoView() 로 직접 끌어오므로(패널이 이미 보이면 그 함수가 건너뛴다) 동작은 그대로다. */
    if (history.replaceState) history.replaceState(null, "", "#" + name);
  }

  function onTabClick(e) {
    var el = e.currentTarget;
    var name = el.getAttribute("data-tab");
    if (!name) return;
    e.preventDefault();
    showTab(name);
    var setId = el.getAttribute("data-goto-set");
    if (setId) selectSet(setId);
    var href = el.getAttribute("href");
    if (href && href.charAt(0) === "#" && href.length > 1) {
      var target = document.getElementById(href.slice(1));
      if (target) {
        setTimeout(function () {
          target.scrollIntoView({ behavior: "smooth", block: "start" });
        }, 80);
      }
    }
  }
  $$("[data-tab]").forEach(function (el) {
    el.addEventListener("click", onTabClick);
  });

  /* 상단 「이번 주 일정」 띠(week-badge.js)처럼 페이지 바깥 모듈이 탭을 열 수 있게 창구를 둡니다.
     탭 버튼을 흔들어 클릭하는 대신 이 함수를 써서 주소(#)·스크롤·지도 초기화를 그대로 거칩니다. */
  window.PokeMoaTabs = {
    show: function (name) { showTab(name); },
    current: function () { return currentTab; }
  };

  /* --------------------------------------------------------------- 지도 */
  /* 실제 지도 엔진(map.js) 연동: 로딩 상태 · 배지 · 매장 목록 · 내 위치 */
  var mapShell = $("#mapShell");
  var provinceSelect = $("#provinceSelect");
  var districtSelect = $("#districtSelect");
  var regionSearch = $("#regionSearch");
  var regionSuggest = $("#regionSuggest");
  var brandSummary = $("#brandSummary");
  var stockToggle = $("#onlyStockToggle");
  var hideHiddenToggle = $("#hideUndisclosedToggle");
  var mapLegendEl = $("#mapLegend");
  var storeListEl = $("#storeList");
  var storeSkeleton = $("#storeSkeleton");
  var mapCountEl = $("#mapCount");
  var mapLoading = $("#mapLoading");
  var mapLoadingText = $("#mapLoadingText");
  var mapLoadingBar = $("#mapLoadingBar");
  var mapLoadingStep = $("#mapLoadingStep");
  var mapStatusText = $("#mapStatusText");
  var mapStatusDot = $("#mapStatusDot");
  var mapRetry = $("#mapRetry");
  var geoBtn = $("#geoBtn");
  var regionBtn = $("#regionBtn");
  var sideSummary = $("#sideSummary");
  var mapNoticeEl = $("#mapNotice");
  var mapCard = $("#mapCard");
  var mapReady = false;
  var gotFirstData = false;
  var isLoadingMap = true;
  /* 마지막 검색 위치 복원 — 첫 조회를 어디서 시작할지(map.js init 의 start)와
     저장 여부(아무것도 안 고른 첫 방문의 기본값은 저장하지 않는다) */
  var bootMapStart = null;
  var lastBootSource = "default";
  /* 매장 목록 노출: 모바일은 처음 3곳 + 더보기 5곳씩, 980px 이상 2열에서는 10곳부터.
     필터·지역·반경이 바뀌면 처음 값으로 돌아갑니다. */
  var LIST_START = 3;
  var LIST_STEP = 5;
  var LIST_START_WIDE = 10;
  var visibleCount = LIST_START;
  function listStartCount() { return window.innerWidth >= 980 ? LIST_START_WIDE : LIST_START; }
  function resetStoreList() { visibleCount = listStartCount(); }
  var currentStores = [];
  /* 「재고 있는 매장만 보기」(v4.91) — 지도 위 상단 체크박스 하나. 기본값은 켜짐(체크).
     켜면 실제 재고가 확인된(재고 있음) 매장만 지도·목록에 남기고, 없음·미조회·세븐일레븐
     위치 안내·오프라인 판매처는 함께 감춘다. 끄면 네 가지가 모두 함께 표시된다.
     사용자가 끈 경우만 localStorage 에 "0" 으로 남기고, 저장값이 없거나 저장소가 막혔으면 켜짐. */
  var ONLY_STOCK_KEY = "pokemoa.onlyStock";
  /* 「수량 비공개 숨기기」(v4.92) — 기본값은 꺼짐(체크 해제). 켜면 수량 비공개 카드와
     수량 비공개만 확인된 매장을 지도·목록에서 감추고, 상단 전체 모수 현황판은 그대로 둔다. */
  var HIDE_HIDDEN_KEY = "pokemoa.hideUndisclosed";
  function flagStored(key, dflt) {
    try {
      var v = localStorage.getItem(key);
      if (v === "1") return true;
      if (v === "0") return false;
    } catch (e) {}
    return !!dflt;
  }
  function flagSave(key, on) {
    try { localStorage.setItem(key, on ? "1" : "0"); } catch (e) {}
  }

  var filterState = {
    region: "seoul-gwanghwamun",
    brand: "all",
    stockOnly: flagStored(ONLY_STOCK_KEY, true),
    hideUndisclosed: flagStored(HIDE_HIDDEN_KEY, false),
    showOffline: true,
    radius: 3000
  };
  /* 오프라인 칩 줄은 「재고 있는 매장만 보기」에 맞춰 흐려진다(켜면 오프라인 판매처도 숨김) */
  filterState.showOffline = !filterState.stockOnly;
  /* 지도가 마지막으로 감춘 매장 수 — 목록 위 「표시 중」 줄과 빈 목록 안내에 쓴다 */
  var stockHiddenCount = 0;   /* 토글 때문에 빠진 매장 수(없음·미조회·세븐·오프라인) */
  var stockHiddenCheckCount = 0;   /* 그중 아직 재고를 조회하지 않은 편의점(조회 전 판별) */
  var hiddenUndisclosedCount = 0;  /* 「수량 비공개 숨기기」 때문에 빠진 매장 수 */
  var mapPreQuery = true;     /* 지도가 아직 라이브 재고를 못 받은 상태 — 이때는 토글이 이름만 그린다 */

  var statusText = { in: "재고 있음", check: "미조회", none: "없음" };

  function paintOnlyStock() {
    if (stockToggle) stockToggle.checked = !!filterState.stockOnly;
  }

  function paintHideUndisclosed() {
    if (hideHiddenToggle) hideHiddenToggle.checked = !!filterState.hideUndisclosed;
  }

  /* 토글 한 번 — 저장 → 지도·목록 다시 그리기 → 안내 토스트 */
  function setOnlyStock(on, opts) {
    filterState.stockOnly = !!on;
    flagSave(ONLY_STOCK_KEY, filterState.stockOnly);
    filterState.showOffline = !filterState.stockOnly;
    /* 켜면 오프라인 판매처가 지도·목록에서 빠지므로, 펼쳐 둔 「가장 가까운 곳」 안내는 닫는다 */
    offlineNoteKind = null;
    paintOnlyStock();
    resetStoreList();
    if (mapReady && window.PokeMoaMap && window.PokeMoaMap.setStockOnly) {
      window.PokeMoaMap.setStockOnly(filterState.stockOnly);
    } else {
      stockHiddenCount = stockHiddenCheckCount = 0;
      drawStoreList();
    }
    renderOfflineChips(null, filterState.brand, filterState.showOffline);
    if (!opts || !opts.silent) {
      toast(filterState.stockOnly
        ? (stockHiddenCount
          ? "재고 있는 매장만 표시합니다 — 재고가 확인되지 않은 " + stockHiddenCount + "곳은 숨겼습니다."
          : "재고 있는 매장만 표시합니다. 체크를 풀면 전체 매장이 보입니다.")
        : "모든 매장을 표시합니다 — 없음·미조회·세븐일레븐·오프라인 판매처까지 함께 보입니다.");
    }
  }

  /* 「수량 비공개 숨기기」 한 번 — 저장 → 지도·목록 다시 그리기 → 안내 토스트.
     지도가 아직 없으면 목록만 다시 그린다(상단 모수는 지도의 st.all 기준 그대로). */
  function setHideUndisclosed(on, opts) {
    filterState.hideUndisclosed = !!on;
    flagSave(HIDE_HIDDEN_KEY, filterState.hideUndisclosed);
    paintHideUndisclosed();
    resetStoreList();
    if (mapReady && window.PokeMoaMap && window.PokeMoaMap.setHideUndisclosed) {
      window.PokeMoaMap.setHideUndisclosed(filterState.hideUndisclosed);
    } else {
      hiddenUndisclosedCount = 0;
      drawStoreList();
    }
    if (!opts || !opts.silent) {
      toast(filterState.hideUndisclosed
        ? (hiddenUndisclosedCount
          ? "수량 비공개 카드와 비공개만 확인된 매장 " + hiddenUndisclosedCount + "곳을 숨겼습니다. 체크를 풀면 다시 보입니다."
          : "수량 비공개 카드를 숨깁니다. 체크를 풀면 다시 보입니다.")
        : "수량 비공개 카드도 함께 표시합니다.");
    }
  }

  function ensureMap() {
    if (mapReady || !window.PokeMoaMap || !mapShell) return;
    mapReady = true;
    window.PokeMoaMap.init({ container: mapShell, card: mapCard, start: bootMapStart });
    /* 첫 그리기 전에 저장된 「재고 있는 매장만 보기」를 지도에 알려 준다
       (기본 켜짐 — 미조회 말풍선이 잠깐 보였다 사라지지 않게) */
    if (window.PokeMoaMap.setStockOnly) window.PokeMoaMap.setStockOnly(filterState.stockOnly);
    if (window.PokeMoaMap.setHideUndisclosed) window.PokeMoaMap.setHideUndisclosed(filterState.hideUndisclosed);
    /* v4.93 — 시작 위치는 init 의 start(bootMapStart)가 이미 잡는다. 여기서 지역을 다시
       setRegion 하면 조회가 함께 돌아 첫 화면이 저절로 조회되므로 부르지 않는다. */
  }

  /* 로딩 오버레이 */
  var loadingTimer = null;
  function renderLoading(d) {
    if (!mapLoading) return;
    isLoadingMap = !!(d && d.active);
    if (!d || !d.active) {
      mapLoading.classList.add("is-done");
      setTimeout(function () { mapLoading.hidden = true; }, 260);
      clearInterval(loadingTimer);
      return;
    }
    mapLoading.hidden = false;
    mapLoading.classList.remove("is-done");
    if (mapCountEl) mapCountEl.textContent = "주변 매장 조회 중...";
    if (sideSummary) sideSummary.textContent = "불러오는 중...";
    var moreWrapEl = $("#storeMoreWrap");
    if (moreWrapEl) moreWrapEl.hidden = true;
    mapLoadingText.textContent = d.message || "실제 지도와 주변 매장 위치를 불러오는 중...";
    mapLoadingBar.style.width = (d.progress || 20) + "%";
    mapLoadingStep.textContent = d.phase === "tiles"
      ? "1/2 · 카카오맵 지도 불러오는 중"
      : "2/2 · 카카오 장소 검색으로 주변 편의점 4사 찾는 중";
    /* 진행 바가 멈춰 보이지 않도록 천천히 늘려 둔다 */
    clearInterval(loadingTimer);
    var base = d.progress || 20;
    var cap = d.phase === "data" ? 92 : 44;
    loadingTimer = setInterval(function () {
      base = Math.min(cap, base + 1);
      if (mapLoadingBar) mapLoadingBar.style.width = base + "%";
    }, 420);
  }

  function renderBadge(b) {
    if (!mapStatusText || !b) return;
    mapStatusText.textContent = b.text;
    if (mapStatusDot) mapStatusDot.className = "ms-dot is-" + (b.kind || "snapshot");
    if (mapRetry) mapRetry.hidden = !b.action;
    if (storeSkeleton) storeSkeleton.hidden = !!(gotFirstData && !isLoadingMap);
    if (storeListEl) storeListEl.hidden = !(gotFirstData && !isLoadingMap);
  }

  /* 429·일시 안내 — 빨간 오류 대신 지도 위에 한 줄로 보여 준다 */
  var mapNoticeTimer = null;
  function showMapNotice(text, autoHideMs) {
    if (!mapNoticeEl) return;
    mapNoticeEl.textContent = text;
    mapNoticeEl.hidden = false;
    clearTimeout(mapNoticeTimer);
    if (autoHideMs) mapNoticeTimer = setTimeout(hideMapNotice, autoHideMs);
  }
  function hideMapNotice() {
    clearTimeout(mapNoticeTimer);
    if (mapNoticeEl) mapNoticeEl.hidden = true;
  }
  var RATE_NOTICE = "⏳ 지금 이용자가 많아 잠시 후(약 1~2분 뒤) 다시 조회해 주세요. 매장 위치는 그대로 보실 수 있습니다.";

  /* ---------------------------- 매장·재고 조회 진행률 패널 (v4.65 — GS25·CU·이마트24 3사) */
  /* 매장 탐색(카카오 장소 검색) 0→40%, 실시간 재고 조회 40→100% 를 3사별로 보여 준다.
     퍼센트는 실제 응답으로만 올라간다 — 장소 검색은 페이지가 도착할 때마다(map.js 의
     pokemoa:search-progress), 재고는 조회 응답(sources)이 도착할 때(relayRefresh 의
     bpRelayDone) 올린다.
     응답이 없으면 100%로 닫으면서 「미연동 · 매장 위치만」처럼 상태를 분명히 적는다. */
  var bpEl = $("#brandProgress");
  var bpRowsWrapEl = $("#bpRowsWrap");
  var bpRowsEl = $("#bpRows");
  var bpOverallEl = $("#bpOverall");
  var bpRegionEl = $("#bpRegion");
  var bpSummaryEl = $("#bpSummary");
  var bpToggleEl = $("#bpToggle");
  var bpTitleEl = $("#bpTitle");
  /* v4.65 — 진행률 패널(#bpRows·1줄 요약)에는 실제 재고 조회를 하는 GS25·CU·이마트24 3사만
     표시한다(사용자 요청). 세븐일레븐(위치만)·이마트(대형마트)는 아래 브랜드 칩·지도 마커·
     매장 목록에서 종전대로 확인할 수 있고, 조회·집계 자체도 그대로다. */
  var BP_BRANDS = ["gs25", "cu", "emart24"];
  /* 재고 조회는 GS25·CU·이마트24 세 브랜드만 한다. GS25는 우리동네GS 로그인 세션이 있어야
     숫자가 오고, 세션이 없으면 중계가 「GS25 로그인 세션 필요」로 답한다(그때는 매장 위치만 보인다).
     세븐일레븐은 앱·점포 API 가 외부 조회를 403 으로 막아(2026-11-20 확인) 재고는 세븐일레븐 정책상
     확인하지 않고, 카카오 장소 검색으로 잡힌 매장 위치만 안내한다. */
  var BP_RELAY = { gs25: 1, cu: 1, seven: 0, emart24: 1, emart: 0 };
  /* 이마트(대형마트)는 relay 가 아니라 브라우저가 api-eapp.emart.com 을 직접 부른다(EMART 행으로 따로 표기) */
  var BP_EMART = { emart: 1 };
  /* 세븐일레븐 정책상 매장 위치만 안내하는 브랜드 — 실패가 아니라 안내이므로 오류 색을 쓰지 않는다 */
  var BP_POLICY_ONLY = { seven: 1 };
  function policyOnlyBrand(b) { return !!BP_POLICY_ONLY[b]; }
  var bp = {
    rows: {},
    stage: 0,        /* 0 대기 · 1 매장 탐색 · 2 재고 조회 · 3 완료 */
    active: false,
    quiet: true,     /* 첫 자동 조회 때는 패널을 띄우지 않는다 */
    expanded: true,
    /* 사용자가 직접 고른 상태 — null 이면 아무것도 고르지 않은 것(조회가 끝나면 1줄로 접는다).
       "open" 이면 펼친 채로, "closed" 면 접은 채로 둔다. 한 번 고르면 같은 방문 안에서
       다음 조회에도 그 선택을 지킨다(진행 중에는 진행률을 보여 주려고 항상 펼친다). */
    userChoice: null,
    rowsTimer: null,
    searchDone: false,
    counts: null,
    sourceLabel: "",
    collapseTimer: null,
    emartTimer: null,
    emartSeen: false,
    raf: null,
    lastFrame: 0,
    /* v4.68 — 이미 완료된 결과를 보여 주는 중에 도착한 자동 새로고침(지도 다시 그린 뒤·
       같은 자리 재조회)에서는 막대를 40% 로 되감지 않고 글자만 갱신한다. */
    silent: false
  };

  function bpMeta(id) { return D.brandMeta[id] || { label: id, color: "#1b2a4a" }; }

  function bpBuildRows() {
    if (!bpRowsEl) return;
    bpRowsEl.innerHTML = BP_BRANDS.map(function (id) {
      var meta = bpMeta(id);
      return '<li class="bp-row" data-brand="' + id + '" data-state="idle" style="--brand:' + meta.color + '">' +
        '<span class="bp-name"><i class="bp-dot" aria-hidden="true"></i>' + meta.label + "</span>" +
        '<span class="bp-bar" role="progressbar" aria-label="' + meta.label +
          ' 조회 진행률" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><i></i></span>' +
        '<span class="bp-pct">0%</span>' +
        '<span class="bp-status">대기 중</span></li>';
    }).join("");
    bp.rows = {};
    BP_BRANDS.forEach(function (id) {
      var li = bpRowsEl.querySelector('.bp-row[data-brand="' + id + '"]');
      bp.rows[id] = {
        li: li,
        bar: li ? li.querySelector(".bp-bar") : null,
        fill: li ? li.querySelector(".bp-bar i") : null,
        pct: li ? li.querySelector(".bp-pct") : null,
        status: li ? li.querySelector(".bp-status") : null,
        disp: 0,       /* 화면에 그려지는 값(0~100) — rAF 가 goal 로 부드럽게 보간한다 */
        goal: 0,       /* 실제 이벤트가 정한 목표값 */
        cap: 40,       /* 응답을 기다리는 동안 천천히 오를 수 있는 한계(탐색 40 · 재고 99) */
        creepFrom: 0,  /* 이 시각(rAF 타임라인)부터 대기 구간 상승을 시작한다 — 브랜드별 지연 */
        painted: -1,   /* 마지막으로 그린 값(불필요한 DOM 쓰기를 줄인다) */
        state: "idle",
        text: "대기 중"
      };
    });
  }
  bpBuildRows();

  /* ------------------------------ 진행률 패널로 화면 맞추기(사용자가 직접 시작한 조회만) */
  /* 버튼으로 조회를 시작했는데 패널이 머리글에 밀려 화면 밖에 있으면,
     sticky 헤더 바로 아래로 부드럽게 끌어와 「조회 중」임을 알아볼 수 있게 한다.
     위치는 스크롤 직전에 잰 sticky 헤더 높이(+12px 여백)로 잡는다 — 공지 배너가 붙어
     헤더가 높아진 날에도 패널이 헤더 밑에 깔리지 않는다(CSS `[id]{scroll-margin-top:78px}` 는 기본값).
     첫 자동 조회(페이지 진입)와 지도 드래그 재조회에는 부르지 않는다. */
  var bpScrollTimer = null;
  function bpScrollIntoView(delay) {
    if (!bpEl) return;
    clearTimeout(bpScrollTimer);
    bpScrollTimer = setTimeout(function () {
      if (!bpEl || bpEl.hidden || typeof bpEl.scrollIntoView !== "function") return;
      /* sticky 헤더 높이는 공지 배너가 붙으면 커진다 — 지금 높이를 재서 헤더 바로 아래로 맞춘다 */
      var header = document.querySelector(".site-header");
      var headerH = header && header.getBoundingClientRect ? Math.round(header.getBoundingClientRect().height) : 0;
      /* v4.85 — 패널이 화면에 조금이라도 보이면 화면을 끌어오지 않는다(멀쩡한 화면이 튀지 않게).
         헤더에 가려졌거나 화면 밖으로 완전히 밀렸을 때만 헤더 바로 아래로 맞춘다. */
      var vh = window.innerHeight || document.documentElement.clientHeight || 0;
      var rect = bpEl.getBoundingClientRect ? bpEl.getBoundingClientRect() : null;
      if (rect && vh && rect.bottom > headerH + 4 && rect.top < vh - 40) return;
      if (headerH > 0) bpEl.style.scrollMarginTop = (headerH + 12) + "px";
      var reduce = !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
      try {
        bpEl.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
      } catch (e) {
        try { bpEl.scrollIntoView(); } catch (e2) {}
      }
    }, typeof delay === "number" ? delay : 80);
  }

  /* 세븐일레븐 안내 문구 — 장소 검색으로 잡힌 매장 수만 말하고 재고는 세븐일레븐 정책상 미지원임을 적는다 */
  function bpPolicyText() {
    var row = (bp.counts || {}).seven;
    var n = row && isFinite(row.total) ? row.total : null;
    return (n == null ? "매장 위치만 안내" : "위치 " + n + "곳 확인") + " · 세븐일레븐 정책상 재고 미지원";
  }

  /* ------------------------------- 진행률 애니메이션 (v4.67) */
  /* v4.66 까지는 2% 씩 380ms 간격(setInterval)으로 올려서, 매장 탐색이 끝나 재고 조회로 넘어가는
     40% 부근에서 한 번 멈칫하고 다시 차는 느낌이 났다(사용자 지적). 이제 각 행은 이벤트가 정한
     목표값(goal)만 받고, 화면의 막대·% 숫자는 rAF 로 매 프레임 보간한 값(disp) 하나로 그린다.
       · 막대와 숫자를 같은 값에서 그리므로 둘이 어긋나지 않고, 0% → 100% 가 한 흐름으로 오른다.
       · 목표에 가까워지면 느려지되 최소 14%/s 를 두어 작은 간격에서도 멈추지 않고,
         응답을 기다리는 동안에는 cap(탐색 40% · 재고 99%)까지 조금씩 이어서 오른다.
       · 100% 는 실제 응답(완료·실패)이 왔을 때만 쓴다. */
  var BP_CAP_SEARCH = 40, BP_CAP_STOCK = 99;
  /* v4.68 — 브랜드별 레인.
     중계 서버(/api/nearby)는 GS25·CU·이마트24 재고를 **한 번의 응답**으로 돌려주므로,
     프론트가 브랜드별 실제 완료 시각을 알 수는 없다(카카오 장소 검색도 4사를 한 번에 찾는다).
     그래서 목표값은 3사가 같은 실제 이벤트를 쓰되, 화면의 보간 시정수(ease)·대기 구간 속도(creep)·
     시작 지연(delay)을 행마다 다르게 두어 세 줄이 같은 숫자로 붙어 움직이지 않게 한다.
     완료(100%)는 브랜드별로 170ms 씩 시차를 두어 따로 도착한다. */
  var BP_LANE = {
    gs25: { ease: 0.24, creep: 1.0, delay: 0 },
    cu: { ease: 0.34, creep: 0.86, delay: 220 },
    emart24: { ease: 0.46, creep: 0.72, delay: 440 }
  };
  var bpReduce = false;
  try {
    bpReduce = !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  } catch (e) {}

  function bpPaintRow(r) {
    var v = Math.max(0, Math.min(100, r.disp));
    if (r.fill) r.fill.style.width = v.toFixed(2) + "%";
    if (r.pct) r.pct.textContent = Math.round(v) + "%";
    if (r.bar) r.bar.setAttribute("aria-valuenow", String(Math.round(v)));
    r.painted = v;
  }

  function bpStepAnim(ts) {
    var now = typeof ts === "number" ? ts
      : (window.performance && performance.now ? performance.now() : Date.now());
    var dt = bp.lastFrame ? Math.min(0.1, (now - bp.lastFrame) / 1000) : 1 / 60;
    bp.lastFrame = now;
    var busy = false;
    BP_BRANDS.forEach(function (id) {
      var r = bp.rows[id];
      if (!r) return;
      var lane = BP_LANE[id] || { ease: 0.28, creep: 1.0, delay: 0 };
      if (r.disp < r.goal) {
        var gap = r.goal - r.disp;
        /* 지수 접근(브랜드별 시정수)을 최소 14%/s·최대 40%/s 로 묶어 어떤 간격에서도 끊기지 않게.
           시정수가 행마다 달라 같은 목표로 가도 세 줄의 숫자가 조금씩 다르게 오른다. */
        var step = Math.min(gap, Math.max(gap * (1 - Math.exp(-dt / lane.ease)), dt * 14), dt * 40);
        r.disp = (gap - step < 0.02) ? r.goal : r.disp + step;
        busy = true;
      } else if (r.disp > r.goal) {
        r.disp = r.goal;               /* 새 조회·되감기는 기다리지 않고 바로 */
        busy = true;
      } else if (r.state === "run" && r.disp < r.cap) {
        if (now < (r.creepFrom || 0)) {
          /* 브랜드별 시작 지연 — 아직이면 프레임만 이어 둔다 */
          busy = true;
        } else {
          /* 응답을 기다리는 동안 — 목표와 값을 함께 조금씩 올린다.
             99% 를 향해 지수적으로 느려지되 0.35%/s 아래로는 떨어지지 않아, 25~30초를 기다려도
             막대가 88% 같은 한 숫자에 붙어 서 있지 않고 계속 조금씩 움직인다(브랜드별 속도 차등).
             값을 혼자 올리면 다음 프레임의 「목표보다 앞서면 되감기」 가지에 걸려 제자리에 머물고,
             목표만 올리면 두 프레임에 한 번씩만 움직이므로 둘을 같이 민다. */
          var creep = Math.min(r.cap, r.disp + dt * lane.creep * Math.max(0.35, (r.cap - r.disp) * 0.11));
          r.goal = creep;
          r.disp = creep;
          busy = true;
        }
      }
      if (Math.abs(r.painted - r.disp) > 0.005) bpPaintRow(r);
    });
    bpRenderOverall();
    if (busy) bp.raf = requestAnimationFrame(bpStepAnim);
    else { bp.raf = null; bp.lastFrame = 0; }
  }

  function bpStartAnim() {
    if (bpReduce) {
      /* 움직임 줄이기 설정이면 애니메이션 없이 목표값으로 바로 */
      BP_BRANDS.forEach(function (id) {
        var r = bp.rows[id];
        if (!r) return;
        r.disp = r.goal;
        if (Math.abs(r.painted - r.disp) > 0.005) bpPaintRow(r);
      });
      bpRenderOverall();
      return;
    }
    if (bp.raf) return;
    bp.lastFrame = 0;
    bp.raf = requestAnimationFrame(bpStepAnim);
  }

  function bpSet(id, pct, text, state) {
    var r = bp.rows[id];
    if (!r) return;
    var v = Math.max(0, Math.min(100, Number(pct) || 0));
    /* 진행 중에는 목표가 뒤로 가지 않는다 — 늦게 도착한 진행률로 막대가 되감기지 않게 */
    r.goal = (r.state === "run" && state === "run") ? Math.max(r.goal, v) : v;
    if (state) r.state = state;
    if (text != null) r.text = text;
    if (r.status) r.status.textContent = r.text;
    if (r.li) r.li.setAttribute("data-state", r.state);
    bpRenderOverall();
    bpStartAnim();
  }

  /* 새 조회를 시작할 때 — 값과 목표를 0 으로 되돌리고 막대를 바로 지운다(되감기 애니메이션 없음) */
  function bpResetRows() {
    BP_BRANDS.forEach(function (id) {
      var r = bp.rows[id];
      if (!r) return;
      r.disp = 0; r.goal = 0; r.state = "idle"; r.cap = BP_CAP_SEARCH; r.creepFrom = 0;
      bpPaintRow(r);
    });
  }

  function bpSetCap(cap) {
    var now = (window.performance && performance.now) ? performance.now() : Date.now();
    BP_BRANDS.forEach(function (id) {
      var r = bp.rows[id];
      if (!r) return;
      r.cap = cap;
      /* 재고 단계로 넘어갈 때만 브랜드별 지연을 새로 잡는다(탐색 단계는 지연 없이 함께) */
      if (cap > BP_CAP_SEARCH) r.creepFrom = now + ((BP_LANE[id] && BP_LANE[id].delay) || 0);
      else r.creepFrom = 0;
    });
  }

  function bpOverallPct() {
    var sum = 0, n = 0;
    BP_BRANDS.forEach(function (id) {
      var r = bp.rows[id];
      if (r) { sum += r.disp; n += 1; }
    });
    return n ? sum / n : 0;
  }

  function bpRenderOverall() {
    var p = bpOverallPct();
    if (bpOverallEl) bpOverallEl.textContent = Math.round(p) + "%";
    if (p >= 99.5 && bp.stage !== 3) bpFinish();
  }

  function bpRenderSummary() {
    if (!bpSummaryEl) return;
    var c = bp.counts || {};
    var bits = BP_BRANDS.map(function (id) {
      var meta = bpMeta(id);
      var row = c[id];
      var n = row && isFinite(row.total) ? row.total : null;
      return '<span class="bp-sum-item"><i class="bp-dot" style="--brand:' + meta.color + '" aria-hidden="true"></i>' +
        meta.label + " <b>" + (n == null ? "-" : n) + "</b>곳" +
        (policyOnlyBrand(id) ? ' <em class="bp-sum-note">재고 미지원</em>' : (BP_EMART[id] ? ' <em class="bp-sum-note">실시간</em>' : "")) + "</span>";
    });
    bpSummaryEl.innerHTML = '<span class="bp-sum-item"><b>' + escapeHtml(bp.sourceLabel || "조회 완료") + "</b></span>" +
      bits.join("");
  }

  /* 3사 진행 막대(#bpRows)를 실제 높이로 접고 펴서 「스르륵」 전환한다.
     max-height 는 열 때 잰 높이로 잡고, 전환이 끝나면 none 으로 풀어
     뒤에 문구가 두 줄로 늘어도 잘리지 않게 한다. */
  function bpAnimateRows(open, instant) {
    var wrap = bpRowsWrapEl, rows = bpRowsEl;
    if (!wrap || !rows) return;
    var reduce = !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    var dur = (instant || reduce) ? 0 : 340;
    clearTimeout(bp.rowsTimer);
    wrap.style.transitionDuration = dur + "ms";
    if (open) {
      rows.hidden = false;
      rows.removeAttribute("aria-hidden");
      var h = rows.offsetHeight;
      if (!h) { wrap.style.maxHeight = "none"; return; }
      wrap.style.maxHeight = "0px";
      void wrap.offsetHeight;                       /* 되감기 방지용 재배치 */
      wrap.style.maxHeight = h + "px";
      bp.rowsTimer = setTimeout(function () { wrap.style.maxHeight = "none"; }, dur + 40);
    } else {
      var h2 = rows.offsetHeight;
      wrap.style.maxHeight = (h2 || 0) + "px";
      void wrap.offsetHeight;
      wrap.style.maxHeight = "0px";
      rows.setAttribute("aria-hidden", "true");
      /* 전환이 끝난 뒤에야 DOM 에서도 감춘다(포커스·스크린리더가 접힌 행에 닿지 않게) */
      bp.rowsTimer = setTimeout(function () { rows.hidden = true; }, dur + 40);
    }
  }

  function bpCollapse(on, opts) {
    bp.expanded = !on;
    if (bpEl) bpEl.classList.toggle("is-collapsed", !!on);
    bpAnimateRows(!on, !!(opts && opts.instant));
    if (bpSummaryEl) bpSummaryEl.hidden = !on;
    if (bpToggleEl) {
      bpToggleEl.textContent = on ? "펼치기" : "접기";
      bpToggleEl.setAttribute("aria-expanded", on ? "false" : "true");
    }
  }

  function bpFinish() {
    bp.stage = 3;
    if (bpEl) {
      bpEl.hidden = false;
      bpEl.setAttribute("data-state", "done");
    }
    bp.quiet = false;
    bp.active = true;
    if (bpTitleEl) bpTitleEl.textContent = "매장·재고 조회 완료";
    bpRenderSummary();
    clearTimeout(bp.collapseTimer);
    /* 조회가 100% 끝나면 1줄 요약 바로 스르륵 접어 지도를 위로 올린다.
       사용자가 직접 펼쳐 둔 경우("open")에는 그 선택을 지켜 펼친 채로 둔다. */
    bpCollapse(bp.userChoice !== "open");
    /* v4.91 — 사용자가 직접 누른 조회가 끝나면 지도(지도 위 표시 필터 줄)로 부드럽게 내려간다.
       첫 접속의 자동 조회·지도 드래그 재조회에는 내려가지 않는다(resultScrollPending). */
    if (resultScrollPending) {
      resultScrollPending = false;
      clearTimeout(resultScrollTimer);
      resultScrollTimer = setTimeout(scrollToResults, 420);
    }
  }

  /* --------------------------- 조회 결과가 나오면 지도로 부드럽게 내려가기 (v4.91)
     요청: "재고가 나오면 아래쪽으로 천천히 드래그 되서 지도로 화면이 내려가면 좋겠네".
     조건 — ① 사용자가 직접 누른 조회만(첫 접속 자동 조회·지도 드래그 제외),
     ② 실시간 재고 조회가 100% 완전히 끝난 뒤에만(bpFinish — 진행 중 중간 갱신에는 움직이지 않는다),
     ③ 지금 화면이 지도보다 위에 있(어 지도 필터 줄이 화면 아래쪽에 걸쳐 있)을 때만.
     그 뒤 요약 한 줄이 접히는 340ms 애니메이션 다음에 지도 위 표시 필터 줄을
     sticky 헤더 바로 아래로 부드럽게 맞춘다. */
  var resultScrollPending = false;
  var resultScrollTimer = null;
  function scrollToResults() {
    var target = document.getElementById("mapFilters") || mapShell;
    if (!target || typeof target.scrollIntoView !== "function") return;
    var header = document.querySelector(".site-header");
    var headerH = header && header.getBoundingClientRect ? Math.round(header.getBoundingClientRect().height) : 0;
    var vh = window.innerHeight || document.documentElement.clientHeight || 0;
    var rect = target.getBoundingClientRect ? target.getBoundingClientRect() : null;
    /* 이미 지도 섹션까지 내려와 필터 줄이 화면 안(아래 15% 위)에 있으면 움직이지 않는다 */
    if (rect && vh && rect.top <= vh * 0.85) return;
    if (headerH > 0) target.style.scrollMarginTop = (headerH + 10) + "px";
    var reduce = !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    try {
      target.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
    } catch (e) {
      try { target.scrollIntoView(); } catch (e2) {}
    }
  }

  function bpShow(force) {
    if (!bpEl) return;
    if (bp.quiet && !force) return;
    bp.quiet = false;
    bp.active = true;
    clearTimeout(bp.collapseTimer);
    bpEl.hidden = false;
    bpEl.setAttribute("data-state", bp.stage === 3 ? "done" : "running");
    /* 진행 중 제목은 짧게 — 390px 에서 지역·100%·토글과 한 줄에 들어가야 한다(브랜드는 아래 3사 행이 보여 준다) */
    if (bpTitleEl) bpTitleEl.textContent = bp.stage === 3 ? "매장·재고 조회 완료" : "매장·재고 조회";
    /* 진행 중에는 진행률을 보여 주려고 펼치고, 완료 상태로 다시 띄울 때만 사용자의 선택을 따른다 */
    bpCollapse(bp.stage === 3 && bp.userChoice !== "open");
  }

  function bpLabel(regionId, origin) {
    var r = regionId ? regionById(regionId) : null;
    var km = (filterState.radius || 3000) / 1000;
    /* 지도를 드래그해 찾은 경우에는 고른 지역이 아니라 '지도 중심'을 기준으로 표시한다 */
    if (origin === "map" && !r) return "지도 중심 · " + km + "km";
    if (r) return r.district ? r.district.replace(/\s*\(.*\)$/, "") + " · " + km + "km" : r.name + " · " + km + "km";
    return km + "km 반경";
  }

  function bpReset(regionId, origin) {
    clearTimeout(bp.collapseTimer);
    bp.silent = false;
    bp.stage = 1;
    bp.searchDone = false;
    bp.counts = null;
    bp.sourceLabel = "";
    if (bpRegionEl) bpRegionEl.textContent = bpLabel(regionId, origin);
    if (bpSummaryEl) { bpSummaryEl.hidden = true; bpSummaryEl.innerHTML = ""; }
    bpResetRows();
    BP_BRANDS.forEach(function (id) {
      if (policyOnlyBrand(id)) { bpSet(id, 0, "매장 위치 확인 중", "run"); return; }
      if (BP_EMART[id]) { bpSet(id, 0, "이마트 점포 확인 중", "run"); return; }
      bpSet(id, 0, "매장 탐색 중", "run");
    });
    /* 이마트 응답이 끝내 오지 않으면 진행률이 98%에 멈추지 않도록 25초 뒤 문구를 정리한다.
       한 번이라도 응답(진행·완료)이 온 뒤에는 건드리지 않는다. */
    bp.emartSeen = false;
    clearTimeout(bp.emartTimer);
    bp.emartTimer = setTimeout(function () {
      var r = bp.rows.emart;
      if (!bp.emartSeen && r && r.state === "run") bpSet("emart", 100, "응답 없음 · 이마트 점포 미확인", "err");
    }, 25000);
    if (bpEl) bpEl.setAttribute("data-state", "running");
  }

  function relayStateNow() {
    return (typeof relay !== "undefined" && relay && relay.state) || "off";
  }

  function bpRelayDone(sources, stores) {
    if (!bp.searchDone) return;
    var src = sources || {};
    /* 응답에 실린 점포·수량으로 브랜드별 결과를 센다 — sources.count 만 믿지 않는다 */
    var byBrand = {};
    (stores || []).forEach(function (st) {
      var b = st && st.brand;
      if (!b) return;
      var qty = 0;
      var cardNames = window.PokeMoaCardNames;
      (st.items || []).forEach(function (it) {
        /* 카드 용품(카드케이스·슬리브 등)은 카드 재고로 세지 않는다 — 지도·목록과 같은 규칙 */
        if (cardNames && cardNames.isAccessory && cardNames.isAccessory(it && it.name)) return;
        qty += Number(it.qty) || 0;
      });
      var row = byBrand[b] || (byBrand[b] = { stores: 0, qty: 0 });
      row.stores += 1;
      row.qty += qty;
    });
    /* v4.68 — 응답은 한 번에 오지만, 마무리는 브랜드별로 170ms 씩 시차를 두어
       세 줄이 서로 다른 순간에 100% 에 도달하게 한다(3사가 동시에 끝나던 문제). */
    var order = 0;
    BP_BRANDS.forEach(function (id) {
      /* 이마트는 relay 응답이 아니라 pokemoa:emart-progress 로 따로 관리한다 */
      if (BP_EMART[id]) return;
      var delay = order * 170;
      order += 1;
      if (!delay) { bpApplyBrandStock(id, src[id], byBrand); return; }
      setTimeout(function () {
        bpApplyBrandStock(id, src[id], byBrand);
        bpRenderOverall();
      }, delay);
    });
    bpRenderOverall();
  }

  /* 한 브랜드의 재고 결과를 행에 반영한다(완료·미연동·로그인 필요·응답 없음) */
  function bpApplyBrandStock(id, s, byBrand) {
    if (policyOnlyBrand(id)) { bpSet(id, 100, bpPolicyText(), "info"); return; }
    if (!BP_RELAY[id]) {
      /* 재고 조회 대상이 아닌 브랜드 — 매장 위치만 보여 준다 */
      bpSet(id, 100, "미연동 · 매장 위치만", "off");
      return;
    }
    if (!s) { bpSet(id, 100, "미연동 · 매장 위치만", "off"); return; }
    if (s.ok) {
      var row = (byBrand && byBrand[id]) || { stores: 0, qty: 0 };
      /* 응답에 실린 점포 수가 실제 화면에 반영되는 수다(수집 단계 count 는 더 클 수 있다) */
      var n = row.stores;
      if (!n && isFinite(Number(s.count))) n = Number(s.count);
      if (!n) {
        var why = String(s.note || "");
        /* 재고 0곳과 일시 차단(CloudFront 403)은 모두 「조회 완료 · 0곳 확인」으로 적는다.
           「로그인 연동 전」은 실제 GS25 로그인 세션·토큰이 없을 때만이다 — note 에 브랜드명
           "GS25" 가 들어 있다는 이유만으로 로그인 미연동으로 단정하지 않는다. */
        var blocked = /차단|403|cloudfront/i.test(why);
        var needsLogin = !blocked && /로그인\s*세션|GS25_ACCESS_TOKEN|미설정|토큰이\s*없|다시\s*로그인|로그인\s*필요|토큰[^.]{0,20}(만료|거절)/.test(why);
        if (needsLogin) {
          bpSet(id, 100, "로그인 연동 전 · 매장 위치만", "off");
        } else {
          bpSet(id, 100, "조회 완료 · 0곳 확인", "done");
        }
        return;
      }
      bpSet(id, 100, "조회 완료 · " + n + "곳 확인(재고 " + row.qty + ")", "done");
    } else {
      bpSet(id, 100, "응답 없음 · 매장 위치만" + (s.upstream ? " (HTTP " + s.upstream + ")" : ""), "err");
    }
  }

  function bpRelayStart(manual) {
    if (bp.stage === 1) return;       /* 아직 매장 탐색 중 — search-done 이 이어받는다 */
    /* v4.68 — 이미 완료된 결과를 보여 주는 중에 도착한 자동 새로고침이면
       막대를 40% 로 되감지 않고(두 번 차는 느낌의 원인) 응답이 올 때 글자만 갱신한다. */
    if (bp.stage === 3 && !manual) {
      bp.silent = true;
      return;
    }
    bp.silent = false;
    if (bp.stage === 0) {
      bp.searchDone = true;
      bp.sourceLabel = "재고 새로고침";
    }
    bp.stage = 2;
    bpSetCap(BP_CAP_STOCK);
    if (bpEl) bpEl.setAttribute("data-state", "running");
    if (bpTitleEl) bpTitleEl.textContent = "매장·재고 조회";
    BP_BRANDS.forEach(function (id) {
      if (!BP_RELAY[id]) return;
      bpSet(id, 40, "최대 매장 조회 중 (최대 25~30초)", "run");
    });
    /* 완료되어 접혀 있던 패널도 새 진행이 시작되면 다시 펼쳐 보여 준다 */
    if (manual) { bp.quiet = false; bpShow(true); bpScrollIntoView(); }
    else if (bpEl && !bpEl.hidden) bpCollapse(false);
    bpStartAnim();
  }

  function bpRelayFail() {
    if (!bp.searchDone) return;
    BP_BRANDS.forEach(function (id) {
      if (!BP_RELAY[id]) return;
      bpSet(id, 100, "응답 없음 · 매장 위치만", "err");
    });
    bpRenderOverall();
  }

  function bpRelayOff(why) {
    if (!bp.searchDone) return;
    BP_BRANDS.forEach(function (id) {
      if (!BP_RELAY[id]) return;
      bpSet(id, 100, why === "error" ? "응답 없음 · 매장 위치만" : "미연동 · 매장 위치만", why === "error" ? "err" : "off");
    });
    bpRenderOverall();
  }

  if (bpToggleEl) {
    bpToggleEl.addEventListener("click", function () {
      /* 펼쳐져 있으면 → 접기("closed"), 접혀 있으면 → 펼치기("open") */
      bp.userChoice = bp.expanded ? "closed" : "open";
      bpCollapse(bp.expanded);
    });
  }

  document.addEventListener("pokemoa:search-start", function (e) {
    var d = e.detail || {};
    relay.searchSeq += 1;
    bpReset(d.regionId, d.origin);
    if (d.initial) { bp.quiet = true; resultScrollPending = false; return; }
    /* 사용자가 직접 누른 조회(선택 지역 찾기·내 위치·동네 검색)만 결과 뒤 지도로 내려간다.
       지도 드래그 재조회(origin=map)는 지도를 보면서 하는 조작이라 움직이지 않는다. */
    resultScrollPending = d.origin !== "map";
    /* 지도를 드래그해 새 중심으로 다시 찾을 때만 짧게 알려 준다 */
    if (d.origin === "map") {
      toast("지도 중심 기준으로 주변 매장을 다시 찾습니다 · " + ((d.radius || filterState.radius || 3000) / 1000) + "km");
    }
    bpShow(true);
    /* 지도 드래그(origin=map)는 지도를 보면서 하는 조작이라 화면을 끌어오지 않는다 */
    if (d.origin !== "map") bpScrollIntoView();
  });

  document.addEventListener("pokemoa:search-progress", function (e) {
    if (bp.stage !== 1) return;
    var d = e.detail || {};
    var total = Math.max(1, d.total || 1);
    var pct = Math.min(40, Math.round(40 * (d.resolved || 0) / total));
    var found = d.found || {};
    BP_BRANDS.forEach(function (id) {
      /* 이마트는 편의점 장소 검색과 별도 수명으로 돈다 — 여기서 손대지 않는다
         (검색이 늦게 끝날 때 이마트 행을 다시 0%로 되돌리면 완료된 행이 사라진다) */
      if (BP_EMART[id]) return;
      var n = found[id] || 0;
      bpSet(id, pct, n
        ? (policyOnlyBrand(id) ? "위치 " + n + "곳 확인 중" : "매장 " + n + "곳 찾는 중")
        : (policyOnlyBrand(id) ? "매장 위치 확인 중" : "매장 탐색 중"), "run");
    });
  });

  document.addEventListener("pokemoa:search-done", function (e) {
    var d = e.detail || {};
    bp.searchDone = true;
    bp.counts = d.brandCounts || null;
    if (d.source !== "live") {
      /* 카카오맵을 못 그리는 주소·검색 제한 — 내장 좌표로 표시했음을 그대로 적는다 */
      bp.sourceLabel = "내장 좌표로 표시";
      BP_BRANDS.forEach(function (id) {
        if (BP_EMART[id]) return;   /* 이마트는 지도 없이도 직접 조회된다 */
        if (policyOnlyBrand(id)) { bpSet(id, 100, "매장 위치 미확인 · 세븐일레븐 정책상 재고 미지원", "info"); return; }
        bpSet(id, 100, "미연동 · 매장 위치만", "off");
      });
      bpRenderOverall();
      return;
    }
    bp.sourceLabel = "실시간 조회 완료";
    bp.stage = 2;
    bpSetCap(BP_CAP_STOCK);
    /* 세븐일레븐은 재고 조회 대상이 아니다 — 장소 검색으로 잡힌 매장 위치만 확인하고 끝낸다 */
    BP_BRANDS.forEach(function (id) { if (policyOnlyBrand(id)) bpSet(id, 100, bpPolicyText(), "info"); });
    var rs = relayStateNow();
    if (rs === "online" || rs === "checking") {
      BP_BRANDS.forEach(function (id) {
        if (!BP_RELAY[id]) return;
        bpSet(id, 40, rs === "online" ? "재고 조회 중" : "연결 확인 중", "run");
      });
      bpStartAnim();
    } else {
      bpRelayOff(rs === "error" ? "error" : "off");
    }
    bpRenderOverall();
  });

  document.addEventListener("pokemoa:relay-state", function (e) {
    var s = (e.detail && e.detail.state) || "off";
    if (s === "online" || s === "checking") return;   /* 그러면 곧 relayRefresh 가 시작된다 */
    if (!bp.searchDone) return;
    if (bp.rows.cu && bp.rows.cu.state === "run") bpRelayOff(s);
  });

  /* 이마트 실시간 재고 진행 — 점포 목록 0→25%, 점포×카드 25→98%, 응답 도착에 100% */
  var EMART_STOCK_FROM = 25, EMART_STOCK_TO = 98;
  document.addEventListener("pokemoa:emart-progress", function (e) {
    var d = e.detail || {};
    if (!bp.rows.emart) return;
    bp.emartSeen = true;
    if (d.phase === "stores") {
      var pct = d.done ? 25 : 6;
      bpSet("emart", pct, d.done
        ? (d.stores ? "이마트 " + d.stores + "곳 재고 조회 중" : "반경 안 이마트 점포 없음")
        : "이마트 점포 확인 중", "run");
      return;
    }
    var total = Math.max(1, d.total || 1);
    var done = Math.min(total, d.done || 0);
    bpSet("emart", EMART_STOCK_FROM + Math.round((EMART_STOCK_TO - EMART_STOCK_FROM) * done / total),
      "이마트 재고 " + done + "/" + total + " 확인 중", "run");
  });

  document.addEventListener("pokemoa:emart-done", function (e) {
    var d = e.detail || {};
    if (!bp.rows.emart) return;
    bp.emartSeen = true;
    if (!d.stores || !d.stores.length) {
      bpSet("emart", 100, d.ok === false
        ? "응답 없음 · 이마트 점포 미확인"
        : "반경 안 이마트 점포 없음", d.ok === false ? "err" : "off");
      return;
    }
    var n = d.stores.length;
    var inN = 0, unN = 0, closedN = 0;
    d.stores.forEach(function (s) {
      if (s.emartState === "in") inN += 1;
      else if (s.emartState === "undisclosed") unN += 1;
      if (s.emartClosed) closedN += 1;
    });
    var bits = ["이마트 " + n + "곳"];
    if (inN) bits.push("재고 " + inN);
    if (unN) bits.push("비공개 " + unN);
    if (closedN) bits.push("휴무 " + closedN);
    bpSet("emart", 100, "실시간 조회 · " + bits.join(" · "), "done");
  });

  document.addEventListener("pokemoa:loaded", function () {
    if (regionBtn) regionBtn.classList.remove("is-busy");
  });

  /* 매장별 취급·재고 카드 상품명 태그 — 수량 0개 카드는 숨기고 실제 재고(>0)만 보여 준다.
     수량 공개 매장과 같은 톤으로, 수량 비공개 카드도 카드명·‘수량 비공개’로 나열한다(v4.92).
     「수량 비공개 숨기기」가 켜져 있으면 비공개 카드만 빼고 그린다. */
  function stockedProducts(s) {
    return (s.products || []).filter(function (p) {
      if (p.state === "undisclosed" || p.qtyHidden) return !filterState.hideUndisclosed;
      var q = Number(p.qty);
      if (isFinite(q) && p.qty !== null) return q > 0;
      return p.state === "in" || p.state === "low";
    });
  }

  /* 롯데마트·토이저러스 점포의 도와센터 실시간 재고 칩 — 카드 상품이 있으면 수량, 없으면 그 사실을 적는다.
     (2026-11-26 실측: 도와센터에 포켓몬 TCG 상품이 없어 대부분 점포가 '카드 상품 없음'이 된다) */
  function lotteChipHtml(s) {
    var L = s.lotte;
    if (!L) return "";
    var when = L.at ? new Date(L.at) : null;
    var whenLabel = when ? String(when.getHours()).padStart(2, "0") + ":" + String(when.getMinutes()).padStart(2, "0") : "";
    var who = (L.chain === "토이저러스") ? "토이저러스" : "롯데마트";
    var title = who + " 도와센터 조회" + (whenLabel ? " " + whenLabel : "") +
      (L.total ? " · 확인한 포켓몬 상품 " + L.total + "종 중 재고 " + L.stockCount + "종" : "");
    if (L.cardItems && L.cardItems.length) {
      var inStock = L.cardItems.filter(function (c) { return Number(c.stock) > 0; });
      var text = inStock.length
        ? (inStock.length === 1 ? inStock[0].name : "카드 " + inStock.length + "종 재고")
        : "카드 품절";
      return '<span class="chip chip-lotte" title="' + escapeHtml(title) + '">' + escapeHtml(text) + "</span>";
    }
    return '<span class="chip chip-lotte is-none" title="' + escapeHtml(title) + '">카드 상품 없음</span>';
  }

  /* 같은 건물 토이저러스 점고 — 롯데마트 목록 항목에 배지·칩으로 붙인다 */
  function toyChipHtml(s) {
    var T = s.toys;
    if (!T) return "";
    var tip = "같은 건물에 " + T.name + (T.place ? " (" + T.place + " 안)" : "") + "이 있습니다";
    var tail = "";
    var L = T.lotte;
    if (L) {
      tail = (L.cardItems && L.cardItems.length)
        ? (L.cardStock ? " · 카드 " + L.cardStock + "종" : " · 카드 품절")
        : " · 카드 상품 없음";
    }
    return '<span class="chip chip-toys" title="' + escapeHtml(tip) + '">토이저러스' + escapeHtml(tail) + "</span>";
  }

  /* 매장 줄 아래 주소 — 동네(법정동)와 도로명을 함께 적어, 지점명이 없는 매장도
     같은 브랜드끼리 구분되게 한다(2026-12-13 뮤즈 2차 보완). */
  function storeAddrHtml(s) {
    var bits = [];
    if (s.dong) bits.push(escapeHtml(s.dong));
    if (s.street && s.street !== s.dong) bits.push(escapeHtml(s.street));
    return bits.length ? "<small>" + bits.join(" · ") + "</small>" : "";
  }

  function productTagsHtml(s) {
    var list = stockedProducts(s);
    if (!list.length) return "";
    var tags = list.map(function (p) {
      return '<span class="p-tag is-' + p.state + '" title="' + p.name + " · " + p.stateLabel + '">' +
        p.short + ' <i>· ' + p.stateLabel + "</i></span>";
    }).join("");
    return '<span class="s-products">' + tags + "</span>";
  }

  /* v4.96 — 매장 목록의 실시간 재고 칩. 낱팩(relayQty)과 박스(relayBoxQty)를 따로 세어
     **팩 · 박스 두 단위로만** 적는다(사용자 결정 — 세트 단위는 쓰지 않고, 상자형 상품
     [30팩 통박스·스타터 세트·구축 덱]은 모두 박스다).
     팩만 「실시간 N팩」 · 박스만 「실시간 M박스」 · 둘 다 「실시간 N팩 · M박스」 ·
     비공개만은 옆의 「● 재고 있음」 배지가 이미 말하므로 시각만 · 그 외 「실시간 0팩」.
     지도 말풍선(relayQtyText)과 같은 순서다. */
  function relayChipHtml(s) {
    var q = s.relayQty || 0;
    var boxQ = s.relayBoxQty || 0;
    var bits = [];
    if (q) bits.push(q + "팩");
    if (boxQ) bits.push(boxQ + "박스");
    /* 마지막 갱신 시각 — 상대 시간은 칩에, 정확한 시각은 title 에 함께 적는다.
       경과가 15분을 넘으면 「실시간」을 떼고 늘린 색으로 바꿔 오래된 값임을 드러낸다. */
    var f = (window.PokeMoaFreshness && window.PokeMoaFreshness.of) ? window.PokeMoaFreshness.of(s) : null;
    var aged = !!(f && f.state !== "fresh");
    /* 수량 비공개만 — 배지(「● 재고 있음」)와 같은 말을 또 하지 않고 시각만 적는다.
       시각은 「· 」 없이 그대로 적어야 해서 chip-age 가 아닌 글자로 넣는다. */
    var onlyTime = !bits.length && !!s.relayHidden;
    if (onlyTime) {
      if (!(f && f.rel)) return "";
      return '<span class="chip chip-relay' + (aged ? " is-aged" : "") + '"' +
        (f.abs ? ' title="마지막 확인 ' + escapeHtml(f.abs) + " · " + escapeHtml(f.rel) + '"' : "") +
        ">" + escapeHtml(f.rel) + "</span>";
    }
    var body = bits.length ? bits.join(" · ") : "0팩";
    var label = (aged ? "" : "실시간 ") + body;
    /* 수량이 적힌 재고 칩에는 초록 점을 찍는다 — 옆에 붙던 「재고 있음」 배지를 없애고
       한 칩으로 합쳤기 때문(2026-12-13). 경과 표식의 『·』는 CSS(.chip-age)가 그리고,
       여기서 또 붙이면 점이 두 번 찍히므로 글자로 넣지 않는다. */
    var dot = (s.status === "in" && bits.length) ? '<i class="chip-dot" aria-hidden="true"></i>' : "";
    return '<span class="chip chip-relay' + (aged ? " is-aged" : "") + '"' +
      (f && f.abs ? ' title="마지막 확인 ' + escapeHtml(f.abs) + (f.rel ? " · " + escapeHtml(f.rel) : "") + '"' : "") + ">" +
      dot + label + (f && f.rel ? '<i class="chip-age">' + escapeHtml(f.rel) + "</i>" : "") + "</span>";
  }

  /* 정렬: v4.91 부터 매장 목록은 언제나 가까운 거리순이다
     (「재고 우선 / 가까운 거리순」 선택 UI 를 걷어냈다 — 사용자 요청). */
  function sortStores(list) {
    return (list || []).slice().sort(function (a, b) { return a.distance - b.distance; });
  }

  /* 매장 목록: 가까운 순 정렬 + 처음 10곳 + 더보기 */
  function renderStores(list) {
    currentStores = (list || []).slice();
    drawStoreList();
  }

  function drawStoreList() {
    if (!storeListEl) return;
    var list = sortStores(currentStores);
    var counts = { in: 0, check: 0, none: 0 };
    var offlineN = 0;
    var policyN = 0;
    var emartN = 0, emartUnN = 0, emartClosedN = 0;
    list.forEach(function (s) {
      counts[s.status] += 1;
      if (s.offline) offlineN += 1;
      /* 이마트는 '재고 있음'만 일반 재고로 세고, 수량 비공개·품절은 따로 적는다 */
      if (s.emart) {
        emartN += 1;
        if (s.emartState === "undisclosed") emartUnN += 1;
        if (s.emartClosed) emartClosedN += 1;
      }
      /* 세븐일레븐은 재고를 확인하지 않는다 — '미조회'에 삼키지 않고 위치 안내로 따로 센다 */
      if (policyOnlyBrand(s.brand)) policyN += 1;
    });
    if (mapCountEl) {
      /* 항목을 한 덩어리씩 감싸 줄바꿈이 항목 경계에서 일어나게 한다(줄 끝에 '·'만 남지 않게) */
      /* 0 인 항목은 빼고, 재고를 아직 조회하지 않은 상태면 「재고 0 · 미조회 101」 대신
         위치만 확인된 상태임을 적는다(v4.62, 2026-11-27) */
      var pending = Math.max(0, counts.check - offlineN - policyN - emartUnN);
      /* 「재고 있는 매장만 보기」가 켜져 있고 조회가 끝난 뒤에만 그 때문에 빠진 매장 수를 적는다
         (조회 전에는 이름만 그리므로 숨김이 없다) */
      var stockHidden = (filterState.stockOnly && !mapPreQuery) ? stockHiddenCount : 0;
      var preQuery = counts.in === 0 && counts.none === 0 && (pending > 0 || stockHidden > 0);
      var mcParts = ['<span class="mc">표시 중 <b>' + list.length + "</b>곳</span>"];
      if (filterState.stockOnly && !mapPreQuery) mcParts.push('<span class="mc is-only-stock">재고 있는 곳만</span>');
      if (offlineN) mcParts.push('<span class="mc">오프라인 ' + offlineN + "곳</span>");
      if (counts.in) mcParts.push('<span class="mc">재고 ' + counts.in + "</span>");
      if (counts.none) mcParts.push('<span class="mc">없음 ' + counts.none + "</span>");
      if (stockHidden && !preQuery) mcParts.push('<span class="mc">숨긴 매장 ' + stockHidden + "곳</span>");
      if (filterState.hideUndisclosed && !mapPreQuery && hiddenUndisclosedCount) {
        mcParts.push('<span class="mc">비공개 숨김 ' + hiddenUndisclosedCount + "곳</span>");
      }
      if (pending && !preQuery) mcParts.push('<span class="mc">미조회 ' + pending + "</span>");
      /* v2.6 — 일부 상품만 확인된 점포(전종 조회가 시간 안에 다 못 끝난 경우) */
      var partialN = list.filter(function (x) { return x.relay && x.relayPartial; }).length;
      if (partialN) mcParts.push('<span class="mc">일부 미조회 ' + partialN + "</span>");
      if (policyN) mcParts.push('<span class="mc">위치안내 ' + policyN + "</span>");
      if (emartN) mcParts.push('<span class="mc">이마트 ' + emartN + (emartClosedN ? " · 휴무 " + emartClosedN : "") + "</span>");
      if (emartUnN) mcParts.push('<span class="mc">비공개 ' + emartUnN + "</span>");
      /* 문장이 "…후" 에서 끝나 읽는 사람에게 잘린 문장으로 보였습니다(2026-12-11 크로스체크).
         무엇이 표시되는지까지 적어 한 문장으로 끝냅니다. */
      if (preQuery) mcParts.push('<span class="mc">재고는 ‘선택 지역 찾기’ 후 표시</span>');
      mapCountEl.innerHTML = mcParts.join("");
    }
    if (sideSummary) {
      sideSummary.textContent = list.length ? "가까운 순 · " + list.length + "곳" : "조건에 맞는 매장 없음";
    }

    storeListEl.innerHTML = "";
    if (!list.length) {
      var li0 = document.createElement("li");
      li0.className = "store-empty";
      /* 「수량 비공개 숨기기」 때문에 비었으면 무엇을 풀면 보이는지 적는다 */
      if (filterState.hideUndisclosed && hiddenUndisclosedCount > 0 && !mapPreQuery) {
        li0.textContent = "수량 비공개만 확인된 매장 " + hiddenUndisclosedCount + "곳을 숨겼습니다. ‘수량 비공개 숨기기’ 체크를 풀면 함께 보입니다.";
      /* 「재고 있는 매장만 보기」 때문에 비었으면, 무엇을 하면 볼 수 있는지 함께 적는다 */
      } else if (filterState.stockOnly) {
        if (mapPreQuery) {
          li0.textContent = "‘선택 지역 찾기’를 누르면 재고 있는 매장만 표시됩니다 (전체 매장을 보려면 체크 해제)";
        } else if (stockHiddenCount > 0) {
          li0.textContent = "이 반경에는 재고가 확인된 매장이 없습니다. 위 ‘재고 있는 매장만 보기’ 체크를 풀면 전체 " +
            stockHiddenCount + "곳을 볼 수 있습니다.";
        } else {
          li0.textContent = "이 반경에는 재고가 확인된 매장이 없습니다. 반경을 넓히거나 다른 동네를 검색해 보세요.";
        }
      } else {
        li0.textContent = "이 조건에 맞는 매장이 없습니다. 반경을 넓히거나 다른 브랜드를 골라 보세요.";
      }
      storeListEl.appendChild(li0);
      return;
    }

    var start = listStartCount();
    if (visibleCount < start) visibleCount = start;
    if (visibleCount > list.length) visibleCount = list.length;
    var shown = list.slice(0, visibleCount);
    var selectedId = (window.PokeMoaMap && window.PokeMoaMap.getState) ? window.PokeMoaMap.getState().selectedId : null;

    shown.forEach(function (s) {
      var b = D.brandMeta[s.brand] || { label: s.brand, short: "?", color: "#1b2a4a" };
      var dist = s.distance < 1000 ? Math.round(s.distance) + "m" : (s.distance / 1000).toFixed(1) + "km";
      var sf = (window.PokeMoaFreshness && window.PokeMoaFreshness.of) ? window.PokeMoaFreshness.of(s) : null;
      var sLabel = s.emart
        ? (s.emartState === "in" ? "재고 있음" : s.emartState === "undisclosed" ? "수량 비공개" : "품절")
        : (s.offline
          ? ((s.lotte || (s.toys && s.toys.lotte)) ? "도와센터 조회" : (s.brand === "vending" ? "공식 설치 지점" : s.brand === "cardshop" ? "공인 카드샵" : "매장 확인"))
          : (policyOnlyBrand(s.brand) ? "위치 안내"
            : (s.relay && s.relayPartial && s.status !== "in" ? "일부 미조회"
              /* 재고 있음 + 일부 미조회는 같은 말이 붙는 chip-check 가 옆에 있어 배지에는 쓰지 않는다 */
              : (s.relay && s.relayPartial ? "재고 있음"
                : (!s.relay && s.status === "none" ? "미조회" : statusText[s.status])))));
      /* 오래된 값이면 상태 배지에 『지연』을 붙인다 — 목록만 보고 지나치지 않게 */
      if (sf && sf.state !== "fresh" && sf.badge) sLabel += " · " + sf.badge;
      /* 2026-12-13 — 수량이 확인된 실시간 재고는 「● 재고 있음」 배지와 「실시간 3박스 · 방금」 칩이
         같은 말을 두 번 하며 나란히 붙었다. 초록 점·수량·시각을 칩 하나로 합치고, 배지는 수량을
         적을 수 없을 때(비공개·미조회·매장 확인 등)만 남긴다.
         (사용자 요청 — 「재고가 있으니까 나오는 건데 재고 있음이라고 써 두는 게 맞나」) */
      var qtyKnown = s.emart
        ? s.emartState === "in"
        : ((s.relayQty || 0) > 0 || (s.relayBoxQty || 0) > 0);
      var badgeHtml = qtyKnown ? ""
        : '<span class="status-badge ' + (policyOnlyBrand(s.brand) ? "policy" : s.status) + '">' + sLabel + "</span>";
      var item = document.createElement("li");
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "store-item is-" + s.status + (s.offline ? " is-offline" : "") +
        (s.emart ? " is-emart" : "") +
        (policyOnlyBrand(s.brand) ? " is-policy" : "");
      btn.setAttribute("data-store", s.id);
      /* 브랜드 칩이 이미 GS25 를 보여 주므로 이름에 또 찍힌 접두는 표시 단계에서만 지운다
         (2026-12-13 뮤즈 1차 시안 5번). 원본 s.name 은 그대로 둔다. */
      var shownName = (D.storeName ? D.storeName(s.name, s.brand) : s.name);
      btn.setAttribute("title", s.name); /* 전체 이름은 마우스를 올리면 보인다 */
      /* 지점명이 없는 매장(예: OpenStreetMap 값이 'GS25' 뿐)은 같은 브랜드·같은 거리끼리
         구분되지 않는다. 그래서 줄 아래에 동네(법정동)와 도로명을 함께 적는다
         (2026-12-13 뮤즈 2차 — 매장 지점명 과잉 제거 보완, 팀채팅 #340). */
      btn.innerHTML =
        '<span class="s-top">' +
        '<span class="s-brand" style="background:' + b.color + ';color:' + (b.ink || "#ffffff") + '">' + ((s.brand === "mart" && s.martChain) ? s.martChain : b.short) + "</span>" +
        (shownName ? '<span class="s-name">' + shownName + "</span>" : "") +
        '<span class="s-dist">' + dist + "</span>" +
        "</span>" +
        '<span class="s-meta">' +
        badgeHtml +
        (s.emart
          ? '<span class="chip chip-relay' + (sf && sf.state !== "fresh" ? " is-aged" : "") + '">' +
              (s.emartState === "in" ? '<i class="chip-dot" aria-hidden="true"></i>' : "") +
              (s.emartState === "in" ? (sf && sf.state !== "fresh" ? "" : "실시간 ") + s.emartQty + "개" : s.emartState === "undisclosed" ? "매장 문의" : "0개") +
              (sf && sf.rel ? '<i class="chip-age">' + escapeHtml(sf.rel) + "</i>" : "") + '</span>' +
            (s.emartClosed ? '<span class="chip chip-closed">오늘 휴무</span>'
              : (s.emartOutside ? '<span class="chip chip-hours">영업시간 외</span>' : ""))
          : (s.offline
          ? (s.lotte ? lotteChipHtml(s) : '<span class="chip chip-offline">재고 미확인</span>')
          : (policyOnlyBrand(s.brand)
            ? '<span class="chip chip-policy">앱에서 확인</span>'
            : (s.relay
              ? relayChipHtml(s) +
                (s.relayHidden && !filterState.hideUndisclosed ? '<span class="chip chip-undisclosed">수량 비공개 ' + s.relayHidden + '종</span>' : "") +
                (s.relayPartial ? '<span class="chip chip-check">일부 미조회</span>' : "")
              : '<span class="chip chip-check">수량 미확인</span>')))) +
        toyChipHtml(s) +
        storeAddrHtml(s) +
        "</span>" +
        productTagsHtml(s);
      btn.addEventListener("click", function () {
        if (!mapReady) return;
        window.PokeMoaMap.focusStore(s.id);
        if (window.innerWidth < 980) {
          mapShell.scrollIntoView({ behavior: "smooth", block: "center" });
        }
      });
      if (selectedId && s.id === selectedId) btn.classList.add("is-active");
      item.appendChild(btn);
      storeListEl.appendChild(item);
    });

    syncMoreButton(list.length);
  }

  /* 더보기 버튼 — 한 번에 5곳씩 더 보여 주고, 남은 수를 함께 적는다.
     모두 펼치면 '처음 N곳만 보기'로 접을 수 있다. */
  function syncMoreButton(total) {
    var wrap = $("#storeMoreWrap");
    var more = $("#storeMore");
    if (!wrap || !more) return;
    var start = listStartCount();
    if (total <= start) {
      wrap.hidden = true;
      return;
    }
    wrap.hidden = false;
    var remaining = Math.max(0, total - visibleCount);
    if (remaining > 0) {
      var step = Math.min(LIST_STEP, remaining);
      more.setAttribute("aria-expanded", "false");
      more.textContent = "매장 더보기 (" + step + "곳 더 보기 · " + remaining + "곳 남음)";
    } else {
      more.setAttribute("aria-expanded", "true");
      more.textContent = "접기 (처음 " + start + "곳만 보기)";
    }
    if (!more.dataset.bound) {
      more.dataset.bound = "1";
      more.addEventListener("click", function () {
        var total2 = sortStores(currentStores).length;
        if (visibleCount >= total2) {
          visibleCount = listStartCount();
          drawStoreList();
          if (storeListEl) {
            var anchor = storeListEl.closest(".map-side") || storeListEl;
            if (anchor && anchor.scrollIntoView) anchor.scrollIntoView({ behavior: "smooth", block: "start" });
          }
        } else {
          visibleCount = Math.min(total2, visibleCount + LIST_STEP);
          drawStoreList();
        }
        trackEvent("store_list_more", { visible: visibleCount, total: total2 });
      });
    }
  }

  /* 980px 경계를 넘나들면 처음 노출 수를 다시 맞춘다 */
  var lastWideLayout = window.innerWidth >= 980;
  window.addEventListener("resize", function () {
    var wide = window.innerWidth >= 980;
    if (wide === lastWideLayout) return;
    lastWideLayout = wide;
    resetStoreList();
    drawStoreList();
  });

  document.addEventListener("pokemoa:loading", function (e) { renderLoading(e.detail); });

  /* 반경 버튼은 1km·3km 둘뿐입니다(2026-12-01 — 쓰지 않는 5km·20km 를 화면에서 걷어냄).
     지도 상태에서 온 반경을 버튼 상태에 그대로 비춥니다. */
  function syncRadiusUI(radius) {
    if (typeof radius === "number") {
      filterState.radius = radius;
      $$(".radius-btn").forEach(function (b) {
        b.classList.toggle("is-active", Number(b.getAttribute("data-radius")) === radius);
      });
      lastRememberRadius(radius);
    }
  }

  document.addEventListener("pokemoa:data", function (e) {
    var d = e.detail || {};
    syncRadiusUI(d.radius);
    renderBadge(d.badge);
    if (d.badge && d.badge.text && mapStatusText) {
      mapStatusText.title = d.error ? "마지막 실시간 조회 오류: " + d.error : "";
    }
    if (d.source && !d.loading) {
      gotFirstData = true;
      if (storeSkeleton) storeSkeleton.hidden = true;
      if (storeListEl) storeListEl.hidden = false;
    }
    if (d.brandCounts) {
      renderBrandSummary(d.brandCounts, d.brand || filterState.brand);
      renderOfflineChips(d.brandCounts, d.brand || filterState.brand, d.showOffline);
    }
  });

  document.addEventListener("pokemoa:visible", function (e) {
    var d = e.detail || {};
    stockHiddenCount = Number(d.hiddenStock) || 0;
    stockHiddenCheckCount = Number(d.hiddenStockCheck) || 0;
    hiddenUndisclosedCount = Number(d.hiddenUndisclosed) || 0;
    mapPreQuery = d.preQuery !== false;
    renderStores(d.stores || []);
  });

  document.addEventListener("pokemoa:loaded", function (e) {
    var d = e.detail || {};
    if (d.source === "snapshot") {
      toast("실시간 조회가 지연되어 미리 저장한 매장 목록으로 표시합니다.");
    } else if (d.source === "live" && d.late) {
      toast("실시간 주변 매장 데이터를 받아 지도에 반영했습니다.");
    }
  });

  document.addEventListener("pokemoa:sdk-error", function (e) {
    /* 카카오맵 SDK는 등록된 도메인에서만 열린다 — 오류로 멈추지 않고 내장 좌표로 계속 쓴다 */
    renderLoading({ active: false });
    toast((e.detail && e.detail.message) || "카카오맵을 이 주소에서 열 수 없어 내장 좌표로 표시합니다.");
  });

  document.addEventListener("pokemoa:error", function (e) {
    toast((e.detail && e.detail.message) || "지도를 불러오지 못했습니다.");
    renderLoading({ active: false });
  });

  document.addEventListener("pokemoa:geo-start", function () {
    if (geoBtn) geoBtn.classList.add("is-busy");
    toast("현재 위치를 확인하는 중입니다. 브라우저 위치 권한을 허용해 주세요.");
  });
  document.addEventListener("pokemoa:geo-done", function (e) {
    if (geoBtn) geoBtn.classList.remove("is-busy");
    if (regionSearch) regionSearch.value = "";
    closeSuggest();
    toast("내 위치 주변 매장을 조회했습니다.");
  });
  document.addEventListener("pokemoa:geo-error", function (e) {
    if (geoBtn) geoBtn.classList.remove("is-busy");
    toast((e.detail && e.detail.message) || "위치를 확인하지 못했습니다.");
  });

  document.addEventListener("pokemoa:store-selected", function (e) {
    var id = e.detail && e.detail.id;
    $$(".store-item").forEach(function (b) {
      b.classList.toggle("is-active", b.getAttribute("data-store") === id);
    });
    var active = $('.store-item[data-store="' + id + '"]');
    if (active && active.scrollIntoView) active.scrollIntoView({ block: "nearest" });
  });
  document.addEventListener("pokemoa:store-cleared", function () {
    $$(".store-item").forEach(function (b) { b.classList.remove("is-active"); });
  });

  /* --------------------------------------- 편의점 실시간 재고 조회 연결(내부) */
  /* 태블릿(Termux)에서 켜 둔 재고 조회 서버 주소를 기억하고, 연결된 동안에는
     주변 매장 조회마다 실제 재고를 받아 지도·매장 카드에 반영한다.
     연결이 없거나 응답이 없으면 카카오맵 실제 위치만 보여 주고 수량은 「미조회」로 둔다. */
  var RELAY_KEY = "pokemoa.relayUrl";
  var RELAY_PRESET_KEY = "pokemoa.relayPresetUrl"; /* 프리셋으로 자동 저장된 주소 표시 */
  var RELAY_PRESET = D.relayPreset || null;

  /* 이 연결은 화면에 표시하지 않는다(배지·상태바·모달 없음).
     태블릿에서 켜 둔 재고 조회 서버에 조용히 붙어, 주변 매장의 실제 재고만
     지도 말풍선·매장 카드에 반영한다. 응답이 없으면 매장 위치만 남고
     수량은 「미조회」로 표시된다. */
  var relay = {
    url: "",
    state: "off",        /* off | checking | online | error */
    busy: false,
    pending: false,      /* 응답을 기다리는 동안 들어온 새 요청 */
    lastCount: 0,
    lastKey: "",
    lastAppliedKey: "",   /* 방금 결과를 반영한 좌표 키 — 같은 자리 중복 조회를 막는다 */
    lastAppliedAt: 0,
    lastAppliedSeq: -1,    /* 반영할 때의 매장 탐색 번호 — 새 탐색이 없으면 재조회를 건너뛴다 */
    searchSeq: 0,
    timer: null
  };

  function relayNormalize(raw) {
    var v = String(raw || "").trim().replace(/\s+/g, "");
    if (!v) return "";
    if (!/^https?:\/\//i.test(v)) v = "https://" + v;
    v = v.replace(/\/+$/, "");
    if (!/^https?:\/\/[a-z0-9][a-z0-9.-]*\.[a-z]{2,}(:\d+)?(\/[^\s]*)?$/i.test(v)) return "";
    return v;
  }

  function relaySaved() {
    try { return localStorage.getItem(RELAY_KEY) || ""; } catch (e) { return ""; }
  }
  function relaySave(url) {
    try { if (url) localStorage.setItem(RELAY_KEY, url); else localStorage.removeItem(RELAY_KEY); } catch (e) {}
  }

  function relayRender() {
    /* 진행률 패널이 연결 상태 변화를 바로 반영하도록 알린다(화면 문구는 없다) */
    document.dispatchEvent(new CustomEvent("pokemoa:relay-state", { detail: { state: relay.state } }));
  }

  function relayCheck(url) {
    var ctrl = new AbortController();
    /* v4.45 — LTE에서 중계 /health 응답이 6초를 넘겨 일시적으로 「응답 없음」으로 보이던 것을 줄이려고 12초까지 기다린다. */
    var timer = setTimeout(function () { ctrl.abort(); }, 12000);
    return fetch(url + "/health", { signal: ctrl.signal, mode: "cors", cache: "no-store" })
      .then(function (res) {
        if (!res.ok) throw new Error("HTTP " + res.status);
        return res.json();
      })
      .then(function (d) {
        if (!d || d.service !== "pokemoa-relay") throw new Error("unexpected-response");
        return d;
      })
      .finally(function () { clearTimeout(timer); });
  }

  function relayConnect(raw, opts) {
    opts = opts || {};
    var target = relayNormalize(raw);
    if (!target) return;
    relay.url = target;
    relay.state = "checking";
    relayRender();
    relayCheck(target).then(function () {
      relaySave(target);
      /* 프리셋으로 붙은 경우를 기억해 두었다가, 터널 주소가 새로 바뀌면 저장된 옛 주소 대신 새 프리셋으로 갈아탄다. */
      try {
        if (opts.fromPreset) localStorage.setItem(RELAY_PRESET_KEY, target);
        else localStorage.removeItem(RELAY_PRESET_KEY);
      } catch (e) {}
      relay.state = "online";
      relayRender();
      trackEvent("relay_connect", { status: "online", auto: opts.silent ? 1 : 0 });
      /* (재)연결 뒤에는 반드시 한 번 새로 조회한다 — 오래된 값을 그대로 두지 않는다 */
      relayRefresh(!!opts.manual, true);
    }).catch(function (err) {
      relay.state = "error";
      relayRender();
      trackEvent("relay_connect", { status: "error", auto: opts.silent ? 1 : 0 });
      bpRelayFail();
    });
  }

  function relayRefresh(manual, force) {
    /* GS25 팜사이즈 원더 피규어를 고른 동안에는 카드 재고를 덮어쓰지 않는다
       (피규어 모드는 figure.js 가 /api/gs25 로 따로 조회해 지도에 얹는다). */
    if (window.PokeMoaFigure && window.PokeMoaFigure.isActive && window.PokeMoaFigure.isActive()) return;
    if (relay.state !== "online" || !relay.url || !mapReady || !window.PokeMoaMap) return;
    var mstate = window.PokeMoaMap.getState();
    if (!mstate || !mstate.center) return;
    /* v4.93 — 첫 화면(조회 전)에는 재고를 묻지 않는다. 재고 조회는 [선택 지역 찾기]·
       [내 위치로 찾기] 같은 직접 실행 뒤 load() 가 끝났을 때만 돈다. */
    if (mstate.bootPreview) return;
    /* 응답을 기다리는 중이면 요청을 버리지 않고, 끝난 뒤 한 번 더 최신 위치로 조회한다
       (버리면 새로 그린 매장에 재고가 붙지 않아 전부 미조회로 보인다). */
    if (relay.busy) { relay.pending = true; return; }
    var lat = Number(mstate.center.lat).toFixed(4);
    var lng = Number(mstate.center.lng).toFixed(4);
    var key = lat + "," + lng;
    /* v4.68 — **이미 이번 매장 탐색 결과까지 받아 둔 상태**에서 같은 자리를 또 묻지 않는다.
       매장 탐색이 끝난 직후 pokemoa:loaded·geo-done 이 부르는 자동 재조회가 방금 끝난 조회를
       또 돌려, 진행률 막대가 100% 를 향해 가던 중에 40% 로 되감겼다가 다시 차는
       「두 번 차는」 느낌의 직접 원인이었다(라이브 실측 67% → 40% → 100%).
       새 매장 탐색(search-start) 뒤에는 번호가 달라지므로 그대로 다시 묻는다 —
       지도가 새로 그려졌는데 새 응답을 안 받는 일은 없다.
       사용자가 직접 누른 조회(manual)는 항상 돈다. */
    if (!manual && !force && relay.lastAppliedKey === key && relay.lastAppliedSeq === relay.searchSeq && relay.lastAppliedSeq >= 0) {
      relay.pending = false;
      return;
    }
    relay.busy = true;
    relay.lastKey = key;
    bpRelayStart(!!manual);
    var ctrl = new AbortController();
    /* v1.8 — 중계 서버가 3km 안 매장을 최대한 모으느라 27초까지 쓸 수 있다(서버 전체 마감 27초).
       클라이언트는 그보다 넉넉하게 기다린다(v4.45: 32초 → 40초 — 느린 LTE에서 중간에 끊겨 「응답 없음」이 뜨던 것을 줄인다). */
    var timer = setTimeout(function () { ctrl.abort(); }, 40000);
    /* 검색어는 '포켓몬카드' — '포켓몬'으로 넣으면 CU가 과자(빼빼로)만 잡아 카드 상품이 0건이 된다. */
    var radiusM = mstate && mstate.radius ? Math.round(mstate.radius) : 3000;
    var url = relay.url + "/api/nearby?lat=" + lat + "&lng=" + lng +
      "&keyword=" + encodeURIComponent("포켓몬카드") + "&radius=" + radiusM;
    fetch(url, { signal: ctrl.signal, mode: "cors", cache: "no-store" })
      .then(function (res) {
        if (res.status === 429) {
          /* 과다 요청 방어(중계 v2.1) — 잠시 뒤 다시 부탁드리는 안내로 처리한다 */
          var limited = new Error("rate_limited");
          limited.rateLimited = true;
          return res.json().catch(function () { return null; }).then(function (body) {
            limited.retryAfterSec = (body && body.retryAfterSec) || 90;
            throw limited;
          });
        }
        if (!res.ok) throw new Error("HTTP " + res.status);
        return res.json();
      })
      .then(function (payload) {
        /* 조회가 도는 사이에 사용자가 GS25 피규어 상품으로 바꿨다면 이 응답은 버린다
           (피규어 모드의 지도·목록을 카드 재고가 덮어쓰지 않도록). */
        if (window.PokeMoaFigure && window.PokeMoaFigure.isActive && window.PokeMoaFigure.isActive()) return;
        var n = window.PokeMoaMap.applyRelay(payload);
        relay.lastCount = n;
        relay.lastAppliedKey = key;
        relay.lastAppliedAt = Date.now();
        /* 이 응답을 진행률 패널이 쓸 수 있었는지(= 매장 탐색이 끝난 뒤였는지)를 함께 적어 둔다.
           탐색이 끝나기 전에 온 응답은 패널이 쓰지 못하므로 재조회를 막지 않는다. */
        relay.lastAppliedSeq = bp.searchDone ? relay.searchSeq : -1;
        relay.state = "online";
        relayRender();
        hideMapNotice();
        bpRelayDone(payload && payload.sources, payload && payload.stores);
        if (manual && n) toast("실제 재고 " + n + "곳을 지도에 반영했습니다.");
      })
      .catch(function (err) {
        /* 피규어 모드로 바꾼 뒤 도착한 카드 조회 오류는 화면에 반영하지 않는다 */
        if (window.PokeMoaFigure && window.PokeMoaFigure.isActive && window.PokeMoaFigure.isActive()) return;
        if (err && err.rateLimited) {
          /* 이미 받아 둔 재고는 지우지 않고, 안내만 띄운 뒤 잠시 뒤 한 번 더 시도한다 */
          relay.state = "online";
          relayRender();
          showMapNotice(RATE_NOTICE);
          trackEvent("relay_rate_limited", { retry_after_sec: err.retryAfterSec || 90 });
          clearTimeout(relay.timer);
          relay.timer = setTimeout(function () { relayRefresh(false); }, 90000);
          return;
        }
        relay.state = "error";
        relay.lastCount = 0;
        relayRender();
        bpRelayFail();
        /* v4.105 — 오류라고 해서 받아 둔 수량을 바로 지우지 않는다. 화면이 「중계 연결
           끊김 · 마지막 확인 3분 전」을 함께 보여 주고, 값이 15분을 넘기면 지연, 1시간을
           넘기면 수량을 감춘다(map.js tickRelayFreshness). 처음부터 연결이 안 된 경우는
           지울 값도 없다. */
        if (window.PokeMoaMap && window.PokeMoaMap.setRelayLink) window.PokeMoaMap.setRelayLink(false);
        var age = relayDataAge();
        showMapNotice("중계 연결이 끊겼습니다" + (age ? " · 마지막 확인 " + age.rel + " (" + age.abs + ")" : "") +
          " — 자동으로 다시 시도합니다");
      })
      .finally(function () {
        clearTimeout(timer);
        relay.busy = false;
        if (relay.pending) {
          relay.pending = false;
          if (relay.state === "error") {
            /* 한 번 끊기면 조용히 한 번만 다시 확인한다 */
            relayConnect(relay.url, { silent: true });
          } else {
            setTimeout(function () { relayRefresh(false); }, 250);
          }
        }
      });
  }

  function relayScheduleRefresh() {
    if (relay.state !== "online") return;
    clearTimeout(relay.timer);
    relay.timer = setTimeout(function () { relayRefresh(false); }, 900);
  }

  /* -------------------------------- 재고 신선도 · 자동 갱신 (v4.105)
     중계는 같은 좌표 요청을 5분 동안 메모리 캐시로 돌려준다(relay/server.js `RELAY_CACHE_MS`).
     그래서 화면이 가만히 있어도 6분마다 한 번 조용히 다시 조회해, 보이는 값이 늘 6분 안쪽이 되게
     한다. 화면이 가려져 있으면 건너뛰고, 다시 보이는 순간 오래된 값이면 바로 한 번 조회한다.
     이 주기가 있어야 「지연(15분)」이 정상 상태에서 뜨지 않는다. */
  var RELAY_AUTO_MS = 6 * 60 * 1000;
  function relayDataAge() {
    var api = window.PokeMoaFreshness;
    var root = (window.PokeMoaMap && window.PokeMoaMap.getState) ? window.PokeMoaMap.getState() : null;
    if (!api || !root || !root.relayAt) return null;
    return api.at(root.relayAt);
  }
  function relayAutoKick() {
    if (document.hidden) return;
    var age = relayDataAge();
    if (!age) return;   /* 받아 둔 중계 값이 없으면 갱신할 것도 없다 */
    if (relay.state === "online" && age.ageMs < RELAY_AUTO_MS) return;
    if (relay.state === "online") { relayRefresh(false, true); return; }
    /* 끊긴 상태 — 주소가 있으면 다시 붙어 본다(성공하면 스스로 새로 조회한다) */
    if (relay.url) relayConnect(relay.url, { silent: true });
  }
  /* 「실시간 다시 조회」 버튼 — 지도 재조회(map.retry)와 함께 중계도 다시 붙인다.
     (끊긴 상태에서 지도만 다시 그리면 relayScheduleRefresh 가 state=error 라 건너뛰어
     재고가 영영 돌아오지 않는다) */
  function relayReconnect() {
    if (relay.state === "online") { relayRefresh(false, true); return; }
    if (relay.url) relayConnect(relay.url, { silent: true });
  }
  setInterval(relayAutoKick, 60000);
  document.addEventListener("visibilitychange", function () {
    if (!document.hidden) relayAutoKick();
  });

  /* 경과 문구·상태줄을 따라가게(map.js 30초 틱) — 범례의 「지연」 키도 필요할 때만 보인다 */
  function syncFreshLegend(f) {
    var key = $('[data-legend="stale"]');
    if (!key) return;
    key.hidden = !(f && f.state === "stale");
  }
  document.addEventListener("pokemoa:freshness", function (e) {
    var d = e.detail || {};
    if (d.badge) renderBadge(d.badge);
    syncFreshLegend(d.freshness);
    drawStoreList();
  });

  /* 지도가 새로 조회를 끝낼 때마다(지역 변경·내 위치) 실재고도 같이 새로 받는다 */
  document.addEventListener("pokemoa:loaded", relayScheduleRefresh);
  document.addEventListener("pokemoa:geo-done", relayScheduleRefresh);

  /* ?relay=https://… 로 열면 그 주소를 저장하고 바로 연결한다.
     주소가 없으면 data.js 의 relayPreset(최근 태블릿 터널)으로 조용히 자동 연결한다 —
     방문자가 모달에서 '연결 확인'을 누르지 않아도 실재고가 바로 뜬다. */
  /* 저장된 조회 서버 주소가 예전 태블릿 터널(*.trycloudflare.com)이면 지금 프리셋 주소로
     갈아탄다 — 터널은 다시 열 때마다 주소가 바뀌므로 예전 주소는 늘 응답이 없다.
     사용자가 직접 넣은 비-trycloudflare 주소(개인 도메인 등)는 그대로 둔다. */
  function relayMigrateSaved() {
    var saved = relayNormalize(relaySaved());
    var preset = relayNormalize(RELAY_PRESET && RELAY_PRESET.url);
    if (!saved || !preset || saved === preset) return saved;
    var isTunnel = /\.trycloudflare\.com$/i.test(saved.replace(/^https?:\/\//, ""));
    if (!isTunnel) return saved;
    relaySave(preset);
    try { localStorage.setItem(RELAY_PRESET_KEY, preset); } catch (e) {}
    return preset;
  }

  function relayInit() {
    relayRender();
    var param = "";
    try {
      param = new URLSearchParams(location.search).get("relay") || "";
    } catch (e) {
      param = "";
    }
    var fromQuery = relayNormalize(param);
    if (fromQuery) {
      relayConnect(fromQuery, { keepOpen: true, silent: true });
      return;
    }
    var preset = relayNormalize(RELAY_PRESET && RELAY_PRESET.url);
    var saved = relayMigrateSaved();
    var lastPreset = "";
    try {
      lastPreset = relayNormalize(localStorage.getItem(RELAY_PRESET_KEY) || "");
    } catch (e) {
      lastPreset = "";
    }
    /* 직접 넣은 주소(프리셋으로 저장된 게 아닌 값)가 있으면 그것을 먼저 쓴다 */
    var ownSaved = saved && (!preset || saved !== lastPreset);
    if (ownSaved) {
      relayConnect(saved, { keepOpen: true, silent: true });
      return;
    }
    if (preset) {
      relayConnect(preset, { keepOpen: true, silent: true, fromPreset: true });
      return;
    }
    if (saved) relayConnect(saved, { keepOpen: true, silent: true });
  }
  relayInit();

  /* --------------------------------------------- 연타 방지 쿨타임 (v4.114)
     주변 매장·실시간 재고 조회는 카카오 장소 검색과 태블릿 중계(/api/nearby)를 부릅니다.
     같은 버튼을 2~3초 안에 여러 번 눌러도 같은 조회가 겹쳐 나가지 않도록, 누른 순간부터
     2.5초 동안 버튼을 disabled 로 두고 그 사이 클릭은 조용히 무시합니다.
     (안내·카운트다운 문구 없이 버튼만 잠깐 흐려지고, 끝나면 스스로 돌아옵니다.) */
  var CLICK_COOLDOWN_MS = 2500;
  function clickCooldownActive(el, now) {
    if (!el || !el.__moaCoolUntil) return false;
    return el.__moaCoolUntil > (now == null ? Date.now() : now);
  }
  function clickCooldownStart(el, ms, now) {
    if (!el) return false;
    var t = now == null ? Date.now() : now;
    if (clickCooldownActive(el, t)) return false;
    var wait = ms == null ? CLICK_COOLDOWN_MS : ms;
    el.__moaCoolUntil = t + wait;
    if ("disabled" in el) el.disabled = true;
    if (el.classList) el.classList.add("is-cool");
    clearTimeout(el.__moaCoolTimer);
    el.__moaCoolTimer = setTimeout(function () {
      el.__moaCoolUntil = 0;
      el.__moaCoolTimer = null;
      if ("disabled" in el) el.disabled = false;
      if (el.classList) el.classList.remove("is-cool");
    }, wait);
    return true;
  }
  /* 처음 누름이면 쿨타임을 시작하고 true, 쿨타임 안이면 false(중복 클릭으로 무시). */
  function clickCooldownPass(el) {
    if (clickCooldownActive(el)) return false;
    clickCooldownStart(el);
    return true;
  }

  if (mapRetry) {
    mapRetry.addEventListener("click", function () {
      if (!clickCooldownPass(mapRetry)) return;
      if (mapReady) window.PokeMoaMap.retry();
      relayReconnect();
    });
  }

  if (geoBtn) {
    geoBtn.addEventListener("click", function () {
      if (!clickCooldownPass(geoBtn)) return;
      if (mapReady) window.PokeMoaMap.locate();
    });
  }

  /* 선택 지역 찾기 — 지금 고른 시·도/시·군·구(또는 동네 검색어의 결과)로
     카카오 매장 검색 + 실시간 재고 조회를 바로 실행한다. */
  var regionBtnTimer = null;
  /* v4.92 — 드롭다운·동네 검색에서 고른 값만 담아 두고, 조회는 아래 [선택 지역 찾기]를
     눌렀을 때만 실행한다(고르는 도중 자동으로 조회가 돌던 문제 제거). */
  var pendingRegionId = "";   /* 드롭다운에서 골랐지만 아직 조회하지 않은 지역 id */
  var pendingPlace = null;    /* 동네·장소 검색에서 골랐지만 아직 조회하지 않은 장소 */
  var pendingPoint = null;    /* 지도를 끌어 둔 자리 — [선택 지역 찾기]가 이 자리에서 조회한다(v4.93) */
  function regionFromQuery() {
    var q = regionSearch ? String(regionSearch.value || "").trim() : "";
    if (!q) return null;
    if (suggestItems.length) {
      var item = suggestItems[suggestActive >= 0 ? suggestActive : 0];
      if (item) return { suggest: item };
    }
    var hits = searchRegions(q);
    if (hits.length) return { regionId: hits[0].id };
    return null;
  }

  if (regionBtn) {
    regionBtn.addEventListener("click", function () {
      if (clickCooldownActive(regionBtn)) return;   /* 연타 방지 — 2.5초 안의 다시 누름은 무시 */
      bp.quiet = false;
      var target = pendingPlace ? { stagedPlace: pendingPlace }
        : pendingPoint ? { stagedPoint: pendingPoint }
        : (pendingRegionId && regionById(pendingRegionId) ? { regionId: pendingRegionId } : regionFromQuery());
      if (!target) {
        var id = pendingRegionId ||
          (districtSelect && districtSelect.value ? districtSelect.value : (filterState.region || ""));
        if (id && regionById(id)) target = { regionId: id };
      }
      if (!target) {
        toast("시·도와 시·군·구를 고르거나 동네 이름을 입력해 주세요.");
        return;
      }
      clickCooldownStart(regionBtn);
      regionBtn.classList.add("is-busy");
      clearTimeout(regionBtnTimer);
      regionBtnTimer = setTimeout(function () { regionBtn.classList.remove("is-busy"); }, 12000);
      var name = "";
      if (target.stagedPlace) {
        name = target.stagedPlace.name;
        selectPlace(target.stagedPlace);
      } else if (target.stagedPoint) {
        name = "지도 중심";
        selectMapPoint(target.stagedPoint);
      } else if (target.suggest) {
        var it = target.suggest;
        if (it.kind === "place") {
          name = it.place.name;
          selectPlace(it.place);
        } else {
          name = it.region.name;
          selectRegion(it.region.id);
        }
      } else {
        var r = regionById(target.regionId);
        name = r ? r.name : "";
        selectRegion(target.regionId);
      }
      if (name) {
        toast("‘" + name + "’ 반경 " + (filterState.radius / 1000) + "km 매장을 찾습니다.");
      }
      trackEvent("region_search_click", {
        region: target.regionId || "kakao-place",
        radius_km: filterState.radius / 1000
      });
    });
  }

  /* --------------------------------------------- 지역 선택기 (전국 2단 + 검색) */
  function regionById(id) {
    for (var i = 0; i < D.regions.length; i++) if (D.regions[i].id === id) return D.regions[i];
    return null;
  }

  function optionLabel(r) {
    /* "경북 · 포항 · 북구" → "포항 · 북구" */
    var prefix = r.province + " · ";
    return r.name.indexOf(prefix) === 0 ? r.name.slice(prefix.length) : r.name;
  }

  function fillDistricts(province, selectedId) {
    if (!districtSelect) return;
    districtSelect.innerHTML = "";
    var list = D.regions.filter(function (r) { return r.province === province; });
    list.forEach(function (r) {
      var o = document.createElement("option");
      o.value = r.id;
      o.textContent = optionLabel(r);
      if (r.id === selectedId) o.selected = true;
      districtSelect.appendChild(o);
    });
    if (selectedId && list.some(function (r) { return r.id === selectedId; })) {
      districtSelect.value = selectedId;
    }
  }

  function applyRegion(id) {
    var r = regionById(id);
    if (!r) return;
    filterState.region = r.id;
    gotFirstData = false;
    resetStoreList();
    if (storeSkeleton) storeSkeleton.hidden = false;
    if (storeListEl) storeListEl.hidden = true;
    if (mapReady) window.PokeMoaMap.setRegion(r.id);
    trackEvent("region_search", {
      region: r.id,
      region_name: r.name,
      radius_km: filterState.radius / 1000
    });
  }

  /* 시·도 · 시군구 드롭다운과 동네 검색이 같은 지역을 가리키도록 맞춘다 */
  function selectRegion(id, opts) {
    var r = regionById(id);
    if (!r) return;
    if (provinceSelect) provinceSelect.value = r.province;
    fillDistricts(r.province, r.id);
    if (regionSearch && (!opts || !opts.keepQuery)) regionSearch.value = "";
    closeSuggest();
    applyRegion(r.id);
    pendingRegionId = "";
    pendingPlace = null;
    pendingPoint = null;
  }

  /* v4.92 — 드롭다운에서 고른 지역을 '선택해 두기'만 한다(조회 없음).
     시·도만 바꿔도 그 시·도의 첫 시·군·구가 선택된 상태로 보이고,
     실제 조회는 「선택 지역 찾기」 버튼을 눌렀을 때 selectRegion 이 한다. */
  function stageRegion(id, opts) {
    var r = regionById(id);
    if (!r) return null;
    pendingRegionId = r.id;
    pendingPlace = null;
    pendingPoint = null;
    if (provinceSelect) provinceSelect.value = r.province;
    fillDistricts(r.province, r.id);
    if (!opts || !opts.silent) {
      toast("지역을 골랐습니다: " + r.name + " — ‘선택 지역 찾기’를 누르면 조회합니다.");
    }
    return r;
  }

  var suggestItems = [];
  var suggestActive = -1;
  var placeTimer = null;
  var placeSeq = 0;

  function closeSuggest() {
    if (!regionSuggest) return;
    regionSuggest.hidden = true;
    regionSuggest.innerHTML = "";
    suggestItems = [];
    suggestActive = -1;
    placeSeq += 1;
    clearTimeout(placeTimer);
    if (regionSearch) regionSearch.setAttribute("aria-expanded", "false");
  }

  function normText(s) {
    return (s || "").toLowerCase().replace(/\s+/g, "");
  }

  function searchRegions(q) {
    var n = normText(q);
    if (!n) return [];
    var hits = [];
    D.regions.forEach(function (r) {
      var hay = normText(r.name) + "|" + normText(r.short) + "|" + normText(r.district) +
        "|" + normText(r.label) + "|" + normText(r.province);
      if (hay.indexOf(n) !== -1) hits.push(r);
    });
    /* 이름 앞부분에서 바로 맞는 지역을 먼저 */
    hits.sort(function (a, b) {
      var ai = normText(a.name).indexOf(n) === 0 || normText(a.short).indexOf(n) === 0 ? 0 : 1;
      var bi = normText(b.name).indexOf(n) === 0 || normText(b.short).indexOf(n) === 0 ? 0 : 1;
      return ai - bi;
    });
    return hits.slice(0, 8);
  }

  function highlightSuggest(i) {
    suggestActive = i;
    $$("li.region-suggest-item", regionSuggest).forEach(function (li, idx) {
      var on = idx === i;
      li.classList.toggle("is-active", on);
      li.setAttribute("aria-selected", on ? "true" : "false");
    });
  }

  function renderSuggest(q) {
    if (!regionSuggest || !regionSearch) return;
    var hits = searchRegions(q);
    suggestItems = hits.map(function (r) { return { kind: "region", region: r }; });
    suggestActive = suggestItems.length ? 0 : -1;
    var query = String(q || "").trim();
    drawSuggest(query);
    /* 카카오 장소 검색으로 동네·역·건물 이름도 바로 찾는다(지역 목록에 없는 곳) */
    clearTimeout(placeTimer);
    placeSeq += 1;
    if (!query || query.length < 2) return;
    if (!window.PokeMoaMap || !window.PokeMoaMap.searchPlaces) return;
    var seq = placeSeq;
    placeTimer = setTimeout(function () {
      window.PokeMoaMap.searchPlaces(query, function (list) {
        if (seq !== placeSeq || !list || !list.length) return;
        var have = {};
        suggestItems.forEach(function (it) {
          if (it.kind === "region") have[it.region.id] = 1;
        });
        list.forEach(function (p) {
          if (suggestItems.length >= 10) return;
          suggestItems.push({
            kind: "place",
            place: p,
            dup: false
          });
          have[p.name] = 1;
        });
        drawSuggest(query);
      });
    }, 220);
  }

  /* 제안 목록 그리기 — 지역(내장 232개, 전국 230개 시·군·구) 먼저, 그 뒤에 카카오 장소 검색 결과 */
  function drawSuggest(query) {
    if (!regionSuggest || !regionSearch) return;
    regionSuggest.innerHTML = "";
    if (!normText(query)) { closeSuggest(); return; }
    if (!suggestItems.length) {
      var empty = document.createElement("li");
      empty.className = "region-suggest-empty";
      empty.textContent = "일치하는 지역이 없습니다. 시·도와 시·군·구에서 골라 주세요.";
      regionSuggest.appendChild(empty);
    }
    suggestItems.forEach(function (item, i) {
      var li = document.createElement("li");
      li.className = "region-suggest-item" + (i === suggestActive ? " is-active" : "");
      li.setAttribute("role", "option");
      li.setAttribute("aria-selected", i === suggestActive ? "true" : "false");
      if (item.kind === "region") {
        var r = item.region;
        li.setAttribute("data-region", r.id);
        li.innerHTML = "<strong>" + r.name + "</strong>";
      } else {
        var p = item.place;
        li.setAttribute("data-place", p.name);
        li.innerHTML = "<strong>" + escapeHtml(p.name) + "</strong><span>" +
          escapeHtml(p.address || "카카오맵") + "</span>";
      }
      li.addEventListener("mousedown", function (e) {
        e.preventDefault();
        chooseSuggest(i);
        if (regionSearch) regionSearch.blur();
      });
      regionSuggest.appendChild(li);
    });
    regionSuggest.hidden = false;
    regionSearch.setAttribute("aria-expanded", "true");
  }

  /* 제안 선택 — 내장 지역·카카오 장소 모두 '선택만' 해 두고 조회는 [선택 지역 찾기]에서 한다(v4.92). */
  function chooseSuggest(i) {
    var item = suggestItems[i];
    if (!item) return;
    if (item.kind === "region") { stageRegion(item.region.id); return; }
    stagePlace(item.place);
  }

  /* 동네·역 이름 검색 결과를 '선택해 두기'만 한다 — 지도를 옮기거나 조회하지 않는다. */
  function stagePlace(p) {
    if (!p) return;
    pendingPlace = p;
    pendingRegionId = "";
    pendingPoint = null;
    if (regionSearch) regionSearch.value = p.name;
    /* 시·군·구 드롭다운에는 '검색한 장소'를 임시 항목으로 보여 준다(지역 목록을 골라 다시 이동 가능) */
    if (districtSelect) {
      var tmp0 = districtSelect.querySelector('option[data-place-temp]');
      if (tmp0) tmp0.parentNode.removeChild(tmp0);
      var opt0 = document.createElement("option");
      opt0.value = "";
      opt0.setAttribute("data-place-temp", "1");
      opt0.textContent = "검색: " + p.name;
      opt0.selected = true;
      districtSelect.insertBefore(opt0, districtSelect.firstChild);
      districtSelect.value = "";
    }
    closeSuggest();
    toast("장소를 골랐습니다: " + p.name + " — ‘선택 지역 찾기’를 누르면 조회합니다.");
  }

  /* 카카오 장소 검색 결과(동네·역·건물) 주변을 본다 — 실제 조회는 이 함수부터 */
  function selectPlace(p) {
    if (!p) return;
    pendingPlace = null;
    pendingRegionId = "";
    pendingPoint = null;
    filterState.region = "";
    gotFirstData = false;
    resetStoreList();
    if (storeSkeleton) storeSkeleton.hidden = false;
    if (storeListEl) storeListEl.hidden = true;
    if (regionSearch) regionSearch.value = p.name;
    /* 시·군·구 드롭다운에는 '검색한 장소'를 임시 항목으로 보여 준다(지역 목록을 골라 다시 이동 가능) */
    if (districtSelect) {
      var tmp = districtSelect.querySelector('option[data-place-temp]');
      if (tmp) tmp.parentNode.removeChild(tmp);
      var opt = document.createElement("option");
      opt.value = "";
      opt.setAttribute("data-place-temp", "1");
      opt.textContent = "검색: " + p.name;
      opt.selected = true;
      districtSelect.insertBefore(opt, districtSelect.firstChild);
      districtSelect.value = "";
    }
    closeSuggest();
    if (mapReady) window.PokeMoaMap.setPoint({ lat: p.lat, lng: p.lng, name: p.name });
    toast("‘" + p.name + "’ 주변 편의점 4사를 찾습니다.");
    trackEvent("region_search", {
      region: "kakao-place",
      region_name: p.name,
      radius_km: filterState.radius / 1000
    });
  }

  /* 지도를 끌어 둔 자리에서 조회 — 동네 검색 결과와 같은 방식(지도 중심 기준)으로
     [선택 지역 찾기]·「🔄 이 지역 재검색」이 이 함수부터 실제 조회를 시작한다(v4.93·v4.94). */
  function selectMapPoint(p, via) {
    if (!p) return;
    pendingPlace = null;
    pendingRegionId = "";
    pendingPoint = null;
    filterState.region = "";
    gotFirstData = false;
    resetStoreList();
    if (storeSkeleton) storeSkeleton.hidden = false;
    if (storeListEl) storeListEl.hidden = true;
    if (regionSearch) regionSearch.value = "";
    /* 시·군·구 드롭다운에는 '지도 중심'을 임시 항목으로 보여 준다(지역 목록을 골라 다시 이동 가능) */
    if (districtSelect) {
      var tmp = districtSelect.querySelector('option[data-place-temp]');
      if (tmp) tmp.parentNode.removeChild(tmp);
      var opt = document.createElement("option");
      opt.value = "";
      opt.setAttribute("data-place-temp", "1");
      opt.textContent = "지도 중심";
      opt.selected = true;
      districtSelect.insertBefore(opt, districtSelect.firstChild);
      districtSelect.value = "";
    }
    closeSuggest();
    if (mapReady) window.PokeMoaMap.setPoint({ lat: p.lat, lng: p.lng }, "map");
    toast(via === "research"
      ? "‘이 지역 재검색’ — 지도 중심 기준으로 주변 매장·재고를 다시 찾습니다 · " + ((filterState.radius || 3000) / 1000) + "km"
      : "지도 중심 기준으로 주변 편의점 4사를 찾습니다 · " + ((filterState.radius || 3000) / 1000) + "km");
    trackEvent("region_search", {
      region: "map-center",
      radius_km: filterState.radius / 1000
    });
  }

  /* 지도를 끌어 둔 자리 — 조회하지 않고 [선택 지역 찾기]의 대상으로만 담아 둔다(v4.93).
     사용자 요청: 드롭다운·지도를 고르는 도중에는 조회가 돌지 않고, 버튼을 눌렀을 때만.
     v4.94 — 그 자리에는 지도 위 「🔄 이 지역 재검색」이 뜨므로, 안내 토스트는 버튼이 처음
     떴을 때 한 번만 띄운다(끌 때마다 겁치지 않게). */
  document.addEventListener("pokemoa:center-pending", function (e) {
    var d = e.detail || {};
    if (!isFinite(d.lat) || !isFinite(d.lng)) return;
    pendingPoint = { lat: Number(d.lat), lng: Number(d.lng) };
    pendingRegionId = "";
    pendingPlace = null;
    if (d.first === false) return;
    toast("지도 중심이 바뀌었습니다 — ‘🔄 이 지역 재검색’ 또는 ‘선택 지역 찾기’로 이 자리를 조회합니다.");
  });

  /* v4.94 — 「🔄 이 지역 재검색」 클릭: 그 자리에서 바로 실시간 매장·재고 조회.
     버튼은 map.js 가 먼저 숨기고 여기로 중심 좌표를 넘긴다(selectMapPoint 가 조회를 시작). */
  document.addEventListener("pokemoa:research-here", function (e) {
    var d = e.detail || {};
    if (!isFinite(d.lat) || !isFinite(d.lng)) return;
    bp.quiet = false;
    selectMapPoint({ lat: Number(d.lat), lng: Number(d.lng) }, "research");
  });

  if (provinceSelect) {
    provinceSelect.addEventListener("change", function () {
      var prov = provinceSelect.value;
      var first = D.regions.filter(function (r) { return r.province === prov; })[0];
      if (!first) return;
      /* v4.92 — 고른 값만 바꾸고 조회는 하지 않는다([선택 지역 찾기]에서 실행) */
      stageRegion(first.id);
    });
  }

  if (districtSelect) {
    districtSelect.addEventListener("change", function () {
      var tmp = districtSelect.querySelector('option[data-place-temp]');
      if (tmp) tmp.parentNode.removeChild(tmp);
      if (regionSearch) regionSearch.value = "";
      closeSuggest();
      if (!districtSelect.value) return;
      /* v4.92 — 고른 값만 바꾸고 조회는 하지 않는다([선택 지역 찾기]에서 실행) */
      stageRegion(districtSelect.value);
    });
  }

  if (regionSearch) {
    regionSearch.addEventListener("input", function () {
      pendingPlace = null;   /* 직접 입력을 고치면 미리 골라 둔 장소 선택은 버린다 */
      pendingRegionId = "";
      pendingPoint = null;
      renderSuggest(regionSearch.value);
    });
    regionSearch.addEventListener("focus", function () {
      if (regionSearch.value) renderSuggest(regionSearch.value);
    });
    regionSearch.addEventListener("keydown", function (e) {
      var open = regionSuggest && !regionSuggest.hidden;
      if (e.key === "ArrowDown" && open) {
        e.preventDefault();
        highlightSuggest(Math.min(suggestItems.length - 1, suggestActive + 1));
      } else if (e.key === "ArrowUp" && open) {
        e.preventDefault();
        highlightSuggest(Math.max(0, suggestActive - 1));
      } else if (e.key === "Enter") {
        e.preventDefault();
        if (suggestActive >= 0 && suggestItems[suggestActive]) {
          chooseSuggest(suggestActive);
          regionSearch.blur();
        } else if (suggestItems.length === 1) {
          chooseSuggest(0);
          regionSearch.blur();
        }
      } else if (e.key === "Escape") {
        closeSuggest();
      }
    });
    regionSearch.addEventListener("blur", function () {
      setTimeout(closeSuggest, 120);
    });
  }

  /* 첫 화면: 저장된 마지막 검색 위치가 없으면 서울 광화문(37.5759, 126.9768) 기준 */
  /* 시·도 목록을 data.js 의 regions 순서·표기로 다시 채운다 — HTML 의 option 이
     빠지거나 겹쳐도 전국 17개 시·도가 한 번씩만 나오게 한다. */
  function syncProvinceOptions() {
    if (!provinceSelect) return;
    var order = [];
    D.regions.forEach(function (r) {
      if (r.province && order.indexOf(r.province) < 0) order.push(r.province);
    });
    var current = provinceSelect.value;
    provinceSelect.innerHTML = "";
    order.forEach(function (p) {
      var o = document.createElement("option");
      o.value = p;
      o.textContent = p;
      provinceSelect.appendChild(o);
    });
    if (order.indexOf(current) >= 0) provinceSelect.value = current;
  }
  syncProvinceOptions();

  /* ------------------------------- 마지막 검색 위치 기억 (localStorage)
     지역 선택·내 위치·동네 검색·지도 드래그로 찾은 자리를 브라우저에 남겨 두고,
     다음에 열 때 기본값(서울 광화문)이 아니라 그 자리에서 바로 조회한다.
     저장이 막힌 브라우저(시크릿 모드·저장소 차단)에서는 조용히 넘어간다. */
  var LAST_KEY = "pokemoa.lastLocation";
  var LAST_RADII = [1000, 3000];
  var LAST_MODES = ["region", "gps", "search", "drag"];

  function lastMeters(aLat, aLng, bLat, bLng) {
    var R = 6371008.8;
    var dLat = (bLat - aLat) * Math.PI / 180;
    var dLng = (bLng - aLng) * Math.PI / 180;
    var h = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(aLat * Math.PI / 180) * Math.cos(bLat * Math.PI / 180) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
  }

  /* 반경 — 화면에서 고를 수 있는 1·3km 만 쓰고, 그 밖의 값(예전 5·20km 저장값)은 3km 로 되돌린다. */
  function lastRadiusValue(value) {
    var n = Number(value);
    if (!isFinite(n) || LAST_RADII.indexOf(n) < 0) n = 3000;
    return n;
  }

  /* 동네·내 위치 좌표에 가장 가까운 지역의 시·도 (60km 안) — 드롭다운을 어긋나지 않게 */
  function lastProvinceOf(lat, lng) {
    if (!isFinite(lat) || !isFinite(lng)) return "";
    var best = "", bd = Infinity;
    D.regions.forEach(function (r) {
      var d = lastMeters(lat, lng, r.lat, r.lng);
      if (d < bd) { bd = d; best = r.province || ""; }
    });
    return bd <= 60000 ? best : "";
  }

  function lastRegionLabel(r) {
    if (!r) return "";
    return (r.province ? r.province + " · " : "") + (r.district || r.name || "");
  }

  /* 저장값 검사 — 모드·좌표(NaN·범위 밖)·없는 지역 id 면 null 을 돌려 기본값으로 폴백 */
  function lastClean(rec) {
    if (!rec || typeof rec !== "object") return null;
    var mode = String(rec.mode || "");
    if (LAST_MODES.indexOf(mode) < 0) return null;
    var lat = Number(rec.lat), lng = Number(rec.lng);
    if (!isFinite(lat) || !isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
    var r = null;
    if (mode === "region") {
      r = regionById(typeof rec.regionId === "string" ? rec.regionId : "");
      if (!r) return null;
      lat = Number(r.lat);
      lng = Number(r.lng);
    }
    var label = typeof rec.label === "string" ? rec.label.slice(0, 60) : "";
    if (!label) label = r ? lastRegionLabel(r) : (mode === "gps" ? "내 위치" : mode === "drag" ? "지도 중심" : "");
    return {
      mode: mode,
      lat: lat,
      lng: lng,
      radius: lastRadiusValue(rec.radius),
      province: typeof rec.province === "string" ? rec.province : (r ? r.province : ""),
      regionId: r ? r.id : "",
      label: label,
      savedAt: typeof rec.savedAt === "string" && rec.savedAt ? rec.savedAt : new Date().toISOString()
    };
  }

  function lastSave(rec) {
    var clean = lastClean(rec);
    if (!clean) return null;
    clean.savedAt = new Date().toISOString();
    try { localStorage.setItem(LAST_KEY, JSON.stringify(clean)); } catch (e) {}
    return clean;
  }

  function lastRead() {
    var raw = "";
    try { raw = localStorage.getItem(LAST_KEY) || ""; } catch (e) { return null; }
    if (!raw) return null;
    var clean = null;
    try { clean = lastClean(JSON.parse(raw)); } catch (e) { clean = null; }
    if (!clean) {
      /* 손상된 값은 지우고 기본값으로 조용히 폴백한다 */
      try { localStorage.removeItem(LAST_KEY); } catch (e) {}
    }
    return clean;
  }

  /* 조회가 시작될 때마다 그 자리를 기억한다 — 지역 선택·내 위치·동네 검색·
     지도 드래그 재검색·반경 변경이 모두 pokemoa:search-start 로 모인다. */
  function lastRemember(detail) {
    var origin = String(detail.origin || "");
    var mode = origin === "region" ? "region" : origin === "geo" ? "gps" : origin === "map" ? "drag" : "search";
    var c = detail.center || {};
    var r = mode === "region" ? regionById(detail.regionId || filterState.region || "") : null;
    if (mode === "region" && !r) return null;
    var lat = Number(c.lat), lng = Number(c.lng);
    var label = "";
    if (r) label = lastRegionLabel(r);
    else if (mode === "gps") label = "내 위치";
    else if (mode === "drag") label = "지도 중심";
    else if (regionSearch) label = String(regionSearch.value || "").trim();
    return lastSave({
      mode: mode,
      lat: lat,
      lng: lng,
      radius: detail.radius,
      province: r ? r.province : lastProvinceOf(lat, lng),
      regionId: r ? r.id : "",
      label: label
    });
  }

  document.addEventListener("pokemoa:search-start", function (e) {
    var d = e.detail || {};
    /* 아무것도 고르지 않은 첫 방문의 기본값(서울)·고정 지역은 '마지막에 검색한 곳'이 아니라 남기지 않는다 */
    if (d.initial && (lastBootSource === "default" || lastBootSource === "pinned")) { lastBootSource = "shown"; return; }
    lastRemember(d);
  });

  /* 반경만 바꾼 경우(조회가 다시 돌지 않는 3km→1km 등)에는 위치는 그대로 두고 반경만 고친다 */
  function lastRememberRadius(radius) {
    var rec = lastRead();
    if (!rec) return;
    var mstate = window.PokeMoaMap && window.PokeMoaMap.getState ? window.PokeMoaMap.getState() : null;
    var value = typeof radius === "number" ? radius : (mstate && typeof mstate.radius === "number" ? mstate.radius : rec.radius);
    var next = lastRadiusValue(value);
    if (next === rec.radius) return;
    rec.radius = next;
    lastSave(rec);
  }

  /* ------------------------------- 📌 이 지역 고정 (2026-11-20)
     체크하면 지금 보고 있는 지역을 pokemoa.pinnedLocation 에 남겨 두고, 다음 접속에는 다른 곳을
     드래그·검색했더라도 항상 이 자리에서 시작한다. 체크를 풀면 예전처럼 '마지막 검색 위치'를 따른다.
     ※ ?region=·?lat= 같은 공유 링크가 있으면 그쪽이 먼저다. */
  var PIN_KEY = "pokemoa.pinnedLocation";
  var pinInput = $("#pinLocation");
  var pinLabel = $("#pinLocationLabel");

  function pinRead() {
    var raw = "";
    try { raw = localStorage.getItem(PIN_KEY) || ""; } catch (e) { return null; }
    if (!raw) return null;
    try { return lastClean(JSON.parse(raw)); } catch (e) { return null; }
  }

  function pinSync() {
    var rec = pinRead();
    if (pinInput) pinInput.checked = !!rec;
    if (pinLabel) {
      pinLabel.classList.toggle("is-on", !!rec);
      pinLabel.title = rec
        ? "‘" + (rec.label || "고정한 지역") + "’에서 항상 시작합니다. 체크를 풀면 마지막으로 본 곳에서 시작합니다."
        : "체크하면 다음에 열 때도 이 지역에서 시작합니다. 체크를 풀면 마지막으로 본 곳에서 시작합니다.";
    }
    return rec;
  }

  function pinWrite(rec) {
    var clean = lastClean(rec);
    if (!clean) return null;
    clean.savedAt = new Date().toISOString();
    try { localStorage.setItem(PIN_KEY, JSON.stringify(clean)); } catch (e) {}
    pinSync();
    return clean;
  }

  function pinRemove() {
    try { localStorage.removeItem(PIN_KEY); } catch (e) {}
    pinSync();
  }

  /* 지금 화면이 보고 있는 자리 — 시·구를 골랐으면 지역 id, 포인트면 좌표 */
  function pinCurrent() {
    var m = window.PokeMoaMap && window.PokeMoaMap.getState ? window.PokeMoaMap.getState() : null;
    var reg = filterState.region ? regionById(filterState.region) : null;
    var radius = m && typeof m.radius === "number" ? m.radius : filterState.radius;
    if (reg && (!m || m.origin === "region" || m.regionId === reg.id)) {
      return {
        mode: "region",
        regionId: reg.id,
        lat: Number(reg.lat),
        lng: Number(reg.lng),
        radius: radius,
        province: reg.province,
        label: lastRegionLabel(reg)
      };
    }
    var center = (m && m.center) || {};
    var lat = Number(center.lat), lng = Number(center.lng);
    if (!isFinite(lat) || !isFinite(lng)) return null;
    return {
      mode: m && m.origin === "geo" ? "gps" : m && m.origin === "search" ? "search" : "drag",
      lat: lat,
      lng: lng,
      radius: radius,
      province: lastProvinceOf(lat, lng),
      label: (regionSearch && String(regionSearch.value || "").trim()) || (m && m.origin === "geo" ? "내 위치" : "지도 중심")
    };
  }

  if (pinInput) {
    pinInput.addEventListener("change", function () {
      if (pinInput.checked) {
        var rec = pinCurrent();
        if (!rec || !pinWrite(rec)) {
          if (pinInput) pinInput.checked = false;
          pinSync();
          toast("고정할 지역을 먼저 골라 주세요.");
          return;
        }
        toast("‘" + (rec.label || "이 지역") + "’ 지역을 고정했습니다. 다음에도 이 자리에서 시작합니다.");
        trackEvent("pin_location", { on: 1, mode: rec.mode });
      } else {
        pinRemove();
        toast("지역 고정을 풀었습니다. 이제 마지막으로 본 곳에서 시작합니다.");
        trackEvent("pin_location", { on: 0 });
      }
    });
  }
  pinSync();

  /* 주소에 붙은 ?region= · ?lat=&lng=&r= — 명시적으로 공유한 링크는 저장값보다 먼저 쓴다 */
  function lastQueryParams() {
    var out = {};
    try {
      var q = new URLSearchParams(location.search);
      out.region = q.get("region") || "";
      out.lat = q.get("lat") || "";
      out.lng = q.get("lng") || "";
      out.radius = q.get("r") || q.get("radius") || "";
      out.label = q.get("label") || "";
    } catch (e) {}
    return out;
  }

  function lastBootIntent() {
    var first = D.regions[0] || { id: "seoul-gwanghwamun" };
    var q = lastQueryParams();
    var qr = q.radius ? Number(q.radius) : NaN;
    if (q.region) {
      var r = regionById(q.region);
      if (r) return { source: "url", mode: "region", regionId: r.id, radius: lastRadiusValue(qr) };
    }
    if (q.lat && q.lng) {
      var qlat = Number(q.lat), qlng = Number(q.lng);
      if (isFinite(qlat) && isFinite(qlng) && qlat >= -90 && qlat <= 90 && qlng >= -180 && qlng <= 180) {
        return { source: "url", mode: "search", lat: qlat, lng: qlng, radius: lastRadiusValue(qr), label: String(q.label || "").slice(0, 60) };
      }
    }
    /* 📌 고정한 지역이 있으면 마지막 검색 위치보다 먼저 쓴다 */
    var pinned = pinRead();
    if (pinned) { pinned.source = "pinned"; return pinned; }
    var saved = lastRead();
    if (saved) { saved.source = "saved"; return saved; }
    return { source: "default", mode: "region", regionId: first.id, radius: 3000 };
  }

  function lastApplyBoot(intent) {
    if (intent.mode === "region" && !regionById(intent.regionId)) {
      intent = { source: "default", mode: "region", regionId: (D.regions[0] || {}).id, radius: 3000 };
    }
    lastBootSource = intent.source === "default" ? "default" : intent.source === "pinned" ? "pinned" : "restored";
    var region = null;

    if (intent.mode === "region") {
      region = regionById(intent.regionId);
      filterState.region = region.id;
      if (provinceSelect) provinceSelect.value = region.province;
      fillDistricts(region.province, region.id);
    } else {
      filterState.region = "";
      var prov = intent.province || lastProvinceOf(Number(intent.lat), Number(intent.lng));
      if (prov) {
        if (provinceSelect) provinceSelect.value = prov;
        fillDistricts(prov, "");
      }
      if (districtSelect) {
        var old = districtSelect.querySelector("option[data-place-temp]");
        if (old) old.parentNode.removeChild(old);
        var opt = document.createElement("option");
        opt.value = "";
        opt.setAttribute("data-place-temp", "1");
        var lab = intent.label || (intent.mode === "gps" ? "내 위치" : "지도 중심");
        opt.textContent = intent.mode === "search" && intent.label && intent.label !== "지도 중심" ? "검색: " + lab : lab;
        opt.selected = true;
        districtSelect.insertBefore(opt, districtSelect.firstChild);
        districtSelect.value = "";
      }
      if (regionSearch) {
        regionSearch.value = intent.mode === "search" && intent.label && intent.label !== "지도 중심" ? intent.label : "";
      }
    }

    filterState.radius = lastRadiusValue(intent.radius);
    $$(".radius-btn").forEach(function (b) {
      b.classList.toggle("is-active", Number(b.getAttribute("data-radius")) === filterState.radius);
    });

    bootMapStart = intent.mode === "region"
      ? { mode: "region", regionId: intent.regionId, radius: filterState.radius }
      : {
        mode: "point", lat: intent.lat, lng: intent.lng, radius: filterState.radius,
        origin: intent.mode === "gps" ? "geo" : intent.mode === "drag" ? "map" : "search"
      };

    /* v4.87(2026-12-02) — 접속할 때 자동으로 뜨던 시작 안내 토스트 두 개를 없앴다.
       「지난번 찾은 ‘…’ 자리에서 시작합니다」(saved) · 「고정한 ‘…’ 자리에서 시작합니다」(pinned).
       사용자 요청: 「포케모아 처음 접속하면 안내 문구 하나 뜨잖아?? 그거 의미 없는거 같은데 지워주라」.
       시작 화면은 이미 지역 선택 칸(시·도/시·군·구)과 「📌 이 지역 고정」 체크 상태로 어디서
       시작했는지 보여 주므로 토스트로 한 번 더 알리지 않는다. 사용자가 직접 「이 지역 고정」을
       누를 때의 피드백 토스트(pinSync 쪽 「고정했습니다 / 고정을 풀었습니다」)는 그대로 둔다. */
    if (intent.source === "default") {
      firstVisitHint(region);
    }
    trackEvent("last_location_boot", { source: intent.source, mode: intent.mode, radius_km: filterState.radius / 1000 });
  }

  /* 처음 온 방문자(지역 고정·저장된 마지막 위치가 없는 경우)에게만 한 번 —
     기본 지역이 보이는 이유와 다음에 누를 곳을 부드럽게 알려 준다(v4.62, 2026-11-27). */
  var FIRST_GUIDE_KEY = "pokemoa.firstVisitGuideAt";
  function firstVisitHint(region) {
    var seen = "";
    try { seen = localStorage.getItem(FIRST_GUIDE_KEY) || ""; } catch (e) { seen = ""; }
    if (seen) return;
    try { localStorage.setItem(FIRST_GUIDE_KEY, new Date().toISOString()); } catch (e) {}
    var label = region ? lastRegionLabel(region) : "기본 지역";
    setTimeout(function () {
      toast("처음이세요? 지금은 ‘" + label + "’ 기준이에요. ‘📌 이 지역 고정’을 누르면 다음에도 이 동네에서 시작해요.");
    }, 1600);
    trackEvent("first_visit_guide", { region: label });
  }

  /* 첫 위치: ① 주소에 붙은 ?region=·?lat=&lng= ② 저장된 마지막 검색 위치 ③ 기본(서울 광화문) */
  lastApplyBoot(lastBootIntent());

  /* 카드 상품 필터 (data.js cardProducts 로 칩을 만든다) */
  /* 편의점 4사별 현황 요약 (클릭하면 그 브랜드만 보기 · 한 번 더 누르면 전체)
     이마트(대형마트)는 실제 점포 재고를 직접 조회하므로 같은 줄에 한 칸 더 둔다. */
  var BRAND_ORDER = ["gs25", "cu", "seven", "emart24", "emart"];
  /* 재고를 아직 한 번도 조회하지 않은 상태(매장 위치만 받은 상태)인지 —
     이때 「재고 0 · 미조회 101」을 결과처럼 보여 주면 "카드가 없다"로 오해된다(v4.62, 2026-11-27). */
  function isPreQueryCounts(counts) {
    if (!counts) return false;
    var total = 0, answered = 0;
    ["gs25", "cu", "emart24"].forEach(function (id) {
      var c = counts[id];
      if (!c) return;
      total += c.total || 0;
      answered += (c.in || 0) + (c.none || 0);
    });
    return total > 0 && answered === 0;
  }
  function renderBrandSummary(counts, activeBrand) {
    if (!brandSummary || !counts) return;
    var all = counts.all || { total: 0, in: 0, check: 0, none: 0 };
    /* 전체에서도 세븐일레븐 위치는 '미조회'와 따로 세어 섞는다 */
    var seven = counts.seven || { total: 0, in: 0, check: 0, none: 0 };
    var preQuery = isPreQueryCounts(counts);
    /* 0 인 항목은 칩에서 빼고, 0곳이면 「재고 0 · 미조회 0」 대신 상태를 글로 적는다 */
    var allBits = [];
    if (all.in) allBits.push("재고 " + all.in);
    if (all.none) allBits.push("없음 " + all.none);
    if (!preQuery && all.check - seven.check > 0) allBits.push("미조회 " + Math.max(0, all.check - seven.check));
    if (seven.total) allBits.push("위치 " + seven.total);
    var allSub = !all.total
      ? "아직 조회 전 · ‘선택 지역 찾기’"
      : preQuery
        ? "위치 확인 · ‘선택 지역 찾기’로 조회"
        : allBits.join(" · ");
    var html = '<button type="button" class="bs-card bs-all' + (activeBrand === "all" ? " is-active" : "") + '" data-brand="all">' +
      '<span class="bs-head"><span class="bs-name">전체</span></span>' +
      '<strong class="bs-count">' + all.total + '<small>곳</small></strong>' +
      '<span class="bs-sub">' + allSub + "</span></button>";
    BRAND_ORDER.forEach(function (id) {
      var meta = D.brandMeta[id] || { label: id, short: id, color: "#1b2a4a" };
      var c = counts[id] || { total: 0, in: 0, check: 0, none: 0 };
      html += '<button type="button" class="bs-card' + (activeBrand === id ? " is-active" : "") + '" data-brand="' + id + '" style="--brand:' + meta.color + '">' +
        '<span class="bs-head"><i class="bs-dot"></i><span class="bs-name">' + meta.label + "</span></span>" +
        '<strong class="bs-count">' + c.total + "<small>곳</small></strong>" +
        '<span class="bs-sub">' + (function () {
          /* 세븐일레븐은 재고를 확인하지 않는다 — '미조회' 대신 위치 안내로 적는다 */
          if (policyOnlyBrand(id)) {
            return c.total ? "위치 " + c.total + "곳 · 재고 미지원" : "표시할 매장 없음";
          }
          /* 이마트는 '미조회' 대신 '수량 비공개'로 적는다(이마트 앱이 수량을 감추는 상태) */
          if (id === "emart") {
            var ebits = [];
            if (c.in) ebits.push("재고 " + c.in + "곳");
            if (c.none) ebits.push("품절 " + c.none + "곳");
            if (c.check) ebits.push("비공개 " + c.check + "곳");
            return ebits.length ? "이마트 · " + ebits.join(" · ") : "반경 안 점포 없음";
          }
          var bits = [];
          if (c.in) bits.push("재고 " + c.in + "곳");
          if (c.none) bits.push("없음 " + c.none + "곳");
          if (!preQuery && c.check) bits.push("미조회 " + c.check + "곳");
          if (!bits.length && c.total) return preQuery ? "위치 확인" : "재고 조회 전";
          return bits.length ? bits.join(" · ") : "표시할 매장 없음";
        })() + "</span></button>";
    });
    brandSummary.innerHTML = html;
  }

  /* 오프라인 판매처(마트·아트박스·자판기·카드샵) 칩 — 누르면 그 종류만, 한 번 더 누르면 전체 */
  var offlineBarEl = $("#offlineBar");
  var offlineToggleEl = $("#offlineToggle");
  var offlineBodyEl = $("#offlineBody");
  var offlineBadgeEl = $("#offlineBadge");
  var offlineToggleTextEl = $("#offlineToggleText");
  var offlineChips = $("#offlineChips");
  var offlineNoteEl = $("#offlineNote");
  var offlineCounts = null;
  var offlineNoteKind = null;   /* 0곳 칩을 눌러 안내를 펼친 오프라인 판매처 종류 */
  /* v4.110 — 오프라인 판매처 줄 접기/펼치기 상태
     offlineOpen: 지금 화면에서 펼쳐져 있는지 · offlineManualOpen: 사용자가 직접 고른 값(null = 자동)
     offlineLastTotal: 직전 렌더의 오프라인 매장 수 — 0곳 ↔ 1곳 이상이 바뀔 때만 자동 규칙을 다시 적용한다 */
  var offlineOpen = false;
  var offlineManualOpen = null;
  var offlineLastTotal = null;

  function offlineTotalOf(counts) {
    return (D.offlineBrands || []).reduce(function (n, b) {
      var c = (counts || {})[b.id];
      return n + ((c && c.total) || 0);
    }, 0);
  }

  /* 한 줄 요약 헤더의 발견 건수 뱃지 — 조회 전이면 「조회 전」, 조회 뒤 0곳이면 「반경 안 없음」 */
  function renderOfflineBadge(counts, total) {
    if (!offlineBadgeEl) return;
    var pre = counts ? isPreQueryCounts(counts) : false;
    offlineBadgeEl.textContent = total > 0 ? total + "곳" : (pre ? "조회 전" : "반경 안 없음");
    offlineBadgeEl.classList.toggle("is-found", total > 0);
  }

  function setOfflineOpen(open, counts) {
    offlineOpen = !!open;
    if (offlineBarEl) offlineBarEl.classList.toggle("is-open", offlineOpen);
    if (offlineToggleEl) offlineToggleEl.setAttribute("aria-expanded", offlineOpen ? "true" : "false");
    if (offlineBodyEl) offlineBodyEl.hidden = !offlineOpen;
    if (offlineToggleTextEl) offlineToggleTextEl.textContent = offlineOpen ? "접기" : "펼치기";
    renderOfflineBadge(counts || offlineCounts, offlineTotalOf(counts || offlineCounts));
    if (!offlineOpen && offlineNoteKind) {
      offlineNoteKind = null;
      renderOfflineNote(offlineCounts || {});
    }
  }

  /* 반경 안에 한 곳도 없는 오프라인 판매처(공식 자판기·공인 카드샵)는 “0곳”만 보여 주면
     고장으로 보인다 — 데이터에는 있는데 반경 밖일 뿐이므로 가장 가까운 곳을 거리와 함께 알려 준다.
     (2026-11-26: 서울 광화문 3km 에 자판기·카드샵이 0곳이던 문제) */
  function haversine(aLat, aLng, bLat, bLng) {
    var R = 6371000, p = Math.PI / 180;
    var dLat = (bLat - aLat) * p, dLng = (bLng - aLng) * p;
    var h = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(aLat * p) * Math.cos(bLat * p) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
  }

  function distLabel(m) {
    return m < 1000 ? Math.round(m) + "m" : (m / 1000).toFixed(1) + "km";
  }

  /* 종류별 가장 가까운 반경 밖 지점 2곳 */
  function nearestOutside(kind, center, radius) {
    var pts = [];
    if (kind === "vending") {
      (D.vendingPoints || []).forEach(function (v) {
        if (!isFinite(v.la) || !isFinite(v.ln)) return;
        pts.push({ name: v.n, dist: haversine(center.lat, center.lng, v.la, v.ln) });
      });
    } else if (kind === "cardshop") {
      (D.cardShops || []).forEach(function (s) {
        if (!isFinite(s.lat) || !isFinite(s.lng)) return;
        pts.push({ name: s.name.replace(/^포켓몬 카드샵\s*/, ""), dist: haversine(center.lat, center.lng, s.lat, s.lng) });
      });
    }
    return pts.filter(function (p) { return p.dist > radius; })
      .sort(function (a, b) { return a.dist - b.dist; })
      .slice(0, 2);
  }

  function offlineLabel(kind) {
    var hit = (D.offlineBrands || []).filter(function (b) { return b.id === kind; })[0];
    return hit ? hit.label : kind;
  }

  /* 0곳 칩을 눌렀을 때만, 그 종류 하나의 '가장 가까운 곳' 안내를 칩 아래에 펼친다(한 번 더 누르면 닫힘).
     기본 상태에서 감춰 두어 모바일 첫 화면에서 검색창·지도가 회색 안내에 밀리지 않게 한다(2026-11-27 · 1안). */
  function renderOfflineNote(counts) {
    if (!offlineNoteEl) return;
    var state = (window.PokeMoaMap && window.PokeMoaMap.getState) ? window.PokeMoaMap.getState() : null;
    var kind = offlineNoteKind;
    var c = kind ? (counts || {})[kind] : null;
    /* v4.91 — 「재고 있는 매장만 보기」로 오프라인 판매처를 감춘 상태에서도 0곳 칩 안내는
       그대로 연다(그 종류가 반경 안 어디에 있는지 알려 주는 정보다). */
    var open = !!kind && !!c && c.total === 0 && !!(state && state.center);
    if (!open) {
      offlineNoteEl.hidden = true;
      offlineNoteEl.textContent = "";
      offlineNoteEl.style.removeProperty("--brand");
      return;
    }
    var radius = state.radius || filterState.radius || 3000;
    var head = offlineLabel(kind) + " " + (radius / 1000) + "km 안 없음";
    var body = "";
    /* 자판기·카드샵은 전국 좌표를 내장하고 있어 반경 밖 가장 가까운 곳까지 알려 줄 수 있다.
       마트·아트박스는 카카오 실시간 검색 결과만 있어 반경 밖 지점을 알 수 없으므로 넓혀 보도록 안내한다. */
    if (kind === "vending" || kind === "cardshop") {
      var near = nearestOutside(kind, state.center, radius);
      if (near.length) {
        body = "가장 가까운 곳 " + near.map(function (p) {
          return escapeHtml(p.name) + " " + distLabel(p.dist);
        }).join(", ");
      }
    }
    if (!body) body = "반경을 넓히거나 다른 동네를 검색해 보세요.";
    var meta = D.brandMeta[kind] || {};
    offlineNoteEl.hidden = false;
    offlineNoteEl.innerHTML = "<b>" + escapeHtml(head) + "</b><span>" + body + "</span>";
    if (meta.color) offlineNoteEl.style.setProperty("--brand", meta.color);
  }

  function renderOfflineChips(counts, activeBrand, showOffline) {
    if (!offlineChips) return;
    if (counts) offlineCounts = counts;
    counts = offlineCounts || {};
    var on = showOffline !== false;
    var list = D.offlineBrands || [];
    /* 다시 조회해 1곳 이상이 된 종류의 안내는 스스로 닫는다 */
    if (offlineNoteKind) {
      var now = counts[offlineNoteKind];
      if (!now || now.total !== 0) offlineNoteKind = null;
    }
    offlineChips.innerHTML = list.map(function (b) {
      var meta = D.brandMeta[b.id] || { color: "#1b2a4a" };
      var c = counts[b.id] || { total: 0 };
      var empty = c.total === 0;
      var active = !empty && activeBrand === b.id;
      var open = empty && offlineNoteKind === b.id;
      var attrs = empty
        ? ' aria-expanded="' + (open ? "true" : "false") + '" aria-controls="offlineNote" title="' +
          (open ? "안내 접기" : "가장 가까운 곳 보기") + '"'
        : ' aria-pressed="' + (active ? "true" : "false") + '"';
      return '<button type="button" class="off-chip' + (active ? " is-active" : "") + (open ? " is-open" : "") +
        (on ? "" : " is-muted") + '" data-offline="' + b.id + '" style="--brand:' + meta.color + '"' + attrs + '>' +
        '<i class="off-dot" aria-hidden="true"></i><span>' + b.label + "</span><b>" + c.total + "</b>" +
        (empty ? '<i class="off-caret" aria-hidden="true"></i>' : "") + "</button>";
    }).join("");
    renderOfflineNote(counts);
    /* v4.110 — 접힘/펼침 자동 규칙: 결과가 0곳 ↔ 1곳 이상으로 바뀔 때만 사용자가 고른 값(수동)을 지우고
       자동으로 돌아간다(1곳 이상 → 펼침, 0곳 → 접힘). 같은 결과에서 다시 그려질 때는 사용자의 선택을 지킨다
       (0곳인 조회를 사용자가 직접 펼쳐 「가장 가까운 곳」 안내를 보는 중에 칩을 눌러도 접히지 않게). */
    var total = offlineTotalOf(counts);
    if (offlineLastTotal === null || (offlineLastTotal > 0) !== (total > 0)) offlineManualOpen = null;
    offlineLastTotal = total;
    setOfflineOpen(offlineManualOpen !== null ? offlineManualOpen : total > 0, counts);
  }

  /* 헤더(한 줄 요약)를 누르면 언제든 직접 펼치고 접는다 — 이 선택은 다음 렌더에도 남는다. */
  if (offlineToggleEl) {
    offlineToggleEl.addEventListener("click", function () {
      offlineManualOpen = !offlineOpen;
      setOfflineOpen(offlineManualOpen, offlineCounts || {});
    });
  }

  if (offlineChips) {
    offlineChips.addEventListener("click", function (e) {
      var btn = e.target.closest(".off-chip");
      if (!btn) return;
      var next = btn.getAttribute("data-offline");
      if (!next) return;
      var hit = (offlineCounts || {})[next];
      /* 반경 안에 한 곳도 없는 종류는 걸러 봐야 빈 목록이라, 필터 대신 '가장 가까운 곳' 안내를 연다 */
      if (hit && hit.total === 0) {
        offlineNoteKind = offlineNoteKind === next ? null : next;
        renderOfflineChips(null, filterState.brand, filterState.showOffline);
        return;
      }
      offlineNoteKind = null;
      if (next === filterState.brand) next = "all";
      filterState.brand = next;
      resetStoreList();
      if (mapReady) window.PokeMoaMap.setBrand(next);
      else renderOfflineChips(null, next, filterState.showOffline);
    });
  }

  /* v4.91 — 「지도에 함께 보기」 체크박스는 지도 위 「재고 있는 매장만 보기」 하나로 합쳤다
     (그 토글을 끄면 오프라인 판매처도 함께 보이고, 켜면 함께 숨는다). */

  if (brandSummary) {
    brandSummary.addEventListener("click", function (e) {
      var btn = e.target.closest(".bs-card");
      if (!btn) return;
      /* 피규어(GS25 단독) 모드에서는 GS25 카드 하나만 보이므로, 눌러도 ‘전체(4사)’로
         풀리지 않게 막는다 — 카드 모드로 돌아오면 평소처럼 동작한다. */
      if (document.body.classList.contains("figure-mode")) return;
      var next = btn.getAttribute("data-brand");
      if (!next) return;
      if (next !== "all" && next === filterState.brand) next = "all";
      filterState.brand = next;
      resetStoreList();
      if (mapReady) window.PokeMoaMap.setBrand(next);
    });
  }

  if (stockToggle) {
    stockToggle.addEventListener("change", function () {
      setOnlyStock(stockToggle.checked);
    });
  }

  if (hideHiddenToggle) {
    hideHiddenToggle.addEventListener("change", function () {
      setHideUndisclosed(hideHiddenToggle.checked);
    });
  }

  /* 처음 모습을 저장값에 맞춘다 — 저장값이 없으면 체크(재고 있는 매장만)로 시작한다 */
  paintOnlyStock();
  paintHideUndisclosed();

  $$(".radius-btn").forEach(function (btn) {
    btn.addEventListener("click", function () {
      if (!clickCooldownPass(btn)) return;   /* 반경 변경도 재조회를 부르므로 연타 방지 */
      $$(".radius-btn").forEach(function (b) { b.classList.remove("is-active"); });
      btn.classList.add("is-active");
      filterState.radius = Number(btn.getAttribute("data-radius"));
      resetStoreList();
      if (mapReady) window.PokeMoaMap.setRadius(filterState.radius);
      lastRememberRadius(mapReady && window.PokeMoaMap ? window.PokeMoaMap.getState().radius : filterState.radius);
      var r = regionById(filterState.region);
      trackEvent("region_search", {
        region: filterState.region,
        region_name: r ? r.name : "",
        radius_km: filterState.radius / 1000
      });
    });
  });

  var resetBtn = $("#filterReset");
  if (resetBtn) {
    resetBtn.addEventListener("click", function () {
      if (!clickCooldownPass(resetBtn)) return;   /* 반경을 3km로 되돌리며 재조회할 수 있어 연타 방지 */
      filterState.brand = "all";
      filterState.radius = 3000;
      filterState.stockOnly = true;   /* 기본값(체크)으로 되돌린다 */
      filterState.hideUndisclosed = false;   /* 기본값(체크 해제 — 비공개도 노출)으로 되돌린다 */
      filterState.showOffline = false;
      flagSave(ONLY_STOCK_KEY, true);
      flagSave(HIDE_HIDDEN_KEY, false);
      paintOnlyStock();
      paintHideUndisclosed();
      offlineNoteKind = null;   /* 펼쳐 둔 '가장 가까운 곳' 안내도 닫아 기본 상태로 */
      resetStoreList();
      $$(".radius-btn").forEach(function (b) {
        b.classList.toggle("is-active", b.getAttribute("data-radius") === "3000");
      });
      if (mapReady) {
        window.PokeMoaMap.setBrand("all");
        window.PokeMoaMap.setRadius(3000);
        window.PokeMoaMap.setStockOnly(true);
        if (window.PokeMoaMap.setHideUndisclosed) window.PokeMoaMap.setHideUndisclosed(false);
        window.PokeMoaMap.closeCard();
      } else {
        stockHiddenCount = stockHiddenCheckCount = 0;
        hiddenUndisclosedCount = 0;
        drawStoreList();
      }
      renderOfflineChips(null, "all", false);
      lastRememberRadius(3000);
      toast("필터를 초기화했습니다.");
    });
  }

  /* ------------------------------------------------------------- 캘린더 */
  /* 오늘(KST) 이후 일정만 기본 표시 · 지난 기록은 접이식 */
  function kstNow() {
    var d = new Date(Date.now() + 9 * 3600 * 1000);
    return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate() };
  }
  function ymdNum(y, m, d) { return y * 10000 + m * 100 + d; }
  function pad2(n) { return (n < 10 ? "0" : "") + n; }

  var calShowPast = false;

  function renderCalendar() {
    var grid = $("#calGrid");
    if (!grid) return;
    var c = D.calendar;
    var year = c.year || 2026;
    var month = c.month || 11;
    var today = kstNow();
    var todayNum = ymdNum(today.y, today.m, today.d);
    var sameMonth = today.y === year && today.m === month;
    var html = Array.prototype.map.call(grid.querySelectorAll(".cal-dow"), function (n) {
      return n.outerHTML;
    }).join("");

    for (var i = 0; i < c.firstWeekday; i++) html += '<div class="cal-cell is-empty"></div>';
    for (var d = 1; d <= c.days; d++) {
      var isPast = ymdNum(year, month, d) < todayNum;
      var isToday = sameMonth && d === today.d;
      var marks = c.marks[d];
      var show = marks && marks.length && (!isPast || calShowPast);
      html += '<div class="cal-cell' + (isToday ? " is-today" : "") + (isPast ? " is-past" : "") +
        '" aria-label="' + month + '월 ' + d + '일' + (show ? " 입고 예상 표시" : (isPast ? " 지난 날짜" : "")) + '">' +
        "<span>" + d + "</span>" +
        (show ? '<span class="marks">' + marks.map(function (k) { return '<i class="m-' + k + '"></i>'; }).join("") + "</span>" : "") +
        "</div>";
    }
    grid.innerHTML = html;
  }

  function buildCalendar() { renderCalendar(); }

  var calPastToggle = $("#calPastToggle");
  if (calPastToggle) {
    calPastToggle.addEventListener("click", function () {
      calShowPast = !calShowPast;
      calPastToggle.setAttribute("aria-expanded", calShowPast ? "true" : "false");
      calPastToggle.textContent = calShowPast ? "지난 입고일 숨기기" : "지난 입고일 보기";
      var note = $("#calNote");
      if (note) note.textContent = calShowPast ? "지난 입고일까지 모두 표시합니다." : "오늘 이후 입고 예정일만 표시합니다.";
      renderCalendar();
    });
  }

  /* 추첨 타임라인: 지난 일정 접기 */
  function buildScheduleFold() {
    var panel = $("#panel-schedule");
    if (!panel) return;
    var today = kstNow();
    var todayNum = ymdNum(today.y, today.m, today.d);
    var ul = panel.querySelector(".timeline");
    if (ul && !panel.querySelector(".timeline-now-label")) {
      var past = [];
      Array.prototype.forEach.call(ul.querySelectorAll("li"), function (li) {
        var end = li.getAttribute("data-end");
        if (!end) return;
        if (Number(end.replace(/-/g, "")) < todayNum) past.push(li);
      });

      var label = document.createElement("p");
      label.className = "timeline-now-label";
      label.textContent = past.length
        ? "다가오는 일정 · 지난 기록 " + past.length + "건은 아래에 접어 두었습니다."
        : "다가오는 일정";
      ul.parentNode.insertBefore(label, ul);

      if (past.length) {
        var box = document.createElement("details");
        box.className = "past-block";
        box.id = "pastTimeline";
        var sum = document.createElement("summary");
        sum.textContent = "지난 일정 보기 (" + past.length + "건)";
        var pul = document.createElement("ul");
        pul.className = "timeline is-past";
        past.forEach(function (li) { pul.appendChild(li); });
        box.appendChild(sum);
        box.appendChild(pul);
        ul.parentNode.appendChild(box);
      }
    }

    var chip = panel.querySelector(".cal-head .chip");
    if (chip) chip.textContent = "오늘 " + pad2(today.m) + "-" + pad2(today.d);
  }

  /* ------------------------------------------------- 도감 · 가이드 (세트별) */
  var SETS = D.SETS || [];
  /* 실제 카드 이미지 (v4.98) — data.js CARD_IMG 에 있는 카드만 assets/cards/<id>.webp 를 씁니다. */
  var CARD_IMG = D.CARD_IMG || {};
  function cardImgSrc(id) { return id && CARD_IMG[id] ? "assets/cards/" + id + ".webp" : ""; }
  /* 세트 박스 실제 이미지 (v4.99) — data.js BOX_IMG 에 있는 세트만 assets/boxes/<id>.webp 를 씁니다. */
  var BOX_IMG = D.BOX_IMG || {};
  function boxImgSrc(id) { return id && BOX_IMG[id] ? BOX_IMG[id] : ""; }
  function boxImgTag(id, name, cls) {
    var src = boxImgSrc(id);
    if (!src) return "";
    return '<img class="' + cls + '" src="' + src + '" alt="' + escapeHtml((name || "") + " 박스 이미지") +
      '" loading="lazy" decoding="async">';
  }
  var activeSetId = SETS.length ? SETS[0].id : "";
  var dexGrid = $("#dexGrid");
  var dexMoreWrap = $("#dexMoreWrap");
  var dexMore = $("#dexMore");
  var DEX_PAGE = 4; /* 도감은 처음 4장만 보이고 '더보기'로 펼침 */
  var dexExpanded = false;
  var dexCount = $("#dexCount");
  var dexEyebrow = $("#dexEyebrow");
  var dexDesc = $("#dexDesc");
  var dexNoteEl = $("#dexNote");
  var searchInput = $("#cardSearch");
  var searchClear = $("#cardSearchClear");
  var setPicker = $("#setPicker");
  var setSummary = $("#setSummary");
  var compareBody = $("#compareBody");
  var compareSub = $("#compareSub");
  var compareNote = $("#compareNote");
  var rarityChipsEl = $("#rarityChips");
  var thPrice = $("#thPrice");
  var thPerUnit = $("#thPerUnit");
  var calcSetName = $("#calcSetName");
  var calcHint = $("#calcHint");
  var calcPerPackLabel = $("#calcPerPackLabel");
  var query = "";
  var rarity = "all";
  var wishOnly = false;   /* ★ 내 찜만 보기 (v4.97) */

  var won = function (n) { return Number(n).toLocaleString("ko-KR") + "원"; };
  function signedRate(v) {
    var r = Math.round(v);
    if (r === 0) return "기준";
    return (r > 0 ? "+" : "−") + Math.abs(r) + "%";
  }

  var artClass = {
    fur: "art-fur", sar: "art-sar", ar: "art-ar", sr: "art-sr",
    ur: "art-ur", mur: "art-mur", bwr: "art-bwr", rr: "art-rr",
    deck: "art-deck", pika: "art-pika", classic: "art-classic", energy: "art-energy"
  };

  function artStyle(card) {
    var h = 0;
    for (var i = 0; i < card.id.length; i++) h = (h * 31 + card.id.charCodeAt(i)) % 360;
    if (card.tag === "fur") return "";
    if (card.tag === "classic") return "background:linear-gradient(150deg,hsl(38 32% 89%),hsl(32 26% 80%) 55%,hsl(26 22% 75%))";
    if (card.tag === "energy") return "background:linear-gradient(150deg,hsl(210 34% 89%),hsl(220 30% 81%) 55%,hsl(230 26% 85%))";
    if (card.tag === "deck") return "background:linear-gradient(150deg,hsl(40 44% 92%),hsl(34 32% 85%) 55%,hsl(46 42% 91%))";
    var base =
      card.tag === "pika" ? 44 :
      card.tag === "sar" ? 330 :
      card.tag === "ur" ? 42 :
      card.tag === "mur" ? 275 :
      card.tag === "bwr" ? 220 :
      card.tag === "sr" ? 196 :
      card.tag === "rr" ? 165 : 200;
    var hue = (base + (h % 150) - 75 + 360) % 360;
    return "background:linear-gradient(150deg,hsl(" + hue + " 72% 89%),hsl(" + ((hue + 46) % 360) + " 68% 83%) 55%,hsl(" + ((hue + 92) % 360) + " 62% 89%))";
  }

  function activeSet() {
    for (var i = 0; i < SETS.length; i++) if (SETS[i].id === activeSetId) return SETS[i];
    return SETS[0];
  }
  function isDeck(s) { return !s || s.packsPerBox <= 1; }

  function renderSetNav() {
    if (!setPicker) return;
    setPicker.innerHTML = "";
    SETS.forEach(function (s) {
      var b = document.createElement("button");
      b.type = "button";
      b.className = "set-chip" + (s.id === activeSetId ? " is-active" : "");
      b.setAttribute("data-set", s.id);
      b.setAttribute("role", "tab");
      b.setAttribute("aria-selected", s.id === activeSetId ? "true" : "false");
      var thumb = boxImgTag(s.id, s.short, "chip-img");
      if (thumb) b.className += " has-box";
      b.innerHTML = thumb + '<span class="chip-text"><strong>' + escapeHtml(s.short) + "</strong><small>" +
        escapeHtml(s.code) + " · " + escapeHtml(s.release.replace(/-/g, ".")) + "</small></span>";
      b.addEventListener("click", function () { selectSet(s.id); });
      setPicker.appendChild(b);
    });
    var act = setPicker.querySelector(".set-chip.is-active");
    if (act && setPicker.scrollWidth > setPicker.clientWidth + 4) {
      setPicker.scrollLeft = Math.max(0, act.offsetLeft - 10);
    }
  }

  function renderSetSummary() {
    if (!setSummary) return;
    var s = activeSet();
    var deck = isDeck(s);
    var kreamTxt = (s.kream || []).map(function (k) { return won(k.price); });
    var main = s.kream && s.kream[0];
    var rate = main ? ((main.price - s.boxPrice) / s.boxPrice) * 100 : 0;
    var rows = [];
    rows.push(["발매일", s.release]);
    rows.push([
      "구성",
      deck ? "카드 " + s.cardsPerPack + "장 + 플레이 용품" :
        "1팩 " + s.cardsPerPack + "장 · 1박스 " + s.packsPerBox + "팩(카드 " + s.packsPerBox * s.cardsPerPack + "장)"
    ]);
    rows.push([
      "공식 정가",
      deck ? won(s.boxPrice) + " (1세트)" : won(s.packPrice) + " / 1박스 " + won(s.boxPrice)
    ]);
    rows.push(["수록 카드", s.total]);
    rows.push([
      "KREAM 즉시구매",
      kreamTxt.length ? kreamTxt.join(" · ") + " (" + signedRate(rate) + ")" : "미확인"
    ]);

    var links = [];
    if (s.official) links.push('<a href="' + s.official + '" target="_blank" rel="noopener">공식 제품 정보 ↗</a>');
    if (s.extraLink) links.push('<a href="' + s.extraLink.url + '" target="_blank" rel="noopener">' + s.extraLink.label + " ↗</a>");
    (s.kream || []).forEach(function (k, i) {
      links.push('<a href="' + k.url + '" target="_blank" rel="noopener">' + (k.label || "KREAM") + " 시세 ↗</a>");
    });

    var ssThumb = boxImgTag(s.id, s.short, "ss-img");
    setSummary.innerHTML =
      '<div class="ss-top' + (ssThumb ? " has-box" : "") + '">' +
      (ssThumb ? '<div class="ss-figure">' + ssThumb + "</div>" : "") +
      '<div class="ss-body">' +
      '<div class="ss-head">' +
      '<span class="ss-code">' + s.code + " · " + s.series + "</span>" +
      '<h2 class="ss-name">' + s.short + "</h2>" +
      "</div>" +
      '<p class="ss-summary">' + s.summary + "</p>" +
      "</div>" +
      "</div>" +
      '<dl class="ss-grid">' +
      rows.map(function (r) {
        return "<div><dt>" + r[0] + "</dt><dd>" + r[1] + "</dd></div>";
      }).join("") +
      "</dl>" +
      '<div class="ss-links">' + links.join("") + "</div>";
  }

  function renderCompare() {
    var s = activeSet();
    var deck = isDeck(s);
    var unit = deck ? "세트" : "팩";
    var packs = deck ? 1 : s.packsPerBox;
    if (thPrice) thPrice.textContent = deck ? "세트 가격" : "박스 가격";
    if (thPerUnit) thPerUnit.textContent = unit + "당 단가";
    if (calcPerPackLabel) calcPerPackLabel.textContent = unit + "당 단가";
    if (!compareBody) return;

    var rows = [{
      label: "공식 정가 (" + (deck ? "1세트" : "1박스·" + packs + "팩") + ")",
      price: s.boxPrice,
      base: true
    }];
    (s.extra || []).forEach(function (x) { rows.push({ label: x.label, price: x.price }); });
    (s.kream || []).forEach(function (x) { rows.push({ label: x.label, price: x.price }); });

    compareBody.innerHTML = rows.map(function (r) {
      var per = Math.round(r.price / packs);
      var pct = ((r.price - s.boxPrice) / s.boxPrice) * 100;
      var cls = r.base || pct < 0 ? "flat" : pct > 0 ? "up" : "";
      return "<tr><td>" + r.label + "</td>" +
        '<td class="num">' + won(r.price) + "</td>" +
        '<td class="num">' + won(per) + "</td>" +
        '<td class="num ' + cls + '">' + (r.base ? "기준" : signedRate(pct)) + "</td></tr>";
    }).join("");

    if (compareSub) {
      compareSub.innerHTML = deck
        ? "정가 " + won(s.boxPrice) + "(" + s.total + ")를 " + kreamCheckedLabel() + " KREAM 즉시구매 최저가와 비교한 값입니다."
        : "정가 기준 1박스 " + won(s.boxPrice) + " = " + unit + "당 " + won(Math.round(s.boxPrice / packs)) +
          ". 아래는 " + kreamCheckedLabel() + " KREAM 한글판 1박스 즉시구매 최저가를 정가와 비교한 값입니다(배송비·검수 수수료 별도).";
    }
    if (compareNote) {
      var links = (s.kream || []).map(function (k, i) {
        return '<a href="' + k.url + '" target="_blank" rel="noopener">' + k.label + "</a>";
      }).join(" · ");
      compareNote.innerHTML =
        "KREAM 시세는 " + kreamCheckedLabel() + " 확인 기준 즉시구매 최저가입니다(한글판 " + (deck ? "스타터 세트" : "1박스") +
        "). 배송비(빠른배송 5,000원 · 일반배송 3,000원)와 검수 수수료는 별도이고, 시점과 박스 상태(슈링크 여부)에 따라 달라집니다. " +
        links;
    }
  }

  function renderRarityChips() {
    if (!rarityChipsEl) return;
    var s = activeSet();
    var seen = [];
    s.cards.forEach(function (c) {
      if (seen.indexOf(c.rarity) === -1) seen.push(c.rarity);
    });
    var html = '<button type="button" class="rarity-chip' + (rarity === "all" ? " is-active" : "") + '" data-rarity="all">전체</button>';
    seen.forEach(function (r) {
      html += '<button type="button" class="rarity-chip' + (rarity === r ? " is-active" : "") + '" data-rarity="' + r + '">' + r + "</button>";
    });
    rarityChipsEl.innerHTML = html;
  }

  function cardMatches(card) {
    if (rarity !== "all" && card.rarity !== rarity) return false;
    if (!query) return true;
    var hay = (card.name + " " + card.rarity + " " + (card.num || "") + " " + (card.illus || "") + " " + card.note).toLowerCase();
    return hay.indexOf(query.toLowerCase()) !== -1;
  }

  function syncDexMore(total) {
    if (!dexMoreWrap || !dexMore) return;
    if (total <= DEX_PAGE) {
      dexExpanded = false;
      dexMoreWrap.hidden = true;
      return;
    }
    dexMoreWrap.hidden = false;
    dexMore.setAttribute("aria-expanded", dexExpanded ? "true" : "false");
    dexMore.textContent = dexExpanded
      ? "접기"
      : "더보기 (" + (total - DEX_PAGE) + "장 더 보기)";
  }

  /* 도감 카드 한 칸 (v4.97) — 카드 정보 열기는 안쪽 버튼(.dex-main), 찜은 아래 별(.dex-wish).
     카드 전체를 <button> 으로 두면 그 안에 찜 버튼을 넣을 수 없어(버튼 안 버튼 금지)
     칸을 div 로 두고 두 버튼을 나란히 둡니다. */
  function dexCardEl(set, card, showSet) {
    var wrap = document.createElement("div");
    wrap.className = "dex-card";
    wrap.setAttribute("data-card", card.id);

    var main = document.createElement("button");
    main.type = "button";
    main.className = "dex-main";
    main.setAttribute("aria-label", card.name + " 카드 정보 보기");
    var img = cardImgSrc(card.id);
    main.innerHTML =
      '<span class="dex-art ' + (artClass[card.tag] || "art-energy") + (img ? " has-img" : "") + '" data-mark="' + (set.mark || "") + '" style="' + artStyle(card) + '">' +
      (img ? '<img class="art-img" src="' + img + '" alt="' + escapeHtml(card.name) + ' 실제 카드 이미지" loading="lazy" decoding="async">' : "") +
      '<span class="rarity-tag">' + card.rarity + "</span>" +
      (card.num ? '<span class="art-num">' + card.num + "</span>" : "") +
      '<span class="art-name">' + card.name + "</span>" +
      "</span>" +
      '<span class="dex-info">' +
      "<strong>" + card.name + "</strong>" +
      "<small>" + (showSet ? set.short + " · " : "") + card.rarity + (card.num ? " · " + card.num : "") + (card.illus ? " · " + card.illus : "") + "</small>" +
      '<span class="dex-note">' + card.note + "</span>" +
      "</span>";
    main.addEventListener("click", function () { openCardModal(card); });
    wrap.appendChild(main);

    var wished = isCardWished(set.id, card.id);
    var foot = document.createElement("div");
    foot.className = "dex-foot";
    var star = document.createElement("button");
    star.type = "button";
    star.className = "dex-wish" + (wished ? " is-on" : "");
    star.setAttribute("data-wish", wishCardKey(set.id, card.id));
    star.setAttribute("aria-pressed", wished ? "true" : "false");
    star.setAttribute("aria-label", card.name + (wished ? " 찜 해제" : " 찜하기"));
    star.innerHTML = '<span class="dw-star" aria-hidden="true">★</span><span class="dw-label">' +
      (wished ? "찜함" : "찜") + "</span>";
    star.addEventListener("click", function () {
      var on = toggleCardWish(set.id, card.id);
      star.classList.toggle("is-on", on);
      star.setAttribute("aria-pressed", on ? "true" : "false");
      star.setAttribute("aria-label", card.name + (on ? " 찜 해제" : " 찜하기"));
      star.querySelector(".dw-label").textContent = on ? "찜함" : "찜";
      /* 찜 보기에서 별을 끄면 그 카드는 목록에서 빠진다 */
      if (wishOnly && !on) renderDex();
    });
    foot.appendChild(star);
    wrap.appendChild(foot);
    return wrap;
  }

  function renderDex() {
    if (!dexGrid) return;
    var s = activeSet();
    var entries;
    if (wishOnly) {
      entries = wishedCardEntries().map(function (e) {
        return { set: e.set, card: e.card, showSet: true };
      });
    } else {
      entries = s.cards.filter(cardMatches).map(function (card) {
        return { set: s, card: card, showSet: false };
      });
    }
    dexGrid.innerHTML = "";
    if (!entries.length) {
      var empty = document.createElement("div");
      empty.className = "dex-empty";
      empty.style.gridColumn = "1 / -1";
      empty.innerHTML = wishOnly
        ? '아직 찜한 카드가 없습니다. 카드마다 오른쪽 아래 <b>★ 찜</b>을 누르면 여기에 모입니다.'
        : "‘" + escapeHtml(query) + "’에 해당하는 카드가 없습니다. 다른 이름이나 레어도로 찾아보세요.";
      dexGrid.appendChild(empty);
    }
    var shown = dexExpanded ? entries : entries.slice(0, DEX_PAGE);
    shown.forEach(function (e) {
      dexGrid.appendChild(dexCardEl(e.set, e.card, e.showSet));
    });
    if (dexCount) {
      dexCount.textContent = wishOnly
        ? "내 찜 " + entries.length + "장"
        : (query || rarity !== "all" ? "검색 결과 " + entries.length + "장" : "전체 " + s.cards.length + "장");
    }
    if (searchClear) searchClear.hidden = wishOnly || !query;
    if (dexEyebrow) dexEyebrow.textContent = wishOnly ? "내 찜 카드" : s.short + " 도감";
    if (dexDesc) {
      dexDesc.innerHTML = wishOnly
        ? "<strong>" + entries.length + "장</strong> · 세트를 넘어 내가 찜한 카드만 모았습니다."
        : "<strong>" + s.total + "</strong> · " + s.summary;
    }
    if (dexNoteEl) {
      dexNoteEl.textContent = wishOnly
        ? "찜은 이 브라우저에만 저장됩니다. 같은 별을 다시 누르면 해제되고, 세트 칩을 누르면 도감으로 돌아갑니다."
        : (s.dexNote || "");
    }
    syncDexMore(entries.length);
    renderWishBadge();
  }

  function selectSet(id) {
    trackEvent("dex_set_select", { set_id: id });
    activeSetId = id;
    rarity = "all";
    dexExpanded = false; /* 세트를 바꾸면 다시 4장만 */
    if (wishOnly) { wishOnly = false; syncWishFilterUi(); }
    renderSetNav();
    renderSetSummary();
    renderCompare();
    renderRarityChips();
    renderDex();
    runCalc();
  }

  if (searchInput) {
    searchInput.addEventListener("input", function () {
      query = searchInput.value.trim();
      if (wishOnly) { wishOnly = false; syncWishFilterUi(); }
      renderDex();
    });
  }
  if (searchClear) {
    searchClear.addEventListener("click", function () {
      searchInput.value = "";
      query = "";
      renderDex();
      searchInput.focus();
    });
  }
  if (rarityChipsEl) {
    rarityChipsEl.addEventListener("click", function (e) {
      var btn = e.target.closest(".rarity-chip");
      if (!btn) return;
      $$(".rarity-chip", rarityChipsEl).forEach(function (b) { b.classList.remove("is-active"); });
      btn.classList.add("is-active");
      rarity = btn.getAttribute("data-rarity");
      if (wishOnly) { wishOnly = false; syncWishFilterUi(); }
      renderDex();
    });
  }
  if (dexMore) {
    dexMore.addEventListener("click", function () {
      dexExpanded = !dexExpanded;
      renderDex();
      trackEvent("dex_expand", { expanded: dexExpanded });
      if (!dexExpanded && dexGrid) {
        var top = dexGrid.getBoundingClientRect().top + window.scrollY - 90;
        window.scrollTo({ top: top > 0 ? top : 0, behavior: "smooth" });
      }
    });
  }

  /* --------------------------------------------------------------- FAQ */
  /* 처음 3개만 보이고 '더보기 (N개 더 보기)' / '접기'로 펼침 (도감 더보기와 같은 방식) */
  var FAQ_PAGE = 3;
  var faqList = $("#faqList");
  var faqItems = $$(".faq-item");
  var faqMoreWrap = $("#faqMoreWrap");
  var faqMore = $("#faqMore");
  var faqExpanded = false;

  function syncFaqMore() {
    var total = faqItems.length;
    if (!faqMoreWrap || !faqMore) return;
    if (total <= FAQ_PAGE) {
      faqExpanded = false;
      faqMoreWrap.hidden = true;
      faqItems.forEach(function (item) { item.classList.remove("is-faq-hidden"); });
      return;
    }
    faqMoreWrap.hidden = false;
    faqMore.setAttribute("aria-expanded", faqExpanded ? "true" : "false");
    faqMore.textContent = faqExpanded
      ? "접기"
      : "더보기 (" + (total - FAQ_PAGE) + "개 더 보기)";
    faqItems.forEach(function (item, i) {
      var hide = !faqExpanded && i >= FAQ_PAGE;
      item.classList.toggle("is-faq-hidden", hide);
      if (hide) item.open = false;
    });
  }

  faqItems.forEach(function (item) {
    item.addEventListener("toggle", function () {
      if (!item.open) return;
      faqItems.forEach(function (other) {
        if (other !== item) other.open = false;
      });
    });
  });

  if (faqMore) {
    faqMore.addEventListener("click", function () {
      faqExpanded = !faqExpanded;
      syncFaqMore();
      trackEvent("faq_expand", { expanded: faqExpanded });
      if (!faqExpanded && faqList) {
        var top = faqList.getBoundingClientRect().top + window.scrollY - 90;
        window.scrollTo({ top: top > 0 ? top : 0, behavior: "smooth" });
      }
    });
  }
  syncFaqMore();

  /* ------------------------------------------------------------ 계산기 */
  var calcInput = $("#calcInput");
  var calcBtn = $("#calcBtn");
  var calcPerPack = $("#calcPerPack");
  var calcDiff = $("#calcDiff");
  var calcRate = $("#calcRate");
  var calcVerdict = $("#calcVerdict");
  var fmt = function (n) { return Number(n).toLocaleString("ko-KR"); };

  function runCalc() {
    if (!calcInput) return;
    var s = activeSet();
    var deck = isDeck(s);
    var packs = deck ? 1 : s.packsPerBox;
    var unit = deck ? "세트" : "팩";
    var priceWord = deck ? "세트" : "박스";
    if (calcSetName) calcSetName.textContent = "· " + s.short;
    if (calcHint) {
      calcHint.textContent = priceWord + " 가격을 넣으면 " + unit + "당 단가와 정가(" + won(s.boxPrice) + ") 대비 차액을 계산합니다.";
    }
    var raw = Number(String(calcInput.value).replace(/[^0-9]/g, ""));
    if (!raw || raw <= 0) {
      calcPerPack.textContent = "-";
      calcDiff.textContent = "-";
      calcRate.textContent = "-";
      calcRate.className = "";
      calcVerdict.textContent = "정가 " + won(s.boxPrice) + "(" + s.short + ")을 기준으로 판단합니다.";
      return;
    }
    var perPack = Math.round(raw / packs);
    var diff = raw - s.boxPrice;
    var rate = Math.round((diff / s.boxPrice) * 1000) / 10;

    calcPerPack.textContent = fmt(perPack) + "원";
    calcDiff.textContent = (diff > 0 ? "+" : diff < 0 ? "−" : "") + fmt(Math.abs(diff)) + "원";
    calcRate.textContent = (rate > 0 ? "+" : rate < 0 ? "−" : "") + Math.abs(rate) + "%";
    calcRate.className = rate > 30 ? "is-bad" : rate <= 5 ? "is-good" : "";

    if (rate <= 0) {
      calcVerdict.textContent = "정가 이하입니다. 판매 조건(정품·미개봉·배송비)을 확인하세요.";
    } else if (rate <= 5) {
      calcVerdict.textContent = "정가 수준입니다(배송비 포함 범위). 무리 없이 구매할 수 있는 가격대입니다.";
    } else if (rate <= 30) {
      calcVerdict.textContent = "정가보다 조금 비쌉니다. 배송비까지 포함한 총액으로 다시 비교해 보세요.";
    } else {
      calcVerdict.textContent = "정가보다 크게 비쌉니다. 정가 재고를 먼저 확인하는 것을 권합니다.";
    }
  }
  if (calcBtn) calcBtn.addEventListener("click", runCalc);
  if (calcInput) {
    calcInput.addEventListener("keydown", function (e) {
      if (e.key === "Enter") { e.preventDefault(); runCalc(); }
    });
  }

  /* --------------------------------------------------------------- 모달 */
  var backdrop = $("#modalBackdrop");
  var modalTitle = $("#modalTitle");
  var modalBody = $("#modalBody");
  var modalClose = $("#modalClose");
  var lastFocus = null;

  /* ------------------------------------------- 관리자 문의 (정적 사이트 단독 동작) */
  /* 서버 없이도 100% 동작해야 하므로 mailto: 와 이메일·내용 복사만 쓴다.
     회사복지모아 API(https://bokjimoa.com/api/inquiries)는 CORS가 열려 있지만
     이 사이트는 호출하지 않는다. 나중에 연동하더라도 아래 두 경로는 그대로 남긴다. */
  var INQUIRY_EMAIL = "acewoni3717@gmail.com";
  var pendingInquiryType = "";

  function inquiryTypeValue() {
    var el = modalBody && modalBody.querySelector("#inquiryType");
    return el ? el.value : "기타";
  }

  /* 메일 제목·본문 — 받는 사람이 유형·제목·내용·보낸 페이지를 바로 알 수 있게 만든다 */
  function buildInquiryMail() {
    var subjectEl = modalBody ? modalBody.querySelector("#inquirySubject") : null;
    var bodyEl = modalBody ? modalBody.querySelector("#inquiryBody") : null;
    var type = inquiryTypeValue();
    var subject = subjectEl ? subjectEl.value.trim() : "";
    var body = bodyEl ? bodyEl.value.trim() : "";
    var where = (location.origin && location.origin !== "null")
      ? location.origin + location.pathname
      : "포켓몬카드모아";
    return {
      subject: "[포켓몬카드모아 관리자 문의] " + (subject || type),
      body: [
        "문의 유형: " + type,
        "제목: " + (subject || "(없음)"),
        "",
        body,
        "",
        "--",
        "보낸 곳: " + where + " (" + new Date().toLocaleString("ko-KR") + ")"
      ].join("\n")
    };
  }

  function copyText(text, okMsg, failMsg) {
    function fallback() {
      var ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.top = "-1000px";
      document.body.appendChild(ta);
      ta.select();
      var ok = false;
      try { ok = document.execCommand("copy"); } catch (err) { ok = false; }
      document.body.removeChild(ta);
      toast(ok ? okMsg : failMsg);
    }
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(function () { toast(okMsg); }, fallback);
    } else {
      fallback();
    }
  }

  function initInquiryForm(form) {
    var typeEl = form.querySelector("#inquiryType");
    var subjectEl = form.querySelector("#inquirySubject");
    var bodyEl = form.querySelector("#inquiryBody");
    if (typeEl && pendingInquiryType) typeEl.value = pendingInquiryType;
    pendingInquiryType = "";

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      if (bodyEl && !bodyEl.value.trim()) {
        toast("문의 내용을 적어 주세요.");
        bodyEl.focus();
        return;
      }
      var mail = buildInquiryMail();
      trackEvent("admin_inquiry", { method: "mailto", inquiry_type: inquiryTypeValue() });
      window.location.href = "mailto:" + INQUIRY_EMAIL +
        "?subject=" + encodeURIComponent(mail.subject) +
        "&body=" + encodeURIComponent(mail.body);
      toast("메일 앱이 열립니다. 열리지 않으면 이메일 복사로 주소를 복사해 보내주세요.");
    });

    var copyEmailBtn = form.querySelector("#inquiryCopyEmail");
    if (copyEmailBtn) {
      copyEmailBtn.addEventListener("click", function () {
        copyText(INQUIRY_EMAIL,
          "운영자 이메일을 복사했습니다 · " + INQUIRY_EMAIL,
          "복사하지 못했습니다. 메일 주소를 길게 눌러 선택해 주세요.");
        trackEvent("admin_inquiry", { method: "copy_email", inquiry_type: inquiryTypeValue() });
      });
    }

    var copyBodyBtn = form.querySelector("#inquiryCopyBody");
    if (copyBodyBtn) {
      copyBodyBtn.addEventListener("click", function () {
        var mail = buildInquiryMail();
        copyText("받는 사람: " + INQUIRY_EMAIL + "\n제목: " + mail.subject + "\n\n" + mail.body,
          "문의 내용을 복사했습니다. 메일에 붙여넣어 보내주세요.",
          "복사하지 못했습니다. 내용을 길게 눌러 선택해 주세요.");
        trackEvent("admin_inquiry", { method: "copy_body", inquiry_type: inquiryTypeValue() });
      });
    }
  }

  function openModalFromTemplate(key, title) {
    var tpl = document.getElementById("tpl-" + key);
    if (!tpl || !backdrop) return;
    lastFocus = document.activeElement;
    modalTitle.textContent = title;
    modalBody.innerHTML = "";
    modalBody.appendChild(tpl.content.cloneNode(true));
    backdrop.hidden = false;
    document.body.classList.add("no-scroll");
    modalBody.scrollTop = 0;
    setTimeout(function () { if (modalClose) modalClose.focus(); }, 20);

    var form = modalBody.querySelector("#inquiryForm");
    if (form) initInquiryForm(form);
  }

  function openCardModal(card) {
    if (!backdrop) return;
    var tpl = document.getElementById("tpl-card");
    lastFocus = document.activeElement;
    modalTitle.textContent = "카드 정보";
    modalBody.innerHTML = "";
    modalBody.appendChild(tpl.content.cloneNode(true));
    var art = modalBody.querySelector("#modalCardArt");
    art.className = "dex-modal-art " + (artClass[card.tag] || "art-energy");
    var mImg = cardImgSrc(card.id);
    if (mImg) {
      art.classList.add("has-img");
      var mEl = document.createElement("img");
      mEl.className = "art-img";
      mEl.src = mImg;
      mEl.alt = card.name + " 실제 카드 이미지";
      art.insertBefore(mEl, art.firstChild);
    }
    modalBody.querySelector("#modalCardName").textContent = card.name;
    modalBody.querySelector("#modalCardTitle").textContent = card.name;
    var meta = modalBody.querySelector("#modalCardMeta");
    var bits = [card.rarity];
    if (card.num) bits.push(card.num);
    if (card.illus) bits.push("Illus. " + card.illus);
    bits.forEach(function (t) {
      var chip = document.createElement("span");
      chip.className = "chip";
      chip.textContent = t;
      meta.appendChild(chip);
    });
    modalBody.querySelector("#modalCardNote").textContent = card.note;
    backdrop.hidden = false;
    document.body.classList.add("no-scroll");
    setTimeout(function () { if (modalClose) modalClose.focus(); }, 20);
  }

  function closeModal() {
    if (!backdrop || backdrop.hidden) return;
    backdrop.hidden = true;
    document.body.classList.remove("no-scroll");
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }

  $$("[data-modal]").forEach(function (btn) {
    btn.addEventListener("click", function (e) {
      e.preventDefault();
      var key = btn.getAttribute("data-modal");
      var titles = {
        about: "포켓몬카드모아 소개",
        privacy: "개인정보처리방침",
        terms: "이용약관",
        inquiry: "관리자 문의"
      };
      pendingInquiryType = btn.getAttribute("data-inquiry-type") || "";
      openModalFromTemplate(key, titles[key] || "포켓몬카드모아");
    });
  });
  if (modalClose) modalClose.addEventListener("click", closeModal);
  if (backdrop) {
    backdrop.addEventListener("click", function (e) {
      if (e.target === backdrop) closeModal();
    });
  }
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape") closeModal();
  });

  /* ---------------------------------------- 정가 구매처 밖으로 나가는 클릭 */
  document.addEventListener("click", function (e) {
    var a = e.target && e.target.closest
      ? e.target.closest(".channel-links a[href^='http'], .store-shortcut[href^='http']")
      : null;
    if (!a) return;
    var card = a.closest(".channel-card, .store-shortcut");
    var nameEl = card ? card.querySelector(".channel-name, .store-shortcut-name") : null;
    trackEvent("store_outbound_click", {
      store_name: nameEl ? nameEl.textContent.trim() : "",
      url: a.href
    });
  });

  /* ------------------------------------------- 쿠팡 파트너스 영역 반응 */
  /* iframe 내부 클릭은 cross-origin이라 부모 페이지에서 볼 수 없다. 카드·슬롯 상자의
     클릭·포커스만 집계하고, 슬롯이 없으면 카드 ID를 slot으로 쓴다. */
  function affiliateSlotOf(el) {
    var card = el && el.closest ? el.closest("[data-affiliate-card], .affiliate") : null;
    if (!card) return "";
    var slot = el.closest("[data-affiliate-slot]");
    if (slot) return slot.getAttribute("data-affiliate-slot") || "";
    return card.getAttribute("data-affiliate-card") || "";
  }
  document.addEventListener("click", function (e) {
    var slot = affiliateSlotOf(e.target);
    if (slot) trackEvent("affiliate_interact", { slot: slot, action: "click" });
  }, true);
  document.addEventListener("focusin", function (e) {
    var slot = affiliateSlotOf(e.target);
    if (slot) trackEvent("affiliate_interact", { slot: slot, action: "focus" });
  });

  /* --------------------------------------------------------- 제휴 링크 */
  $$("[data-affiliate]").forEach(function (a) {
    // 실제 파트너스 링크가 들어간 자리는 그대로 새 창으로 이동한다
    var href = a.getAttribute("href") || "";
    if (/^https?:/i.test(href)) return;
    a.addEventListener("click", function (e) {
      e.preventDefault();
      toast("제휴 링크 자리입니다. 배포 시 실제 쿠팡 파트너스 링크로 교체됩니다.");
    });
  });

  /* ------------------------------------- 다른 확장팩·박스 정가 구매처 (v4.6) */
  /* 정가 구매처 탭 안에서 30th가 아닌 박스를 골라 그 박스의 정가·KREAM 시세와
     공식/인증 판매처 링크를 보여 줍니다. 판매처 URL·재고 표시는 data.js의
     STORE_CHECK(2026-11-18) 기준이고, 실시간 재고·금액은 판매처 페이지에서 확인합니다. */
  var BOX_SETS = SETS.filter(function (s) { return s.id !== "m6a"; });
  var boxPicker = $("#boxPicker");
  var boxBoard = $("#boxBoard");
  var activeBoxId = BOX_SETS.length ? BOX_SETS[0].id : "";

  function boxSetById(id) {
    for (var i = 0; i < BOX_SETS.length; i++) if (BOX_SETS[i].id === id) return BOX_SETS[i];
    return BOX_SETS[0];
  }

  function renderBoxPicker() {
    if (!boxPicker) return;
    boxPicker.innerHTML = "";
    BOX_SETS.forEach(function (s) {
      var b = document.createElement("button");
      b.type = "button";
      b.className = "set-chip" + (s.id === activeBoxId ? " is-active" : "");
      b.setAttribute("role", "tab");
      b.setAttribute("aria-selected", s.id === activeBoxId ? "true" : "false");
      var bThumb = boxImgTag(s.id, s.short, "chip-img");
      if (bThumb) b.className += " has-box";
      b.innerHTML = bThumb + '<span class="chip-text"><strong>' + escapeHtml(s.short) + "</strong><small>" +
        escapeHtml(s.code) + " · " + escapeHtml(won(s.boxPrice)) + "</small></span>";
      b.addEventListener("click", function () {
        if (activeBoxId === s.id) return;
        activeBoxId = s.id;
        renderBoxPicker();
        renderBoxBoard();
      });
      boxPicker.appendChild(b);
    });
    var act = boxPicker.querySelector(".set-chip.is-active");
    if (act && boxPicker.scrollWidth > boxPicker.clientWidth + 4) {
      boxPicker.scrollLeft = Math.max(0, act.offsetLeft - 10);
    }
  }

  function renderBoxBoard() {
    if (!boxBoard) return;
    var s = boxSetById(activeBoxId);
    if (!s) return;
    var deck = isDeck(s);
    var packs = deck ? 1 : s.packsPerBox;
    var kream = (s.kream || [])[0];
    var rate = kream ? ((kream.price - s.boxPrice) / s.boxPrice) * 100 : 0;
    var cells = [
      ["발매일", escapeHtml(s.release)],
      [deck ? "세트 정가" : "1팩 정가", deck ? won(s.boxPrice) : won(s.packPrice), deck],
      [deck ? "구성" : "1박스 정가", deck ? "카드 " + s.cardsPerPack + "장 + 플레이 용품" : won(s.boxPrice), !deck],
      deck
        ? null
        : ["1박스 구성", packs + "팩 · 카드 " + packs * s.cardsPerPack + "장"],
      ["KREAM 참고 시세", kream ? won(kream.price) + ' <em>' + signedRate(rate) + "</em>" : "미확인"],
      ["수록 카드", escapeHtml(s.total)]
    ].filter(Boolean);
    var links = [];
    if (s.official) links.push('<a href="' + s.official + '" target="_blank" rel="noopener">공식 제품 정보 ↗</a>');
    if (kream) links.push('<a href="' + kream.url + '" target="_blank" rel="noopener">KREAM 시세 ↗</a>');
    links.push('<button type="button" class="box-dex-btn" data-box-dex="' + s.id + '">이 박스 도감·시세 비교 →</button>');

    var stores = (s.stores || []).map(function (st) {
      var line = st.state
        ? '<span class="store-state ' + (st.stateKind || "none") + '">' + escapeHtml(st.state) + "</span>"
        : '<span class="store-sub">' + escapeHtml(st.sub || "검색 바로가기") + "</span>";
      return '<a class="store-shortcut" href="' + st.url + '" target="_blank" rel="noopener" data-store="' + st.id + '"' +
        ' aria-label="' + escapeHtml((st.label && st.label.indexOf(st.short || "") === 0 ? st.label : (st.short || "") + " · " + (st.label || "")) + " (새 창)") + '">' +
        '<span class="store-badge" style="--brand:' + (st.brand || "#e9eef7") + ';--brand-ink:' + (st.brandInk || "#10203c") + '">' + storeLogoHtml(st.id, st.initial) + "</span>" +
        '<span class="store-shortcut-body"><strong class="store-shortcut-name">' + escapeHtml(st.short || "") + "</strong>" + line + "</span>" +
        '<span class="store-go" aria-hidden="true">↗</span>' +
        "</a>";
    }).join("");

    var boardThumb = boxImgTag(s.id, s.short, "box-img");
    boxBoard.innerHTML =
      '<div class="box-visual' + (boardThumb ? " has-box" : "") + '">' +
      (boardThumb ? '<div class="box-figure">' + boardThumb + "</div>" : "") +
      '<div class="box-visual-body">' +
      '<div class="box-head"><span class="ss-code">' + escapeHtml(s.code + " · " + s.series) + "</span>" +
      '<h3 class="box-name">' + escapeHtml(s.short) + "</h3></div>" +
      '<p class="box-sub">' + escapeHtml(s.name) + " · " + escapeHtml(s.release) + " 발매</p>" +
      "</div>" +
      "</div>" +
      '<dl class="box-price">' +
      cells.map(function (c) {
        return '<div' + (c[2] ? ' class="is-key"' : '') + "><dt>" + c[0] + "</dt><dd>" + c[1] + "</dd></div>";
      }).join("") +
      "</dl>" +
      '<div class="box-links">' + links.join("") + "</div>" +
      (s.storeMemo ? '<p class="box-memo"><b>확인 메모</b> — ' + escapeHtml(s.storeMemo) + "</p>" : "") +
      '<div class="box-store-head"><h4>정가 구매처</h4><span>' + (s.stores || []).length +
      "곳 · " + escapeHtml((fmtKoDate(D.STORE_CHECK) || "확인 시점") + " 확인") + "</span></div>" +
      '<div class="box-store-grid">' + stores + "</div>";

    var dexBtn = boxBoard.querySelector("[data-box-dex]");
    if (dexBtn) {
      dexBtn.addEventListener("click", function () {
        showTab("guide");
        selectSet(s.id);
      });
    }
  }

  /* =========================================================================
   * 시세·이슈·신규팩·팝수 (v4.9)
   * - 시세: data.js 의 kreamMovers(2026-11-18 KREAM 확인값)를 그대로 그립니다.
   *   실시간 조회 응답({relay}/api/kream-movers)이 오면 같은 자리를 그 값으로
   *   바꾸고, 응답이 없거나 형식이 다르면 정적 값으로 남겨 둡니다.
   * - 팝수: 도감·번호 인덱스에서 찾아 기본 정보와 바로가기를 보여 주고,
   *   실시간 /api/pop?q= 응답이 오면 팝수를 함께 표시합니다.
   * ========================================================================= */
  /* KREAM 시세는 assets/js/kream-data.js (window.POKEMOA_KREAM) 에 있습니다. 예전처럼 data.js 에
     들어 있는 사본이 있으면 그것도 읽습니다(되돌림·구버전 캐시 대비). */
  var KRE = (typeof window !== "undefined" && window.POKEMOA_KREAM) || {};
  var KC = KRE.checked || D.KREAM_CHECKED || {};
  var MOVERS = (KRE.movers || D.kreamMovers || []).slice();
  var CARD_NUMBERS = D.cardNumbers || [];
  var CARD_RANGES = D.cardRanges || [];
  var POP_TOOLS = D.popTools || {};

  /* ------------------------------------------------- 시세 기준일 도우미 (2026-12-11)
   * 상대 시간("7시간 전")은 스냅숏이 멈춘 뒤에도 최신처럼 읽혀서 쓰지 않는다.
   * 데이터에는 실제 체결 날짜(YYYY-MM-DD)를 적고, 화면에는 확인 시점과
   * "확인한 지 N일 지남"만 붙여 지금 값인지 아닌지 한눈에 보이게 한다. */
  function kreamDaysSinceCheck() {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(KC.date || ""));
    if (!m) return null;
    var t = kstNow();
    var a = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    var b = Date.UTC(t.y, t.m - 1, t.d);
    var days = Math.round((b - a) / 86400000);
    return isFinite(days) ? days : null;
  }
  /* "2026-12-11 11:55 확인" */
  function kreamCheckedAtText() {
    if (!KC.date) return "확인 시점";
    return KC.date + (KC.time ? " " + KC.time : "") + " 확인";
  }
  /* " · 확인한 지 5일 지난 값" — 오늘이면 빈 문자열 */
  function kreamAgeText() {
    var days = kreamDaysSinceCheck();
    if (days == null || days <= 0) return "";
    return " · 확인한 지 " + days + "일 지난 값";
  }

  var moverGrid = $("#moverGrid");
  var kreamTableBody = $("#kreamTableBody");
  var kreamBoardSub = $("#kreamBoardSub");
  var kreamRelayBadge = $("#kreamRelayBadge");
  var trendStats = $("#trendStats");
  var kreamLiveLink = $("#kreamLiveLink");
  var releaseGrid = $("#releaseGrid");

  var popForm = $("#popForm");
  var popQueryEl = $("#popQuery");
  var popChips = $("#popChips");
  var popLinks = $("#popLinks");
  var popResults = $("#popResults");
  var popRelayStatus = $("#popRelayStatus");
  var popRelaySeq = 0;

  function won(n) {
    if (n == null || isNaN(n)) return "-";
    return Number(n).toLocaleString("ko-KR") + "원";
  }
  function signed(n) {
    if (n == null || isNaN(n)) return "-";
    return (n > 0 ? "+" : n < 0 ? "-" : "") + Math.abs(Number(n)).toLocaleString("ko-KR");
  }
  function pctAbs(n) {
    if (n == null || isNaN(n)) return "";
    return Math.abs(Number(n)).toFixed(1).replace(/\.0$/, "") + "%";
  }
  function pctOf(n) {
    if (n == null || isNaN(n)) return "";
    return (n > 0 ? "+" : n < 0 ? "-" : "") + pctAbs(n);
  }
  function relDirection(m) {
    if (m.dir === "up") return "up";
    if (m.dir === "down") return "down";
    if (m.dir === "flat") return "flat";
    return "na";
  }
  function artFor(item) {
    var c = artClass[item.tag];
    if (c) return c;
    return "art-sar";
  }
  function artGradient(item) {
    if (item.tag === "fur") return "";
    if (item.tag === "classic") return "background:linear-gradient(150deg,hsl(38 32% 89%),hsl(32 26% 80%) 55%,hsl(26 22% 75%))";
    if (item.tag === "ar") return "background:linear-gradient(150deg,hsl(198 60% 90%),hsl(150 42% 88%) 55%,hsl(44 70% 90%))";
    return "background:linear-gradient(150deg,hsl(330 70% 92%),hsl(292 58% 89%) 55%,hsl(258 56% 92%))";
  }
  function relayUrl() {
    try { return localStorage.getItem("pokemoa.relayUrl") || ""; } catch (e) { return ""; }
  }

  /* --------------------------------------------------- 오늘 오른 카드 */
  function renderTrendStats(list) {
    if (!trendStats) return;
    var up = 0, down = 0, flat = 0, na = 0;
    list.forEach(function (m) {
      var d = relDirection(m);
      if (d === "up") up++; else if (d === "down") down++;
      else if (d === "flat") flat++; else na++;
    });
    trendStats.innerHTML =
      '<span class="trend-stat is-up"><b>' + up + '</b>장 상승</span>' +
      '<span class="trend-stat is-down"><b>' + down + '</b>장 하락</span>' +
      '<span class="trend-stat"><b>' + flat + '</b>장 보합</span>' +
      (na ? '<span class="trend-stat"><b>' + na + '</b>장 비교 불가</span>' : "") +
      '<span class="trend-stat is-src">' + escapeHtml((KC.label || "KREAM") + " · " + kreamCheckedAtText() + kreamAgeText()) + "</span>";
  }

  function renderMovers(list) {
    if (!moverGrid) return;
    var rising = list.filter(function (m) { return relDirection(m) === "up"; });
    rising.sort(function (a, b) { return (b.pct || 0) - (a.pct || 0); });
    if (!rising.length) {
      moverGrid.innerHTML = '<p class="mover-empty">지금 확인된 상승 체결이 없습니다. 아래 표에서 오늘 체결 전체를 볼 수 있습니다.</p>';
      return;
    }
    moverGrid.innerHTML = rising.slice(0, 4).map(function (m, i) {
      return '<article class="mover-card">' +
        '<span class="mover-rank">' + (i + 1) + '</span>' +
        '<span class="mover-art ' + artFor(m) + '" data-mark="' + escapeHtml((m.num || "").split("/")[0] || "") + '" style="' + artGradient(m) + '">' +
          '<span class="mover-rarity">' + escapeHtml(m.rarity || "") + '</span>' +
          '<span class="mover-num">' + escapeHtml(m.num || "") + '</span>' +
        '</span>' +
        '<div class="mover-body">' +
          '<div class="mover-top"><strong>' + escapeHtml(m.name) + '</strong>' +
            (m.kreamId ? '<a class="mover-kream" href="' + m.url + '" target="_blank" rel="noopener" data-kream-out="' + m.kreamId + '">KREAM ↗</a>' : '') +
          '</div>' +
          '<div class="mover-price"><b>' + won(m.lastPrice) + '</b>' +
            '<span class="mover-delta is-up">▲ ' + pctAbs(m.pct) + '</span></div>' +
          '<p class="mover-meta">최근 체결 <b>' + escapeHtml(m.lastWhen || "") + '</b>' +
            (m.lastOpt ? " · " + escapeHtml(m.lastOpt) : "") +
            ' · 직전 ' + won(m.prevPrice) + '(' + (m.prevOpt ? escapeHtml(m.prevOpt) + " · " : "") + escapeHtml(m.prevWhen || "") + ')' +
            ' · 누적 ' + (m.trades || 0) + '건</p>' +
          '<p class="mover-note">' + escapeHtml(m.set || "") + ' · ' + escapeHtml(m.model || "") + '</p>' +
          '<button type="button" class="mover-pop" data-pop-num="' + escapeHtml(m.num || "") + '">' + escapeHtml(m.num || "") + ' 팝수 조회 →</button>' +
        '</div>' +
      '</article>';
    }).join("");
    $$("[data-pop-num]", moverGrid).forEach(function (b) {
      b.addEventListener("click", function () {
        showTab("trends");
        if (popQueryEl) popQueryEl.value = b.getAttribute("data-pop-num");
        runPopSearch(b.getAttribute("data-pop-num"), "mover");
        var anchor = $("#popSection");
        if (anchor) setTimeout(function () { anchor.scrollIntoView({ behavior: "smooth", block: "start" }); }, 60);
      });
    });
    $$("[data-kream-out]", moverGrid).forEach(function (a) {
      a.addEventListener("click", function () { trackEvent("kream_outbound", { from: "movers" }); });
    });
  }

  function renderKreamTable(list) {
    if (!kreamTableBody) return;
    var order = list.slice().sort(function (a, b) {
      var rank = { up: 0, flat: 1, down: 2, na: 3 };
      function r(m) {
        var v = rank[relDirection(m)];
        return v == null ? 3 : v;
      }
      var d = r(a) - r(b);
      if (d) return d;
      return Math.abs(b.pct || 0) - Math.abs(a.pct || 0);
    });
    kreamTableBody.innerHTML = order.map(function (m) {
      var dir = relDirection(m);
      var pctCell = dir === "na"
        ? '<span class="kream-na">비교 불가</span>'
        : '<span class="kream-pct is-' + dir + '">' + (dir === "up" ? "▲ " : dir === "down" ? "▼ " : "") + pctAbs(m.pct) + '</span>' +
          (m.diff ? '<small>(' + signed(m.diff) + '원)</small>' : "");
      var pageCell = m.pageDelta
        ? '<span class="kream-page is-' + m.pageDelta.kind + '">' + escapeHtml(m.pageDelta.text) + '</span><small>' + escapeHtml(m.pageDelta.note || "") + '</small>'
        : '<span class="kream-na">표시 없음</span>';
      return '<tr>' +
        '<td><a class="kream-name" href="' + m.url + '" target="_blank" rel="noopener" data-kream-out="' + m.kreamId + '">' + escapeHtml(m.name) + '</a>' +
          '<small class="kream-sub">' + escapeHtml(m.num || "") + ' · ' + escapeHtml(m.model || "") + '</small>' +
          '<small class="kream-m-only">직전 ' + won(m.prevPrice) + ' (' + escapeHtml(m.prevWhen || "") + ') · 누적 ' + (m.trades || 0) + '건</small>' +
          (m.pageDelta ? '<small class="kream-m-only">KREAM 표시 ' + escapeHtml(m.pageDelta.text) + ' · ' + escapeHtml(m.pageDelta.note || "") + '</small>' : "") +
        '</td>' +
        '<td class="num">' + won(m.lastPrice) + '<small>' + (m.lastOpt ? escapeHtml(m.lastOpt) + " · " : "") + escapeHtml(m.lastWhen || "") + '</small></td>' +
        '<td class="num">' + won(m.prevPrice) + '<small>' + (m.prevOpt ? escapeHtml(m.prevOpt) + " · " : "") + escapeHtml(m.prevWhen || "") + '</small></td>' +
        '<td class="num">' + pctCell + '</td>' +
        '<td class="num">' + (m.trades || 0) + '건</td>' +
        '<td>' + pageCell + '</td>' +
      '</tr>';
    }).join("");
    $$("[data-kream-out]", kreamTableBody).forEach(function (a) {
      a.addEventListener("click", function () { trackEvent("kream_outbound", { from: "table" }); });
    });
  }

  function renderKreamNote(list) {
    if (kreamBoardSub) {
      kreamBoardSub.textContent = kreamCheckedAtText() + kreamAgeText() +
        " · 한글판 · 비로그인 공개 내역 · 가격은 옵션별 최근 체결가(수수료·배송비 별도) · " + list.length + "장";
    }
    if (kreamLiveLink && KC.collection) kreamLiveLink.href = KC.collection;
  }

  function applyMovers(list, source) {
    MOVERS = list;
    renderTrendStats(list);
    renderMovers(list);
    renderKreamTable(list);
    renderKreamNote(list);
    /* 구경거리(주목 카드 TOP 5 · 지도 탭 띠)도 같은 값으로 다시 그립니다 (v4.97) */
    renderPriceTop();
    updatePlayStrip();
    if (kreamRelayBadge) {
      kreamRelayBadge.textContent = source === "relay" ? "실시간 확인" : "정적 데이터";
      kreamRelayBadge.className = "chip " + (source === "relay" ? "chip-yellow" : "chip-line");
    }
  }

  var relayMoversTried = false;
  function loadRelayMovers() {
    renderTrendStats(MOVERS);
    renderMovers(MOVERS);
    renderKreamTable(MOVERS);
    renderKreamNote(MOVERS);
    if (relayMoversTried) return;
    relayMoversTried = true;
    trackEvent("trends_view", { cards: MOVERS.length });
    var base = relayUrl();
    if (!base) return;
    var ctrl = new AbortController();
    var timer = setTimeout(function () { ctrl.abort(); }, 6000);
    fetch(base + "/api/kream-movers", { signal: ctrl.signal, mode: "cors", cache: "no-store" })
      .then(function (res) { return res.ok ? res.json() : null; })
      .then(function (payload) {
        if (payload && payload.ok && payload.items && payload.items.length) {
          applyMovers(payload.items, "relay");
          toast("KREAM 시세 " + payload.items.length + "장을 실시간으로 받았습니다.");
        }
      })
      .catch(function () { /* 응답이 없으면 정적 값 그대로 */ })
      .finally(function () { clearTimeout(timer); });
  }

  /* ---------------------------------------------------- 신규 팩 발매 */
  /* 발매 카드의 상태 — 날짜가 지났는데 데이터에 ‘예정’으로 남아 있으면 ‘발매’로 보여 준다(2026-12-08).
     아크릴 카드 홀더 세트(2026-11-20)가 지난 날짜인데도 ‘예정’으로 뜨던 문제를 데이터 수정과 함께
     화면에서도 막는다 — 앞으로 날짜만 고치고 상태를 놓쳐도 지난 일정이 ‘예정’으로 남지 않는다. */
  function releaseState(r) {
    var status = r.status || "";
    var kind = r.kind || "done";
    var date = String(r.date || "");
    if ((status === "예정" || kind === "soon") && /^\d{4}-\d{2}-\d{2}$/.test(date)) {
      var t = kstNow();
      var todayKey = t.y + "-" + pad2(t.m) + "-" + pad2(t.d);
      if (date < todayKey) return { status: "발매", kind: "done" };
    }
    return { status: status, kind: kind };
  }

  function renderReleases() {
    if (!releaseGrid) return;
    var items = D.newReleases || [];
    releaseGrid.innerHTML = items.map(function (r) {
      var st = releaseState(r);
      var chipCls = st.kind === "soon" ? "chip-yellow" : st.kind === "overseas" ? "chip-blue" : "chip-line";
      return '<article class="release-card is-' + (st.kind || "done") + '">' +
        '<div class="release-head"><span class="chip ' + chipCls + '">' + escapeHtml(st.status) + '</span>' +
          '<span class="release-date">' + escapeHtml(r.date) + '</span></div>' +
        '<h3>' + escapeHtml(r.name) + '</h3>' +
        '<p class="release-type">' + escapeHtml(r.type) + '</p>' +
        '<dl class="release-spec">' +
          '<div><dt>정가</dt><dd>' + escapeHtml(r.price) + '</dd></div>' +
          '<div><dt>구성</dt><dd>' + escapeHtml(r.config) + '</dd></div>' +
        '</dl>' +
        '<p class="release-note">' + escapeHtml(r.note || "") + '</p>' +
        '<div class="release-links">' +
          '<a href="' + r.url + '" target="_blank" rel="noopener" data-release-out="official">공식 제품 정보 ↗</a>' +
          (r.store ? '<a href="' + r.store + '" target="_blank" rel="noopener" data-release-out="store">스토어 상품 페이지 ↗</a>' : '') +
        '</div>' +
      '</article>';
    }).join("");
    $$("[data-release-out]", releaseGrid).forEach(function (a) {
      a.addEventListener("click", function () { trackEvent("release_outbound", { kind: a.getAttribute("data-release-out") }); });
    });
  }

  /* ------------------------------------------------------ 팝수 조회 */
  function normNum(raw) {
    var s = String(raw == null ? "" : raw).replace(/\s+/g, "");
    var m = s.match(/(\d{1,4})\/(\d{1,4})/);
    if (!m) return "";
    return parseInt(m[1], 10) + "/" + parseInt(m[2], 10);
  }
  function moverFor(item) {
    for (var i = 0; i < MOVERS.length; i++) {
      if (item.num && normNum(MOVERS[i].num) === normNum(item.num) && MOVERS[i].name === item.name) return MOVERS[i];
    }
    for (var j = 0; j < MOVERS.length; j++) {
      if (item.num && normNum(MOVERS[j].num) === normNum(item.num)) return MOVERS[j];
    }
    return null;
  }
  function popQueryText(item) {
    var parts = [];
    if (item.en) parts.push(item.en);
    else if (item.name) parts.push(item.name);
    if (item.num) parts.push(item.num);
    if (item.set && !item.en) parts.push(item.set);
    return parts.join(" ");
  }
  function priceChartingUrl(item) {
    var base = POP_TOOLS.pricecharting || "https://www.pricecharting.com/search-products?q=";
    var q = item && item.en ? (item.en + " " + (/30th/i.test(item.set || "") ? "30th Celebration" : (item.set || ""))) : (popQueryEl ? popQueryEl.value : "");
    return base + encodeURIComponent(q.trim()) + "&type=prices";
  }
  function copyText(text) {
    var value = String(text || "");
    if (!value) return Promise.resolve(false);
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(value).then(function () { return true; }).catch(function () { return legacyCopy(value); });
    }
    return Promise.resolve(legacyCopy(value));
  }
  function legacyCopy(value) {
    try {
      var ta = document.createElement("textarea");
      ta.value = value;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      var ok = document.execCommand("copy");
      document.body.removeChild(ta);
      return ok;
    } catch (e) { return false; }
  }
  function openExternal(url) {
    var w = window.open(url, "_blank", "noopener");
    if (w) w.opener = null;
  }

  function popMatches(raw) {
    var q = String(raw || "").trim();
    var out = { items: [], range: null, query: q };
    if (!q) return out;
    var num = normNum(q);
    var seen = {};
    function push(item) {
      var key = (item.set || "") + "|" + item.name + "|" + (item.num || "");
      if (seen[key]) return;
      seen[key] = 1;
      out.items.push(item);
    }
    if (num) {
      CARD_NUMBERS.forEach(function (c) { if (normNum(c.num) === num) push(c); });
      SETS.forEach(function (s) {
        (s.cards || []).forEach(function (c) {
          if (c.num && normNum(c.num) === num) {
            push({ name: c.name, num: c.num, rarity: c.rarity, tag: c.tag, set: s.short, note: c.note });
          }
        });
      });
      if (!out.items.length) {
        var parts = num.split("/");
        var no = parseInt(parts[0], 10), total = parseInt(parts[1], 10);
        CARD_RANGES.forEach(function (r) {
          if (r.total === total && no >= r.from && no <= r.to) {
            out.range = { set: r.set, label: r.label, note: r.note, num: no + "/" + total };
          }
        });
      }
      return out;
    }
    var needle = q.toLowerCase();
    CARD_NUMBERS.forEach(function (c) {
      if (String(c.name).toLowerCase().indexOf(needle) >= 0 || String(c.en || "").toLowerCase().indexOf(needle) >= 0) push(c);
    });
    SETS.forEach(function (s) {
      (s.cards || []).forEach(function (c) {
        if (String(c.name).toLowerCase().indexOf(needle) >= 0) {
          push({ name: c.name, num: c.num, rarity: c.rarity, tag: c.tag, set: s.short, note: c.note });
        }
      });
    });
    return out;
  }

  /* ------------------------------------------------------ 팝수 조회 */
  /* 등급 회사를 먼저 고르고 인증서·카드 번호를 넣으면, 번호를 복사해 그 회사의
     공식 인증서/팝 리포트 페이지로 넘긴다. 팝수를 이 사이트에 저장하지 않는다. */
  var POP_COMPANIES = {
    psa: {
      label: "PSA",
      cert: "https://www.psacard.com/cert/",
      report: "https://www.psacard.com/pop",
      reportLabel: "PSA 팝 리포트 검색",
      hint: "PSA 인증서 번호(8~9자리)를 넣으면 인증서 조회, 카드 번호(예: 127/103)를 넣으면 팝 리포트 검색으로 갑니다."
    },
    cgc: {
      label: "CGC",
      cert: "https://www.cgccards.com/certlookup/?certNumber=",
      report: "https://www.cgccards.com/population-report/",
      reportLabel: "CGC 팝 리포트",
      hint: "CGC 인증서 번호를 넣으면 인증서 조회, 카드 번호를 넣으면 팝 리포트로 갑니다."
    },
    brg: {
      label: "BRG",
      cert: "",
      report: "https://break.co.kr/pop-report",
      reportLabel: "BRG 팝 리포트",
      hint: "BRG는 인증서 번호 대신 카드 이름·번호로 팝 리포트를 찾습니다. 번호를 복사해 붙여넣으세요."
    },
    bgs: {
      label: "BGS",
      cert: "https://www.beckett.com/grading/card-lookup?certNum=",
      report: "https://www.beckett.com/grading/pop-report",
      reportLabel: "BGS 팝 리포트",
      hint: "BGS(Beckett) 인증서 번호를 넣으면 등급카드 조회, 카드 번호를 넣으면 팝 리포트로 갑니다."
    }
  };
  var popCompanyEl = $("#popCompany");
  var popHintEl = $("#popHint");
  var popQueryLabel = $("#popQueryLabel");
  var popCompany = "psa";

  function popCompanyInfo() {
    return POP_COMPANIES[popCompany] || POP_COMPANIES.psa;
  }
  function isCertNumber(raw) {
    return /^\d{7,}$/.test(String(raw || "").replace(/[\s-]/g, ""));
  }
  function popTargetUrl(raw) {
    var info = popCompanyInfo();
    var q = String(raw || "").trim();
    if (!q) return info.report;
    if (isCertNumber(q) && info.cert) return info.cert + encodeURIComponent(q.replace(/[\s-]/g, ""));
    return info.report;
  }
  function renderPopCompany() {
    var info = popCompanyInfo();
    if (popHintEl) popHintEl.textContent = info.hint;
    if (popQueryLabel) {
      popQueryLabel.textContent = info.cert
        ? info.label + " 인증서 번호 또는 카드 번호"
        : info.label + " 카드 번호 (인증서 번호 없음)";
    }
    if (popQueryEl) popQueryEl.placeholder = info.cert ? "인증서 번호 또는 카드 번호" : "카드 번호 (예: 127/103)";
    if (popCompanyEl) {
      $$(".pop-company-btn", popCompanyEl).forEach(function (b) {
        var on = b.getAttribute("data-company") === popCompany;
        b.classList.toggle("is-active", on);
        b.setAttribute("aria-checked", on ? "true" : "false");
      });
    }
    renderPopLinks({ query: popQueryEl ? popQueryEl.value : "", items: [] });
    renderPopResults({ query: popQueryEl ? popQueryEl.value : "", items: [] });
  }
  function renderPopLinks() {
    if (!popLinks) return;
    var info = popCompanyInfo();
    var q = popQueryEl ? popQueryEl.value.trim() : "";
    var certHref = popTargetUrl(q);
    popLinks.innerHTML =
      (info.cert && isCertNumber(q)
        ? '<a class="pop-link" href="' + certHref + '" target="_blank" rel="noopener" data-pop-tool="cert"><b>' + info.label + ' 인증서 조회</b><small>인증서 번호로 등급카드 확인</small></a>'
        : info.cert
          ? '<a class="pop-link" href="' + info.cert.replace(/[?].*$/, '') + '" target="_blank" rel="noopener" data-pop-tool="cert"><b>' + info.label + ' 인증서 조회</b><small>인증서 번호를 넣으면 바로 열립니다</small></a>'
          : '') +
      '<a class="pop-link" href="' + info.report + '" target="_blank" rel="noopener" data-pop-tool="report"><b>' + info.reportLabel + '</b><small>공식 사이트에서 팝수 확인</small></a>';
    $$("[data-pop-tool]", popLinks).forEach(function (el) {
      el.addEventListener("click", function () {
        trackEvent("pop_outbound", { tool: el.getAttribute("data-pop-tool"), company: popCompany });
      });
    });
  }
  function renderPopResults(context) {
    if (!popResults) return;
    var q = context && context.query ? context.query : "";
    if (!q) {
      popResults.innerHTML = '<p class="pop-empty">회사를 고르고 등급카드 넘버를 넣으면, 번호를 복사해 공식 팝 리포트·인증서 조회로 넘겨 드립니다.</p>';
      return;
    }
    var items = (context.items || []).slice(0, 4);
    var head = '<p class="pop-query-line"><b>' + escapeHtml(popCompanyInfo().label) + '</b> · ' + escapeHtml(q) +
      (isCertNumber(q) ? ' <span class="pop-kind">인증서 번호</span>' : ' <span class="pop-kind">카드 번호</span>') + '</p>';
    if (items.length) {
      popResults.innerHTML = head + items.map(function (item) {
        return '<div class="pop-match"><span class="pop-match-name">' + escapeHtml(item.name) + '</span>' +
          '<span class="pop-match-meta">' + escapeHtml(item.set || "") + (item.num ? ' · ' + escapeHtml(item.num) : '') +
          (item.rarity ? ' · ' + escapeHtml(item.rarity) : '') + '</span></div>';
      }).join("");
    } else if (context.range) {
      popResults.innerHTML = head + '<p class="pop-empty">' + escapeHtml(context.range.label) + ' 구간의 카드 번호입니다. ' + escapeHtml(context.range.note) + '</p>';
    } else {
      popResults.innerHTML = head + '<p class="pop-empty">사이트 도감에는 없는 번호입니다. 위 공식 조회 페이지에서 확인하세요.</p>';
    }
  }
  function renderPopRelay(payload, context) {
    if (!popRelayStatus) return;
    if (!payload) {
      /* v2.1 — 중계의 /api/pop 은 아직 준비되지 않았습니다(501). ‘실시간 팝수 조회’를 약속하지 않고
         공식 사이트로 넘기는 안내만 짧게 보여 줍니다. */
      popRelayStatus.textContent = "팝수는 각 등급사 공식 페이지에서 확인합니다. 번호를 복사해 열어 드립니다.";
      return;
    }
    var rows = payload.items || payload.results || [];
    if (!payload.ok || !rows.length) {
      popRelayStatus.textContent = "실시간 팝수 응답이 없습니다. 공식 조회 페이지로 확인해 주세요.";
      return;
    }
    popRelayStatus.innerHTML = '<span class="pop-relay-title">실시간 팝수 · ' + escapeHtml(context.query) + '</span>' +
      rows.map(function (r) {
        return '<span class="pop-relay-row"><b>' + escapeHtml(r.name || r.label || "") + '</b> ' +
          (r.psa10 != null ? 'PSA 10 ' + r.psa10 + '장' : '') +
          (r.psaTotal != null ? ' / PSA 전체 ' + r.psaTotal + '장' : '') +
          (r.brg10 != null ? ' · BRG 10 ' + r.brg10 + '장' : '') +
          (r.brgTotal != null ? ' / BRG 전체 ' + r.brgTotal + '장' : '') + '</span>';
      }).join("");
  }
  function runPopSearch(raw, from) {
    var value = String(raw || "").trim();
    var context = popMatches(value);
    context.query = value;
    renderPopLinks(context);
    renderPopResults(context);
    trackEvent("pop_search", { from: from || "form", company: popCompany, has_result: context.items.length ? 1 : 0 });
    if (!value) {
      toast("등급카드 넘버를 먼저 넣어 주세요.");
      return;
    }
    var url = popTargetUrl(value);
    copyText(value).then(function (ok) {
      openExternal(url);
      toast(ok
        ? "\u201c" + value + "\u201d를 복사하고 " + popCompanyInfo().label + " 조회 페이지를 열었습니다."
        : "조회 페이지를 열었습니다. 검색창에 \u201c" + value + "\u201d를 붙여넣으세요.");
    });
    /* 실시간 팝수 중계(/api/pop)는 아직 준비 중이라 부르지 않습니다 — 헛요청·오류 문구를 남기지 않는다. */
    renderPopRelay(null, context);
  }

  function initPop() {
    if (!popForm) return;
    if (popCompanyEl) {
      $$(".pop-company-btn", popCompanyEl).forEach(function (b) {
        b.addEventListener("click", function () {
          popCompany = b.getAttribute("data-company") || "psa";
          renderPopCompany();
        });
      });
    }
    popForm.addEventListener("submit", function (e) {
      e.preventDefault();
      runPopSearch(popQueryEl ? popQueryEl.value : "", "form");
    });
    renderPopCompany();
    renderPopRelay(null, { query: "" });
  }

  /* --------------------------------------- 실시간 환율 위젯 (USD · JPY) */
  /* 무료 공개 환율 API 를 그대로 호출한다. 값을 지어내지 않고, 실패하면 실패했다고 적는다.
     ① open.er-api.com (CORS 허용) ② 실패하면 jsDelivr currency-api 로 한 번 더 시도. */
  var fxUsdEl = $("#fxUsd");
  var fxJpyEl = $("#fxJpy");
  var fxSrcEl = $("#fxSrc");
  var fxNoteEl = $("#fxNote");
  var fxRefreshEl = $("#fxRefresh");
  var fxCardEls = $$("#fxWidget .fx-card");
  var FX_CACHE_KEY = "pokemoa.fx.v1";
  var FX_TTL = 10 * 60 * 1000;   /* 10분 캐시 — 새로고침을 누르면 즉시 다시 받는다 */

  function fxNum(n, digits) {
    if (!isFinite(n)) return "-";
    var fixed = Math.abs(n) >= 100 ? n.toFixed(digits == null ? 2 : digits) : n.toFixed(2);
    var parts = fixed.split(".");
    parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ",");
    return parts.join(".");
  }
  function fxClock(ms) {
    var d = new Date(ms);
    if (isNaN(d.getTime())) return "";
    var p = function (v) { return String(v).padStart(2, "0"); };
    return p(d.getMonth() + 1) + "-" + p(d.getDate()) + " " + p(d.getHours()) + ":" + p(d.getMinutes());
  }
  function fxPaint(data) {
    var usd = data && Number(data.usdKrw);
    var jpy100 = data && Number(data.jpy100);
    if (!isFinite(usd) || !isFinite(jpy100) || usd <= 0 || jpy100 <= 0) { fxFail(); return; }
    if (fxUsdEl) fxUsdEl.textContent = fxNum(usd, 2) + "원";
    if (fxJpyEl) fxJpyEl.textContent = fxNum(jpy100, 1) + "원";
    fxCardEls.forEach(function (c) { c.classList.remove("is-error"); });
    if (fxSrcEl) fxSrcEl.textContent = "기준 " + fxClock(data.at) + " · " + (data.source || "공개 환율 API");
    if (fxNoteEl) {
      fxNoteEl.classList.remove("is-warn");
      fxNoteEl.textContent = "해외 시세(PSA·eBay·SNKRDUNK)를 원화로 환산할 때 참고하세요. 10분마다 새로 받습니다.";
    }
    fxCalcSetRates(data);
  }
  function fxFail(msg) {
    if (fxUsdEl) fxUsdEl.textContent = "불러오지 못함";
    if (fxJpyEl) fxJpyEl.textContent = "불러오지 못함";
    fxCardEls.forEach(function (c) { c.classList.add("is-error"); });
    if (fxSrcEl) fxSrcEl.textContent = "환율 조회 실패";
    if (fxNoteEl) {
      fxNoteEl.classList.add("is-warn");
      fxNoteEl.textContent = msg || "환율을 불러오지 못했습니다. 잠시 후 '새로고침'을 눌러 주세요.";
    }
    fxCalcSetRates(null);
  }
  function fxFromCache(force) {
    if (force) return null;
    try {
      var raw = sessionStorage.getItem(FX_CACHE_KEY);
      if (!raw) return null;
      var d = JSON.parse(raw);
      if (!d || !d.at || Date.now() - d.at > FX_TTL) return null;
      return d;
    } catch (e) { return null; }
  }
  function fxSave(data) {
    try { sessionStorage.setItem(FX_CACHE_KEY, JSON.stringify(data)); } catch (e) {}
  }
  function fxFetch(force) {
    var cached = fxFromCache(force);
    if (cached) { fxPaint(cached); return; }
    if (fxSrcEl) fxSrcEl.textContent = "불러오는 중…";
    var ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
    var timer = ctrl ? setTimeout(function () { ctrl.abort(); }, 12000) : null;
    var opts = { cache: "no-store" };
    if (ctrl) opts.signal = ctrl.signal;
    fetch("https://open.er-api.com/v6/latest/USD", opts)
      .then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
      .then(function (d) {
        var rates = (d && d.rates) || {};
        var usd = Number(rates.KRW);
        var jpy = Number(rates.JPY);
        if (!isFinite(usd) || !isFinite(jpy) || jpy <= 0) throw new Error("rates-missing");
        var at = Number(d && d.time_last_update_unix) ? Number(d.time_last_update_unix) * 1000 : Date.now();
        var data = { usdKrw: usd, jpy100: (usd / jpy) * 100, at: at, source: "open.er-api.com" };
        fxSave(data);
        fxPaint(data);
      })
      .catch(function () {
        if (timer) clearTimeout(timer);
        /* 대체 소스 — jsDelivr currency-api */
        return fetch("https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/usd.json", { cache: "no-store" })
          .then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
          .then(function (d) {
            var u = (d && d.usd) || {};
            var usd = Number(u.krw);
            var jpy = Number(u.jpy);
            if (!isFinite(usd) || !isFinite(jpy) || jpy <= 0) throw new Error("rates-missing");
            var at = d && d.date ? new Date(d.date + "T00:00:00Z").getTime() : Date.now();
            var data = { usdKrw: usd, jpy100: (usd / jpy) * 100, at: at, source: "currency-api" };
            fxSave(data);
            fxPaint(data);
          });
      })
      .catch(function () { fxFail(); })
      .finally(function () { if (timer) clearTimeout(timer); });
  }
  function initFx() {
    if (!fxUsdEl && !fxJpyEl) return;
    fxFetch(false);
    if (fxRefreshEl) {
      fxRefreshEl.addEventListener("click", function () {
        fxRefreshEl.disabled = true;
        fxFetch(true);
        setTimeout(function () { fxRefreshEl.disabled = false; }, 1200);
      });
    }
  }

  /* ------------------------ 해외직구 카드값 원화 · 관부가세 계산기 */
  /* 위 환율 위젯이 받은 USD/KRW · 100JPY/KRW 를 그대로 쓴다. 환율을 못 받으면 계산하지 않고 그렇다고 적는다.
     · 면세 판정은 '물품가격(국제배송비 제외)'을 미화로 환산해 일본 $150 / 미국 $200 과 비교한다.
     · 한도를 넘으면 과세가격(상품가 + 국제배송비) 전체에 관세 8%(원산지 인정 시 0%) + 부가세 10% 를 더한다.
     · 실제 통관은 관세청 고시환율·HS코드에 따라 다르므로 화면에도 '참고용'이라고 적는다. */
  var FX_FREE_LIMIT = { JPY: 150, USD: 200 };
  var FX_CALC_CUR = { JPY: { unit: "엔", toKrw: function (v, r) { return v * r.jpy100 / 100; },
    toUsd: function (v, r) { return v * r.jpy100 / (100 * r.usdKrw); } },
    USD: { unit: "$", toKrw: function (v, r) { return v * r.usdKrw; },
    toUsd: function (v) { return v; } } };
  var FX_CALC_HINT = {
    JPY: "일본 직구는 물품가 <b>$150 이하</b>까지 면세입니다. 한도를 넘으면 카드값과 배송비 전체에 관세·부가세가 붙습니다.",
    USD: "미국 직구는 물품가 <b>$200 이하</b>까지 면세(목록통관)입니다. 한미 FTA 원산지가 인정되면 관세율을 0%로 고르세요."
  };
  var fxCalcRateEl = $("#fxCalcRate");
  var fxCalcOutEl = $("#fxCalcOut");
  var fxCalcHintEl = $("#fxCalcHint");
  var fxPriceEl = $("#fxPrice");
  var fxShipEl = $("#fxShip");
  var fxDutyEl = $("#fxDutyRate");
  var fxPriceLabelEl = $("#fxPriceLabel");
  var fxShipLabelEl = $("#fxShipLabel");
  var fxCurBtns = $$("[data-fxcur]");
  var fxCalcCur = "JPY";
  var fxCalcRates = null;
  var fxCalcFailed = false;

  function fxParseNum(v) {
    var m = String(v == null ? "" : v).replace(/,/g, "").match(/\d+(\.\d+)?/);
    return m ? Number(m[0]) : 0;
  }
  function fxWon(n) {
    if (!isFinite(n) || n <= 0) return "0원";
    return Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",") + "원";
  }
  function fxUsd(n) {
    return "$" + fxNum(n, 2);
  }
  function fxCalcCurSet(cur) {
    if (!FX_CALC_CUR[cur]) return;
    fxCalcCur = cur;
    fxCurBtns.forEach(function (b) {
      var on = b.getAttribute("data-fxcur") === cur;
      b.classList.toggle("is-active", on);
      b.setAttribute("aria-pressed", on ? "true" : "false");
    });
    var unit = FX_CALC_CUR[cur].unit;
    if (fxPriceLabelEl) fxPriceLabelEl.textContent = "카드 가격 (" + unit + ")";
    if (fxShipLabelEl) fxShipLabelEl.textContent = "국제 배송비 (" + unit + ", 선택)";
    if (fxPriceEl) fxPriceEl.setAttribute("placeholder", cur === "JPY" ? "예: 25,000" : "예: 180");
    if (fxCalcHintEl) fxCalcHintEl.innerHTML = FX_CALC_HINT[cur];
    fxCalcRender();
  }
  function fxCalcRender() {
    if (!fxCalcOutEl) return;
    var price = fxParseNum(fxPriceEl && fxPriceEl.value);
    var ship = fxParseNum(fxShipEl && fxShipEl.value);
    if (!fxCalcRates) {
      fxCalcOutEl.innerHTML = fxCalcFailed
        ? '<p class="fx-calc-empty">환율을 불러오지 못해 계산할 수 없습니다. 위 <b>새로고침</b>을 한 번 눌러 주세요.</p>'
        : '<p class="fx-calc-empty">환율을 불러오는 중입니다… 금액을 넣어두면 환율이 도착하는 대로 바로 계산됩니다.</p>';
      return;
    }
    if (!(price > 0)) {
      fxCalcOutEl.innerHTML = '<p class="fx-calc-empty">카드 가격을 넣으면 원화 금액과 관부가세를 바로 계산합니다.</p>';
      return;
    }
    var conv = FX_CALC_CUR[fxCalcCur];
    var priceKrw = conv.toKrw(price, fxCalcRates);
    var shipKrw = ship > 0 ? conv.toKrw(ship, fxCalcRates) : 0;
    var priceUsd = conv.toUsd(price, fxCalcRates);
    var limit = FX_FREE_LIMIT[fxCalcCur];
    var taxed = priceUsd > limit + 1e-9;
    var taxable = priceKrw + shipKrw;
    var dutyRate = fxDutyEl ? Number(fxDutyEl.value) : 0.08;
    if (!isFinite(dutyRate) || dutyRate < 0) dutyRate = 0.08;
    var duty = taxed ? taxable * dutyRate : 0;
    var vat = taxed ? (taxable + duty) * 0.1 : 0;
    var total = taxable + duty + vat;
    var pctLabel = Math.round(dutyRate * 1000) / 10;

    var verdict = taxed
      ? '<div class="fx-verdict is-taxed">한도 초과 · 과세 대상<small>물품가 ' + fxUsd(priceUsd) + ' · 한도 ' + fxUsd(limit) + ' 초과 ' + fxUsd(priceUsd - limit) + '</small></div>'
      : '<div class="fx-verdict is-free">면세 한도 안 · 관세·부가세 0원<small>물품가 ' + fxUsd(priceUsd) + ' · 한도 ' + fxUsd(limit) + ' 이하</small></div>';

    var rows = '';
    rows += '<div class="fx-row"><span class="fx-row-label">상품가</span><span class="fx-row-val">' + fxWon(priceKrw) + '</span></div>';
    rows += '<div class="fx-row"><span class="fx-row-label">국제 배송비</span><span class="fx-row-val">' + fxWon(shipKrw) + '</span></div>';
    rows += '<div class="fx-row is-sum"><span class="fx-row-label">원화 카드값 (상품 + 배송)</span><span class="fx-row-val">' + fxWon(taxable) + '</span></div>';
    rows += '<div class="fx-row' + (taxed ? '' : ' is-zero') + '"><span class="fx-row-label">예상 관세 (' + pctLabel + '%)</span><span class="fx-row-val">' + (taxed ? fxWon(duty) : '0원 (면세)') + '</span></div>';
    if (taxed) rows += '<div class="fx-row is-sub"><span class="fx-row-label">과세가격 × ' + pctLabel + '%</span><span class="fx-row-val">' + fxWon(taxable) + '</span></div>';
    rows += '<div class="fx-row' + (taxed ? '' : ' is-zero') + '"><span class="fx-row-label">예상 부가세 (10%)</span><span class="fx-row-val">' + (taxed ? fxWon(vat) : '0원 (면세)') + '</span></div>';
    if (taxed) rows += '<div class="fx-row is-sub"><span class="fx-row-label">(과세가격 + 관세) × 10%</span><span class="fx-row-val">' + fxWon(taxable + duty) + '</span></div>';

    fxCalcOutEl.innerHTML = verdict + '<div class="fx-out-rows">' + rows + '</div>' +
      '<div class="fx-total"><span class="fx-total-label">최종 예상 총액</span><span class="fx-total-val">' + fxWon(total) + '</span></div>';
  }
  function fxCalcSetRates(data) {
    var usd = data && Number(data.usdKrw);
    var jpy100 = data && Number(data.jpy100);
    if (isFinite(usd) && isFinite(jpy100) && usd > 0 && jpy100 > 0) {
      fxCalcRates = { usdKrw: usd, jpy100: jpy100 };
      fxCalcFailed = false;
      if (fxCalcRateEl) {
        fxCalcRateEl.classList.remove("is-warn");
        fxCalcRateEl.textContent = "적용 환율 1 USD = " + fxNum(usd, 2) + "원 · 100 JPY = " + fxNum(jpy100, 1) + "원";
      }
    } else {
      fxCalcRates = null;
      fxCalcFailed = true;
      if (fxCalcRateEl) {
        fxCalcRateEl.classList.add("is-warn");
        fxCalcRateEl.textContent = "환율 조회 실패";
      }
    }
    fxCalcRender();
  }
  function initFxCalc() {
    if (!fxCalcOutEl) return;
    fxCalcFailed = false;
    fxCalcCurSet("JPY");
    fxCurBtns.forEach(function (b) {
      b.addEventListener("click", function () {
        fxCalcCurSet(b.getAttribute("data-fxcur"));
        trackEvent("fx_calc", { currency: fxCalcCur, duty_rate: fxDutyEl ? fxDutyEl.value : "" });
      });
    });
    [fxPriceEl, fxShipEl].forEach(function (el) {
      if (!el) return;
      el.addEventListener("input", fxCalcRender);
      el.addEventListener("change", fxCalcRender);
    });
    if (fxDutyEl) {
      fxDutyEl.addEventListener("change", function () {
        fxCalcRender();
        trackEvent("fx_calc", { currency: fxCalcCur, duty_rate: fxDutyEl.value });
      });
    }
  }

  /* --------------- 시세·거래가 바로가기 (PSA · 크림 · 스니커덩크 · 130point · PriceCharting · eBay) */
  /* 검색창은 두지 않는다. 각 버튼의 주소는 index.html 의 href 에 있고(사이트별 포켓몬 카드 화면으로 바로 이동),
     여기서는 클릭 통계만 남긴다. 이 사이트는 어떤 결제 화면도 열지 않는다. */
  function initMarketTools() {
    $$("[data-market]").forEach(function (a) {
      a.addEventListener("click", function () { trackEvent("market_lookup", { target: a.getAttribute("data-market") }); });
    });
  }
  function jumpToMarket() {
    var navBtn = document.querySelector('.main-nav [data-tab="guide"]') || document.querySelector('[data-tab="guide"]');
    if (navBtn) navBtn.click();
    var target = document.getElementById("marketTools");
    if (target) {
      setTimeout(function () {
        target.scrollIntoView({ block: "start", behavior: "smooth" });
      }, 120);
    }
  }
  var popToMarketEl = $("#popToMarket");
  if (popToMarketEl) popToMarketEl.addEventListener("click", jumpToMarket);

  /* ------------------------------------------- 세트별 정가·리셀 검색 */
  var setSearchForm = $("#setSearchForm");
  var setSearchEl = $("#setSearch");
  var setSearchResult = $("#setSearchResult");
  var BUNJANG_SEARCH = "https://m.bunjang.co.kr/search/products?q=";

  function setResellLinks(s) {
    var kw = (s.short || s.name || "") + " 박스";
    var kream = "https://kream.co.kr/search?keyword=" + encodeURIComponent(kw);
    var bunjang = BUNJANG_SEARCH + encodeURIComponent(kw);
    var pc = (POP_TOOLS.pricecharting || "https://www.pricecharting.com/search-products?q=") +
      encodeURIComponent(s.short || s.name || "") + "&type=prices";
    return '<div class="set-resell-links">' +
      '<a href="' + kream + '" target="_blank" rel="noopener">KREAM 리셀 ↗</a>' +
      '<a href="' + bunjang + '" target="_blank" rel="noopener">번개장터 ↗</a>' +
      '<a href="' + pc + '" target="_blank" rel="noopener">PriceCharting ↗</a>' +
      '</div>';
  }
  function renderSetSearch(raw) {
    if (!setSearchResult) return;
    var q = String(raw || "").trim().toLowerCase();
    if (!q) {
      setSearchResult.innerHTML = "";
      return;
    }
    var hits = SETS.filter(function (s) {
      return (String(s.short) + " " + String(s.name) + " " + String(s.code) + " " + String(s.series)).toLowerCase().indexOf(q) >= 0;
    }).slice(0, 6);
    if (!hits.length) {
      setSearchResult.innerHTML = '<p class="set-search-empty">\u201c' + escapeHtml(raw) + '\u201d에 맞는 세트가 없습니다. 세트 이름 일부(예: 어비스, 블랙)로 다시 검색해 보세요.</p>';
      return;
    }
    setSearchResult.innerHTML = hits.map(function (s) {
      var box = s.boxPrice ? won(s.boxPrice) : "-";
      var pack = s.packPrice ? won(s.packPrice) : "-";
      return '<article class="set-search-card">' +
        '<div class="ssc-head"><span class="ssc-code">' + escapeHtml(s.code || "") + ' · ' + escapeHtml(s.series || "") + '</span>' +
          '<h3>' + escapeHtml(s.short || s.name) + '</h3></div>' +
        '<dl class="ssc-grid">' +
          '<div><dt>공식 정가</dt><dd>' + pack + ' / 1박스 ' + box + '</dd></div>' +
          '<div><dt>구성</dt><dd>1팩 ' + escapeHtml(String(s.cardsPerPack || "-")) + '장 · 1박스 ' + escapeHtml(String(s.packsPerBox || "-")) + '팩</dd></div>' +
          '<div><dt>발매일</dt><dd>' + escapeHtml(s.release || "-") + '</dd></div>' +
        '</dl>' +
        setResellLinks(s) +
        '<div class="ssc-actions"><button type="button" class="btn btn-ghost btn-sm" data-set-open="' + escapeHtml(s.id) + '">이 세트 도감·정가 비교 보기</button></div>' +
      '</article>';
    }).join("");
    $$("[data-set-open]", setSearchResult).forEach(function (b) {
      b.addEventListener("click", function () {
        selectSet(b.getAttribute("data-set-open"));
        var target = document.getElementById("setSummary");
        if (target && target.scrollIntoView) target.scrollIntoView({ block: "start", behavior: "smooth" });
      });
    });
  }
  function initSetSearch() {
    if (!setSearchForm) return;
    setSearchForm.addEventListener("submit", function (e) {
      e.preventDefault();
      renderSetSearch(setSearchEl ? setSearchEl.value : "");
      trackEvent("set_search", { q_len: (setSearchEl && setSearchEl.value || "").trim().length });
    });
  }

  /* -------------------------- 일정·소식 탭 (대분류 3개 + 카드 소분류 2개) */
  function initSubTabs() {
    var mainBtns = $$(".sub-tabs-main .sub-tab");
    var innerBtns = $$(".sub-tabs-inner .sub-tab");
    if (!mainBtns.length) return;

    var MAIN_PANELS = { card: "subtabCard", go: "subtabGo", collab: "subtabCollab" };
    var INNER_PANELS = { news: "subtabNews", cal: "subtabCal" };
    var SUB_PAGE_TITLES = {
      card: "카드 일정·소식", go: "포켓몬 GO 일정·소식", collab: "공식 콜라보",
      news: "카드 뉴스·소식", cal: "발매·재입고 일정"
    };
    var state = { main: "card", inner: "news" };

    function setPressed(btns, attr, activeKey) {
      btns.forEach(function (b) {
        var on = b.getAttribute(attr) === activeKey;
        b.classList.toggle("is-active", on);
        b.setAttribute("aria-selected", on ? "true" : "false");
      });
    }

    function apply() {
      setPressed(mainBtns, "data-subtab", state.main);
      setPressed(innerBtns, "data-subtab2", state.inner);
      Object.keys(MAIN_PANELS).forEach(function (key) {
        var panel = document.getElementById(MAIN_PANELS[key]);
        if (panel) panel.hidden = key !== state.main;
      });
      Object.keys(INNER_PANELS).forEach(function (key) {
        var panel = document.getElementById(INNER_PANELS[key]);
        if (panel) panel.hidden = key !== state.inner;
      });
    }

    mainBtns.forEach(function (b) {
      b.addEventListener("click", function () {
        state.main = b.getAttribute("data-subtab") || "card";
        apply();
        trackEvent("schedule_subtab", { tab: state.main });
        trackPageView("/#schedule/" + state.main,
          (SUB_PAGE_TITLES[state.main] || state.main) + " | 포켓몬카드모아");
      });
    });

    innerBtns.forEach(function (b) {
      b.addEventListener("click", function () {
        state.inner = b.getAttribute("data-subtab2") || "news";
        apply();
        trackEvent("schedule_subtab", { tab: state.inner });
        trackPageView("/#schedule/" + state.main + "/" + state.inner,
          (SUB_PAGE_TITLES[state.inner] || state.inner) + " | 포켓몬카드모아");
      });
    });

    apply();
    /* v4.86 — 어드민에서 끈 섹션만 있는 하위 탭 버튼은 함께 숨깁니다 */
    if (typeof syncSubtabVisibility === "function") syncSubtabVisibility();

    /* 이번 주 일정 띠(week-badge.js)가 「포켓몬 GO」·「공식 콜라보」 칸을 바로 열 수 있게 창구를 둡니다. */
    window.PokeMoaScheduleTabs = {
      open: function (main, inner) {
        if (main && MAIN_PANELS[main]) state.main = main;
        if (inner && INNER_PANELS[inner]) state.inner = inner;
        apply();
      }
    };

    /* 주소의 #issues · #releases 로 들어오면 카드 대분류의 해당 칸을 연다. */
    var hash = (location.hash || "").replace("#", "");
    if (hash === "releases") {
      state.main = "card";
      state.inner = "cal";
      apply();
    } else if (hash === "issues" || hash === "collabs" || hash === "pokemongo") {
      state.main = hash === "collabs" ? "collab" : hash === "pokemongo" ? "go" : "card";
      state.inner = "news";
      apply();
    }
  }

  /* ---------------------------------------------- 하위 탭 비우기 방지 (v4.86)
     어드민(모아 어드민 ② 탭 안 섹션)에서 「포켓몬 GO」·「공식 콜라보」 섹션을 끄면
     그 섹션만 들어 있는 하위 탭이 빈 채로 남습니다. 그런 하위 탭은 버튼을 함께 숨기고,
     보고 있던 탭이 비면 남은 첫 탭으로 옮깁니다. 섹션을 다시 켜면 버튼도 다시 나옵니다
     (매번 현재 상태로 다시 계산하므로 어느 방향이든 안전). */
  var SUBTAB_PAIRS = [
    ["subtabBtnGo", "subtabGo"],
    ["subtabBtnCollab", "subtabCollab"],
    ["subtabBtnNews", "subtabNews"],
    ["subtabBtnCal", "subtabCal"]
  ];
  function syncSubtabVisibility() {
    SUBTAB_PAIRS.forEach(function (pair) {
      var btn = document.getElementById(pair[0]);
      var panel = document.getElementById(pair[1]);
      if (!btn || !panel) return;
      var sections = panel.querySelectorAll("[data-section]");
      var empty = sections.length > 0;
      for (var i = 0; i < sections.length; i++) {
        if (!sections[i].classList.contains("moa-hidden-by-config")) { empty = false; break; }
      }
      btn.hidden = empty;
      if (empty && btn.classList.contains("is-active") && window.PokeMoaScheduleTabs) {
        window.PokeMoaScheduleTabs.open("card");
      }
    });
  }
  document.addEventListener("moa:site-config-applied", syncSubtabVisibility);
  document.addEventListener("moa:preview-applied", syncSubtabVisibility);

  /* ------------------------------------------------- 기준일 자동 표시 (v4.61)
     「데이터 기준일 2026-11-17」처럼 화면에 박혀 있던 날짜를 없앱니다.
       ① 푸터·헤더의 기준일 배지(footerDataDate·headerDate)는 오늘(KST) 날짜로 그립니다.
       ② 기준 시점이 꼭 필요한 곳(도감·시세 비교)은 데이터의 실제 확인일(SITE.kreamCheckedAt)을 씁니다.
       ③ 모아 어드민(원격 설정) 문구에 옛 날짜가 남아 있어도 화면에는 ISO 날짜를 그대로 내보내지 않습니다.
     KST 는 브라우저 시간대와 무관하게 UTC+9 로 계산합니다(kstNow). */
  function fmtYmd(t) { return t.y + "-" + pad2(t.m) + "-" + pad2(t.d); }
  function fmtMd(t) { return pad2(t.m) + "-" + pad2(t.d); }

  /* "2026-11-17" → "11월 17일" (해가 다르면 "2025년 12월 3일") */
  function fmtKoDate(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ""));
    if (!m) return "";
    var today = kstNow();
    var year = Number(m[1]) === today.y ? "" : m[1] + "년 ";
    return year + Number(m[2]) + "월 " + Number(m[3]) + "일";
  }

  /* 시세 확인일 라벨 — 데이터에 값이 없으면 어색한 날짜 대신 "확인 시점" */
  function kreamCheckedLabel() {
    return fmtKoDate(D && D.SITE && D.SITE.kreamCheckedAt) || "확인 시점";
  }

  /* 화면 문구에 남은 옛 기준일·확인일 조각을 걷어내는 규칙 */
  var STALE_DATE_RULES = [
    [/\s*\(\s*\d{4}-\d{2}-\d{2}\s*접속 확인\s*\)/g, ""],
    [/\s*\(\s*\d{4}-\d{2}-\d{2}\s*\)/g, ""],
    [/\s*데이터\s*기준일?\s*\d{4}-\d{2}-\d{2}\s*\.?\s*$/g, ""],
    [/\s*데이터\s*기준일?\s*\d{4}-\d{2}-\d{2}\.?/g, ""],
    [/\d{4}-\d{2}-\d{2}\s*확인\s*기준/g, "확인 시점 기준"],
    [/\d{4}-\d{2}-\d{2}\s*(KREAM)/g, "$1"],
    [/KREAM\s*\d{4}-\d{2}-\d{2}/g, "KREAM"]
  ];
  var STALE_DATE_HINT = /데이터\s*기준|\d{4}-\d{2}-\d{2}/;

  /* 배지에 날짜·기준일이 적혀 있으면(또는 비어 있으면) 오늘 날짜로 바꾸고,
     어드민에서 직접 쓴 날짜 없는 문구는 그대로 둔다. */
  var BADGE_AUTO = /데이터\s*기준|오늘|\d{2,4}\s*[-./]\s*\d{1,2}|^\s*$/;

  function applyFreshness() {
    var today = kstNow();
    var badges = {
      footerDataDate: "오늘 " + fmtYmd(today),
      headerDate: "오늘 " + fmtMd(today)
    };
    Object.keys(badges).forEach(function (key) {
      $$('[data-copy="' + key + '"]').forEach(function (el) {
        var saved = (el.textContent || "").trim();
        var next = BADGE_AUTO.test(saved) ? badges[key] : saved;
        if (el.textContent !== next) el.textContent = next;
      });
    });
    $$("[data-copy],[data-copy-html]").forEach(function (el) {
      var key = el.getAttribute("data-copy") || el.getAttribute("data-copy-html");
      if (badges[key]) return;
      var isHtml = el.hasAttribute("data-copy-html");
      var before = isHtml ? el.innerHTML : el.textContent;
      if (!before || !STALE_DATE_HINT.test(before)) return;
      var after = before;
      STALE_DATE_RULES.forEach(function (rule) { after = after.replace(rule[0], rule[1]); });
      after = after.replace(/\s{2,}/g, " ").trim();
      if (!after || after === before) return;
      if (isHtml) el.innerHTML = after;
      else el.textContent = after;
    });
  }

  /* 추첨 타임라인의 「현재」 줄은 날짜를 오늘로 맞춥니다(지난 일정으로 접히지 않게). */
  function refreshNowMoment() {
    var li = $("#panel-schedule .timeline li.now");
    if (!li) return;
    var ymd = fmtYmd(kstNow());
    li.setAttribute("data-end", ymd);
    var date = li.querySelector(".t-date");
    if (date && date.textContent !== ymd) date.textContent = ymd;
  }

  applyFreshness();
  refreshNowMoment();
  document.addEventListener("moa:site-config-applied", applyFreshness);
  /* 로더가 같은 이벤트에서 문구를 먼저 다시 칠하므로 한 박자 뒤에 한 번 더 맞춘다. */
  document.addEventListener("moa:route-rendered", function () { setTimeout(applyFreshness, 0); });

  /* =========================================================================
   * 구경거리 — 오늘의 카드 퀴즈 · 주목 카드 TOP 5 · 내 찜 (v4.97, 2026-12-05)
   *
   * 사용자 요청: "포케모아 체류 시간이 너무 짧으네 ㅠㅠㅠ" — 도감은 그대로 두고 나머지 세 가지
   *   (① 실제 시세 TOP 5 / 급등·급락, ② 로그인 없는 10초 카드 퀴즈, ③ 카드·콜라보 찜)를 구현.
   *
   * 원칙 — 지어낸 숫자는 쓰지 않는다.
   *   · 시세: data.js kreamMovers(KREAM 공개 체결, 확인일 KC.KREAM_CHECKED)와, 중계가 살아 있으면
   *     그 실시간 응답(applyMovers)을 그대로 씁니다. 상승 카드가 없으면 비우고 그렇게 적습니다.
   *   · 퀴즈: data.js SETS[].cards 의 이름·레어도·번호·일러·설명만으로 문제·보기·해설을 만듭니다.
   *     날짜(한국 시간)를 시드로 삼아 매일 같은 문제가 열리고 자정에 바뀝니다.
   *   · 연속 정답·찜은 방문자 브라우저(localStorage)에만 남습니다. 다른 사람 통계는 없습니다.
   * ========================================================================= */
  var WISH_KEY = "pokemoa.wishlist.v1";
  var QUIZ_KEY = "pokemoa.quiz.v1";
  var priceTopMode = "price";    /* price | move */
  var ENGAGE = { quizDay: "", quiz: null };

  function pad2(n) { return (n < 10 ? "0" : "") + n; }
  function kstDateKey(offsetDays) {
    var t = Date.now() + ((Number(offsetDays) || 0) * 86400000) + (9 * 3600000);
    var d = new Date(t);
    return d.getUTCFullYear() + "-" + pad2(d.getUTCMonth() + 1) + "-" + pad2(d.getUTCDate());
  }
  function kstDayNumber() { return Math.floor((Date.now() + (9 * 3600000)) / 86400000); }

  function storeRead(key) {
    try {
      var raw = window.localStorage.getItem(key);
      if (!raw) return {};
      var o = JSON.parse(raw);
      return o && typeof o === "object" ? o : {};
    } catch (e) { return {}; }
  }
  function storeWrite(key, value) {
    try { window.localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* 저장소가 막혀도 화면은 그대로 */ }
    if (key === WISH_KEY) wishCache.raw = null;
  }

  /* ---------------------------------------------------------------- 내 찜 */
  var wishCache = { raw: null, val: null };
  function wishData() {
    var raw = null;
    try { raw = window.localStorage.getItem(WISH_KEY); } catch (e) { raw = null; }
    if (raw === wishCache.raw && wishCache.val) return wishCache.val;
    var o = {};
    try { o = raw ? JSON.parse(raw) : {}; } catch (e) { o = {}; }
    if (!o || typeof o !== "object") o = {};
    if (!o.cards || typeof o.cards !== "object") o.cards = {};
    if (!o.collabs || typeof o.collabs !== "object") o.collabs = {};
    wishCache.raw = raw;
    wishCache.val = o;
    return o;
  }
  function wishCardKey(setId, cardId) { return setId + ":" + cardId; }
  function isCardWished(setId, cardId) { return !!wishData().cards[wishCardKey(setId, cardId)]; }
  function wishCardCount() { return Object.keys(wishData().cards).length; }
  function toggleCardWish(setId, cardId) {
    var d = wishData();
    var k = wishCardKey(setId, cardId);
    var on;
    if (d.cards[k]) { delete d.cards[k]; on = false; }
    else { d.cards[k] = new Date().toISOString(); on = true; }
    storeWrite(WISH_KEY, d);
    trackEvent("wishlist_toggle", { item_type: "card", item_id: cardId, set_id: setId, on: on });
    renderWishBadge();
    updatePlayStrip();
    return on;
  }
  function wishedCardEntries() {
    var w = wishData().cards;
    var out = [];
    SETS.forEach(function (s) {
      (s.cards || []).forEach(function (c) {
        var ts = w[wishCardKey(s.id, c.id)];
        if (!ts) return;
        out.push({ set: s, card: c, ts: String(ts) });
      });
    });
    /* 최근에 찜한 카드가 앞으로 (같은 시각이면 이름순) */
    out.sort(function (a, b) {
      if (a.ts !== b.ts) return a.ts < b.ts ? 1 : -1;
      return a.card.name < b.card.name ? -1 : 1;
    });
    return out;
  }
  function renderWishBadge() {
    var el = document.getElementById("wishCardCount");
    if (el) el.textContent = String(wishCardCount());
  }
  function syncWishFilterUi() {
    var btn = document.getElementById("wishFilterBtn");
    if (!btn) return;
    btn.classList.toggle("is-on", !!wishOnly);
    btn.setAttribute("aria-pressed", wishOnly ? "true" : "false");
    renderWishBadge();
  }
  function setWishOnly(on, opts) {
    wishOnly = !!on;
    dexExpanded = false;
    syncWishFilterUi();
    if (!opts || !opts.silent) trackEvent("wishlist_filter", { on: wishOnly, count: wishCardCount() });
    renderDex();
  }

  /* --------------------------------------------------------- 오늘의 퀴즈 */
  function quizState() {
    var st = storeRead(QUIZ_KEY);
    return st && typeof st === "object" ? st : {};
  }
  function quizPool() {
    var out = [];
    SETS.forEach(function (s) {
      (s.cards || []).forEach(function (c) {
        if (!c || !c.name || !c.num) return;
        if (!cardImgSrc(c.id)) return;   /* 실제 카드 이미지가 있는 카드만 출제 (v4.98) */
        if (/한눈에/.test(c.name)) return;   /* 「피카츄 30종 한눈에」는 안내용 항목 */
        out.push({ set: s, card: c });
      });
    });
    return out;
  }
  function rngOf(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function shuffled(list, rnd) {
    var a = list.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(rnd() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }
  function buildQuiz() {
    var pool = quizPool();
    if (!pool.length) return null;
    var day = kstDayNumber();
    var rnd = rngOf((day * 2654435761 + 12345) % 4294967296);
    var type = ["name", "rarity", "set"][day % 3];
    /* 확인용 — 주소에 ?quiztype=name|rarity|set 을 붙이면 그 유형으로 열립니다(화면 점검용). */
    var forcedType = (String(location.search).match(/[?&]quiztype=(name|rarity|set)(?:&|$)/) || [])[1];
    if (forcedType) type = forcedType;
    var entry = pool[Math.floor(rnd() * pool.length)];
    var card = entry.card, set = entry.set;
    var ask = "", hint = "";
    var options = [];

    if (type === "rarity") {
      var universe = [];
      SETS.forEach(function (s) {
        (s.cards || []).forEach(function (c) {
          var r = String((c && c.rarity) || "");
          if (/^[A-Z]{2,4}$/.test(r) && universe.indexOf(r) === -1) universe.push(r);
        });
      });
      var decoysR = shuffled(universe.filter(function (r) { return r !== card.rarity; }), rnd).slice(0, 3);
      options = shuffled([{ label: card.rarity, correct: true }].concat(decoysR.map(function (r) {
        return { label: r, correct: false };
      })), rnd);
      ask = "이 카드의 레어도는 무엇일까요?";
      hint = set.short + (card.illus ? " · Illus. " + card.illus : "");
    } else if (type === "set") {
      var otherSets = SETS.map(function (s) { return s.short; }).filter(function (n) { return n !== set.short; });
      var decoysS = shuffled(otherSets, rnd).slice(0, 3);
      options = shuffled([{ label: set.short, correct: true }].concat(decoysS.map(function (n) {
        return { label: n, correct: false };
      })), rnd);
      ask = "이 카드는 어느 세트에 들어 있을까요?";
      /* 세트 맞히기 — 카드 그림에 이미 레어도·번호가 있으니 힌트에는 일러스트만 적는다 */
      hint = card.illus ? "Illus. " + card.illus : "";
    } else {
      var names = [];
      (set.cards || []).forEach(function (c) {
        if (!c || !c.name || c.name === card.name) return;
        if (names.indexOf(c.name) === -1) names.push(c.name);
      });
      var decoysN = shuffled(names, rnd).slice(0, 3);
      if (decoysN.length < 3) {
        var more = [];
        pool.forEach(function (p) {
          if (p.card.name === card.name || decoysN.indexOf(p.card.name) !== -1) return;
          if (more.indexOf(p.card.name) === -1) more.push(p.card.name);
        });
        decoysN = decoysN.concat(shuffled(more, rnd).slice(0, 3 - decoysN.length));
      }
      options = shuffled([{ label: card.name, correct: true }].concat(decoysN.map(function (n) {
        return { label: n, correct: false };
      })), rnd);
      ask = "이 카드는 어떤 카드일까요?";
      hint = set.short + (card.illus ? " · Illus. " + card.illus : "");
    }
    return {
      type: type, set: set, card: card, ask: ask, hint: hint, options: options,
      revealName: type !== "name"   /* 이름·레어도 맞히기가 아니면 이름은 처음부터 보인다 */
    };
  }

  function renderQuizStreak(st) {
    var el = document.getElementById("quizStreakBox");
    if (!el) return;
    st = st || quizState();
    var streak = Number(st.streak) || 0;
    var best = Math.max(Number(st.best) || 0, streak);
    if (!best) { el.hidden = true; el.textContent = ""; return; }
    el.hidden = false;
    el.textContent = (streak ? "🔥 " + streak + "일 연속" : "🔥 최고 " + best + "일") +
      (streak && best > streak ? " · 최고 " + best + "일" : "");
  }

  function quizResultHtml(q, right) {
    var st = quizState();
    var streak = Number(st.streak) || 0;
    var answer = "";
    q.options.forEach(function (o) { if (o.correct) answer = o.label; });
    var head = right
      ? "정답! " + (streak > 1 ? "🔥 " + streak + "일 연속" : "오늘 한 장 맞혔습니다")
      : "아쉬워요 — 정답은 <b>" + escapeHtml(answer) + "</b>";
    return '<p class="quiz-result">' + head + "<br>" +
      escapeHtml(q.card.name) + " · " + escapeHtml(q.set.short) + " · " + escapeHtml(q.card.rarity || "") +
      (q.card.num ? " · " + escapeHtml(q.card.num) : "") + "<br>" +
      escapeHtml(q.card.note || "") + "</p>" +
      '<button type="button" class="quiz-more" data-quiz-more>도감에서 이 카드 보기 →</button>';
  }

  function paintQuiz() {
    var box = document.getElementById("quizBody");
    if (!box) return;
    var day = kstDateKey();
    if (!ENGAGE.quiz || ENGAGE.quizDay !== day) {
      ENGAGE.quiz = buildQuiz();
      ENGAGE.quizDay = day;
    }
    var q = ENGAGE.quiz;
    if (!q) {
      box.innerHTML = '<p class="quiz-result">퀴즈를 준비하지 못했습니다. 잠시 뒤 새로고침해 주세요.</p>';
      return;
    }
    var st = quizState();
    var solved = st.day === day && typeof st.choice === "number";
    var chosen = solved ? Number(st.choice) : -1;
    var correctIdx = -1;
    q.options.forEach(function (o, i) { if (o.correct) correctIdx = i; });
    var right = solved && chosen === correctIdx;

    var qImg = cardImgSrc(q.card.id);
    box.innerHTML = '<div class="quiz-grid">' +
      '<span class="quiz-art ' + (artClass[q.card.tag] || "art-energy") + (qImg ? " has-img" : "") + '" data-mark="' +
        escapeHtml(q.type === "set" ? "" : (q.set.mark || "")) + '" style="' + artStyle(q.card) + '">' +
        (qImg ? '<img class="art-img" src="' + qImg + '" alt="' + escapeHtml(q.card.name) + ' 카드 이미지">' : "") +
        '<span class="rarity-tag">' + escapeHtml(q.card.rarity || "") + '</span>' +
        (q.card.num ? '<span class="art-num">' + escapeHtml(q.card.num) + '</span>' : '') +
        '<span class="quiz-mark" aria-hidden="true">?</span>' +
        (qImg && q.type === "name" && !solved ? '<span class="quiz-mask" aria-hidden="true"><b>?</b></span>' : "") +
        '<span class="art-name">' + escapeHtml(q.card.name) + '</span>' +
      '</span>' +
      '<div class="quiz-q">' +
        '<p class="quiz-ask">' + escapeHtml(q.ask) + '</p>' +
        (q.hint ? '<p class="quiz-hint">' + escapeHtml(q.hint) + '</p>' : "") +
        '<div class="quiz-options" role="group" aria-label="보기">' +
          q.options.map(function (o, i) {
            var cls = "quiz-opt";
            if (solved) {
              if (i === correctIdx) cls += " is-correct";
              else if (i === chosen) cls += " is-wrong";
            }
            return '<button type="button" class="' + cls + '" data-quiz-idx="' + i + '"' + (solved ? " disabled" : "") + '>' +
              escapeHtml(o.label) + "</button>";
          }).join("") +
        '</div>' +
        (solved ? quizResultHtml(q, right) : "") +
      '</div>' +
    '</div>';

    var art = box.querySelector(".quiz-art");
    if (art && (solved || q.revealName)) art.classList.add("is-revealed");
    if (solved) {
      var more = box.querySelector("[data-quiz-more]");
      if (more) more.addEventListener("click", openQuizCard);
    } else {
      $$("[data-quiz-idx]", box).forEach(function (b) {
        b.addEventListener("click", function () { answerQuiz(Number(b.getAttribute("data-quiz-idx"))); });
      });
    }
    renderQuizStreak(st);
  }

  function answerQuiz(idx) {
    var q = ENGAGE.quiz;
    if (!q || typeof idx !== "number" || !q.options[idx]) return;
    var day = kstDateKey();
    var st = quizState();
    if (st.day === day) return;
    var correct = !!q.options[idx].correct;
    var yKey = kstDateKey(-1);
    var prevCorrect = st.day === yKey ? !!st.correct : false;
    var prevStreak = st.day === yKey ? (Number(st.streak) || 0) : 0;
    var streak = correct ? (prevCorrect ? prevStreak + 1 : 1) : 0;
    var best = Math.max(Number(st.best) || 0, streak);
    storeWrite(QUIZ_KEY, { day: day, choice: idx, correct: correct, streak: streak, best: best, type: q.type });
    trackEvent("quiz_answer", { quiz_type: q.type, correct: correct, streak: streak, day: day });
    paintQuiz();
    updatePlayStrip();
  }

  function openQuizCard() {
    var q = ENGAGE.quiz;
    if (!q) return;
    trackEvent("quiz_dex_open", { set_id: q.set.id, card_id: q.card.id });
    activeSetId = q.set.id;
    rarity = "all";
    dexExpanded = false;
    wishOnly = false;
    syncWishFilterUi();
    renderSetNav();
    renderSetSummary();
    renderCompare();
    renderRarityChips();
    renderDex();
    var anchor = document.getElementById("cards");
    if (anchor) {
      try { anchor.scrollIntoView({ behavior: "smooth", block: "start" }); } catch (e) {}
    }
    openCardModal(q.card);
  }

  /* -------------------------------------------------------- 주목 카드 TOP 5 */
  function priceTopSourceLabel() {
    return (KC.label || "KREAM") + " · " + kreamCheckedAtText() + kreamAgeText();
  }
  function priceTopRows() {
    var list = (MOVERS || []).filter(function (m) { return m && typeof m.lastPrice === "number" && m.lastPrice > 0; });
    var rows;
    if (priceTopMode === "move") {
      rows = list.filter(function (m) {
        var d = relDirection(m);
        return d === "up" || d === "down";
      });
      rows.sort(function (a, b) { return Math.abs(b.pct || 0) - Math.abs(a.pct || 0); });
      return rows.slice(0, 5);
    }
    return list.slice().sort(function (a, b) { return b.lastPrice - a.lastPrice; }).slice(0, 5);
  }
  function renderPriceTop() {
    var ol = document.getElementById("priceTopList");
    if (!ol) return;
    var rows = priceTopRows();
    if (!rows.length) {
      ol.innerHTML = '<li class="pt-empty">' +
        (priceTopMode === "move" ? "지금은 직전 체결과 비교해 오르거나 내린 카드가 없습니다." : "확인된 최근 체결이 없습니다.") +
        " 아래 시세 확인처에서 직접 볼 수 있습니다.</li>";
    } else {
      ol.innerHTML = rows.map(function (m, i) {
        var dir = relDirection(m);
        var delta = dir === "na" ? "비교 불가"
          : dir === "flat" ? "보합"
          : (dir === "up" ? "▲ " : "▼ ") + pctAbs(m.pct);
        var deltaCls = "pt-delta is-" + dir;
        var body =
          '<span class="pt-rank" aria-hidden="true">' + (i + 1) + '</span>' +
          '<span class="pt-art ' + artFor(m) + (cardImgSrc(m.id) ? " has-img" : "") + '" style="' + artGradient(m) + '" aria-hidden="true">' +
            (cardImgSrc(m.id) ? '<img class="art-img" src="' + cardImgSrc(m.id) + '" alt="" loading="lazy" decoding="async">' : "") +
            '<span class="rarity-tag">' + escapeHtml(m.rarity || "") + '</span>' +
          '</span>' +
          '<span class="pt-body"><strong>' + escapeHtml(m.name) + '</strong>' +
            '<span class="pt-meta">' + escapeHtml(m.num || "") +
              (m.lastOpt ? " · " + escapeHtml(m.lastOpt) : "") +
              " · " + escapeHtml(m.lastWhen || "") + " · " + (m.trades || 0) + "건</span></span>" +
          '<span class="pt-price"><b>' + won(m.lastPrice) + '</b><span class="' + deltaCls + '">' + delta + '</span></span>';
        if (m.url) {
          return '<li><a class="pt-row" href="' + escapeHtml(m.url) + '" target="_blank" rel="noopener"' +
            ' data-pt-out="' + (i + 1) + '" data-pt-name="' + escapeHtml(m.name) + '"' +
            ' aria-label="' + escapeHtml(m.name) + " " + won(m.lastPrice) + ' — KREAM에서 보기">' + body + "</a></li>";
        }
        return '<li><span class="pt-row">' + body + "</span></li>";
      }).join("");
    }
    var note = document.getElementById("priceTopNote");
    if (note) {
      note.textContent = priceTopSourceLabel() +
        (rows.length ? " · 위 " + rows.length + "장" : "") +
        " · 가격은 KREAM이 공개하는 옵션별 최근 체결가(수수료·배송비 별도)이고, 체결일은 KREAM 표시를 확인 시점 기준 날짜로 적었습니다. 지금 시세와 다를 수 있습니다.";
    }
    var sub = document.getElementById("priceTopSub");
    if (sub) {
      sub.textContent = priceTopMode === "move"
        ? "직전 체결과 비교해 오르거나 내린 폭이 큰 카드부터 봅니다. 카드를 누르면 KREAM 원본으로 갑니다."
        : "최근 체결가가 높은 카드부터 봅니다. 등락은 직전 체결 대비입니다. 카드를 누르면 KREAM 원본으로 갑니다.";
    }
    $$("[data-pt-out]", ol).forEach(function (a) {
      a.addEventListener("click", function () {
        trackEvent("price_top_click", {
          mode: priceTopMode,
          rank: Number(a.getAttribute("data-pt-out")),
          card: a.getAttribute("data-pt-name")
        });
      });
    });
  }
  function initPriceTop() {
    $$("[data-ptmode]").forEach(function (b) {
      if (b.getAttribute("data-wired") === "1") return;
      b.setAttribute("data-wired", "1");
      b.addEventListener("click", function () {
        var m = b.getAttribute("data-ptmode");
        if (m === priceTopMode) return;
        priceTopMode = m;
        $$("[data-ptmode]").forEach(function (o) {
          var on = o.getAttribute("data-ptmode") === m;
          o.classList.toggle("is-on", on);
          o.setAttribute("aria-pressed", on ? "true" : "false");
        });
        trackEvent("price_top_mode", { mode: m });
        renderPriceTop();
      });
    });
    renderPriceTop();
  }

  /* ------------------------------------------------- 지도 탭의 구경거리 띠 */
  function updatePlayStrip() {
    var qm = document.getElementById("playQuizMeta");
    if (qm) {
      var st = quizState();
      if (st.day === kstDateKey() && typeof st.choice === "number") {
        var streak = Number(st.streak) || 0;
        qm.textContent = st.correct
          ? (streak > 1 ? "정답 · " + streak + "일 연속" : "정답 · 오늘 완료")
          : "오늘 풀이 완료";
      } else {
        qm.textContent = "10초 · 매일 새 문제";
      }
    }
    var tm = document.getElementById("playTopMeta");
    if (tm) {
      var top = null;
      (MOVERS || []).forEach(function (m) {
        if (m && typeof m.lastPrice === "number" && m.lastPrice > 0 && (!top || m.lastPrice > top.lastPrice)) top = m;
      });
      tm.textContent = top ? "최고 " + won(top.lastPrice) : "KREAM 시세";
    }
  }
  function guideScrollMargin() {
    var head = 64;
    try {
      var v = parseFloat(window.getComputedStyle(document.documentElement).getPropertyValue("--moa-header-h"));
      if (v) head = v;
    } catch (e) {}
    var nav = document.querySelector("#panel-guide .quick-nav");
    var navH = nav && nav.offsetHeight ? nav.offsetHeight : 0;
    return Math.round(head + navH + 12);
  }
  function scrollToGuideTarget(id) {
    var el = document.getElementById(id);
    if (!el) return;
    try { el.style.scrollMarginTop = guideScrollMargin() + "px"; } catch (e) {}
    try { el.scrollIntoView({ behavior: "smooth", block: "start" }); }
    catch (e1) { try { el.scrollIntoView(); } catch (e2) {} }
  }
  function initPlayStrip() {
    var strip = document.getElementById("playStrip");
    if (strip && strip.getAttribute("data-wired") !== "1") {
      strip.setAttribute("data-wired", "1");
      $$("[data-play]", strip).forEach(function (b) {
        b.addEventListener("click", function () {
          var to = b.getAttribute("data-play");
          trackEvent("play_strip", { to: to });
          showTab("guide");
          setTimeout(function () {
            scrollToGuideTarget(to === "quiz" ? "quizCard" : "priceTop");
          }, 60);
        });
      });
    }
    updatePlayStrip();
  }

  /* 도감·시세 탭을 처음 열 때 (퀴즈 · 시세 TOP 5 · 찜 버튼) */
  function initEngagement() {
    var wishBtn = document.getElementById("wishFilterBtn");
    if (wishBtn && wishBtn.getAttribute("data-wired") !== "1") {
      wishBtn.setAttribute("data-wired", "1");
      wishBtn.addEventListener("click", function () { setWishOnly(!wishOnly); });
    }
    syncWishFilterUi();
    initPriceTop();
    paintQuiz();
    trackEvent("quiz_view", { quiz_type: ENGAGE.quiz ? ENGAGE.quiz.type : "none", day: kstDateKey() });
    updatePlayStrip();
  }

  /* --------------------------------------------------------------- 초기화 (v4.84 — 탭별 지연)
     첫 화면(동네에서 찾기)에는 지도만 있으므로, 다른 네 탭(정가 구매처·일정·소식·도감·시세·팝수 조회)의
     렌더링은 그 탭을 처음 열 때 한 번만 돌립니다. 예전에는 모두 첫 로딩에 그렸습니다.
     · 화면 결과는 같습니다 — 탭을 열면 종전과 똑같은 순서로 같은 함수가 돕니다.
     · 이미 그려진 탭은 다시 그리지 않습니다(`#카드` 같은 주소로 바로 들어오면 그 탭만 그립니다).
     · 지도 탭은 app.js 바깥(map.js)이 그리므로 여기 목록이 비어 있습니다. */
  var TAB_BOOT = {
    map: [initPlayStrip],
    home: [renderBoxPicker, renderBoxBoard, paintStoreLogos],
    schedule: [buildCalendar, buildScheduleFold, renderReleases, initSubTabs],
    guide: [renderSetNav, renderSetSummary, renderCompare, renderRarityChips, renderDex, runCalc,
      initSetSearch, initFx, initFxCalc, initMarketTools, initEngagement],
    trends: [initPop]
  };
  var bootedTabs = {};
  function bootTab(name) {
    if (bootedTabs[name]) return;
    bootedTabs[name] = true;
    (TAB_BOOT[name] || []).forEach(function (fn) { fn(); });
  }

  /* #stores·#boxStores·#channels는 「정가 구매처」 탭의 짧은 주소로 같이 받아 줍니다.
     #channels 로 바로 들어와도 지도가 아니라 정가 구매처 탭이 열리게 한다(2026-12-08). */
  function tabOfHash(h) {
    if (h === "channels" || h === "stores" || h === "boxStores") return "home";
    if (h === "cards") return "guide";
    if (h === "quiz" || h === "priceTop") return "guide";
    if (h === "pop") return "trends";
    if (h === "issues" || h === "releases" || h === "collabs" || h === "pokemongo") return "schedule";
    return panels[h] ? h : "";
  }

  var hash = (location.hash || "").replace("#", "");
  var hashTab = tabOfHash(hash);
  if (hashTab) {
    showTab(hashTab, { keepScroll: true });
    if (hash === "channels" || hash === "boxStores") {
      /* 섹션 맨 위로 내려 준다 — 주소에 섹션 id를 그대로 쓰는 링크(#channels·#boxStores)가
         탭 전환 뒤에도 제자리를 찾도록(2026-12-08). */
      setTimeout(function () {
        var sectionAnchor = document.getElementById(hash);
        if (sectionAnchor && sectionAnchor.scrollIntoView) sectionAnchor.scrollIntoView({ block: "start" });
      }, 60);
    } else if (hash === "quiz" || hash === "priceTop") {
      /* #quiz·#priceTop 으로 바로 들어오면 그 구역까지 내려 줍니다 (v4.97) */
      setTimeout(function () { scrollToGuideTarget(hash === "quiz" ? "quizCard" : "priceTop"); }, 120);
    }
  } else {
    /* v2: 첫 화면 = 동네 찾기(실제 지도) */
    showTab("map", { keepScroll: true });
  }

  window.addEventListener("hashchange", function () {
    var rawHash = (location.hash || "").replace("#", "");
    var h = tabOfHash(rawHash);
    if (h && h !== currentTab) showTab(h, { keepScroll: true });
    /* 페이지 안의 #channels·#boxStores 링크: 다른 탭을 보고 있어도 그 탭을 열고 섹션으로 내려간다. */
    if (rawHash === "channels" || rawHash === "boxStores") {
      setTimeout(function () {
        var anchor = document.getElementById(rawHash);
        if (anchor && anchor.scrollIntoView) anchor.scrollIntoView({ block: "start" });
      }, 80);
    }
  });

  /* ================================================= 탭 안 빠른 이동 메뉴 (v4.79)
     「정가 구매처」·「도감·시세」 탭 위에 붙박이로 서는 칩 바(.quick-nav).
       ① 칩을 누르면 그 섹션으로 부드럽게 이동한다 — 스티키 헤더 + 칩 바 높이만큼 위를 비운다.
       ② 스크롤하면 지금 보고 있는 섹션의 칩이 켜지고, 켜진 칩은 가로 스크롤 안에서 가운데로 온다.
       ③ 어드민에서 섹션을 꺼 두었거나 마크업에서 사라진 섹션의 칩은 감춘다.
       ④ 섹션 순서는 어드민 설정(site-config-loader)이 바꿀 수 있으므로 칩도 화면의 실제 순서를 따른다.
       ⑤ 헤더 높이(공지 배너가 붙으면 커짐)를 재서 --moa-header-h 에 넣어, 칩 바가 헤더 바로
          아래에 붙게 한다. 섹션의 scroll-margin-top 도 같은 값으로 맞춰 제목이 가리지 않게 한다. */
  (function quickNavInit() {
    var navs = $$(".quick-nav");
    if (!navs.length) return;
    var header = $(".site-header");
    var reduceMotion = false;
    try { reduceMotion = !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches); } catch (e) {}
    var groups = [];
    var spyRaf = null;
    var lockedUntil = 0;

    function headerHeight() {
      var h = header && header.getBoundingClientRect ? Math.round(header.getBoundingClientRect().height) : 0;
      return h > 0 ? h : 64;
    }
    function navHeight(g) {
      var h = g.nav && g.nav.getBoundingClientRect ? Math.round(g.nav.getBoundingClientRect().height) : 0;
      return h > 0 ? h : 46;
    }
    /* 어드민이 끈 섹션(로더가 붙이는 class)과 마크업에서 빠진 섹션은 칩도 감춥니다.
       2026-12-05 — 칩의 타깃은 섹션 ‘안쪽’ id(예: #figurePromo)라서 그 자신은 display:none 이
       아닙니다. 어드민은 감싸개(.wrap[data-section="figure"])만 끄므로, 위로 올라가며 꺼진
       섹션이 있는지도 봐야 합니다(GS25 피규어를 꺼도 ‘바로가기’ 칩이 남던 원인). */
    function offNode(el) {
      if (!el) return true;
      if (el.hidden || el.classList.contains("moa-hidden-by-config")) return true;
      var cs = null;
      try { cs = window.getComputedStyle ? window.getComputedStyle(el) : null; } catch (e) { cs = null; }
      return !!(cs && cs.display === "none");
    }
    function isOff(el) {
      if (offNode(el)) return true;
      if (!el || !el.parentElement) return false;
      var node = el.parentElement;
      while (node && node !== document.body) {
        if (node.hasAttribute && node.hasAttribute("data-section") && offNode(node)) return true;
        node = node.parentElement;
      }
      return false;
    }
    function visibleItems(g) {
      return g.items.filter(function (it) {
        return it.target && !it.chip.hidden && !isOff(it.target);
      });
    }
    function syncHeaderVar() {
      document.documentElement.style.setProperty("--moa-header-h", headerHeight() + "px");
    }
    /* 섹션 제목이 헤더·칩 바에 가리지 않게 스크롤 여백을 맞춥니다(앵커로 들어올 때도 동일). */
    function applyOffsets() {
      groups.forEach(function (g) {
        var top = headerHeight() + navHeight(g) + 12;
        g.items.forEach(function (it) {
          if (!it.target || !it.target.style) return;
          it.target.style.scrollMarginTop = top + "px";
        });
      });
    }
    function setActive(g, chip) {
      if (g.active === chip) return;
      g.active = chip;
      g.items.forEach(function (it) {
        var on = it.chip === chip;
        it.chip.classList.toggle("is-active", on);
        if (on) it.chip.setAttribute("aria-current", "true");
        else it.chip.removeAttribute("aria-current");
      });
      /* 켜진 칩이 가로 스크롤 밖에 있으면 가운데로 — 세로 스크롤은 건드리지 않습니다. */
      if (chip && g.list && g.list.clientWidth) {
        var left = chip.offsetLeft - (g.list.clientWidth - chip.offsetWidth) / 2;
        left = Math.max(0, Math.round(left));
        if (g.list.scrollTo) {
          try { g.list.scrollTo({ left: left, behavior: reduceMotion ? "auto" : "smooth" }); } catch (e) { g.list.scrollLeft = left; }
        } else {
          g.list.scrollLeft = left;
        }
      }
    }
    function jumpTo(g, it) {
      setActive(g, it.chip);
      lockedUntil = Date.now() + 900;   /* 부드러운 이동 중에는 스크롤 감지를 잠시 쉽니다 */
      applyOffsets();
      try {
        it.target.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
      } catch (e) {
        try { it.target.scrollIntoView(); } catch (e2) {}
      }
      trackEvent("quick_nav", { panel: g.panel && g.panel.id ? g.panel.id.replace("panel-", "") : "", target: it.id });
    }
    /* 칩 순서를 화면의 실제 섹션 순서에 맞춥니다(어드민이 섹션 순서를 바꿔도 메뉴가 따라감). */
    function sortChips(g) {
      if (!g.list) return;
      g.items
        .filter(function (it) { return it.target; })
        .slice()
        .sort(function (a, b) {
          var pos = a.target.compareDocumentPosition(b.target);
          if (pos & 4) return -1;   /* b 가 a 뒤 → a 먼저 */
          if (pos & 2) return 1;
          return 0;
        })
        .forEach(function (it) { try { g.list.appendChild(it.chip); } catch (e) {} });
    }
    function syncChips(g) {
      g.items.forEach(function (it) {
        /* 로더가 붙인 숨김 class 도 함께 푼다 — 섹션을 다시 켜면 칩도 돌아와야 한다. */
        var off = !it.target || isOff(it.target);
        it.chip.hidden = off;
        if (!off) it.chip.classList.remove("moa-hidden-by-config");
      });
    }
    function updateSpy() {
      if (Date.now() < lockedUntil) return;
      var headTop = headerHeight();
      groups.forEach(function (g) {
        if (!g.panel || g.panel.hidden) return;
        var line = headTop + navHeight(g) + 16;
        var best = null;
        visibleItems(g).forEach(function (it) {
          var r = it.target.getBoundingClientRect ? it.target.getBoundingClientRect() : null;
          /* 이동 직후에는 섹션 윗면이 선보다 조금 아래(스크롤 여백·서브픽셀)에 서므로 24px 여유를 둔다. */
          if (r && r.top - line <= 24) best = it;
        });
        setActive(g, best ? best.chip : null);
      });
    }
    function onScroll() {
      if (spyRaf) return;
      spyRaf = (window.requestAnimationFrame || function (fn) { return setTimeout(fn, 32); })(function () {
        spyRaf = null;
        updateSpy();
      });
    }
    function refresh() {
      syncHeaderVar();
      groups.forEach(function (g) { syncChips(g); sortChips(g); });
      applyOffsets();
      updateSpy();
    }

    groups = navs.map(function (nav) {
      var g = { nav: nav, panel: nav.parentNode, list: $(".quick-nav-list", nav), items: [], active: null };
      g.items = $$(".quick-nav-chip", nav).map(function (chip) {
        var id = chip.getAttribute("data-quick-target");
        return { chip: chip, id: id, target: id ? document.getElementById(id) : null };
      });
      g.items.forEach(function (it) {
        if (!it.target) { it.chip.hidden = true; return; }
        it.chip.addEventListener("click", function () { jumpTo(g, it); });
      });
      return g;
    });

    refresh();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", refresh);
    /* 어드민 설정이 도착하면 섹션 순서·노출이 바뀌므로 칩도 다시 맞춥니다. */
    document.addEventListener("moa:site-config-applied", refresh);
    document.addEventListener("moa:preview-applied", refresh);
    /* 탭을 바꾸면 새 패널 기준으로 다시 감지합니다(탭 클릭 처리 뒤에 돌도록 한 박자 뒤). */
    $$(".nav-btn").forEach(function (b) {
      b.addEventListener("click", function () { setTimeout(updateSpy, 120); });
    });
    /* 공지 배너·팝업처럼 헤더 높이를 바꾸는 변화도 따라갑니다. */
    if (window.ResizeObserver && header) {
      try { new ResizeObserver(refresh).observe(header); } catch (e) {}
    }
  })();

  /* ---------------------------------------------- 긴 설명글 2줄 접기 (v4.79)
     「정가 구매처」 탭 머리글·구역 설명(data-lead-clamp)이 모바일에서 3줄 이상이 되면 2줄로 접고
     「더 보기」로 펼칩니다. 문구는 어드민이 바꿀 수 있어(data-copy) 길이를 미리 알 수 없으므로,
     실제로 그려 본 뒤 그 줄 수를 넘칠 때만 버튼을 보입니다(짧은 문구에는 버튼이 안 생김). */
  (function leadClampInit() {
    var targets = $$("[data-lead-clamp]");
    if (!targets.length) return;
    var raf = null;
    function limitOf(el) {
      var n = parseInt(el.getAttribute("data-lead-clamp"), 10);
      return n > 0 ? n : 2;
    }
    function buttonFor(el) {
      var next = el.nextElementSibling;
      if (next && next.classList && next.classList.contains("lead-more")) return next;
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "lead-more";
      btn.textContent = "더 보기";
      btn.hidden = true;
      btn.setAttribute("aria-expanded", "false");
      el.parentNode.insertBefore(btn, el.nextSibling);
      btn.addEventListener("click", function () {
        var open = el.classList.toggle("is-open");
        btn.textContent = open ? "접기" : "더 보기";
        btn.setAttribute("aria-expanded", open ? "true" : "false");
        trackEvent("lead_more", { key: el.getAttribute("data-copy") || el.getAttribute("data-copy-html") || "", open: open });
      });
      return btn;
    }
    function apply() {
      targets.forEach(function (el) {
        var btn = buttonFor(el);
        el.style.setProperty("-webkit-line-clamp", String(limitOf(el)));
        var lim = limitOf(el);
        var open = el.classList.contains("is-open");
        /* 잠금을 풀었을 때 높이를 재어 정말 넘치는지 확인하고, 넘칠 때만 다시 잠근다. */
        el.classList.remove("is-clamped");
        var cs = null;
        try { cs = window.getComputedStyle ? window.getComputedStyle(el) : null; } catch (e) { cs = null; }
        var full = el.scrollHeight;
        var lh = cs ? parseFloat(cs.lineHeight) : NaN;
        if (!(lh > 0)) lh = cs ? parseFloat(cs.fontSize) * 1.6 || 22 : 22;
        var over = full - lh * lim > 2;
        if (over) el.classList.add("is-clamped");
        btn.hidden = !(over || open);
        btn.setAttribute("aria-expanded", open ? "true" : "false");
        if (!over && open) {
          el.classList.remove("is-open");
          btn.textContent = "더 보기";
          btn.setAttribute("aria-expanded", "false");
        }
      });
    }
    function schedule() {
      if (raf) return;
      raf = (window.requestAnimationFrame || function (fn) { return setTimeout(fn, 40); })(function () { raf = null; apply(); });
    }
    apply();
    window.addEventListener("resize", schedule);
    document.addEventListener("moa:site-config-applied", schedule);
    document.addEventListener("moa:preview-applied", schedule);
  })();

  /* 검사용 통로 — ?qa=… 로 열었을 때만 진행률 엔진을 노출한다(화면 동작에는 영향 없음).
     work/qa 의 jsdom 회귀 검사가 실제 이벤트 순서(탐색 → 재고 → 자동 새로고침)를
     그대로 재현할 수 있게 하려는 것으로, 일반 방문에서는 만들지 않는다. */
  try {
    if (/(?:^|[?&])qa=/.test(location.search)) {
      window.__bpTest = {
        relayStart: bpRelayStart,
        relayDone: bpRelayDone,
        reset: bpReset,
        state: function () { return bp; },
        rows: function () {
          var out = {};
          BP_BRANDS.forEach(function (id) {
            var r = bp.rows[id];
            if (r) out[id] = { disp: r.disp, goal: r.goal, cap: r.cap, state: r.state, text: r.text };
          });
          return out;
        }
      };
    }
  } catch (e) {}
})();
