/* =========================================================================
 * 포켓몬카드모아 — 실제 지도 엔진 (카카오맵 JavaScript SDK + 카카오 장소 검색)
 *
 * · 지도 타일: 카카오맵 JavaScript SDK (라이트·저채도 느낌은 카카오 기본 스타일 그대로)
 * · 주변 매장: 카카오 장소 검색(Places) — 편의점 카테고리(CS2) 병렬 조회 +
 *   결과에 없는 브랜드는 브랜드별 키워드 검색으로 보충한다(편의점 4사만:
 *   GS25·CU·세븐일레븐·이마트24). 해외 Overpass API 왕복이 없어 1초 안팎에 끝난다.
 *   카카오 장소 검색은 한 번에 최대 45건이라, 3km 이하는 중심 1곳에서 3페이지를,
 *   5km·20km는 중심 + 방위 오프셋 격자로 여러 번 나눠 조회해 외곽 매장까지 받는다.
 * · 동네·역 이름 검색도 카카오 장소 검색(keywordSearch)으로 즉시 조회한다.
 * · 지도를 드래그해 봐 둔 자리는 [선택 지역 찾기]를 눌렀을 때 조회 중심이 된다(끌기만으로는
 *   조회하지 않는다). 코드로 옮기는 이동(지역 선택·반경 맞춤·클러스터 확대·매장 이동)은
 *   900ms 가드로, 그 직후 들어온 dragend 는 사용자의 끌기로 보지 않는다.
 * · v4.94 — 지도를 직접 끌어 옮기면 지도 위 상단 중앙에 「🔄 이 지역 재검색」 플로팅 필을
 *   띄운다(자동 조회 없음). 누르면 버튼을 숨기고 그 자리(현재 지도 중심)에서 바로 실시간
 *   매장·재고를 조회하며(app.js selectMapPoint), [선택 지역 찾기]·[내 위치로 찾기]처럼
 *   새 조회가 시작될 때도 자동으로 숨긴다.
 * · 매장 마커는 둥근 핀 대신 상태가 바로 읽히는 말풍선(알약) 마커
 *   (kakao.maps.CustomOverlay): 재고 있음 = 브랜드 색 말풍선(`CU · 입고 2종`),
 *   확인/없음 = 화이트·그레이 알약. 매장마다 보유·취급 카드 상품명을 함께 표시한다.
 * · 실시간 조회가 끝나지 않거나 응답 제한(쿼터·차단)이면 내장된 실제 좌표
 *   스냅샷으로 부드럽게 대체하고 배지에 상태를 표기한다. 카카오 SDK는 등록된
 *   도메인(https://moa-kr.github.io)에서만 지도를 그리므로, 그 밖의 주소
 *   (file://·미등록 프리뷰)에서는 안내 문구와 함께 스냅샷 목록으로 동작한다.
 * · 재고 수량은 편의점 앱에서 실시간으로 조회한 실제 값만 쓰고,
 *   받지 못한 매장은 「미조회」로 표시한다(샘플·추정 수량 없음).
 * ========================================================================= */
window.PokeMoaMap = (function () {
  "use strict";

  var D = window.POKEMOA_DATA;
  /* 카카오디벨로퍼스 앱 `포켓몬카드모아`(ID 1655851) JavaScript 키.
     JS SDK 도메인에 https://moa-kr.github.io 가 등록되어 있다. */
  var KAKAO_KEY = "63b35e228dacdcc4d0e31f83a7738f22";
  var KAKAO_SDK = "https://dapi.kakao.com/v2/maps/sdk.js?appkey=" + KAKAO_KEY +
    "&libraries=services&autoload=false";
  var SDK_TIMEOUT = 9000;        /* SDK·지도 초기화를 이 시간까지 기다린다 */
  var SEARCH_TIMEOUT = 8000;     /* 다점 격자 조회가 늦으면 내장 좌표로 먼저 표시 */
  /* 사용자가 지도를 드래그해 놓았을 때 — 그 자리를 새 중심으로 다시 찾는다 */
  var DRAG_WAIT = 450;           /* 드래그를 놓은 뒤 이만큼 조용하면 한 번만 조회한다 */
  var DRAG_MIN_M = 150;          /* 중심이 이보다 덜 움직였으면 같은 자리로 본다(헛 조회 방지) */
  var PROGRAM_GUARD = 900;       /* 코드로 지도를 옮긴 직후 들어온 dragend 는 무시한다 */
  var MAX_MARKERS = 450;         /* 1km·3km — v1.8: 중계가 최대 470곳을 주므로 400~500곳까지 그린다 */
  var MAX_MARKERS_5 = 500;       /* 5km — 내링·외링 17점 격자로 받은 외곽 매장까지 */
  var MAX_MARKERS_20 = 500;      /* 20km — 반경 전역(포항 남구·양덕·유강·오천 등) */
  /* 5km·20km 격자 조회의 방위(도, 북=0·동=90) */
  var DIRS4 = [0, 90, 180, 270];
  var DIRS8 = [0, 45, 90, 135, 180, 225, 270, 315];
  var BRAND_QUERY = { gs25: "GS25", cu: "CU", seven: "세븐일레븐", emart24: "이마트24" };
  var BRAND_ORDER_LIST = ["gs25", "cu", "seven", "emart24"];
  /* 세븐일레븐 정책상 매장 위치만 안내하는 브랜드 — 세븐일레븐은 자사 앱·점포 API 가 외부 조회를 403 으로
     막아(2026-11-20 집 태블릿 IP·앱 UA 로 재확인) 재고는 받을 수 없다. 매장 위치·핀·길찾기는
     그대로 두고, 재고는 세븐앱에서 확인하도록 안내한다(실패가 아니라 세븐일레븐 정책 안내). */
  var POLICY_LOCATION_ONLY = { seven: 1 };
  var POLICY_NOTICE = "세븐일레븐 앱에서 확인";
  function isPolicyBrand(b) { return !!POLICY_LOCATION_ONLY[b]; }

  /* 내장 좌표 스냅샷의 수집일 — 화면에는 "11월 17일 수집"처럼 읽히게 적는다(v4.61). */
  function fmtSnapshotDate(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ""));
    if (!m) return "";
    var now = new Date(Date.now() + 9 * 3600 * 1000);
    var year = Number(m[1]) === now.getUTCFullYear() ? "" : m[1] + "년 ";
    return year + Number(m[2]) + "월 " + Number(m[3]) + "일 수집";
  }
  /* 오프라인 판매처(마트·아트박스·공식 자판기·공인 카드샵) — 편의점 4사와 함께 지도에 올린다.
     재고 공개 데이터가 없어 모두 '매장 확인' 또는 '공식 설치 지점'으로만 표시한다. */
  var OFFLINE_IDS = ["mart", "artbox", "vending", "cardshop"];
  var OFFLINE_LABEL = { mart: "이마트·롯데마트 등", artbox: "아트박스", vending: "공식 자판기", cardshop: "공인 카드샵" };
  /* 마트는 업종이 아니라 체인이 이름에 드러난다(이마트·롯데마트·홈플러스·토이저러스).
     지도 말풍선·매장 배지에는 '대형마트' 대신 그 매장의 실제 체인명을 적는다. */
  var MART_CHAIN_RE = [
    ["이마트", /^이마트/],
    ["롯데마트", /^롯데마트/],
    ["홈플러스", /^홈플러스/],
    ["토이저러스", /^토이저러스/]
  ];
  function martChainOf(name) {
    var n = String(name || "").trim();
    for (var i = 0; i < MART_CHAIN_RE.length; i++) {
      if (MART_CHAIN_RE[i][1].test(n)) return MART_CHAIN_RE[i][0];
    }
    return "";
  }
  var OFFLINE_CAP = 26;      /* 마트·아트박스 실시간 검색 결과 상한(편의점 마커를 밀어내지 않게) */

  /* 도심(allow20:false) 지역 좌표 — 내 위치가 이 근처면 20km를 막는다 */
  function metroRegions() {
    return D.regions.filter(function (r) { return r.allow20 === false; });
  }
  var METRO_RADIUS_M = 12000;   /* 내 위치가 대도시 도심 반경 12km 안이면 도심으로 본다 */

  var st = {
    map: null,
    ready: false,
    sdkError: false,
    layer: [],        /* 현재 지도에 올린 CustomOverlay 목록 */
    ring: null,
    meMarker: null,
    markers: {},      /* id -> { ov, node } */
    all: [],          /* 현재 중심 기준 조회 결과(반경 밖 포함) */
    visible: [],
    brand: "all",
    product: "all",
    stockOnly: true,  /* 「재고 있는 매장만 보기」(v4.91) — 기본 켜짐. 재고가 확인된(재고 있음) 매장만 그린다 */
    hideUndisclosed: false, /* 「수량 비공개 숨기기」(v4.92) — 기본 꺼짐. 켜면 수량 비공개 카드와 비공개만 있는 매장을 지도·목록에서 감춘다 */
    showOffline: true,/* 오프라인 판매처 표시 — v4.91 부터는 stockOnly 의 반대값으로만 쓰인다 */
    preQuery: true,   /* 라이브 재고 데이터가 아직 없는 상태 — 지도에는 매장 이름만 그린다 */
    stockHidden: 0,   /* 이번 그리기에서 토글 때문에 감춘 매장 수(빈 목록·「표시 중」 줄 안내에 쓴다) */
    stockHiddenCheck: 0,   /* 그중 재고를 아직 조회하지 않은 편의점 수(조회 전 판별) */
    hiddenUndisclosed: 0,  /* 「수량 비공개 숨기기」 때문에 감춘 매장 수 */
    cardShopGeo: null,   /* 공인 카드샵 좌표 캐시(카카오 장소 검색으로 한 번만 확인) */
    compact: false,
    cluster: false,
    radius: 3000,
    regionId: "seoul-gwanghwamun",
    origin: "region",  /* region | geo | search */
    center: null,
    source: "snapshot",/* live | snapshot */
    fetchedAt: null,
    loading: { tiles: true, data: true },
    selectedId: null,
    seq: 0,
    geoBusy: false,
    lastError: null,
    fetchedRadius: 0,
    fetchedBand: "",   /* 마지막으로 조회한 반경 구분(3 / 5 / 20) */
    snapshotLabel: "",
    snapshotEmpty: false,  /* 이 지역에 내장 좌표 스냅샷이 한 곳도 없는지(확장 지역) */
    pendingLive: false,
    badgeWasSnapshot: false,
    metro: false,
    allow20: true,
    relay: null,        /* 실시간 재고 조회 요약 { ok, sources, at, count } */
    relayPayload: null, /* 마지막 조회 응답 — 지도 매장을 새로 그린 뒤에도 다시 얹는다 */
    relayAt: "",       /* 마지막으로 **실제 조회된** 시각(응답 generatedAt) — 신선도 계산 기준 */
    relayLinkOk: true,  /* 중계 연결 상태 — false 면 화면이 「연결 끊김」을 함께 알린다 */
    relayOfflineAt: "",/* 1시간 넘게 갱신이 없어 수량을 감춘 시각 — 상태줄에 마지막 확인으로 남긴다 */
    relayFresh: null,   /* 마지막으로 계산한 신선도 { state, rel, abs, badge } */
    freshStamp: "",     /* 마지막으로 그린 경과 문구("fresh|3분 전") — 같은 분이면 다시 그리지 않는다 */
    freshTimer: null,   /* 신선도 틱(30초) — 경과 문구를 따라가게 한다 */
    emart: null,        /* 이마트 실시간 재고 요약 { ok, count, at, stat } */
    emartPayload: null, /* 마지막 이마트 조회 결과 — 지도 매장을 새로 그린 뒤에도 다시 얹는다 */
    lottePayload: null, /* 마지막 롯데마트·토이저러스 재고 조회 결과(위와 같은 이유로 다시 얹는다) */
    lotteSeq: 0,        /* 롯데마트 조회 회차 — 늦게 온 이전 응답을 버린다 */
    lotte: null,        /* { ok, count, at, base, checked } */
    emartSeq: 0,        /* 이마트 조회 순번 — 늦게 도착한 이전 응답을 버린다 */
    started: false,     /* 첫 자동 조회를 했는지 — 첫 화면은 진행률 패널을 띄우지 않는다 */
    programAt: 0,       /* 코드로 지도를 마지막으로 옮긴 시각(setView·fitRing·panTo·확대) */
    bootPreview: false, /* v4.93 — 첫 화면: 아직 조회하지 않은 상태(미리 저장한 좌표만 그린다) */
    dragPending: null   /* v4.93 — 지도를 끌어 둔 자리. [선택 지역 찾기]가 이 자리로 조회한다 */
  };

  var el = {};

  /* ------------------------------------------------------------- 유틸 */
  function emit(name, detail) {
    document.dispatchEvent(new CustomEvent(name, { detail: detail || {} }));
  }

  function region(id) {
    for (var i = 0; i < D.regions.length; i++) if (D.regions[i].id === id) return D.regions[i];
    return D.regions[0];
  }

  /* id 로 정확히 찾는다(없으면 null) — 저장해 둔 지역 id 검사용 */
  function findRegion(id) {
    if (!id) return null;
    for (var i = 0; i < D.regions.length; i++) if (D.regions[i].id === id) return D.regions[i];
    return null;
  }

  function meters(a, b) {
    var R = 6371008.8;
    var dLat = (b.lat - a.lat) * Math.PI / 180;
    var dLng = (b.lng - a.lng) * Math.PI / 180;
    var la1 = a.lat * Math.PI / 180;
    var la2 = b.lat * Math.PI / 180;
    var h = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(la1) * Math.cos(la2) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
  }

  /* 중심에서 dist(m) 떨어진 방위각(도, 북=0·동=90) 좌표 */
  function offsetPoint(center, dist, angleDeg) {
    var R = 6371008.8;
    var a = angleDeg * Math.PI / 180;
    var dLat = (dist * Math.cos(a)) / R * 180 / Math.PI;
    var dLng = (dist * Math.sin(a)) / (R * Math.cos(center.lat * Math.PI / 180)) * 180 / Math.PI;
    return { lat: center.lat + dLat, lng: center.lng + dLng };
  }

  /* 고리 위 방위 지점들 — 중심에서 dist(m) 떨어진 곳을 ringRadius(m)로 pages페이지씩 */
  function pushRing(pts, center, dist, ringRadius, pages, dirs) {
    dirs.forEach(function (a) {
      var o = offsetPoint(center, dist, a);
      for (var p = 1; p <= pages; p++) {
        pts.push({ lat: o.lat, lng: o.lng, radius: ringRadius, page: p });
      }
    });
  }

  function escapeHtml(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }

  function hash(str) {
    var h = 2166136261;
    for (var i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0);
  }

  /* 매장 재고 상태: 편의점 앱 API 를 대신 조회해 주는 실시간 조회(relay)에서
     실제 수량을 받은 매장만 「재고 있음/없음」으로 표시하고, 받지 못한 매장은
     수량을 지어내지 않고 「미조회」로 둔다. (샘플 재고는 쓰지 않는다) */
  function unknownStatus() {
    return "check";
  }

  /* ------------------------------------------------------- 브랜드 분류 */
  /* 편의점 4사만 분류한다. 그 밖의 업종·브랜드는 null로 돌려 화면에 올리지 않는다.
     카카오 장소 검색 결과의 상호(place_name)·업종(category_name)을 함께 본다. */
  var NAME_RULES = [
    ["gs25", /gs\s*25|지에스\s*25/],
    ["seven", /세븐일레븐|7\s*-?\s*eleven|seven\s*eleven/],
    ["emart24", /emart\s*24|이마트\s*24|emart24/]
  ];
  function classify(tags) {
    tags = tags || {};
    var n = [tags.name, tags["name:ko"], tags.brand, tags["brand:ko"], tags.operator, tags.category]
      .filter(Boolean).join(" ").toLowerCase();
    /* CU는 짧아서 부분 일치하면 오탐이 나므로 토큰 단위로 확인 */
    var tokens = n.split(/[^a-z0-9가-힣]+/);
    if (tokens.indexOf("cu") !== -1) return "cu";
    for (var i = 0; i < NAME_RULES.length; i++) {
      if (NAME_RULES[i][1].test(n)) return NAME_RULES[i][0];
    }
    return null;
  }

  function displayName(name, brand) {
    var meta = D.brandMeta[brand] || { label: brand };
    var nm = (name || "").trim();
    if (!nm) return meta.label + " (명칭 미등록)";
    var norm = nm.replace(/\s+/g, "").toLowerCase();
    var base = meta.label.replace(/\s+/g, "").toLowerCase();
    if (norm === base) return meta.label;
    return nm;
  }

  /* --------------------------------------------- 장소 → 매장 객체 */
  function toStore(o) {
    var id = o.type + "-" + o.id;
    var offline = !!o.place;
    return {
      id: id,
      name: displayName(o.name, o.brand),
      brand: o.brand,
      brandLabel: (D.brandMeta[o.brand] || {}).label || o.brand,
      shop: o.shop || (offline ? "offline" : ""),
      lat: o.lat,
      lng: o.lng,
      street: o.street || "",
      /* 동네(법정동) — 스냅샷 좌표에 미리 넣어 둔 값. 지점명이 없는 매장을
         같은 브랜드끼리 구분하는 데 쓴다(2026-12-13 뮤즈 2차). */
      dong: o.dong || "",
      distance: 0,
      status: unknownStatus(), /* 실시간 재고를 받기 전에는 수량 미확인 */
      observed: "",
      unit: "",
      note: o.note || "",
      products: [],
      phone: o.phone || "",
      placeUrl: o.placeUrl || "",
      source: o.source,
      offline: offline,
      official: !!o.official,
      placeKind: o.place || "",
      /* 마트 매장의 체인명(이마트·롯데마트·홈플러스·토이저러스) — 화면 표기용 */
      martChain: o.martChain || "",
      /* 토이저러스 단독 행인지, 어떤 건물(쇼핑몰·아울렛) 안에 있는지 — data.js 좌표표에서 옴 */
      toysrus: !!o.toysrus,
      lotteCode: o.lotteCode || "",
      placeName: o.placeName || ""
    };
  }

  function prepare(list, center, source) {
    var out = [];
    for (var i = 0; i < list.length; i++) {
      var s = toStore(list[i]);
      s.source = source;
      s.distance = meters(center, s);
      /* 매장 위치만 받은 상태 — 취급 상품·수량은 지어내지 않는다.
         실시간 재고 조회가 그 매장의 실재고를 주면 그때 실제 상품만 붙는다. */
      s.products = [];
      out.push(s);
    }
    return out;
  }

  /* --------------------------------------------- 토이저러스 건물 묶기 */
  /* 토이저러스는 카카오 업종 검색(대형마트)에 잡히지 않아 data.js 좌표표로 항상 세운다.
     그런데 전국 13곳 중 8곳은 롯데마트·롯데몰·아울렛 안이라 같은 자리에 마커가 둘 생긴다.
     그럴 때는 토이저러스 행을 따로 그리지 않고 롯데마트 마커에 `toys` 로 붙여
     말풍선·목록·카드에 '토이저러스 함께'로 적는다(같은 건물·같은 방문). */
  var TOY_SAME_BUILDING_M = 160;

  function normPlace(name) {
    return String(name || "").replace(/^롯데마트\s*/, "").replace(/\s+/g, "").replace(/점$/, "");
  }

  function nearestMartRow(from, list) {
    var best = null;
    var bestScore = -1;
    var place = normPlace(from.placeName || "");
    for (var i = 0; i < list.length; i++) {
      var s = list[i];
      if (!s || s === from || s.toysrus) continue;
      if (s.brand !== "mart") continue;
      var d = meters(s, from);
      if (d > TOY_SAME_BUILDING_M) continue;
      var rk = normPlace(s.name);
      var score = 0;
      if (place && rk) {
        if (place.indexOf(rk) >= 0 || rk.indexOf(place) >= 0) score = 2;
        else {
          var tokens = place.split(/[\s()]+/).filter(function (t) { return t.length >= 3; });
          tokens.forEach(function (t) { if (rk.indexOf(t) >= 0) score += 1; });
        }
      }
      if (!best || score > bestScore || (score === bestScore && d < best.d)) {
        best = { row: s, d: d, score: score };
        bestScore = score;
      }
    }
    return best ? best.row : null;
  }

  function mergeToys(list) {
    var toys = [];
    for (var i = 0; i < list.length; i++) if (list[i].toysrus) toys.push(list[i]);
    if (!toys.length) return list;
    var drop = {};
    toys.forEach(function (toy) {
      var host = nearestMartRow(toy, list);
      if (!host) return;
      var prev = host.toys || {};
      host.toys = {
        code: prev.code || toy.lotteCode || "",
        name: toy.name,
        chain: "토이저러스",
        place: toy.placeName || "",
        lat: toy.lat,
        lng: toy.lng,
        street: toy.street || "",
        distance: meters(host, toy),
        static: true,
        lotte: prev.lotte || null
      };
      drop[toy.id] = 1;
    });
    if (!Object.keys(drop).length) return list;
    return list.filter(function (s) { return !drop[s.id]; });
  }

  /* ------------------------------------------------------ 카카오 SDK 로드 */
  /* index.html이 SDK 스크립트를 async 로 미리 넣어 두고(autoload=false), 아직 실행 전이면
     그 스크립트의 load 를 기다린다(v4.84 — 같은 SDK 를 두 번 받지 않게).
     스크립트가 아예 없으면(미리보기·지연 배포) 직접 불러온 뒤 kakao.maps.load를 부른다. */
  function pendingKakaoScript() {
    var list = document.getElementsByTagName("script");
    for (var i = 0; i < list.length; i += 1) {
      var src = list[i].src || "";
      if (src.indexOf("dapi.kakao.com/v2/maps/sdk.js") >= 0) return list[i];
    }
    return null;
  }
  function ensureKakao(cb) {
    var done = false;
    var timer = setTimeout(function () {
      if (done) return;
      done = true;
      cb(false);
    }, SDK_TIMEOUT);
    function finish(ok) {
      if (done) return;
      done = true;
      clearTimeout(timer);
      cb(ok);
    }
    function boot() {
      if (!window.kakao || !window.kakao.maps) { finish(false); return; }
      try {
        window.kakao.maps.load(function () { finish(!!window.kakao.maps.Map); });
      } catch (e) {
        finish(false);
      }
    }
    if (window.kakao && window.kakao.maps) { boot(); return; }
    /* index.html 이 넣어 둔 SDK 가 아직 도착하지 않았으면 그 스크립트에 붙는다 */
    var existing = pendingKakaoScript();
    if (existing && !existing.__moaDone) {
      existing.addEventListener("load", boot);
      existing.addEventListener("error", function () { finish(false); });
      return;
    }
    var s = document.createElement("script");
    s.async = true;
    s.src = KAKAO_SDK;
    s.onload = boot;
    s.onerror = function () { finish(false); };
    document.head.appendChild(s);
  }

  /* ---------------------------------------------------------- 지도 생성 */
  /* 카카오 지도는 level 1(가까이)~14(멀리)를 쓴다. 기존 Leaflet 줌(9~19)과
     같은 느낌이 나도록 level = 20 - zoom 으로 맞춘다(줌 15 → level 5). */
  function levelForZoom(z) {
    return Math.max(1, Math.min(14, 20 - (z || 15)));
  }

  function latlng(lat, lng) { return new window.kakao.maps.LatLng(lat, lng); }

  /* --------------------------------------- 지도 드래그 → 자리만 골라 두기 (v4.93) */
  /* v4.93 — 지도를 끌어 놓았다고 곧바로 조회하지 않는다(사용자 요청: 조회는 「선택 지역 찾기」
     처럼 직접 누를 때만). 끌어 놓은 자리는 기억해 두었다가 [선택 지역 찾기]가 그 자리에서
     조회하고, 그때까지 지도·목록은 그대로 둔다. 코드로 지도를 옮기는 동작(setView·fitRing·
     클러스터 확대·매장 이동)은 `programMove()`로 시각을 남겨 그 직후 dragend 는 무시한다. */
  function programMove() {
    st.programAt = Date.now();
    /* 코드로 지도를 옮기면 「이 지역 재검색」이 가리키던 자리는 의미가 없다 */
    hideResearch();
  }

  /* ------------------------------------- 「🔄 이 지역 재검색」 플로팅 필 (v4.94) */
  /* 사용자가 지도를 직접 끌어 옮겼을 때만 지도 위 상단 중앙에 띄운다. 자동 조회는 하지 않고,
     누를 때 그 자리(현재 지도 중심)로 실시간 매장·재고 조회를 시작한다(app.js 가 듣는다). */
  function researchButton() {
    if (el.research) return el.research;
    if (!el.container) return null;
    var b = el.container.querySelector("#mapResearchBtn");
    if (!b) {
      /* index.html 에 버튼이 없어도 동작하도록 여기서 만든다(구 캐시 HTML 대비) */
      b = document.createElement("button");
      b.type = "button";
      b.id = "mapResearchBtn";
      b.className = "map-research";
      b.hidden = true;
      b.setAttribute("aria-label", "이 지역 재검색 — 지금 지도 중심에서 실시간 매장·재고를 다시 조회합니다");
      b.innerHTML = '<span class="mr-icon" aria-hidden="true">🔄</span>' +
        '<span class="mr-label">이 지역 재검색</span>';
      el.container.appendChild(b);
    }
    if (!b.__moaResearchBound) {
      b.__moaResearchBound = true;
      b.addEventListener("click", onResearchClick);
    }
    el.research = b;
    return b;
  }

  /* 버튼을 보이게 한다 — 이번에 처음 떴는지(true)를 돌려준다(토스트를 한 번만 띄울 때 쓴다) */
  function showResearch() {
    var b = researchButton();
    if (!b) return false;
    if (!b.hidden) return false;
    b.hidden = false;
    return true;
  }

  function hideResearch() {
    var b = el.research || (el.container && el.container.querySelector("#mapResearchBtn"));
    if (!b || b.hidden) return false;
    b.hidden = true;
    return true;
  }

  function researchPoint() {
    var c = mapCenterPoint();
    if (c) return c;
    if (st.dragPending) return { lat: st.dragPending.lat, lng: st.dragPending.lng };
    return null;
  }

  /* 버튼 클릭 — 버튼부터 숨기고 현재 지도 중심으로 조회 시작을 알린다(app.js: selectMapPoint).
     v4.114 — 누르자마자 2.5초 연타 방지 쿨타임을 걸어 같은 자리 재조회가 겹쳐 나가지 않게 한다. */
  var RESEARCH_CLICK_COOLDOWN_MS = 2500;
  function onResearchClick(ev) {
    if (ev && ev.preventDefault) ev.preventDefault();
    var b = (ev && ev.currentTarget) || researchButton();
    if (b && b.__moaCoolUntil && b.__moaCoolUntil > Date.now()) return;
    var c = researchPoint();
    hideResearch();
    if (!c) return;
    if (b) b.__moaCoolUntil = Date.now() + RESEARCH_CLICK_COOLDOWN_MS;
    st.dragPending = { lat: c.lat, lng: c.lng, radius: st.radius };
    emit("pokemoa:research-here", {
      lat: c.lat,
      lng: c.lng,
      radius: st.radius,
      origin: "map"
    });
  }

  function mapCenterPoint() {
    if (!st.map) return null;
    try {
      var c = st.map.getCenter();
      if (!c) return null;
      var lat = typeof c.getLat === "function" ? c.getLat() : c.lat;
      var lng = typeof c.getLng === "function" ? c.getLng() : c.lng;
      if (!isFinite(lat) || !isFinite(lng)) return null;
      return { lat: Number(lat), lng: Number(lng) };
    } catch (e) { return null; }
  }

  /* 드래그를 놓았을 때 — 조회하지 않고 자리만 알려 주고 「🔄 이 지역 재검색」을 띄운다
     (app.js 가 [선택 지역 찾기]의 대상으로도 담아 둔다). 여러 번 끌어도 버튼과
     마지막 자리 하나만 남는다. */
  function onMapDragEnd() {
    if (!st.ready || !st.map) return;
    if (Date.now() - st.programAt < PROGRAM_GUARD) return;   /* 코드로 옮긴 직후 */
    var c = mapCenterPoint();
    if (!c) return;
    if (st.center && meters(st.center, c) < DRAG_MIN_M) {
      /* 지금 보고 있는 자리와 같은 곳 — 재조회할 것이 없으니 버튼도 내린다 */
      st.dragPending = null;
      hideResearch();
      return;
    }
    st.dragPending = { lat: c.lat, lng: c.lng, radius: st.radius };
    var first = showResearch();
    emit("pokemoa:center-pending", {
      lat: c.lat,
      lng: c.lng,
      radius: st.radius,
      origin: "map",
      first: first
    });
  }

  function buildMap() {
    if (st.map) return;
    var K = window.kakao.maps;
    var r = region(st.regionId);
    /* 마지막 검색 위치를 복원했으면 서울로 그렸다가 옮기지 않고 그 자리에서 지도를 연다 */
    var at = st.origin !== "region" && st.center ? st.center : { lat: r.lat, lng: r.lng };
    var zoom = st.origin !== "region" && st.center
      ? (st.radius >= 20000 ? 12 : 15)
      : (r.zoom || 15);
    st.map = new K.Map(el.container, {
      center: latlng(at.lat, at.lng),
      level: levelForZoom(zoom),
      draggable: true,
      scrollwheel: true,
      disableDoubleClickZoom: false
    });
    st.ready = true;

    try {
      st.map.addControl(new K.ZoomControl(), K.ControlPosition.RIGHT);
    } catch (e) {}

    /* 타일이 그려지면 로딩 오버레이의 1단계를 내린다(이벤트가 없으면 2.5초 뒤) */
    function tilesReady() {
      if (!st.loading.tiles) return;
      st.loading.tiles = false;
      emit("pokemoa:loading", loadingState());
    }
    try {
      K.event.addListener(st.map, "tilesloaded", tilesReady);
    } catch (e) {}
    setTimeout(tilesReady, 2500);

    st.ring = new K.Circle({
      center: latlng(at.lat, at.lng),
      radius: st.radius,
      strokeWeight: 1.5,
      strokeColor: "#2f6df6",
      strokeOpacity: 0.55,
      strokeStyle: "dashed",
      fillColor: "#2f6df6",
      fillOpacity: 0.05
    });
    st.ring.setMap(st.map);

    applyZoomMode();
    try {
      K.event.addListener(st.map, "zoom_changed", function () {
        if (applyZoomMode()) renderMarkers();
      });
    } catch (e) {}
    /* 사용자가 지도를 끌어 놓으면 자리만 기억한다([선택 지역 찾기]가 그 자리로 조회) */
    try {
      K.event.addListener(st.map, "dragend", onMapDragEnd);
    } catch (e) {}
    /* 「이 지역 재검색」 바인딩 — 카카오 SDK 가 컨테이너를 비웠을 수도 있으니 지도 생성 뒤에 잡는다 */
    researchButton();
  }

  /* ------------------------------------------------------------- 마커 */
  /* 줌 단계에 따라 마커 모양을 바꾼다.
     · 가까이(level < 7): 브랜드 색 말풍선(알약) + 보유 상품
     · 5km 보기(level 7~9): 작은 브랜드 칩·점 — 매장이 많아도 고르게 퍼진다
     · 20km 보기(level >= 10): 구역별 `N곳` 묶음 */
  var CHIP_LEVEL = 7;
  var CLUSTER_LEVEL = 10;
  var CHIP_CELL = 34;          /* 5km 보기에서 칩이 겹치는지 판단하는 칸 크기(px) — 브랜드명 칩 폭에 맞춰 조금 넓혔다 */
  function applyZoomMode() {
    var lv = st.map ? st.map.getLevel() : 0;
    var compact = lv >= CHIP_LEVEL;
    var cluster = lv >= CLUSTER_LEVEL;
    var changed = compact !== st.compact || cluster !== st.cluster;
    st.compact = compact;
    st.cluster = cluster;
    return changed;
  }

  function stockProductCount(s) {
    var n = 0;
    (s.products || []).forEach(function (p) {
      if (p.state === "in" || p.state === "low" || p.state === "undisclosed") n += 1;
    });
    return n;
  }

  /* 말풍선 재고 수량 — 낱팩이 있으면 팩 수만 적고, 없으면 박스 수를 적는다(둘을 함께 적으면
     말풍선이 다시 길어져 겹친다). 같은 매장에 수량 비공개 상품이 섞여 있어도 팩이 있으면
     '비공개 N종'은 붙이지 않는다(상세 카드·목록에서 종수는 그대로 보인다 — 말풍선은 한눈에 읽히게).
     수량이 하나도 없으면 빈 문자열. */
  function relayQtyText(s) {
    var q = s.relayQty || 0;
    var boxQ = s.relayBoxQty || 0;
    if (q) return q + "팩";
    if (boxQ) return boxQ + "박스";
    return "";
  }

  /* 수량 비공개(이마트24 9999)만 확인된 매장 — 재고는 있지만 몇 팩인지는 안 알려 준다.
     낱팩·박스 수량이 하나도 없고 비공개 상품만 있으면 이 상태다. */
  function qtyUnpublished(s) {
    return !!(s && s.relay && !s.relayQty && !s.relayBoxQty && (s.relayHidden || 0) > 0);
  }

  /* v4.92 — 재고 근거가 '수량 비공개'뿐인 매장.
     「수량 비공개 숨기기」를 켜면 이런 매장은 지도·목록에서 감춘다
     (중계 편의점: 팩·박스 수량 없이 비공개만 / 이마트: 수량 비공개만 확인). */
  function hiddenOnlyStore(s) {
    if (!s) return false;
    if (s.emart) return s.emartState === "undisclosed";
    if (s.relay) return qtyUnpublished(s);
    return false;
  }

  /* 말풍선 안의 경과 표식 — "3분 전". 재고 수치가 있는 말풍선에는 갱신 시각을 함께 붙인다
     (정확한 시각은 상단 상태줄·카드·목록·말풍선 title 에 함께 있다). 지연이면 색이 바뀐다. */
  var PILL_AGE_ALWAYS = true;
  function pillAgeHtml(s) {
    var f = storeFreshness(s);
    if (!f || !f.rel) return "";
    if (f.state === "fresh" && !PILL_AGE_ALWAYS) return "";
    return '<i class="pm-age is-' + f.state + '">' + escapeHtml(f.rel) + "</i>";
  }

  /* 카드·목록의 신선도 배지 — 정상이면 없음, 지연은 「지연」, 오래되면 「중계 끊김」 (짧게) */
  function freshnessChipHtml(s) {
    var f = storeFreshness(s);
    if (!f || f.state === "fresh" || !f.badge) return "";
    return '<span class="chip chip-' + (f.state === "offline" ? "relay-off" : "stale") + '" title="' +
      escapeHtml("마지막 확인 " + (f.abs || "") + " · " + (f.rel || "")) + '">' + escapeHtml(f.badge) + "</span>";
  }

  function pillHtml(s) {
    var b = D.brandMeta[s.brand] || { short: "?", color: "#1b2a4a", ink: "#ffffff" };
    var brandVar = '--brand:' + b.color + ';--brand-ink:' + (b.ink || "#ffffff");
    var html;
    /* v4.91 — 조회 전(라이브 재고 데이터가 아직 없음): 지도가 텅 비지 않도록 수량이나
       '미조회' 꼬리표 없이 매장 이름만 간결하게 적는다("GS25 청진본점", "CU 광화문점"). */
    if (st.preQuery && !st.compact) {
      return '<span class="pm-pill is-pre" style="' + brandVar + '">' +
        '<i class="pm-dot" style="background:' + b.color + '"></i>' +
        "<span>" + escapeHtml(s.name) + "</span></span>";
    }
    if (st.compact) {
      /* 넓게 볼 때는 점·칩만 남긴다 — 세븐일레븐 점은 '미조회(빈 원)'가 아닌 중립 회청색 */
      var compactPolicy = isPolicyBrand(s.brand) ? " is-policy" : "";
      html = s.status === "in"
        ? '<span class="pm-pill is-chip status-in' + compactPolicy + (qtyUnpublished(s) ? " is-qty-hidden" : "") + '" style="' + brandVar + '">' +
          '<i class="pm-dot is-in"></i>' + b.short + "</span>"
        : '<span class="pm-pill is-dot status-' + s.status + compactPolicy + '"></span>';
    } else if (s.status === "in" && s.relay && qtyUnpublished(s)) {
      /* v4.90 — 수량 비공개만 확인된 매장. 이마트24 브랜드 색(주황)이 지도에서 이 매장들만
         유난히 튀어 "재고 안 알려주는 곳이 주황색"으로 보였다. 색을 빼고 무채색으로,
         문구도 '재고 있음 · 수량 비공개' → '비공개'로 줄인다(재고가 있다는 건 초록 점이 알린다). */
      html = '<span class="pm-pill status-in is-relay is-qty-hidden' + (s.relayPartial ? " is-partial" : "") + '" style="--brand:' + b.color + '">' +
        '<i class="pm-dot is-in"></i>' +
        "<b>" + b.short + "</b><span>비공개</span>" + pillAgeHtml(s) + "</span>";
    } else if (s.status === "in" && s.relay) {
      /* 실제 조회 확인 — 브랜드 색 + 초록 점. 낱팩이 있으면 'N팩'만, 없으면 박스 수.
         2026-12-13 — 수량이 적히면 「재고 있음」을 뺀다(초록 점이 이미 재고 있음을 알린다).
         말풍선 길이가 줄어 서로 겹치던 것도 함께 해소. 수량이 없을 때만 「재고 있음」을 남긴다. */
      var qtyText = relayQtyText(s);
      html = '<span class="pm-pill status-in is-relay' + (s.relayPartial ? " is-partial" : "") + '" style="' + brandVar + '">' +
        '<i class="pm-dot is-in"></i>' +
        "<b>" + b.short + "</b><span>" + (qtyText || "재고 있음") + "</span>" + pillAgeHtml(s) + "</span>";
    } else if (s.status === "in") {
      var n = stockProductCount(s);
      html = '<span class="pm-pill status-in" style="' + brandVar + '">' +
        '<i class="pm-dot is-in"></i>' +
        "<b>" + b.short + "</b><span>재고 있음" + (n ? " · " + n + "종" : "") + "</span></span>";
    } else if (s.offline && (s.brand === "mart" || s.brand === "artbox")) {
      /* 오프라인 판매처는 재고 조회 대상이 아니다 — 방문 확인. 마트는 체인명을 그대로 적는다.
         같은 건물에 토이저러스가 있으면 '롯데마트·토이저러스' 로 함께 적는다. */
      var offName = (s.brand === "mart" && s.martChain) ? s.martChain : b.short;
      if (s.toys && offName !== "토이저러스") offName += "·토이저러스";
      var lTail = lotteTail(s);
      if (lTail) {
        html = '<span class="pm-pill status-' + s.status + ' is-lotte" style="--brand:' + b.color + '">' +
          '<i class="pm-dot" style="background:' + b.color + '"></i>' +
          "<span>" + escapeHtml(offName) + " · " + escapeHtml(lTail) + "</span></span>";
      } else {
        html = '<span class="pm-pill status-' + s.status + ' is-offline" style="--brand:' + b.color + '">' +
          '<i class="pm-dot" style="background:' + b.color + '"></i>' +
          "<span>" + escapeHtml(offName) + " · 매장확인</span></span>";
      }
    } else if (isPolicyBrand(s.brand)) {
      /* 세븐일레븐 — 재고는 세븐일레븐 정책상 안내하지 않고 매장 위치만 (실패 색 아님) */
      html = '<span class="pm-pill status-check is-policy" style="--brand:' + b.color + '">' +
        '<i class="pm-dot" style="background:#8aa0bd"></i>' +
        "<span>" + b.short + " · 위치 안내</span></span>";
    } else if (s.emart) {
      /* 이마트(대형마트) — 이마트 앱 점포 재고를 직접 조회한 값. 점 색으로 재고/비공개/품절을 가른다.
         수량 비공개는 재고가 있는 값이라 초록 점, 문구는 '비공개'로 짧게(v4.90). */
      var eDot = (s.emartState === "in" || s.emartState === "undisclosed") ? '<i class="pm-dot is-in"></i>'
        : '<i class="pm-dot" style="background:#9aa7b8"></i>';
      var eTail = s.emartClosed ? " · 휴무" : (s.emartOutside ? " · 영업시간 외" : "");
      var eText = s.emartState === "undisclosed" ? "비공개" : s.emartLabel;
      html = '<span class="pm-pill status-' + s.status + ' is-emart' +
        (s.emartState === "undisclosed" ? " is-qty-hidden" : "") + '" style="' + brandVar + '">' +
        eDot + "<b>" + b.short + "</b><span>" + eText + eTail + "</span></span>";
    } else if (s.relay && s.relayPartial) {
      /* 일부 상품을 못 물었다 — '없음'으로 단정하지 않고 '일부 미조회'로 구분한다 */
      html = '<span class="pm-pill status-check is-relay-partial" style="--brand:' + b.color + '">' +
        '<i class="pm-dot is-hollow"></i>' +
        "<span>" + b.short + " · 일부 미조회</span>" + pillAgeHtml(s) + "</span>";
    } else if (s.relay) {
      /* 실제 조회가 성공했고 재고 0으로 확인 — 차분한 회색 '없음' */
      html = '<span class="pm-pill status-none is-relay-none" style="--brand:' + b.color + '">' +
        '<i class="pm-dot" style="background:#9aa7b8"></i>' +
        "<span>" + b.short + " · 없음</span>" + pillAgeHtml(s) + "</span>";
    } else {
      /* 아직 재고 조회가 닿지 않은 브랜드 — '미조회' (모호한 '확인' 금지).
         브랜드 색·노란 점과 겹치지 않도록 '빈 원(○)'으로 구분한다. */
      html = '<span class="pm-pill status-check is-unchecked" style="--brand:' + b.color + ';--brand-ink:' + (b.ink || "#ffffff") + '">' +
        '<i class="pm-dot is-hollow"></i>' +
        "<span>" + b.short + " · 미조회</span></span>";
    }
    return html;
  }

  function pillNode(s, label) {
    var node = document.createElement("div");
    node.className = "pm-marker status-" + s.status + (st.compact ? " is-compact" : "");
    node.innerHTML = pillHtml(s);
    node.setAttribute("role", "button");
    node.setAttribute("tabindex", "0");
    node.setAttribute("aria-label", label);
    node.title = label;
    node.addEventListener("click", function (e) {
      e.stopPropagation();
      select(s.id, true);
    });
    node.addEventListener("keydown", function (e) {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        select(s.id, true);
      }
    });
    return node;
  }

  function addOverlay(node, lat, lng, opts) {
    var o = opts || {};
    var ov = new window.kakao.maps.CustomOverlay({
      position: latlng(lat, lng),
      content: node,
      xAnchor: o.xAnchor != null ? o.xAnchor : 0.5,
      yAnchor: o.yAnchor != null ? o.yAnchor : 1,
      zIndex: o.zIndex || 100,
      clickable: !!o.clickable
    });
    ov.setMap(st.map);
    st.layer.push(ov);
    return ov;
  }

  function clearOverlays() {
    st.layer.forEach(function (ov) { try { ov.setMap(null); } catch (e) {} });
    st.layer = [];
    st.markers = {};
  }

  function brandOrder(b) {
    return ({ gs25: 0, cu: 1, seven: 2, emart24: 3, emart: 4 })[b] || 9;
  }

  /* 같은 화면 칸(px)에 들어온 매장을 한 묶음으로 모은다 — proj가 없으면 좌표 스케일로 대신한다 */
  function groupStores(list, cell) {
    var groups = {};
    var proj = null;
    try { proj = st.map.getProjection(); } catch (e) {}
    list.forEach(function (s) {
      var pt;
      try { pt = proj.containerPointFromCoords(latlng(s.lat, s.lng)); } catch (e) { pt = null; }
      if (!pt) { pt = { x: s.lng * 1000, y: s.lat * 1000 }; }
      var key = Math.floor(pt.x / cell) + ":" + Math.floor(pt.y / cell);
      var g = groups[key] || (groups[key] = { lat: 0, lng: 0, px: 0, py: 0, n: 0, in: 0, names: [], items: [] });
      g.lat += s.lat;
      g.lng += s.lng;
      g.px += pt.x;
      g.py += pt.y;
      g.n += 1;
      if (s.status === "in") g.in += 1;
      if (g.names.length < 3) g.names.push(s.name);
      g.items.push(s);
    });
    return groups;
  }

  /* 배지·점이 거의 같은 자리에 겹칠 때만 두 묶음을 하나로 합친다(큰 묶음부터 자리 잡기).
     간격을 너무 크게 잡으면 밀집 지역 묶음이 한 덩어리로 다시 뭉치므로
     가로·세로 기준을 따로 두고 작게 잡는다. */
  function mergeNearby(list, gapX, gapY) {
    list.sort(function (a, b) { return b.n - a.n; });
    var out = [];
    list.forEach(function (g) {
      var cx = g.px / g.n;
      var cy = g.py / g.n;
      for (var i = 0; i < out.length; i++) {
        var q = out[i];
        if (Math.abs(cx - q.px / q.n) < gapX && Math.abs(cy - q.py / q.n) < gapY) {
          q.lat += g.lat;
          q.lng += g.lng;
          q.px += g.px;
          q.py += g.py;
          q.n += g.n;
          q.in += g.in;
          q.items = q.items.concat(g.items);
          if (q.names.length < 3 && g.names.length) q.names.push(g.names[0]);
          return;
        }
      }
      out.push(g);
    });
    return out;
  }

  /* 묶음 설명 — 같은 이름이 여러 번 찍히면 '(GS25, GS25, CU 외)'처럼 브랜드명이 중복돼
     자동 생성한 문구처럼 보인다. 이름이 없으면 브랜드 이름으로 채우고 중복은 한 번만 적는다
     (2026-12-13 뮤즈 2차 — 같은 거리 GS25 구분 보강). */
  function clusterTitle(g) {
    var labels = [], seen = {};
    (g.items || []).forEach(function (s) {
      var bm = (D.brandMeta || {})[s.brand] || {};
      var t = displayNameOf(s) || bm.short || bm.label || s.name || "";
      if (t && !seen[t]) { seen[t] = 1; labels.push(t); }
    });
    if (!labels.length) labels = (g.names || []).slice();
    var head = labels.slice(0, 3);
    var text = head.join(" · ");
    if (g.n > head.length) text += (text ? " 외" : "");
    return text || (g.n + "곳");
  }

  /* 구역 묶음 배지 — 누르면 그 자리로 확대한다(step 단계).
     mini=true는 5km 보기의 작은 원(숫자만) */
  function drawClusterBadge(g, step, mini) {
    var ll = { lat: g.lat / g.n, lng: g.lng / g.n };
    var node = document.createElement("div");
    node.className = "pm-marker-cluster";
    node.innerHTML = mini
      ? '<span class="pm-cluster is-mini' + (g.in ? " has-stock" : "") + '">' + g.n + "</span>"
      : '<span class="pm-cluster' + (g.in ? " has-stock" : "") + '">' +
        g.n + "곳" + (g.in ? "<small>재고 " + g.in + "</small>" : "") + "</span>";
    node.title = clusterTitle(g);
    node.setAttribute("role", "button");
    node.setAttribute("tabindex", "0");
    node.setAttribute("aria-label", g.n + "곳 (" + node.title + ")");
    function zoomIn() {
      programMove();
      st.map.setLevel(Math.max(1, st.map.getLevel() - (step || 3)));
      st.map.setCenter(latlng(ll.lat, ll.lng));
    }
    node.addEventListener("click", zoomIn);
    node.addEventListener("keydown", function (e) {
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); zoomIn(); }
    });
    addOverlay(node, ll.lat, ll.lng, { xAnchor: 0.5, yAnchor: 0.5, zIndex: 60, clickable: true });
  }

  /* 넓게 보는 저줌(20km)에서는 같은 구역의 매장을 `N곳` 한 덩이로 표시한다 */
  function renderClusters(list) {
    var level = st.map.getLevel();
    /* 줌이 낮을수록 넓은 칸으로 묶되, 20km(level 10)에서는 칸을 줄여
       반경 전역이 지역별 여러 묶음으로 나뉘어 보이게 한다 */
    var cell = level >= 11 ? 85 : level >= 10 ? 58 : 40;
    var groups = groupStores(list, cell);
    var arranged = mergeNearby(Object.keys(groups).map(function (k) { return groups[k]; }), 42, 20);
    arranged.forEach(function (g) { drawClusterBadge(g, 3); });
  }

  /* 5km 보기(브랜드 칩 모드): 칩이 겹치는 자리는 숫자만 담은 작은 원,
     외딴 매장은 브랜드 칩·점 그대로 */
  function renderChipGroups(list) {
    var groups = groupStores(list, CHIP_CELL);
    Object.keys(groups).forEach(function (k) {
      var g = groups[k];
      if (g.n === 1) drawPill(g.items[0]);
      else drawClusterBadge(g, 2, true);
    });
  }

  /* 매장 하나 = 말풍선(알약) 또는 저줌에서는 브랜드 칩·점 */
  function drawPill(s) {
    var stocked = stockedProducts(s);
    /* 조회 전에는 이름만 적으므로 읽기 이름도 이름 그대로. 재고 수치가 있으면
       마지막 확인 시각을 title·aria 에 함께 넣는다(상대 "3분 전" + 정확한 시각). */
    var obsLabel = "";
    if (!st.preQuery && (s.relay || s.emart)) {
      var f = storeFreshness(s);
      if (f && f.abs) obsLabel = " · 조회 " + f.abs + (f.rel ? " (" + f.rel + ")" : "");
    }
    var label = st.preQuery ? s.name : s.name + " · " + (isPolicyBrand(s.brand) ? POLICY_NOTICE : placeLabel(s)) +
      (stocked.length
        ? " · " + stocked.map(function (p) { return p.short + " " + p.stateLabel; }).join(", ")
        : "") + obsLabel;
    var node = pillNode(s, label);
    var ov = addOverlay(node, s.lat, s.lng, {
      xAnchor: 0.5,
      yAnchor: 1,
      zIndex: s.status === "in" ? 300 : 100,
      clickable: true
    });
    st.markers[s.id] = { ov: ov, node: node };
    if (st.selectedId === s.id) {
      node.classList.add("is-selected");
      try { ov.setZIndex(900); } catch (e) {}
    }
  }

  function renderMarkers() {
    applyZoomMode();
    if (st.ready) clearOverlays();
    var cap = st.radius >= 20000 ? MAX_MARKERS_20 : st.radius >= 5000 ? MAX_MARKERS_5 : MAX_MARKERS;
    var list = st.all.filter(match);
    /* v4.91 — 조회 전 판별: 지금 목록에 라이브 재고(중계·이마트·롯데)가 하나도 없으면
       아직 재고를 조회하지 않은 상태다. 이때는 「재고 있는 매장만 보기」를 걸지 않고
       주변 매장을 이름만으로 그려 지도가 텅 비지 않게 한다(사용자 확정). */
    st.preQuery = !(st.all || []).some(function (s) {
      return !!(s.relay || s.emart || s.lotte || (s.toys && s.toys.lotte));
    });
    /* 「재고 있는 매장만 보기」는 상한(cap) 적용 전에 건다. 450곳 상한이 재고 없는
       매장으로 차서 1km 밖 재고 있는 매장이 밀리는 일이 없고, 감춘 수는 반경 안 전체로 센다.
       켜면 없음·미조회·세븐일레븐 위치 안내·오프라인 판매처·이마트 품절이 모두 빠지고,
       실제 재고가 확인된(status "in") 매장만 남는다. */
    var stockHidden = 0;
    var stockHiddenCheck = 0;
    if (st.stockOnly && !st.preQuery) {
      list = list.filter(function (s) {
        if (s.status === "in") return true;
        stockHidden += 1;
        /* 조회 전 판별 — 아직 재고를 모르는 편의점이 몇 곳 감춰졌는지 */
        if (s.status === "check" && !isPolicyBrand(s.brand) && !isOfflineBrand(s.brand) && !s.emart) {
          stockHiddenCheck += 1;
        }
        return false;
      });
    }
    st.stockHidden = stockHidden;
    st.stockHiddenCheck = stockHiddenCheck;
    /* v4.92 — 「수량 비공개 숨기기」. 상한(cap) 전에 걸어 비공개만 있는 매장이 자리를 차지하지 않게 한다.
       상단 브랜드 요약·진행률은 st.all 로 세므로 이 필터와 무관하게 전체 모수를 유지한다. */
    var hiddenUndisclosed = 0;
    if (st.hideUndisclosed && !st.preQuery) {
      list = list.filter(function (s) {
        if (!hiddenOnlyStore(s)) return true;
        hiddenUndisclosed += 1;
        return false;
      });
    }
    st.hiddenUndisclosed = hiddenUndisclosed;
    list = list.sort(function (a, b) {
      return a.distance - b.distance;
    });
    /* 가까운 순으로 상한 적용 (20km는 최대 100곳) */
    if (list.length > cap) list = list.slice(0, cap);
    /* 마커는 브랜드가 고르게 보이도록 브랜드 → 거리 순으로 그린다 */
    list.sort(function (a, b) {
      var d = brandOrder(a.brand) - brandOrder(b.brand);
      return d !== 0 ? d : a.distance - b.distance;
    });
    st.visible = list.map(function (s) { return s; });
    st.visible.sort(function (a, b) { return a.distance - b.distance; });

    /* 카카오맵을 그릴 수 없는 주소: 마커 대신 목록·집계만 그대로 산출한다 */
    if (!st.ready) {
      emit("pokemoa:visible", { stores: st.visible, stockOnly: st.stockOnly,
        hiddenStock: stockHidden, hiddenStockCheck: stockHiddenCheck,
        hiddenUndisclosed: hiddenUndisclosed, hideUndisclosed: st.hideUndisclosed, preQuery: st.preQuery });
      return;
    }

    if (st.cluster) {
      renderClusters(st.visible);
      if (st.selectedId) closeCard();
    } else if (st.compact) {
      renderChipGroups(st.visible);
      if (st.selectedId && !st.markers[st.selectedId]) closeCard();
    } else {
      st.visible.forEach(drawPill);
      if (st.selectedId && !st.markers[st.selectedId]) closeCard();
    }
    emit("pokemoa:visible", { stores: st.visible, stockOnly: st.stockOnly,
      hiddenStock: stockHidden, hiddenStockCheck: stockHiddenCheck,
      hiddenUndisclosed: hiddenUndisclosed, hideUndisclosed: st.hideUndisclosed, preQuery: st.preQuery });
  }

  /* 롯데마트·토이저러스 도와센터 재고 한 줄 — 카드 상품이 있으면 수량, 없으면 그 사실.
     같은 건물에 토이저러스가 있으면 토이저러스 쪽 카드 상태를 먼저 본다(카드를 파는 곳이 더 알고 싶은 정보다). */
  function lotteTail(s) {
    var own = s.lotte || null;
    var toy = (s.toys && s.toys.lotte) || null;
    if (own && own.cardItems && own.cardItems.length) {
      return own.cardStock ? "카드 " + own.cardStock + "종 재고" : "카드 품절";
    }
    if (toy && toy.cardItems && toy.cardItems.length) {
      return "토이저러스 카드 " + toy.cardStock + "종" + (toy.cardStock ? " 재고" : " 품절");
    }
    if (own || toy) return "카드 상품 없음";
    return "";
  }

  function placeLabel(s) {
    if (s.emart) return s.emartLabel;
    if (s.brand === "vending") return "공식 설치 지점";
    if (s.brand === "cardshop") return "공인 카드샵";
    if (s.brand === "mart" && (s.lotte || (s.toys && s.toys.lotte))) {
      var base = (s.martChain === "토이저러스" ? "토이저러스" : "롯데마트") + " 실시간";
      var tail = lotteTail(s);
      if (tail) base += " · " + tail;
      if (s.toys) base += " · 토이저러스 함께";
      return base;
    }
    if (s.brand === "mart" || s.brand === "artbox") return "매장 확인 (방문·문의)";
    /* 세븐일레븐은 재고를 확인하지 않는다 — '미조회'가 아니라 위치 안내로 표기 */
    if (isPolicyBrand(s.brand)) return "위치 안내";
    if (s.relay) {
      if (s.relayPartial) return s.status === "in" ? "재고 있음 · 일부 미조회" : "일부 미조회";
      return statusLabel(s.status);
    }
    if (s.status === "none") return "미조회";
    return statusLabel(s.status);
  }

  function isOfflineBrand(b) { return OFFLINE_IDS.indexOf(b) >= 0; }

  /* 팜사이즈 원더 피규어(GS25 단독) 모드 — 지도에 GS25 만 그리므로 상태 문구도 GS25 기준으로 쓴다 */
  function figureOnlyMode() {
    return !!(document.body && document.body.classList && document.body.classList.contains("figure-mode"));
  }

  function match(s) {
    /* 피규어(GS25 단독) 모드에서는 이마트 카드·배지가 절대 나오지 않게 한다 */
    if (s.emart && figureOnlyMode()) return false;
    /* 이마트 실시간 재고 카드와 같은 자리의 대형마트 마커는 감춘다(중복 표시 방지) */
    if (s.hiddenByEmart) return false;
    /* v4.91 — 오프라인 숨김·재고 있는 매장만 보기는 renderMarkers 에서(감춘 수를 세며) 건다 */
    if (st.brand !== "all" && s.brand !== st.brand) return false;
    if (s.distance > st.radius) return false;
    if (st.product !== "all") {
      /* 그 상품을 취급했거나 입고·확인 중인 매장만 (한 번도 입고 안 된 '미입고'는 제외) */
      var hit = (s.products || []).some(function (p) {
        return p.id === st.product && p.state !== "none";
      });
      if (!hit) return false;
    }
    return true;
  }

  /* --------------------------------------------------------- 정보 카드 */
  function select(id, fromMap) {
    var s = findAnyStore(id);
    if (!s) return;
    st.selectedId = id;
    Object.keys(st.markers).forEach(function (k) {
      var m = st.markers[k];
      if (!m) return;
      m.node.classList.toggle("is-selected", k === id);
      try { m.ov.setZIndex(k === id ? 900 : (m.node.classList.contains("status-in") ? 300 : 100)); } catch (e) {}
    });
    renderCard(s);
    el.container.classList.add("is-card-open");
    emit("pokemoa:store-selected", { id: id });
    if (fromMap && window.innerWidth < 980) {
      /* 모바일: 카드가 지도 하단에 고정되므로 지도만 보이도록 스크롤 유지 */
      el.container.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }

  function closeCard() {
    st.selectedId = null;
    if (el.card) el.card.hidden = true;
    if (el.container) el.container.classList.remove("is-card-open");
    emit("pokemoa:store-cleared");
  }

  /* 매장 찾기 — 화면에 그린 매장이 먼저, 없으면 전체(st.all)에서 찾는다.
     「없음 숨김」으로 지도에서 빠진 매장도 목록 밖에서 특정해 부를 수 있어야
     카드(팝업)가 열린다(딥링크·외부 호출·재조회 직후). */
  function findAnyStore(id) {
    var i;
    for (i = 0; i < st.visible.length; i++) if (st.visible[i].id === id) return st.visible[i];
    for (i = 0; i < (st.all || []).length; i++) if (st.all[i].id === id) return st.all[i];
    return null;
  }

  function statusLabel(s) {
    return s === "in" ? "재고 있음" : s === "none" ? "없음" : "미조회";
  }

  /* 실제 재고가 있는 카드만 — 수량 0개(품절) 태그는 목록·팝업 어디에도 그리지 않는다.
     그래서 모든 카드가 0개인 매장은 태그 줄 없이 상태 배지만 남는다. */
  function stockedProducts(s) {
    var hideHidden = !!(typeof st !== "undefined" && st && st.hideUndisclosed);
    return (s.products || []).filter(function (p) {
      if (p.state === "undisclosed" || p.qtyHidden) return !hideHidden;  /* 수량 비공개 = 재고 있음(숨기기가 켜지면 뺀다) */
      var q = Number(p.qty);
      if (isFinite(q) && p.qty !== null) return q > 0;
      return p.state === "in" || p.state === "low";
    });
  }

  /* 취급·재고 카드 상품명 태그 (목록·팝업 공용) */
  function productTagsHtml(s, cls, withHead) {
    var list = stockedProducts(s);
    if (!list.length) return "";
    var head = withHead ? '<span class="p-head p-head-label">보유 카드</span>' : "";
    var tags = list.map(function (p) {
      return '<span class="p-tag is-' + p.state + '" title="' + p.name + " · " + p.stateLabel + '">' +
        p.short + ' <i>· ' + p.stateLabel + "</i></span>";
    }).join("");
    return '<div class="store-products ' + (cls || "") + '">' + head + tags + "</div>";
  }

  function offlineNote(s) {
    if (s.brand === "vending") {
      return "포켓몬코리아 <b>공식 자판기 안내</b>(2026-11-18 확인)에 올라온 설치 지점입니다. 공식 안내는 설치 장소만 알려 주고 재고는 보여 주지 않으므로, 원하는 팩은 현장 화면에서 확인하세요.";
    }
    if (s.brand === "cardshop") {
      return "포켓몬코리아 <b>공식 카드샵 목록</b>(2026-11-18 확인)의 공인 매장입니다. 정가 판매·재고·영업시간은 매장에 문의하세요.";
    }
    var label = s.brand === "artbox" ? "아트박스" : (s.martChain || "이마트·롯데마트·홈플러스·토이저러스");
    var toyNote = (s.toys && s.toys.name)
      ? " 같은 건물에 <b>" + escapeHtml(s.toys.name) + "</b>" + (s.toys.place ? " (" + escapeHtml(s.toys.place) + " 안)" : "") + "이 있습니다."
      : "";
    return "카카오맵 장소 검색으로 찾은 <b>" + label + (s.brand === "artbox" ? "" : " 매장") + "</b>입니다." + toyNote + " 완구코너 포켓몬 카드 정가 판매와 재고는 매장에 문의해 확인하세요.";
  }

  /* ------------------------------------------------ 이마트(대형마트) 카드 */
  /* 이마트 앱 점포 재고를 상품별로 그대로 보여 준다 — 수량 비공개·미취급도 숨기지 않는다. */
  function emartStockRows(s) {
    return (s.products || []).filter(function (p) {
      /* v4.92 — 「수량 비공개 숨기기」가 켜져 있으면 비공개 행은 그리지 않는다 */
      return !(st.hideUndisclosed && p.state === "undisclosed");
    }).map(function (p) {
      var cls = p.state === "in" ? "is-in"
        : p.state === "undisclosed" ? "is-undisclosed"
        : p.state === "soldout" ? "is-none" : "is-na";
      var sub = [p.kind || "", p.price ? "정가 " + Number(p.price).toLocaleString("ko-KR") + "원" : ""]
        .filter(Boolean).join(" · ");
      return '<li class="es-row ' + cls + '">' +
        '<span class="es-name">' + escapeHtml(p.short) +
          (sub ? '<i>' + escapeHtml(sub) + "</i>" : "") + "</span>" +
        '<span class="es-qty">' + escapeHtml(p.stateLabel) + "</span></li>";
    }).join("");
  }

  /* 팝업 제목도 브랜드가 두 번 찍히지 않게 표시 단계에서만 접두를 지운다
     (2026-12-13 뮤즈 1차 시안 5번 — 원본 s.name 은 그대로). */
  function displayNameOf(s) {
    var D0 = window.POKEMOA_DATA;
    var fn = D0 && D0.storeName;
    return fn ? fn(s.name, s.brand) : (s.name || "");
  }
  /* 이름이 브랜드뿐이면(예: 'GS25') 제목은 비우고 왼쪽 브랜드 칩만 남긴다. */
  function titleStrong(s) {
    var t = displayNameOf(s);
    return t ? "<strong>" + escapeHtml(t) + "</strong>" : "";
  }

  function renderEmartCard(s) {
    if (!el.card) return;
    var meta = D.brandMeta.emart || { label: "이마트", short: "이마트", color: "#9a6f0a", ink: "#ffffff" };
    var dist = s.distance < 1000 ? Math.round(s.distance) + "m" : (s.distance / 1000).toFixed(1) + "km";
    var subBits = [];
    /* 브랜드는 왼쪽 칩이 이미 보여 주므로 제목 옆 줄에 또 넣지 않는다(2026-12-13). */
    if (s.dong) subBits.push(s.dong);
    if (s.street) subBits.push(s.street);
    subBits.push(dist);
    var navLink = "https://map.naver.com/p/search/" + encodeURIComponent(s.name);
    var chips = ['<span class="chip chip-relay">이마트 앱 실시간</span>'];
    if (s.emartClosed) {
      chips.push('<span class="chip chip-closed">오늘 휴무</span>');
    } else if (s.emartOutside) {
      chips.push('<span class="chip chip-hours">영업시간 외</span>');
    }
    if (s.emartHours) chips.push('<span class="chip">' + escapeHtml(s.emartHours) + '</span>');
    var ef = storeFreshness(s);
    if (s.observed) {
      chips.push('<span class="chip' + (ef && ef.state !== "fresh" ? " chip-stale" : "") + '">조회 ' + escapeHtml(s.observed) +
        (ef && ef.rel ? " · " + escapeHtml(ef.rel) : "") + '</span>');
    }
    if (ef && ef.state !== "fresh") chips.push(freshnessChipHtml(s));
    if (s.phone) chips.push('<span class="chip">' + escapeHtml(s.phone) + '</span>');
    el.card.hidden = false;
    el.card.innerHTML =
      '<div class="pm-card-head">' +
      '<span class="pm-card-brand" style="background:' + meta.color + ';color:' + (meta.ink || "#2b2200") + '">' + meta.short + '</span>' +
      '<div class="pm-card-title">' + titleStrong(s) +
      '<span>' + escapeHtml(subBits.join(" · ")) + '</span></div>' +
      '<button type="button" class="pm-card-close" aria-label="닫기">×</button>' +
      '</div>' +
      '<div class="pm-card-meta">' +
      '<span class="status-badge ' + s.status + '">' + escapeHtml(placeLabel(s)) + '</span>' +
      chips.join("") +
      '</div>' +
      '<ul class="emart-stock">' + emartStockRows(s) + '</ul>' +
      '<p class="pm-card-note">이마트 앱이 보여 주는 <b>점포 전산 재고</b>를 같은 API로 직접 조회했습니다(조회 ' +
        escapeHtml(s.observed) + (ef && ef.rel ? " · " + escapeHtml(ef.rel) : "") +
        '). 이마트 앱도 수량을 약 10분 단위로 갱신하니 방문 전 앱·매장 전화로 한 번 더 확인하세요.' +
        (s.emartClosed ? ' 오늘은 <b>휴점일(' + escapeHtml(s.emartHoliday || "오늘") + ')</b>이라 매장에서 살 수 없습니다.' : "") +
        (s.emartOutside ? ' 지금은 영업시간(' + escapeHtml(s.emartHours || "매장 문의") + ')이 아닙니다.' : "") +
        '</p>' +
      '<a class="btn btn-sm btn-dark pm-card-link" target="_blank" rel="noopener" href="' + navLink + '">네이버 지도에서 보기</a>';
    el.card.querySelector(".pm-card-close").addEventListener("click", function (e) {
      e.stopPropagation();
      closeCard();
    });
  }

  function lotteStockRows(L) {
    return (L.cardItems || []).map(function (it) {
      var qty = Number(it.stock);
      var cls = qty > 0 ? "in" : "none";
      return '<li class="es-row ' + cls + '">' +
        '<span class="es-name">' + escapeHtml(it.name) +
          (it.priceText ? '<i>' + escapeHtml(it.priceText) + "</i>" : "") + "</span>" +
        '<span class="es-qty">' + (qty > 0 ? qty + "개" : "품절") + "</span></li>";
    }).join("");
  }

  function lotteBody(L, who) {
    var rows = lotteStockRows(L);
    if (rows) return '<ul class="emart-stock">' + rows + '</ul>';
    return '<p class="pm-card-note">' + who + ' 도와센터 상품 목록에는 <b>포켓몬 카드(TCG) 상품이 없습니다</b>. ' +
      (L.total ? '확인한 포켓몬 상품 ' + L.total + "종 중 재고 있음 " + L.stockCount + "종(완구·문구 등)" : "포켓몬 상품 자체가 조회되지 않았습니다") +
      '. 카드 입고 여부는 매장에 직접 문의해 주세요.</p>';
  }

  function lotteClock(at) {
    var d = at ? new Date(at) : null;
    return d ? String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0") : "";
  }

  /* 같은 건물 토이저러스 점고 — 롯데마트 카드 아래에 따로 붙인다 */
  function toyBlockHtml(s) {
    var T = s.toys;
    if (!T) return "";
    var head = '토이저러스' + (T.place ? ' · ' + escapeHtml(T.place) + ' 안' : '');
    if (!T.lotte) {
      return '<div class="pm-card-sub">' +
        '<h4>' + head + '</h4>' +
        '<p class="pm-card-note">같은 건물에 <b>' + escapeHtml(T.name) + '</b>' + (T.place ? ' (' + escapeHtml(T.place) + ' 안)' : '') +
          '이 있습니다. 점포 재고는 롯데마트 도와센터 조회가 연결되면 같은 자리에 표시됩니다.</p></div>';
    }
    var when = lotteClock(T.lotte.at);
    return '<div class="pm-card-sub">' +
      '<h4>' + head + '</h4>' +
      '<div class="pm-card-meta"><span class="chip chip-relay">토이저러스 도와센터 실시간</span>' +
        (when ? '<span class="chip">조회 ' + when + '</span>' : '') + '</div>' +
      lotteBody(T.lotte, '토이저러스') + '</div>';
  }

  function renderLotteCard(s) {
    if (!el.card) return;
    var meta = D.brandMeta.mart || { label: "롯데마트", short: "마트", color: "#1f6feb", ink: "#ffffff" };
    var L = s.lotte || null;
    var chain = (L && L.chain) || s.martChain || "롯데마트";
    var dist = s.distance < 1000 ? Math.round(s.distance) + "m" : (s.distance / 1000).toFixed(1) + "km";
    var subBits = [];
    if (s.dong) subBits.push(s.dong);
    if (s.street) subBits.push(s.street);
    subBits.push(dist);
    if (s.placeName && !s.toys) subBits.push(s.placeName + " 안");
    var navLink = "https://map.naver.com/p/search/" + encodeURIComponent(s.name);
    var whenLabel = lotteClock(L && L.at);
    var lotteAt = (L && L.at) || (s.toys && s.toys.lotte && s.toys.lotte.at) || 0;
    var lotteFresh = lotteAt ? freshnessOf(Number(lotteAt) || lotteAt) : null;
    var chips = [];
    if (L) {
      chips.push('<span class="chip chip-relay">' + (chain === "토이저러스" ? "토이저러스" : "롯데마트") + ' 도와센터 실시간</span>');
      if (whenLabel) {
        chips.push('<span class="chip' + (lotteFresh && lotteFresh.state !== "fresh" ? " chip-stale" : "") + '">조회 ' + whenLabel +
          (lotteFresh && lotteFresh.rel ? " · " + lotteFresh.rel : "") + '</span>');
      }
      if (lotteFresh && lotteFresh.state === "stale") chips.push('<span class="chip chip-stale">' + lotteFresh.badge + '</span>');
    }
    if (s.phone) chips.push('<span class="chip">' + escapeHtml(s.phone) + '</span>');

    var body = L ? lotteBody(L, "이 점포") : "";
    body += toyBlockHtml(s);

    el.card.hidden = false;
    el.card.innerHTML =
      '<div class="pm-card-head">' +
      '<span class="pm-card-brand" style="background:' + meta.color + ';color:' + (meta.ink || "#ffffff") + '">' + escapeHtml(s.toys && !L ? "토이저러스" : chain) + '</span>' +
      '<div class="pm-card-title">' + titleStrong(s) +
      '<span>' + escapeHtml(subBits.join(" · ")) + '</span></div>' +
      '<button type="button" class="pm-card-close" aria-label="닫기">×</button>' +
      '</div>' +
      '<div class="pm-card-meta">' +
      '<span class="status-badge check">' + escapeHtml(placeLabel(s)) + '</span>' +
      chips.join("") +
      '</div>' +
      body +
      '<p class="pm-card-note">롯데마트 모바일 도와센터(점포 전산)에서 <b>포켓몬</b>을 검색한 결과입니다(조회 ' + escapeHtml(whenLabel || lotteClock(s.toys && s.toys.lotte && s.toys.lotte.at)) + '). ' +
        '도와센터는 매장 판매 상황에 따라 실제와 다를 수 있다고 안내합니다. ' +
        (s.phone ? '방문 전 매장 전화(' + escapeHtml(s.phone) + ')로 한 번 더 확인하세요.' : '방문 전 매장에 한 번 더 확인하세요.') + '</p>' +
      '<a class="btn btn-sm btn-dark pm-card-link" target="_blank" rel="noopener" href="' + navLink + '">네이버 지도에서 보기</a>';
    el.card.querySelector(".pm-card-close").addEventListener("click", function (e) {
      e.stopPropagation();
      closeCard();
    });
  }

  function renderCard(s) {
    if (s && s.emart) { renderEmartCard(s); return; }
    if (s && (s.lotte || (s.toys && s.toys.lotte))) { renderLotteCard(s); return; }
    if (!el.card) return;
    var meta = D.brandMeta[s.brand] || { label: s.brand, color: "#1b2a4a", short: "?" };
    var dist = s.distance < 1000 ? Math.round(s.distance) + "m" : (s.distance / 1000).toFixed(1) + "km";
    var navLink = "https://map.naver.com/p/search/" + encodeURIComponent(s.name);
    /* 매장명이 브랜드명뿐이면 부제에서 브랜드를 한 번 더 쓰지 않는다.
       마트는 '대형마트' 대신 그 매장의 체인명을 적는다(이마트 포항점 → 이마트). */
    var cardBrand = (s.brand === "mart" && s.martChain) ? s.martChain : meta.short;
    var cardLabel = (s.brand === "mart" && s.martChain) ? s.martChain : meta.label;
    var subBits = [];
    /* 브랜드는 왼쪽 칩이 이미 보여 주므로 제목 옆 줄에 또 넣지 않는다(2026-12-13). */
    if (s.dong) subBits.push(s.dong);
    if (s.street) subBits.push(s.street);
    subBits.push(dist);
    var subLine = subBits.join(" · ");
    var cardFresh = storeFreshness(s);
    var cardAged = !!(cardFresh && cardFresh.state !== "fresh");
    el.card.hidden = false;
    el.card.innerHTML =
      '<div class="pm-card-head">' +
      '<span class="pm-card-brand" style="background:' + meta.color + ';color:' + (meta.ink || "#ffffff") + '">' + cardBrand + "</span>" +
      '<div class="pm-card-title">' + titleStrong(s) +
      "<span>" + subLine + "</span></div>" +
      '<button type="button" class="pm-card-close" aria-label="닫기">×</button>' +
      "</div>" +
      '<div class="pm-card-meta">' +
      '<span class="status-badge ' + (isPolicyBrand(s.brand) ? "policy" : s.status) + '">' + placeLabel(s) + "</span>" +
      (s.offline
        ? '<span class="chip chip-offline">재고 미확인</span>'
        : (isPolicyBrand(s.brand)
          ? '<span class="chip chip-policy">' + POLICY_NOTICE + "</span>"
          : (s.relay
            ? '<span class="chip chip-relay' + (cardAged ? " chip-stale" : "") + '">' + (cardAged ? "지연된 재고" : "실시간 재고") + '</span>' +
              (s.relayHidden && !st.hideUndisclosed ? '<span class="chip chip-undisclosed">수량 비공개 ' + s.relayHidden + '종</span>' : "") +
              (s.relayPartial ? '<span class="chip chip-check">일부 미조회</span>' : "")
            : '<span class="chip chip-check">수량 미확인</span>'))) +
      (s.observed
        ? '<span class="chip' + (cardAged ? " chip-stale" : "") + '">조회 ' + escapeHtml(s.observed) +
          (cardFresh && cardFresh.rel ? " · " + escapeHtml(cardFresh.rel) : "") + "</span>"
        : "") +
      (s.phone ? '<span class="chip">' + escapeHtml(s.phone) + "</span>" : "") +
      "</div>" +
      productTagsHtml(s, "pm-card-products", true) +
      (s.offline
        ? '<p class="pm-card-note">' + offlineNote(s) + "</p>"
        : (isPolicyBrand(s.brand)
          ? '<p class="pm-card-note">세븐일레븐은 앱에서만 재고를 확인할 수 있습니다. 매장 위치·상호는 카카오맵 장소 정보이고, <b>재고는 세븐일레븐 앱</b>에서 확인해 주세요.</p>'
          : (s.relay
            ? '<p class="pm-card-note">편의점 앱에서 <b>실시간으로 조회한 실제 재고</b>입니다(조회 ' + escapeHtml(s.observed) +
              (cardFresh && cardFresh.rel ? " · " + escapeHtml(cardFresh.rel) : "") + '). ' +
              (s.skuCount ? '카드 ' + s.skuCount + '종을 전부 물었습니다. ' : '') +
              (s.relayHidden && !st.hideUndisclosed ? '<b>수량 비공개</b>는 매장이 수량을 공개하지 않는 상품(예: 이마트24 30주년)이라 재고가 있다는 뜻이며, 9,999팩으로 세지 않습니다. ' : '') +
              (s.relayPartial ? '일부 상품은 조회하지 못해 <b>「일부 미조회」</b>로 표시했습니다 — 「없음」으로 단정하지 않습니다. ' : '') +
              (cardFresh && cardFresh.state === "stale"
                ? '<b>15분 넘게 새로 조회하지 못한 값(지연)</b>이라 그사이 팔렸을 수 있습니다. ‘실시간 다시 조회’를 눌러 갱신해 주세요. '
                : '') +
              '수량은 조회 시점 기준이므로 방문 전 매장 전화로 한 번 더 확인하세요.</p>'
            : '<p class="pm-card-note">매장 위치·상호는 카카오맵 장소 정보입니다. 이 매장은 <b>재고 수량을 확인하지 못해</b> 「미조회」로 표시합니다. 조회가 되면 실제 재고가 자동으로 채워지고, 그 전에는 방문 전 앱·매장 전화로 확인하세요.</p>'))) +
      '<a class="btn btn-sm btn-dark pm-card-link" target="_blank" rel="noopener" href="' + navLink + '">네이버 지도에서 보기</a>';
    el.card.querySelector(".pm-card-close").addEventListener("click", function (e) {
      e.stopPropagation();
      closeCard();
    });
  }

  /* ------------------------------------------------------- 상태 표기 */
  function loadingState() {
    var msg, phase, progress;
    if (st.loading.tiles) {
      phase = "tiles";
      msg = "카카오맵 지도를 불러오는 중...";
      progress = 34;
    } else if (st.loading.data) {
      phase = "data";
      msg = figureOnlyMode()
        ? "주변 GS25 매장을 찾는 중... (최대 매장 조회 중 · 최대 25~30초 걸릴 수 있어요)"
        : "주변 편의점 4사·오프라인 매장을 찾는 중... (최대 매장 조회 중 · 최대 25~30초 걸릴 수 있어요)";
      progress = 72;
    } else {
      phase = "done";
      msg = "불러오기 완료";
      progress = 100;
    }
    return {
      active: st.loading.tiles || st.loading.data,
      phase: phase,
      message: msg,
      progress: progress
    };
  }

  function pushLoading() {
    emit("pokemoa:loading", loadingState());
  }

  function badge() {
    if (st.geoBusy) {
      return { kind: "busy", text: "내 위치 확인 중 · 브라우저 위치 권한을 허용해 주세요", action: false };
    }
    if (st.sdkError) {
      return {
        kind: "snapshot",
        text: st.snapshotEmpty
          ? "지도를 불러오지 못했습니다. 이 지역은 미리 저장한 매장 목록도 없어 매장 정보를 보여 드리기 어렵습니다"
          : "지도를 불러오지 못해 미리 저장한 매장 목록으로 표시합니다",
        action: true
      };
    }
    /* 1시간 넘게 갱신이 없어 재고 수량을 감춘 상태 — 다른 어떤 문구보다 먼저 알린다 */
    if (st.relayOfflineAt && !(st.relay && st.relay.count)) {
      var offInfo = relayOfflineInfo();
      return {
        kind: "stale",
        text: "중계 끊김 · 마지막 확인 " +
          (offInfo ? (offInfo.rel === "방금" ? offInfo.abs : offInfo.rel + " (" + offInfo.abs + ")") : "이전") +
          " — 오래된 수량은 표시하지 않습니다 · 지금 재고는 ‘내 위치로 찾기’로 확인",
        action: true
      };
    }
    /* v4.93 — 첫 화면(조회 전): 미리 저장한 매장 위치만 그린 상태임을 적고, 조회는 버튼으로 */
    if (st.bootPreview) {
      return {
        kind: "snapshot",
        text: st.snapshotEmpty
          ? "매장 위치를 아직 불러오지 않았습니다 · ‘선택 지역 찾기’를 누르면 이 지역 매장·재고를 조회합니다"
          : "매장 위치만 표시 중 · ‘선택 지역 찾기’를 누르면 실시간 매장·재고를 조회합니다",
        action: false
      };
    }
    if (st.loading.data && !(st.relay && st.relay.count)) {
      return { kind: "busy", text: figureOnlyMode()
        ? "주변 GS25 매장을 찾는 중입니다 (최대 매장 조회 중 · 최대 25~30초 걸릴 수 있어요)"
        : "주변 편의점 4사·오프라인 매장을 찾는 중입니다 (최대 매장 조회 중 · 최대 25~30초 걸릴 수 있어요)", action: false };
    }
    /* 이마트 실시간 재고 — 편의점 조회(relay) 설정과 상관없이 이 점포 값은 늘 직접 조회한다 */
    var emartNote = (st.emart && st.emart.count && !figureOnlyMode())
      ? "이마트 " + st.emart.count + "곳" : "";
    /* 실시간 재고 조회로 실제 수량을 받았으면 그 사실을 먼저 알린다 */
    if (st.relay && st.relay.count) {
      var names = [];
      RELAY_ORDER.forEach(function (k) {
        var src = (st.relay.sources || {})[k];
        /* 세븐일레븐은 재고 조회 대상이 아니다 — 배지 이름에도 넣지 않는다 */
        if (src && src.ok && src.count && !isPolicyBrand(k)) names.push(RELAY_LABEL[k]);
      });
      var fr = relayFreshness() || { state: "fresh", rel: "", abs: "", badge: "" };
      var late = fr.state === "stale" || !st.relayLinkOk;
      var when = fr.rel ? fr.rel + (fr.abs ? " (" + fr.abs + ")" : "") : "";
      return {
        kind: late ? "stale" : "relay",
        text: "실시간 재고 · " + (names.length ? names.join("·") + " " : "") + st.relay.count +
          "곳 확인" + (emartNote ? " · " + emartNote : "") +
          (when ? " · " + when : "") +
          (!st.relayLinkOk ? " · 중계 연결 끊김" : (fr.state === "stale" ? " · 지연" : "")),
        action: late
      };
    }
    if (st.emart && st.emart.count && !figureOnlyMode()) {
      var ef = freshnessOf(st.emart.at);
      return {
        kind: ef.state === "fresh" ? "relay" : "stale",
        text: "이마트 실시간 점포 재고 " + st.emart.count + "곳 · " +
          (ef.rel ? ef.rel + " (" + ef.abs + ")" : "조회 시각 미상") +
          (ef.state === "stale" ? " · 지연" : (ef.state === "offline" ? " · 지연 — 다시 조회해 주세요" : "")),
        action: ef.state !== "fresh"
      };
    }
    if (st.source === "live") {
      var cap = st.radius >= 20000 ? MAX_MARKERS_20 : st.radius >= 5000 ? MAX_MARKERS_5 : MAX_MARKERS;
      var convN = 0, offN = 0, emartN = 0;
      (st.all || []).forEach(function (s) {
        if (s.distance > st.radius) return;
        if (s.emart) emartN += 1;
        else if (isOfflineBrand(s.brand)) offN += 1;
        else convN += 1;
      });
      if (figureOnlyMode()) {
        /* 피규어 모드에서는 GS25 만 그리므로 CU·세븐·이마트24·오프라인 곳수를 세지 않는다 */
        var gsN = 0;
        (st.all || []).forEach(function (s) {
          if (s.brand === "gs25" && s.distance <= st.radius) gsN += 1;
        });
        return { kind: "live", text: "매장 위치 · GS25 " + gsN + "곳 · 재고는 ‘재고 조회’ 후", action: false };
      }
      var txt = st.all.length > cap
        ? "매장 위치 · 카카오맵 주변 매장 " + st.all.length + "곳 중 가까운 " + cap + "곳 표시"
        : "매장 위치 · 편의점 4사 " + convN + "곳";
      if (offN) txt += " · 오프라인 " + offN + "곳";
      if (emartN) txt += " · 이마트 " + emartN + "곳";
      /* 재고를 아직 조회하지 않은 상태 — 「재고 0」이 아니라 다음에 무엇을 하면 되는지 적는다(v4.62) */
      txt += " · 재고는 ‘내 위치로 찾기’로 조회";
      return { kind: "live", text: txt, action: false };
    }
    var snapKm = Math.round(((D.osmSnapshot || {}).radius || 3000) / 1000);
    var wideNote = st.radius >= 20000 ? " · 넓은 반경은 실시간 조회에서만 표시" : "";
    /* 전국 시·군·구 확장 지역 — 스냅샷이 없어도 오류가 아니라 ‘표시할 스냅샷이 없음’으로 알린다 */
    if (st.snapshotEmpty) {
      return {
        kind: "snapshot",
        text: "실시간 재고 조회는 되지 않아 이 지역은 매장 위치만 표시합니다" + wideNote,
        action: true
      };
    }
    return {
      kind: "snapshot",
      text: (st.pendingLive
        ? "지도 검색이 늦어 미리 저장한 매장 목록(반경 " + snapKm + "km)으로 먼저 표시 (조금 더 기다리는 중 · " + st.snapshotLabel + ")"
        : "미리 저장한 매장 목록으로 표시 중 (반경 " + snapKm + "km · " + st.snapshotLabel + ")" + wideNote),
      action: true
    };
  }

  /* 브랜드별 현황 (반경·재고 필터를 반영한 집계) */
  function blankCount() { return { total: 0, in: 0, check: 0, none: 0 }; }
  function brandCounts() {
    var out = { all: blankCount(), gs25: blankCount(), cu: blankCount(), seven: blankCount(), emart24: blankCount(),
      emart: blankCount(), mart: blankCount(), artbox: blankCount(), vending: blankCount(), cardshop: blankCount() };
    (st.all || []).forEach(function (s) {
      if (s.distance > st.radius) return;
      if (s.hiddenByEmart) return;
      /* v4.91 — 브랜드 현황 카드는 「재고 있는 매장만 보기」와 무관하게 반경 안 전체를 센다.
         (토글은 지도·목록의 보기만 바꾸고, 현황은 왜 비었는지 알려 주는 숫자라서) */
      /* 이마트는 자기 칸에만 세고 편의점 4사 '전체' 집계에는 넣지 않는다(재고 기준이 다르다) */
      if (s.emart) {
        if (figureOnlyMode()) return;
        var erow = out.emart;
        erow.total += 1;
        erow[s.status] += 1;
        return;
      }
      /* 오프라인 판매처는 자기 칩 카운트에만 넣고 편의점 '전체' 집계에는 넣지 않는다 */
      if (isOfflineBrand(s.brand)) {
        var orow = out[s.brand];
        if (!orow) return;
        orow.total += 1;
        orow[s.status] += 1;
        return;
      }
      var row = out[s.brand];
      if (!row) return;
      out.all.total += 1;
      out.all[s.status] += 1;
      row.total += 1;
      row[s.status] += 1;
    });
    return out;
  }

  function pushData() {
    st.snapshotLabel = fmtSnapshotDate((D.osmSnapshot && D.osmSnapshot.fetchedAt) || "");
    emit("pokemoa:data", {
      stores: st.visible,
      loading: st.loading.data || st.loading.tiles,
      source: st.source,
      badge: badge(),
      regionId: st.regionId,
      origin: st.origin,
      center: st.center,
      radius: st.radius,
      total: st.all.length,
      product: st.product,
      stockOnly: st.stockOnly,
      preQuery: !!st.preQuery,
      hiddenStock: st.stockHidden || 0,
      hiddenStockCheck: st.stockHiddenCheck || 0,
      hiddenUndisclosed: st.hiddenUndisclosed || 0,
      hideUndisclosed: !!st.hideUndisclosed,
      showOffline: !st.stockOnly,
      brand: st.brand,
      brandCounts: brandCounts(),
      lotte: st.lotte || null,
      allow20: allow20(),
      markerCap: st.radius >= 20000 ? MAX_MARKERS_20 : MAX_MARKERS,
      snapshotAt: (D.osmSnapshot || {}).fetchedAt || "",
      error: st.lastError,
      /* 재고 신선도 — 마지막 갱신 시각과 경과(『지연』·『중계 끊김』 판단 근거) */
      freshness: st.relayFresh || null,
      relayAt: st.relayAt || "",
      relayOfflineAt: st.relayOfflineAt || "",
      relayLinkOk: !!st.relayLinkOk
    });
  }

  /* --------------------------------------------------- 데이터 조회 */
  function snapshotList() {
    var snap = (D.osmSnapshot && D.osmSnapshot.items) || [];
    var c = st.center;
    if (st.origin === "region") {
      var exact = snap.filter(function (s) { return s.regionId === st.regionId; });
      if (exact.length) return exact;
      /* v4.95 (2026-12-13) — 스냅샷을 모은 55개 거점에 없는 지역은 지역 코드로 거르면 한 곳도
         남지 않는다. 기본 지역(서울 광화문)이 바로 그 경우라, 첫 화면이 「전체 0곳 · 주변 매장을
         찾는 중」으로 비어 보였다. 지역 코드가 비면 좌표 기준으로 가까운 스냅샷을 쓴다(스냅샷
         반경 → 25km 순). 저장된 값만 고르는 기준을 바꿀 뿐, 없는 매장을 만들지 않는다. */
      var snapR = (D.osmSnapshot && D.osmSnapshot.radius) || 3000;
      var near = snap.filter(function (s) { return meters(c, s) <= snapR; });
      if (near.length) return near;
      return snap.filter(function (s) { return meters(c, s) <= 25000; });
    }
    /* 내 위치·장소 검색 기준일 때는 25km 안에 있는 스냅샷만 후보로 둔다 */
    return snap.filter(function (s) { return meters(c, s) <= 25000; });
  }

  /* ------------------------------------------- 카카오 장소 검색 (Places) */
  function placesService() {
    var K = window.kakao.maps.services;
    return new K.Places();
  }

  /* 카카오 업종 코드 한 페이지 — 편의점 CS2 · 대형마트 MT1 · 키워드 보축용. 15건씩, 페이지를 넘기면 최대 45건 */
  function categoryPage(code, center, radius, page) {
    return new Promise(function (resolve) {
      var P = window.kakao.maps.services;
      placesService().categorySearch(code, function (data, status) {
        resolve({ ok: status === P.Status.OK, data: data || [] });
      }, {
        location: latlng(center.lat, center.lng),
        radius: Math.min(20000, Math.max(100, Math.round(radius))),
        sort: P.SortBy.DISTANCE,
        page: page || 1,
        size: 15
      });
    });
  }

  /* 브랜드별 키워드 검색 — 카테고리 조회 45건에 없는 브랜드를 보충한다 */
  function keywordPage(query, center, radius, page) {
    return new Promise(function (resolve) {
      var P = window.kakao.maps.services;
      placesService().keywordSearch(query, function (data, status) {
        resolve({ ok: status === P.Status.OK, data: data || [] });
      }, {
        location: latlng(center.lat, center.lng),
        radius: Math.min(20000, Math.max(100, Math.round(radius))),
        sort: P.SortBy.DISTANCE,
        page: page || 1,
        size: 15
      });
    });
  }

  function placeToRow(p) {
    var brand = classify({ name: p.place_name, category: p.category_name });
    if (!brand) return null;
    var lat = Number(p.y);
    var lng = Number(p.x);
    if (!isFinite(lat) || !isFinite(lng)) return null;
    return {
      id: p.id || (p.place_name + ":" + lat + ":" + lng),
      type: "kakao",
      name: p.place_name || "",
      brand: brand,
      shop: "convenience",
      lat: lat,
      lng: lng,
      street: p.road_address_name || p.address_name || "",
      phone: p.phone || "",
      placeUrl: p.place_url || ""
    };
  }

  /* 오프라인 판매처(마트·아트박스) 판별
     · 대형마트: 카카오 업종 코드 MT1(대형마트) 결과에서 체인명으로 시작하는 매장만
       (이마트24·이마트에브리데이·노브랜드·익스프레스·매장 안 문화센터/임점 매장은 제외)
     · 아트박스: 전용 업종 코드가 없어 키워드 검색 결과에서 이름으로 추린다 */
  function isMartPlace(p) {
    var n = String(p.place_name || "");
    if (/이마트\s*24|에브리데이|노브랜드|익스프레스/.test(n)) return false;
    if (!/대형마트/.test(String(p.category_name || ""))) return false;
    return /^(이마트|롯데마트|홈플러스|토이저러스)/.test(n);
  }

  function offlineRow(p, brand) {
    var lat = Number(p.y);
    var lng = Number(p.x);
    if (!isFinite(lat) || !isFinite(lng)) return null;
    return {
      id: p.id || p.place_name + ":" + lat + ":" + lng,
      type: "offline",
      name: p.place_name || "",
      brand: brand,
      shop: "offline",
      place: brand,
      martChain: brand === "mart" ? martChainOf(p.place_name) : "",
      lat: lat,
      lng: lng,
      street: p.road_address_name || p.address_name || "",
      phone: p.phone || "",
      placeUrl: p.place_url || ""
    };
  }

  function collectOffline(pages, brand, keep) {
    var out = [];
    var seen = {};
    pages.forEach(function (pg) {
      (pg.data || []).forEach(function (p) {
        if (!keep(p)) return;
        var row = offlineRow(p, brand);
        if (!row || seen[row.id]) return;
        seen[row.id] = 1;
        out.push(row);
      });
    });
    return out;
  }

  /* 마트·아트박스는 카카오 장소 검색으로 실시간 조회한다(편의점 4사와 같이) */
  function searchOffline(center, radius) {
    /* 대형마트: 업종 MT1을 편의점과 같은 격자로 나눠 조회 */
    var martReq = Promise.all(searchPlan(center, radius).map(function (pt) {
      return categoryPage("MT1", pt, pt.radius, pt.page);
    })).then(function (pages) {
      return collectOffline(pages, "mart", isMartPlace);
    }).catch(function () { return []; });

    /* 아트박스: 키워드 1페이지 + 이름 필터 */
    var artReq = keywordPage("아트박스", center, radius, 1).then(function (pg) {
      return collectOffline([pg], "artbox", function (p) {
        var n = String(p.place_name || "");
        if (!/아트박스|artbox/i.test(n)) return false;
        /* 본사·물류센터는 매장이 아니다 */
        return !/본사|물류|사무소/.test(n);
      });
    }).catch(function () { return []; });

    return Promise.all([martReq, artReq]).then(function (res) {
      var rows = res[0].concat(res[1]).filter(function (r) { return meters(center, r) <= radius + 1; });
      rows.sort(function (a, b) { return meters(center, a) - meters(center, b); });
      return rows.slice(0, OFFLINE_CAP);
    });
  }

  /* 공식 자료로 내장한 오프라인 지점 — 자판기(좌표 포함 178곳)와 공인 카드샵 16곳 */
  function builtinOffline(center, radius) {
    var rows = [];
    (D.vendingPoints || []).forEach(function (v) {
      var row = {
        id: "vending:" + v.n + ":" + v.la + ":" + v.ln,
        type: "vending",
        name: v.n,
        brand: "vending",
        shop: "offline",
        place: "vending",
        official: true,
        lat: v.la,
        lng: v.ln,
        street: v.a || "",
        placeUrl: "https://www.pokemonkorea.co.kr/card_vending_machine"
      };
      if (meters(center, row) <= radius + 1) rows.push(row);
    });
    var geo = st.cardShopGeo || {};
    (D.cardShops || []).forEach(function (s) {
      /* 좌표는 data.js 에 넣어 둔 고정값을 먼저 쓴다(카카오 검색이 실패해도 카드샵이 사라지지 않게).
         고정값이 없는 항목만 카카오 장소 검색 결과(geo)로 채운다. */
      var g = geo[s.id] || null;
      var lat = s.lat != null ? Number(s.lat) : (g ? Number(g.lat) : NaN);
      var lng = s.lng != null ? Number(s.lng) : (g ? Number(g.lng) : NaN);
      if (!isFinite(lat) || !isFinite(lng)) return;
      var row = {
        id: "cardshop:" + s.id,
        type: "cardshop",
        name: s.name,
        brand: "cardshop",
        shop: "offline",
        place: "cardshop",
        official: true,
        lat: lat,
        lng: lng,
        street: (g && g.street) || s.addr || "",
        phone: (g && g.phone) || "",
        placeUrl: s.url
      };
      if (meters(center, row) <= radius + 1) rows.push(row);
    });
    /* 토이저러스 전국 13곳 — 카카오 업종 검색(MT1 대형마트)에 잡히지 않아(업종이 완구점)
       지도에서 통째로 빠지던 매장이다. data.js 에 넣어 둔 확인 좌표로 항상 세우고,
       같은 건물 롯데마트가 함께 조회되면 mergeToys() 가 그 마커에 '토이저러스 함께' 로 붙인다. */
    (D.toysrusBranches || []).forEach(function (t) {
      var lat = Number(t.lat);
      var lng = Number(t.lng);
      if (!isFinite(lat) || !isFinite(lng)) return;
      var row = {
        id: "toysrus:" + t.code,
        type: "offline",
        name: t.name,
        brand: "mart",
        martChain: "토이저러스",
        shop: "offline",
        place: "mart",
        official: true,
        lat: lat,
        lng: lng,
        street: t.addr || "",
        toysrus: true,
        lotteCode: t.code || "",
        placeName: t.place || "",
        placeUrl: "https://company.lottemart.com/mobiledowa/"
      };
      if (meters(center, row) <= radius + 1) rows.push(row);
    });
    /* 가까운 순으로 자판기는 최대 40곳까지만 — 넓은 반경에서 마커가 넘치지 않게 */
    var vending = rows.filter(function (r) { return r.brand === "vending"; });
    var shops = rows.filter(function (r) { return r.brand !== "vending"; });
    vending.sort(function (a, b) { return meters(center, a) - meters(center, b); });
    return shops.concat(vending.slice(0, 40));
  }

  /* 좌표가 없는 공인 카드샵만 카카오 장소 검색으로 확인해 두는 함수(현재 16곳 모두 좌표 내장) */
  function resolveCardShops() {
    if (st.cardShopGeo) return Promise.resolve(st.cardShopGeo);
    var list = (D.cardShops || []).filter(function (s) { return s.lat == null || s.lng == null; });
    if (!list.length || !st.ready) return Promise.resolve({});
    var P = window.kakao.maps.services;
    var jobs = list.map(function (s) {
      return new Promise(function (resolve) {
        try {
          placesService().keywordSearch(s.q || s.name, function (data, status) {
            if (status !== P.Status.OK || !data || !data.length) { resolve(null); return; }
            var hit = data[0];
            var lat = Number(hit.y);
            var lng = Number(hit.x);
            if (!isFinite(lat) || !isFinite(lng)) { resolve(null); return; }
            resolve({ id: s.id, lat: lat, lng: lng, street: hit.road_address_name || hit.address_name || s.addr || "", phone: hit.phone || "" });
          }, { size: 3, sort: P.SortBy.ACCURACY });
        } catch (e) {
          resolve(null);
        }
      });
    });
    return Promise.all(jobs).then(function (res) {
      var geo = {};
      res.forEach(function (g) { if (g) geo[g.id] = g; });
      st.cardShopGeo = geo;
      return geo;
    });
  }

  function rowsFrom(pages) {
    var out = [];
    var seen = {};
    pages.forEach(function (pg) {
      (pg.data || []).forEach(function (p) {
        var row = placeToRow(p);
        if (!row || seen[row.id]) return;
        seen[row.id] = 1;
        out.push(row);
      });
    });
    return out;
  }

  /* 반경별 조회 계획 — {lat,lng,radius,page} 목록
     · 1km: 중심 1곳에서 3페이지(최대 45건) — 1km 안은 45건이면 대개 다 담긴다
     · 3km: 중심 3페이지 + 8방위 1.7km 지점(반경 1.7km·1p) = 11회
       → 카카오는 한 번에 45건·가까운 순이라, 중심 한 곳만 조회하면 1km 안이 45건으로
         가득 차 1~3km 외곽 매장이 통째로 빠진다(도심일수록 심함).
         1.7km 고리·반경 1.7km 8방위는 3km 원판을 빈틈없이 덮는다.
     · 5km: 중심(반경 3km·2p) + 동·서·남·북 2.8km 지점(반경 2.6km·2p)
     · 20km: 중심(반경 5km·2p) + 반경 5km 고리(8방위 · 4km · 1p) + 반경 13km 고리(8방위 · 7km · 1p)
       → 중심만 조회하면 45건 상한에 가까운 매장이 차서 외곽이 통째로 빠지므로,
         여러 지점에서 나눠 받아 합친 뒤 반경으로 다시 거른다. */
  function searchPlan(center, radius) {
    var pts = [];
    var p;
    if (radius >= 20000) {
      for (p = 1; p <= 2; p++) pts.push({ lat: center.lat, lng: center.lng, radius: 5000, page: p });
      pushRing(pts, center, 5000, 4000, 1, DIRS8);
      pushRing(pts, center, 13000, 7000, 1, DIRS8);
      return pts;
    }
    if (radius >= 5000) {
      for (p = 1; p <= 2; p++) pts.push({ lat: center.lat, lng: center.lng, radius: 3000, page: p });
      pushRing(pts, center, 2800, 2600, 2, DIRS4);
      return pts;
    }
    if (radius >= 3000) {
      for (p = 1; p <= 3; p++) pts.push({ lat: center.lat, lng: center.lng, radius: radius, page: p });
      pushRing(pts, center, 1700, 1700, 1, DIRS8);
      return pts;
    }
    for (p = 1; p <= 3; p++) pts.push({ lat: center.lat, lng: center.lng, radius: radius, page: p });
    return pts;
  }

  /* 격자 조회 → id 중복 제거 → 반경 필터 → 빠진 브랜드는 브랜드별 키워드 1페이지로 보충
     tick({resolved,total,found}) 은 장소 검색 한 페이지가 끝날 때마다 부른다 —
     화면의 편의점 4사 진행률(0~40%)이 이 실제 응답 수로 움직인다. */
  function searchNearby(center, radius, tick) {
    var plan = searchPlan(center, radius);
    var total = plan.length;
    var done = 0;
    var found = { gs25: 0, cu: 0, seven: 0, emart24: 0 };
    function step(pg) {
      done += 1;
      rowsFrom([pg]).forEach(function (r) {
        if (found[r.brand] != null) found[r.brand] += 1;
      });
      if (tick) tick({ resolved: done, total: total, found: found });
    }
    var reqs = plan.map(function (pt) {
      return categoryPage("CS2", pt, pt.radius, pt.page).then(function (pg) {
        step(pg);
        return pg;
      });
    });
    return Promise.all(reqs).then(function (pages) {
      var anyOk = pages.some(function (p) { return p.ok; });
      if (!anyOk) throw new Error("place-search-failed");
      var rows = rowsFrom(pages).filter(function (r) { return meters(center, r) <= radius + 1; });
      var missing = BRAND_ORDER_LIST.filter(function (b) {
        return !rows.some(function (r) { return r.brand === b; });
      });
      if (!missing.length) return rows;
      total += missing.length;
      var extra = missing.map(function (b) {
        return keywordPage(BRAND_QUERY[b], center, radius, 1).then(function (pg) {
          step(pg);
          return pg;
        });
      });
      return Promise.all(extra).then(function (pages2) {
        var more = rowsFrom(pages2).filter(function (r) {
          return missing.indexOf(r.brand) >= 0 && meters(center, r) <= radius + 1;
        });
        return rows.concat(more);
      });
    });
  }

  function load() {
    var seq = ++st.seq;
    st.loading.data = true;
    st.lastError = null;
    st.pendingLive = false;
    st.bootPreview = false;    /* v4.93 — 실제 조회를 시작했으니 '조회 전 첫 화면'을 끝낸다 */
    st.dragPending = null;     /* 드래그로 골라 둔 자리는 이 조회가 소비한다 */
    hideResearch();            /* v4.94 — 새 조회가 시작되면 플로팅 버튼은 숨긴다 */
    pushLoading();
    pushData();
    /* 진행률 패널용 — 첫 자동 조회인지 알려 주고, 조회 시작을 알린다 */
    var initial = !st.started;
    st.started = true;
    emit("pokemoa:search-start", {
      initial: initial,
      center: st.center,
      radius: st.radius,
      regionId: st.regionId,
      origin: st.origin
    });

    if (!st.ready) {
      /* 지도가 없으면(SDK 미등록 도메인·차단) 스냅샷으로 조용히 표시한다 */
      applySnapshot(seq, st.sdkError ? "kakao-sdk-unavailable" : "map-not-ready");
      return;
    }

    var center = st.center;
    var radius = st.radius;
    st.fetchedRadius = radius;
    st.fetchedBand = radiusBand(radius);

    /* 이마트 점포 재고 — 카카오 지도와 무관하게 브라우저가 직접 조회한다(스냅샷·지도 실패에도 동작).
       피규어(GS25 단독) 모드에서는 아예 부르지 않는다(v=125). */
    loadEmart(seq);

    var softTimer = setTimeout(function () {
      if (seq !== st.seq) return;
      if (st.source === "live") return;
      st.pendingLive = true;
      applySnapshot(seq, "timeout");
    }, SEARCH_TIMEOUT);

    /* 편의점 4사(카테고리+키워드 보축) · 오프라인 마트·아트박스 · 공인 카드샵 좌표를 함께 받아 합친다 */
    var convReq = searchNearby(center, radius, function (p) {
      if (seq !== st.seq) return;
      emit("pokemoa:search-progress", p);
    });
    var offReq = searchOffline(center, radius).catch(function () { return []; });
    var shopReq = resolveCardShops().catch(function () { return {}; });

    Promise.all([convReq, offReq, shopReq]).then(function (res) {
      clearTimeout(softTimer);
      if (seq !== st.seq) return;
      st.all = mergeToys(prepare(res[0].concat(res[1] || []), center, "live")
        .concat(prepare(builtinOffline(center, radius), center, "live")));
      st.source = "live";
      st.lastError = null;
      st.pendingLive = false;
      st.loading.data = false;
      finishLoad(seq, true);
      /* 롯데마트·토이저러스 재고는 마트 마커가 그려진 뒤에 붙인다(점포 이름을 마커와 짝지어야 한다) */
      loadLotte(seq);
    }).catch(function (err) {
      clearTimeout(softTimer);
      if (seq !== st.seq) return;
      if (st.source === "live") return;
      st.pendingLive = false;
      applySnapshot(seq, String((err && err.message) || err));
    });
  }

  /* ------------------------------------------------ 내장 좌표 스냅샷 지연 로딩 (v4.84)
     152KB 스냅샷은 첫 로딩에서 빼 두고(data-osm.js), 실시간 조회가 실패·지연돼
     스냅샷이 실제로 필요해지는 순간에 한 번만 받아 옵니다. 받는 동안에는
     「찾는 중」 로딩 상태를 그대로 두고, 도착하면 같은 조회(seq)로 다시 그립니다. */
  var SNAPSHOT_SRC = "assets/js/data-osm.js?v=2";   /* 스냅샷을 새로 수집하면 이 v 를 올립니다 */
  var snapshotLoading = false;
  var snapshotWaiters = [];
  function loadOsmSnapshot(cb) {
    if (window.POKEMOA_OSM_SNAPSHOT) {
      if (!D.osmSnapshot) D.osmSnapshot = window.POKEMOA_OSM_SNAPSHOT;
      cb(true);
      return;
    }
    snapshotWaiters.push(cb);
    if (snapshotLoading) return;
    snapshotLoading = true;
    var done = function (ok) {
      snapshotLoading = false;
      if (ok && window.POKEMOA_OSM_SNAPSHOT) D.osmSnapshot = window.POKEMOA_OSM_SNAPSHOT;
      var list = snapshotWaiters.slice();
      snapshotWaiters.length = 0;
      list.forEach(function (fn) { try { fn(!!ok && !!D.osmSnapshot); } catch (e) {} });
    };
    var s = document.createElement("script");
    s.async = true;
    s.src = SNAPSHOT_SRC;
    s.onload = function () { done(true); };
    s.onerror = function () { done(false); };
    document.head.appendChild(s);
  }

  function applySnapshot(seq, reason) {
    var center = st.center;
    /* 스냅샷 파일을 아직 안 받았으면 받고 나서 같은 조회로 다시 부른다 */
    if (!D.osmSnapshot) {
      loadOsmSnapshot(function (ok) {
        if (seq !== st.seq) return;
        if (!ok) {
          st.lastError = reason;
          st.loading.data = false;
          st.loading.tiles = false;
          st.snapshotEmpty = true;
          finishLoad(seq, false);
          return;
        }
        applySnapshot(seq, reason);
      });
      return;
    }
    var rows = snapshotList();
    /* 새로 추가한 시·군·구는 스냅샷이 없다 — 빈 배열이어도 그대로 두고(오류 아님) 안내만 바꾼다 */
    st.snapshotEmpty = rows.length === 0;
    st.all = mergeToys(prepare(rows, center, "snapshot")
      .concat(prepare(builtinOffline(center, st.radius), center, "snapshot")));
    st.source = "snapshot";
    st.lastError = reason;
    st.loading.data = false;
    st.loading.tiles = false;
    finishLoad(seq, false);
  }

  function finishLoad(seq, liveNow) {
    if (seq !== st.seq) return;
    renderMarkers();
    pushLoading();
    pushData();
    emit("pokemoa:loaded", {
      source: st.source,
      total: st.all.length,
      allow20: allow20(),
      markerCap: st.radius >= 20000 ? MAX_MARKERS_20 : st.radius >= 5000 ? MAX_MARKERS_5 : MAX_MARKERS,
      error: st.lastError,
      late: !!liveNow && st.badgeWasSnapshot
    });
    /* 지도 매장을 새로 그리면 이전 조회 결과가 사라지므로, 마지막 응답을 곧바로 다시 얹는다.
       (새 조회가 오면 그 값이 이 자리를 대신한다) */
    if (st.relayPayload) applyRelay(st.relayPayload);
    /* 이마트 재고도 같은 이유로 지도 매장을 새로 그린 뒤 다시 얹는다 */
    if (st.emartPayload) applyEmart(st.emartPayload);
    /* 롯데마트·토이저러스 재고도 마찬가지(점포 짝짓기는 저장된 행 id 로 다시 찾는다) */
    if (st.lottePayload) applyLotte(st.lottePayload);
    /* 진행률 패널용 — 매장 탐색 단계가 끝났고, 이제 재고 조회 단계로 넘어간다 */
    emit("pokemoa:search-done", {
      source: st.source,
      total: st.all.length,
      radius: st.radius,
      regionId: st.regionId,
      brandCounts: brandCounts(),
      error: st.lastError
    });
    st.badgeWasSnapshot = st.source === "snapshot";
  }

  /* ------------------------------------ 실시간 재고 조회(relay) 반영 */
  /* 조회 서버는 편의점 앱 재고를 대신 조회해 { stores: [{ brand, name, address,
     lat, lng, distanceM, status, items:[{name,qty,code}], updatedAt }] } 로 준다.
     이 값은 실제 재고이므로 같은 자리의 지도 매장이 있으면 그 매장 카드에 얹고,
     없으면 그 점포를 새로 그린다. 응답이 끊기면 「미조회」로 되돌린다. */
  var RELAY_ORDER = ["gs25", "emart24", "cu", "seven"];
  var RELAY_LABEL = { gs25: "GS25", emart24: "이마트24", cu: "CU", seven: "세븐일레븐" };

  function relayTimeLabel(iso) {
    var d = iso ? new Date(iso) : new Date();
    if (isNaN(d.getTime())) d = new Date();
    return String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0");
  }

  /* ------------------------------------ 재고 신선도 — 마지막 갱신 시각·경과

     왜 필요한가: 재고 수량은 조회한 그 순간의 값이다. 중계가 끊기거나 화면을 오래
     켜 두면 지난 값이 그대로 남는데, 시각 표시가 「15:04」처럼 시·분뿐이라 **어제 값도
     오늘 값처럼** 읽혔다. 그래서 ① 정확한 시각(오늘이 아니면 날짜를 붙인다) ② 경과
     시간("3분 전") ③ 오래된 값 경고를 한 곳에서 만든다.

     임계값의 근거(브리프의 15분·1시간 예시를 그대로 쓰지 않고 코드·실측에서 뽑음)
       · 중계 v2.7 은 같은 좌표 요청을 **5분** 동안 메모리 캐시로 그대로 돌려준다
         (relay/server.js `RELAY_CACHE_MS` 기본 300000 · 라이브 /health `cacheTtlSec":300`).
         그래서 방금 받은 응답도 값 자체는 최대 5분 전일 수 있다.
       · 편의점 앱 전산도 약 10분 단위로 갱신된다(assets/js/emart.js — 이마트 앱 약 10분).
       · 화면은 6분마다 한 번 새로 조회한다(app.js RELAY_AUTO_MS). 정상일 때 경과는
         0~6분이고, 캐시가 겹쳐도 11분을 넘지 않는다.
     따라서
       · 15분 미만 → 정상. "3분 전 (15:04)"
       · 15분 이상 → 「지연」. 갱신을 두 번 이상 놓친 상태 — 수량은 그대로 두되 배지로 알린다.
       · 60분 이상 → 「중계 끊김」. 한 시간 전 수량은 「지금 재고」로 오해되므로 수량을 감춘다.
     15분을 10분으로 줄이면 정상 갱신 구간(5분 캐시+6분 주기)과 겹쳐 늘 경고가 뜬다. */
  var FRESH_STALE_MS = 15 * 60 * 1000;
  var FRESH_OFFLINE_MS = 60 * 60 * 1000;

  /* 경과 시간을 짧게 — 방금 / 3분 전 / 1시간 12분 전 / 2일 전 */
  function agoLabel(ms) {
    var m = Math.floor((Number(ms) || 0) / 60000);
    if (m < 1) return "방금";
    if (m < 60) return m + "분 전";
    var h = Math.floor(m / 60);
    var r = m % 60;
    if (h < 24) return r ? h + "시간 " + r + "분 전" : h + "시간 전";
    return Math.floor(h / 24) + "일 전";
  }

  /* 정확한 시각 — 오늘이면 「15:04」, 어제면 「어제 21:40」, 그 전이면 「12-07 21:40」.
     날짜를 붙이지 않으면 어제 받은 값이 오늘 값처럼 읽힌다(마지막 응답을 다시 얹는 경우). */
  function clockStamp(when, nowMs) {
    var t = when instanceof Date ? when.getTime()
      : (typeof when === "number" ? when : new Date(String(when == null ? "" : when)).getTime());
    if (!isFinite(t)) return "";
    var d = new Date(t);
    var now = new Date(nowMs || Date.now());
    var hm = String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0");
    if (d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() && d.getDate() === now.getDate()) {
      return hm;
    }
    var y = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
    if (d.getFullYear() === y.getFullYear() && d.getMonth() === y.getMonth() && d.getDate() === y.getDate()) {
      return "어제 " + hm;
    }
    return String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0") + " " + hm;
  }

  /* 신선도 상태 — { state: fresh|stale|offline|unknown, ageMs, rel, abs, badge }
     when 은 ISO 문자열·Date·밀리초 모두 받는다(중계는 ISO, 이마트·롯데는 Date/ms). */
  function freshnessOf(when, nowMs) {
    var t = when instanceof Date ? when.getTime()
      : (typeof when === "number" ? when : new Date(String(when == null ? "" : when)).getTime());
    var now = nowMs || Date.now();
    if (!isFinite(t)) return { state: "unknown", ageMs: null, rel: "", abs: "", badge: "" };
    var age = Math.max(0, now - t);
    var state = age >= FRESH_OFFLINE_MS ? "offline" : (age >= FRESH_STALE_MS ? "stale" : "fresh");
    return {
      state: state,
      ageMs: age,
      rel: agoLabel(age),
      abs: clockStamp(t, now),
      badge: state === "offline" ? "중계 끊김" : (state === "stale" ? "지연" : "")
    };
  }

  /* 한 매장의 조회 시각 — 중계 응답(updatedAt)이 기준이고, 이마트·롯데는 자기 시각을 쓴다 */
  function storeFreshness(s, nowMs) {
    if (!s) return null;
    var f = null;
    if (s.relay) f = s.relayAt ? freshnessOf(s.relayAt, nowMs) : null;
    else if (s.emart) f = s.emartAtIso ? freshnessOf(s.emartAtIso, nowMs) : null;
    /* 이마트 값은 태블릿 중계가 아니라 브라우저가 이마트 API 를 직접 부른 값이다 —
       '중계 끊김'이라 적으면 사실과 다르므로, 오래되면 「지연」으로만 적고 경과를 보인다 */
    if (f && s.emart && f.state === "offline") {
      f = { state: "stale", ageMs: f.ageMs, rel: f.rel, abs: f.abs, badge: "지연" };
    }
    return f;
  }

  /* ------------------------------------ 카드가 아닌 액세서리·용품 거르기 */
  /* 편의점 조회(중계 /api/nearby)는 '포켓몬카드'로 검색한 상품을 그대로 실어 보내므로
     CU 의 「포켓몬)카드케이스」 같은 **카드 용품**도 카드 재고처럼 섞여 온다.
     2026-11-29 실측(서울 종로·강남 3km): 인사동메인점·역삼강남점이 「카드케이스 1개」만으로
     「재고 있음(보유 카드)」 매장이 되어 지도·목록에 카드 보유 매장으로 노출됐다.
     그래서 상품 이름으로 카드(팩·박스·스타터덱·스페셜 세트·틴…)가 아닌 용품을 걸러 낸다.

     경계 설계 — **카드를 빠뜨리는 쪽이 용품을 카드로 세는 쪽보다 나쁘다.**
       ① 액세서리 낱말(케이스·슬리브·바인더·매트·토큰…)이 있어도 **실제 카드 상품 낱말**
          (부스터·확장팩·스타터·하이클래스·스페셜 세트·미니틴…)이 함께 있으면 카드로 남긴다.
          예: `포켓몬카드 스타터덱` · `포켓몬카드 프리미엄 덱 세트` · `포켓몬카드 하이클래스 팩`
       ② 어느 쪽 낱말도 없는 이름(`포켓몬)닌자스피너카드` · `포켓몬카드)초전브레이커`)은
          그대로 카드로 둔다 — 모르는 이름은 건드리지 않는다.
       ③ `소드&실드` 시리즈처럼 실제 확장팩 이름에 들어가는 낱말(실드)은 액세서리 낱말로
          쓰지 않는다(`카드 실드 64매` 처럼 수량이 붙은 형태만 용품으로 본다).
       ④ `덱` 은 카드 상품 낱말로 쓰지 않는다(`덱케이스` 를 카드로 되살리지 않기 위해). */
  var CARD_PRODUCT_WORDS = /(부스터|확장팩|스타터|구축\s*덱|프리미엄\s*덱|하이클래스|스페셜\s*세트|미니\s*틴|컬렉션\s*박스|덱\s*세트|부스터\s*박스)/i;
  var CARD_ACCESSORY_WORDS = /(케이스|슬리브|프로텍터|보호\s*필름|바인더|파일|플레이\s*매트|매트|토큰|주사위|다이스|데미지\s*카운터|보관|앨범|스탠드|홀더|디바이더|카드\s*실드|실드\s*\d)/;

  function isCardAccessory(name) {
    var s = String(name == null ? "" : name);
    if (!s) return false;
    if (CARD_PRODUCT_WORDS.test(s)) return false;   /* 실제 카드 상품이면 용품 낱말이 섞여도 카드 */
    return CARD_ACCESSORY_WORDS.test(s);
  }

  /* v4.96 — 팩 · 박스 2단위 보정.
     태블릿이 중계 v2.6 을 돌리는 동안에도 라이브 웹이 바로 정확히 보여야 하므로,
     중계 응답의 unit(pack|box)을 바코드와 상품명으로 한 번 더 바로잡는다.
       · pack = 1팩 상품 — 하이클래스 1팩(메가드림EX·메가엘레이드EX·테라스탈페스타EX)은
         가격이 4,500원 이상이라 v2.6 이 box 로 보내므로 바코드로 pack 으로 되돌린다
       · box  = 상자형 상품 — 20~30팩 통박스(이름에 '박스')와 스타터 세트·구축 덱
         (나오하마스카나ex·이브이ex·조로아조로아크ex·스타트덱배틀컬렉션·포켓몬카드게임3000)
     바코드 표가 먼저고, 표에 없는 바코드는 중계 unit 을 따르되 이름에 상자형 낱말이
     있으면 box, 하이클래스 낱말이면 pack 으로 바로잡는다. */
  var UNIT_BY_CODE = {
    "8800286278689": "pack",   /* 포켓몬카드)메가드림EX — 하이클래스 1팩 */
    "8800286279273": "pack",   /* 포켓몬카드)메가엘레이드EX — 하이클래스 1팩 */
    "8809945338399": "pack",   /* 포켓몬카드)테라스탈페스타EX — 하이클래스 1팩 */
    "8800286279693": "box",    /* 포켓몬카드)스톰에메랄다(박스) — 30팩 통박스 */
    "8800286279532": "box",    /* 포켓몬카드)어비스아이(박스) — 30팩 통박스 */
    "8800286279891": "box",    /* 포켓몬)나오하마스카나ex — 스타터 세트 */
    "8800286279877": "box",    /* 포켓몬)이브이ex — 스타터 세트 */
    "8800286279914": "box",    /* 포켓몬)조로아조로아크ex — 스타터 세트 */
    "8800286278801": "box",    /* 포켓몬카드)스타트덱배틀컬렉션 */
    "8809286671049": "box"     /* 포켓몬카드게임3000 */
  };
  var UNIT_BOX_NAME = /(박스|box|스타트|스타터|구축\s*덱|프리미엄\s*덱|덱\s*세트|게임\s*3000|나오하마스카나|이브이ex|조로아조로아크)/i;
  var UNIT_PACK_NAME = /(하이클래스|메가드림|메가엘레이드|테라스탈페스타)/i;

  function relayUnitOf(it) {
    var code = String((it && it.code) || "").replace(/[^0-9]/g, "");
    if (UNIT_BY_CODE[code]) return UNIT_BY_CODE[code];
    var given = it && it.unit === "box" ? "box" : "pack";
    var name = String((it && it.name) || "");
    if (UNIT_BOX_NAME.test(name)) return "box";
    if (UNIT_PACK_NAME.test(name)) return "pack";
    return given;
  }

  function relayProducts(items) {
    /* 카드 용품은 상품 목록에서 뺀다 — 남은 상품이 없으면 그 점포는 '카드 보유'가 아니다.
       중계 v2.6 은 상품마다 unit(pack|box) · state(in|undisclosed|out|unknown) · qtyHidden 을 준다.
       v4.96 부터는 셋을 팩 · 박스 두 단위로만 읽고(relayUnitOf 로 바코드·이름 보정),
       상품 태그에 '· N팩 / · N박스'로 적는다.
       undisclosed = 이마트24 BIZQTY 9999 — 수량이 아니라 '재고 있음(수량 비공개)' 표식이므로
       절대 9,999개로 읽지 않는다. */
    return (items || []).filter(function (it) {
      return !isCardAccessory(it && it.name);
    }).map(function (it) {
      var hidden = !!(it && (it.qtyHidden || it.state === "undisclosed" || Number(it.qty) >= 9999));
      var qty = (it && it.qty !== null && it.qty !== undefined) ? Number(it.qty) : NaN;
      if (!isFinite(qty) || hidden) qty = null;
      var state = it && it.state ? it.state : (qty > 0 ? "in" : "soldout");
      if (hidden) state = "undisclosed";
      else if (state === "out") state = "soldout";
      else if (state === "unknown") state = "check";
      else if (state === "in" && !(qty > 0)) state = "soldout";
      var unit = relayUnitOf(it);
      var unitWord = unit === "box" ? "박스" : "팩";
      return {
        id: String(it.code || it.name || ""),
        name: String(it.name || it.code || ""),
        short: String(it.name || it.code || ""),
        unit: unit,
        qty: qty,
        qtyHidden: hidden,
        state: state,
        stateLabel: hidden ? "수량 비공개" : (qty > 0 ? qty + unitWord : state === "check" ? "미조회" : "0" + unitWord)
      };
    });
  }

  function toRelayStore(s) {
    var brand = RELAY_ORDER.indexOf(s.brand) >= 0 ? s.brand : null;
    if (!brand) return null;
    var lat = Number(s.lat);
    var lng = Number(s.lng);
    if (!isFinite(lat) || !isFinite(lng)) return null;
    var meta = D.brandMeta[brand] || { label: RELAY_LABEL[brand] || brand };
    var products = relayProducts(s.items);
    /* 낱팩과 박스는 섞지 않는다 — '재고 있음 · N팩'은 낱팩 합계이고, 박스는 따로 적는다. */
    var total = 0, boxTotal = 0, hiddenN = 0, unknownN = 0;
    products.forEach(function (p) {
      if (p.state === "undisclosed") { hiddenN += 1; return; }
      if (p.state === "check") { unknownN += 1; return; }
      if (!(Number(p.qty) > 0)) return;
      if (p.unit === "box") boxTotal += Number(p.qty);
      else total += Number(p.qty);
    });
    return {
      id: "relay-" + (s.id || brand + ":" + (s.name || "") + ":" + lat + ":" + lng),
      brand: brand,
      brandLabel: meta.label || brand,
      shop: "convenience",
      name: (s.name || "").trim() || (RELAY_LABEL[brand] || brand),
      lat: lat,
      lng: lng,
      street: s.address || "",
      distance: 0,
      /* 상태는 **거른 뒤 남은 카드 상품**으로 정한다(중계의 점포 상태를 그대로 쓰면
         용품만 있는 점포가 '재고 있음'으로 남는다). 비공개(9999)도 '재고 있음'이다.
         남은 카드 상품이 없고 일부를 못 물었으면 '일부 미조회'로 구분한다. */
      status: total > 0 || boxTotal > 0 || hiddenN > 0 ? "in" : (s.partial || unknownN ? "check" : "none"),
      /* 관측 시각 — 오늘이 아니면 날짜를 붙인다(어제 값이 오늘 값처럼 읽히지 않게) */
      observed: clockStamp(s.updatedAt),
      relayAt: s.updatedAt ? String(s.updatedAt) : "",
      unit: "개",
      note: "",
      products: products,
      relay: true,
      relayQty: total,
      relayBoxQty: boxTotal,
      relayHidden: hiddenN,
      relayUnknown: unknownN,
      relayPartial: !!(s.partial || unknownN),
      uncheckedSkus: Number(s.uncheckedSkus) || 0,
      skuCount: Number(s.skuCount) || 0,
      checked: s.checked !== false,
      source: "relay"
    };
  }

  /* 브랜드 이름 표기 흔들림(emart24 / 이마트24 / 7-ELEVEN …)을 하나로 맞춘다 */
  function normBrandKey(b) {
    var k = String(b || "").toLowerCase().replace(/[\s_-]/g, "");
    /* 'emart'(대형마트)는 'emart24'(편의점)와 다른 브랜드다 — 'emart' 를 편의점으로 묶으면
       대형마트 매장과 이마트24 매장이 같은 점포로 잘못 이어진다(v=125). */
    if (k === "emart24" || k === "이마트24") return "emart24";
    if (k === "seven" || k === "7eleven" || k === "7-eleven" || k === "세븐일레븐") return "seven";
    if (k === "gs25" || k === "지에스25") return "gs25";
    if (k === "cu") return "cu";
    return k;
  }

  /* 점포명 비교용 — 브랜드 접두어·공백·괄호·'점' 꼬리를 떼고 같으면 같은 매장으로 본다.
     ("이마트24 포항양덕공원점" ↔ "포항양덕공원점") */
  function normStoreName(name) {
    return String(name || "")
      .toLowerCase()
      .replace(/[\s\-_.,()\[\]{}·'"`]/g, "")
      .replace(/^(이마트24|emart24|세븐일레븐|7 ?eleven|seven ?eleven|gs25|지에스25|cu)/, "")
      .replace(/(지점|점)$/, "");
  }

  /* 카카오맵 매장과 조회 응답 점포를 잇는다.
     ① 80m 안의 같은 브랜드 ② 점포명이 같거나 한쪽이 다른 쪽을 포함(같은 반경 안)
     ③ 같은 브랜드 300m 안에서 가장 가까운 매장 — 앱 좌표와 지도 좌표가 조금 어긋나도 붙는다. */
  function findTwin(base, r) {
    var i, b, d;
    var rName = normStoreName(r.name);
    for (i = 0; i < base.length; i++) {
      b = base[i];
      if (b.relay || normBrandKey(b.brand) !== normBrandKey(r.brand)) continue;
      if (meters(b, r) < 80) return b;
    }
    if (rName && rName.length >= 2) {
      var nameHit = null, nameDist = Infinity;
      for (i = 0; i < base.length; i++) {
        b = base[i];
        if (b.relay || normBrandKey(b.brand) !== normBrandKey(r.brand)) continue;
        var bName = normStoreName(b.name);
        if (!bName || bName.length < 2) continue;
        if (bName === rName || bName.indexOf(rName) >= 0 || rName.indexOf(bName) >= 0) {
          d = meters(b, r);
          if (d < nameDist) { nameDist = d; nameHit = b; }
        }
      }
      if (nameHit && nameDist <= Math.max(2500, st.radius || 0)) return nameHit;
    }
    var near = null, nearDist = Infinity;
    for (i = 0; i < base.length; i++) {
      b = base[i];
      if (b.relay || normBrandKey(b.brand) !== normBrandKey(r.brand)) continue;
      d = meters(b, r);
      if (d <= 300 && d < nearDist) { nearDist = d; near = b; }
    }
    return near;
  }

  function applyRelay(payload) {
    if (!st.center) return 0;
    st.relayPayload = payload || null;
    var payloadAt = (payload && payload.generatedAt) || new Date().toISOString();
    var raw = ((payload && payload.stores) || []).map(function (row) {
      var r = toRelayStore(row);
      /* 점포에 updatedAt 이 없으면 응답 생성 시각을 쓴다 — 시각 없는 재고는 보여 주지 않는다 */
      if (r && !r.relayAt) r.relayAt = payloadAt;
      return r;
    }).filter(Boolean);
    /* 세븐일레븐은 세븐일레븐 정책상 재고를 안내하지 않는다 — 응답에 섞여 와도 위치만 쓰고 수량은 버린다 */
    raw = raw.filter(function (r) { return !isPolicyBrand(r.brand); });
    /* 같은 점포가 두 번 실려 오면 하나만 남긴다 */
    var seen = {};
    var list = [];
    raw.forEach(function (r) {
      var k = normBrandKey(r.brand) + ":" + normStoreName(r.name);
      if (seen[k]) return;
      seen[k] = 1;
      list.push(r);
    });
    /* 이전 조회 결과는 원래 상태로 되돌리고 새로 얹는다 */
    restoreRelayBase();
    var base = st.all;
    list.forEach(function (r) {
      r.distance = meters(st.center, r);
      var twin = findTwin(base, r);
      if (twin && !twin.relay) {
        /* 지도로 그려둔 같은 매장 — 원래 값을 저장해 두고 조회 값으로 잠시 바꿔 쓴다 */
        twin.relayBase = {
          name: twin.name, status: twin.status, observed: twin.observed,
          products: twin.products, street: twin.street, source: twin.source, relayQty: null
        };
        twin.name = r.name || twin.name;
        twin.status = r.status;
        twin.observed = r.observed;
        twin.relayAt = r.relayAt;
        twin.products = r.products;
        twin.relay = true;
        twin.relayQty = r.relayQty;
        twin.relayBoxQty = r.relayBoxQty;
        twin.relayHidden = r.relayHidden;
        twin.relayUnknown = r.relayUnknown;
        twin.relayPartial = r.relayPartial;
        twin.uncheckedSkus = r.uncheckedSkus;
        twin.skuCount = r.skuCount;
        twin.checked = r.checked;
        twin.source = "relay";
        if (r.street) twin.street = r.street;
      } else if (!twin) {
        r.distance = meters(st.center, r);
        base.push(r);
      }
    });
    st.relayAt = payloadAt;
    st.relayLinkOk = true;
    st.relayOfflineAt = "";
    st.relay = {
      ok: !!(payload && payload.ok),
      sources: (payload && payload.sources) || {},
      at: Date.now(),
      count: list.length
    };
    renderMarkers();
    pushData();
    /* 이미 오래된 응답을 다시 얹은 경우(지도 재조회 뒤 st.relayPayload 재사용) —
       받자마자 지연·중계 끊김 상태로 들어간다. */
    syncRelayFreshness();
    return list.length;
  }

  function restoreRelayBase() {
    if (!st.all) return;
    st.all = st.all.filter(function (s) {
      if (s.relay && s.relayBase) {
        s.name = s.relayBase.name;
        s.status = s.relayBase.status;
        s.observed = s.relayBase.observed;
        s.products = s.relayBase.products;
        s.street = s.relayBase.street;
        s.relay = false;
        delete s.relayAt;
        delete s.relayQty;
        delete s.relayBoxQty;
        delete s.relayHidden;
        delete s.relayUnknown;
        delete s.relayPartial;
        delete s.uncheckedSkus;
        delete s.skuCount;
        delete s.checked;
        s.source = s.relayBase.source || "live";
        delete s.relayBase;
        return true;
      }
      return !s.relay;   /* 조회로만 추가된 매장은 빼고 지도·스냅샷 매장만 남깁니다 */
    });
  }

  function clearRelay() {
    if (!st.relay) return;
    restoreRelayBase();
    st.relayPayload = null;
    st.relay = null;
    st.relayAt = "";
    st.relayFresh = null;
    if (st.selectedId && !st.all.some(function (s) { return s.id === st.selectedId; })) closeCard();
    renderMarkers();
    pushData();
  }

  /* ------------------------------ 신선도 상태 기계 (정상 → 지연 → 중계 끊김)
     · 지연(15분~1시간): 수량은 그대로. 말풍선·카드·목록에 경과 시간과 「지연」 배지.
     · 중계 끊김(1시간 이상, 또는 연결이 끊긴 채 15분 이상): 수량을 **감춘다**.
       한 시간 전 수량을 「지금 재고」로 오해해 헛걸음하는 쪽이 더 나쁘기 때문이다.
       매장 위치는 그대로 남기고 상태줄에 「중계 끊김 · 마지막 확인 …」을 적는다. */
  function relayFreshness(nowMs) {
    if (!st.relayAt) return null;
    var f = freshnessOf(st.relayAt, nowMs);
    /* 연결이 끊긴 채 지연 구간을 넘기면 값도 믿을 수 없다 — 바로 「중계 끊김」 */
    if (!st.relayLinkOk && f.state === "stale") {
      f.state = "offline";
      f.badge = "중계 끊김";
    }
    return f;
  }

  function setRelayOffline(atIso) {
    st.relayOfflineAt = atIso || "";
    st.relay = null;
    st.relayPayload = null;
    st.relayAt = "";
    st.relayFresh = { state: "offline", ageMs: null, rel: freshnessOf(atIso).rel, abs: clockStamp(atIso), badge: "중계 끊김" };
  }

  /* 상태줄 문구만 바뀌었을 때(경과 시간이 흐름) — 지도·목록 구조는 그대로 두고
     말풍선의 경과 문구만 새로 쓴다. 마커를 다시 그리지 않아 깜박임이 없다. */
  function repaintAges(nowMs) {
    if (!st.selectedId) return;
    var s = findAnyStore(st.selectedId);
    if (s) renderCard(s);
  }

  function tickRelayFreshness() {
    if (document.hidden) return;
    var f = relayFreshness();
    var prev = st.relayFresh;
    var changed = !!(f && prev && prev.state !== f.state);
    st.relayFresh = f;
    if (f && f.state === "offline" && st.relay) {
      /* 1시간 넘게 갱신이 없거나, 끊긴 채 지연 구간을 넘김 — 수량을 감춘다 */
      setRelayOffline(st.relayAt);
      restoreRelayBase();
      if (st.selectedId) {
        /* 열려 있는 카드도 다시 그린다 — 감춘 수량이 카드에 남아 있으면 안 된다 */
        var sel = findAnyStore(st.selectedId);
        if (sel) renderCard(sel); else closeCard();
      }
      renderMarkers();
      pushData();
      return;
    }
    /* 경과 문구·연결 상태가 그대로면 화면을 다시 그리지 않는다(30초 틱이 목록을 계속 다시 만들지 않게) */
    var stamp = (f ? f.state + "|" + f.rel : "none") + "|" + (st.relayLinkOk ? "ok" : "down");
    if (!changed && stamp === st.freshStamp) return;
    st.freshStamp = stamp;
    if (changed && (f.state === "stale" || (prev && prev.state === "stale" && f.state === "fresh"))) {
      /* 지연으로 들어가거나 지연에서 돌아오면 말풍선에 경과 표식을 붙이거나 뗀다 */
      renderMarkers();
    }
    repaintAges();
    emit("pokemoa:freshness", {
      freshness: f,
      offlineAt: st.relayOfflineAt || "",
      linkOk: !st.relayLinkOk,
      badge: badge()
    });
  }

  function syncRelayFreshness() {
    if (!st.freshTimer && typeof setInterval === "function") {
      st.freshTimer = setInterval(tickRelayFreshness, 30000);
    }
    tickRelayFreshness();
  }

  /* 중계 연결 실패·성공을 화면에 알린다(app.js 가 호출) — 수량은 지우지 않고
     "연결이 끊겼다"는 사실과 마지막 확인 시각을 함께 보여 준 뒤, 오래되면 tick 이 감춘다. */
  function setRelayLink(ok) {
    st.relayLinkOk = ok !== false;
    syncRelayFreshness();
  }

  function relayFreshnessNow() {
    return relayFreshness();
  }

  function relayOfflineInfo() {
    return st.relayOfflineAt ? { at: st.relayOfflineAt, rel: agoLabel(Date.now() - new Date(st.relayOfflineAt).getTime()), abs: clockStamp(st.relayOfflineAt) } : null;
  }

  /* ---------------------------------------- 이마트(대형마트) 실시간 재고 반영 */
  /* 이마트 점포 재고는 브라우저가 api-eapp.emart.com 을 직접 부른다(relay 불필요).
     응답 점포를 지도 매장 목록에 brand="emart" 로 얹고, 상품별 상태(재고 있음/품절/
     수량 비공개/취급 안 함)와 휴무·영업시간을 그대로 보존한다. */
  function applyEmart(payload) {
    clearEmart();
    if (!payload) return 0;
    st.emartPayload = payload;
    var list = (payload.stores || []).slice();
    list.forEach(function (s) {
      s.source = "emart";
      s.distance = st.center ? meters(st.center, s) : s.distance;
      st.all.push(s);
    });
    /* 카카오 장소 검색이 잡은 '대형마트' 마커가 같은 이마트 점포일 수 있다 — 같은 자리에
       마커를 두 개 그리면 목록·클러스터에 같은 이름이 두 번 나오므로, 이마트 실시간 재고
       카드가 있는 자리의 대형마트 마커는 감춘다(카카오 마커가 없는 점포는 그대로 표시). */
    (st.all || []).forEach(function (s) {
      if (s.emart || s.brand !== "mart") return;
      s.hiddenByEmart = list.some(function (e) { return meters(s, e) <= 250; });
    });
    st.emart = {
      ok: !!payload.ok,
      count: list.length,
      at: payload.at || new Date(),
      stat: payload.stat || null
    };
    renderMarkers();
    pushData();
    return list.length;
  }

  function clearEmart() {
    if (st.all && st.all.length) {
      st.all = st.all.filter(function (s) { return !s.emart; });
      st.all.forEach(function (s) { delete s.hiddenByEmart; });
    }
    st.emartPayload = null;
    st.emart = null;
  }

  /* 이마트 조회 시작 — 늦게 도착한 이전 응답은 seq 로 버린다 */
  function loadEmart(seq) {
    if (!window.PokeMoaEmart || !window.PokeMoaEmart.query || !st.center) return;
    if (figureOnlyMode()) { clearEmart(); return; }
    var my = ++st.emartSeq;
    var center = { lat: st.center.lat, lng: st.center.lng };
    var radius = st.radius;
    emit("pokemoa:emart-progress", { phase: "stores", done: 0, total: 1 });
    window.PokeMoaEmart.query(center, radius, {
      progress: function (p) {
        if (my !== st.emartSeq || seq !== st.seq || figureOnlyMode()) return;
        emit("pokemoa:emart-progress", p);
      }
    }).then(function (res) {
      if (my !== st.emartSeq || seq !== st.seq || figureOnlyMode()) return;
      applyEmart(res);
      emit("pokemoa:emart-done", res);
    }).catch(function (err) {
      if (my !== st.emartSeq || seq !== st.seq) return;
      applyEmart({ ok: false, stores: [], at: new Date(), error: String((err && err.message) || err) });
      emit("pokemoa:emart-done", { ok: false, stores: [], error: String((err && err.message) || err) });
    });
  }

  /* 모드 전환 등으로 다시 조회가 필요할 때(피규어 → 카드) 현재 중심·반경으로 재조회 */
  function refreshEmart() {
    if (!st.center) return;
    if (figureOnlyMode()) { clearEmart(); renderMarkers(); pushData(); return; }
    loadEmart(st.seq);
  }

  /* ------------------------------------ 롯데마트·토이저러스 실시간 재고 반영 */
  /* 도와센터 점포 이름과 지도의 마트 마커를 짝지어, 그 자리에 롯데마트 앱(도와센터)의
     상품명·가격·재고 수량/품절을 붙인다. 마커가 없는 점포(토이저러스 등)는 위치를 확인해
     새 행으로 그린다. 중계(태블릿 v2.3 · 복지모아)가 없으면 조용히 아무것도 하지 않는다. */
  function lotteRow(item) {
    var chain = item.chain || "롯데마트";
    return {
      id: "lotte-" + item.code,
      name: chain === "롯데마트" ? "롯데마트 " + item.name : item.name,
      brand: "mart",
      brandLabel: (D.brandMeta.mart || {}).label || "롯데마트",
      shop: "offline",
      place: "mart",
      offline: true,
      official: true,
      lat: item.lat,
      lng: item.lng,
      street: item.street || "",
      distance: item.distance,
      status: "check",
      observed: "",
      unit: "",
      note: "",
      products: [],
      phone: "",
      placeUrl: "https://company.lottemart.com/mobiledowa/",
      source: "lotte",
      martChain: chain
    };
  }

  /* 저장된 행 id 로 다시 찾아 붙인다 — 새 조회로 지도를 다시 그려도 같은 점포에 붙는다 */
  function findStoreRow(rowId, code) {
    var list = st.all || [];
    for (var i = 0; i < list.length; i++) {
      if (rowId && list[i].id === rowId) return list[i];
    }
    for (var j = 0; j < list.length; j++) {
      if (list[j].source === "lotte" && list[j].id === "lotte-" + code) return list[j];
    }
    return null;
  }

  /* data.js 좌표표로 세워 둔 토이저러스 행(같은 건물 롯데마트가 없는 곳) */
  function toyRowByCode(code, name) {
    var list = st.all || [];
    for (var i = 0; i < list.length; i++) {
      if (!list[i].toysrus) continue;
      if (code && list[i].lotteCode === String(code)) return list[i];
      if (name && list[i].name === name) return list[i];
    }
    return null;
  }

  function lotteData(s) {
    return {
      code: s.code,
      chain: s.chain || "롯데마트",
      total: s.total,
      stockCount: s.stockCount,
      cardItems: s.cardItems || [],
      cardStock: s.cardStock || 0,
      at: s.at || Date.now()
    };
  }

  /* 토이저러스 점포 — 같은 건물 롯데마트 마커가 있으면 그 카드에 두 점포 재고를 나란히 붙이고,
     없으면(아울렛·몰에 롯데마트가 없는 곳) 토이저러스 단독 매장으로 그린다. */
  function attachToy(s) {
    var host = null;
    if (s.hostRowId) {
      for (var i = 0; i < st.all.length; i++) if (st.all[i].id === s.hostRowId) { host = st.all[i]; break; }
    }
    if (!host) {
      host = nearestMartRow({ brand: "mart", lat: s.lat, lng: s.lng, placeName: s.place || "" }, st.all);
    }
    var info = {
      code: s.code,
      name: s.name,
      chain: "토이저러스",
      place: s.place || "",
      lat: s.lat,
      lng: s.lng,
      street: s.street || "",
      distance: s.distance
    };
    if (host) {
      host.toys = Object.assign({}, host.toys || {}, info, { lotte: lotteData(s) });
      /* 좌표표로 따로 세워 둔 토이저러스 행이 남아 있으면 지운다(같은 건물에 마커 둘 금지) */
      var twin = toyRowByCode(s.code, s.name);
      if (twin) st.all = st.all.filter(function (x) { return x !== twin; });
      return;
    }
    var own = toyRowByCode(s.code, s.name);
    if (!own) {
      own = lotteRow(s);
      own.distance = st.center ? meters(st.center, own) : s.distance;
      st.all.push(own);
    }
    own.martChain = "토이저러스";
    own.toysrus = true;
    if (s.place && !own.placeName) own.placeName = s.place;
    own.lotte = lotteData(s);
  }

  function applyLotte(payload, quiet) {
    /* 이전 조회 결과를 먼저 걷어 낸다(지도를 다시 그리지 않고 값만 정리).
       토이저러스는 좌표표로 세운 행이라 지우지 않고, 붙였던 재고만 걷어 낸다. */
    if (st.all && st.all.length) {
      st.all = st.all.filter(function (s) { return s.source !== "lotte"; });
      st.all.forEach(function (s) {
        if (s.lotte) delete s.lotte;
        if (s.toys && s.toys.lotte) delete s.toys.lotte;
      });
    }
    if (!payload) {
      st.lottePayload = null;
      st.lotte = null;
      if (!quiet) { renderMarkers(); pushData(); }
      return 0;
    }
    st.lottePayload = payload;
    var list = (payload.stores || []).slice();
    list.forEach(function (s) {
      if (s.chain === "토이저러스") { attachToy(s); return; }
      var row = findStoreRow(s.rowId, s.code);
      if (!row) {
        row = lotteRow(s);
        row.distance = st.center ? meters(st.center, row) : s.distance;
        st.all.push(row);
      }
      row.lotte = lotteData(s);
    });
    st.lotte = {
      ok: !!payload.ok,
      count: list.length,
      checked: payload.checked || 0,
      base: payload.base || "",
      reason: payload.reason || "",
      at: new Date()
    };
    if (!quiet) { renderMarkers(); pushData(); }
    return list.length;
  }

  function clearLotte(quiet) {
    if (st.all && st.all.length) {
      st.all = st.all.filter(function (s) { return s.source !== "lotte"; });
      st.all.forEach(function (s) { if (s.lotte) delete s.lotte; });
    }
    st.lottePayload = null;
    st.lotte = null;
    if (!quiet) { renderMarkers(); pushData(); }
  }

  function loadLotte(seq) {
    if (!window.PokeMoMoaLotte || !window.PokeMoMoaLotte.query || !st.center) return;
    if (figureOnlyMode()) { return; }
    var my = ++st.lotteSeq;
    var center = { lat: st.center.lat, lng: st.center.lng };
    var radius = st.radius;
    /* 반경 안 마트 마커(이마트 실시간 카드가 대표하는 자리는 제외) */
    var rows = (st.all || []).filter(function (s) {
      return s.brand === "mart" && !s.emart && !s.hiddenByEmart && isFinite(s.lat) && isFinite(s.lng) &&
        (s.distance == null || s.distance <= radius + 1);
    });
    emit("pokemoa:lotte-progress", { phase: "stores", done: 0, total: 1 });
    window.PokeMoMoaLotte.query({
      center: center,
      radius: radius,
      regionId: st.regionId,
      rows: rows,
      progress: function (p) {
        if (my !== st.lotteSeq || seq !== st.seq) return;
        emit("pokemoa:lotte-progress", p);
      }
    }).then(function (res) {
      if (my !== st.lotteSeq || seq !== st.seq) return;
      applyLotte(res);
      emit("pokemoa:lotte-done", res);
    }).catch(function (err) {
      if (my !== st.lotteSeq || seq !== st.seq) return;
      applyLotte({ ok: false, stores: [], reason: String((err && err.message) || err) });
    });
  }

  /* ---------------------------------------------------------- 공개 API */
  function setView(center, zoom) {
    if (!st.ready) return;
    programMove();
    st.map.setCenter(latlng(center.lat, center.lng));
    st.map.setLevel(levelForZoom(zoom || 15));
    if (st.ring) {
      st.ring.setPosition(latlng(center.lat, center.lng));
      st.ring.setRadius(st.radius);
    }
  }

  function allow20() { return st.allow20 !== false; }

  /* 반경 구간 — 구간마다 장소 검색 계획이 달라 그 구분이 바뀌면 다시 조회한다 */
  function radiusBand(r) {
    return r >= 20000 ? "20" : r > 3000 ? "5" : "3";
  }

  function fitRing() {
    if (!st.ready || !st.ring) return;
    programMove();
    try { st.map.setBounds(st.ring.getBounds()); } catch (e) {}
  }

  function setRadius(radius) {
    if (!(radius > 0)) radius = 3000;
    if (radius > 3000) radius = 3000;   /* 반경 버튼은 1km·3km 뿐 */
    var before = st.radius;
    st.radius = radius;
    if (st.ring) st.ring.setRadius(radius);
    /* 5km·20km는 반경 원 전체가 화면에 들어오도록 지도를 맞춘다 */
    if (radius >= 5000) {
      fitRing();
    } else if (before >= 5000 && st.ready && st.center) {
      /* 넓게 보던 지도에서 1km·3km로 좁힐 때는 기본 확대(줌 15)로 되돌린다 */
      setView(st.center, 15);
    }
    renderMarkers();
    pushData();
    /* v4.93 — 첫 화면(조회 전)에서는 반경만 바꿔 다시 그린다. 조회는 [선택 지역 찾기]에서 */
    if (st.bootPreview) return;
    /* 반경 구분(3·5·20km)이 바뀌었거나 조회 범위보다 넓어졌으면(스냅샷 포함)
       그 반경으로 다시 조회한다 — 격자 조회 방식이 달라 20km 결과를 5km에 그대로 쓰면
       실제 5km 매장보다 적게 보인다. */
    if (radius !== before && (radiusBand(radius) !== st.fetchedBand || radius > st.fetchedRadius)) {
      renderMarkers();
      load();
    }
  }

  function setBrand(brand) {
    st.brand = brand;
    renderMarkers();
    pushData();
  }

  function setProduct(id) {
    st.product = id || "all";
    renderMarkers();
    pushData();
  }

  /* 「재고 있는 매장만 보기」 — 켜면 실제 재고가 확인된 매장만, 끄면 없음·미조회·세븐일레븐
     위치 안내·오프라인 판매처까지 모두 그린다. 오프라인 칩 줄의 흐림도 이 값에 맞춘다. */
  function setStockOnly(on) {
    st.stockOnly = !!on;
    st.showOffline = !st.stockOnly;
    renderMarkers();
    pushData();
  }

  /* 「수량 비공개 숨기기」(v4.92) — 켜면 수량 비공개 카드와 비공개만 있는 매장을
     지도·목록에서 감춘다. 전체 모수 현황판(st.all 기준)은 그대로 둔다. */
  function setHideUndisclosed(on) {
    st.hideUndisclosed = !!on;
    renderMarkers();
    pushData();
  }

  function resetStateForNewCenter() {
    st.fetchedRadius = st.radius;
    st.fetchedBand = radiusBand(st.radius);
    st.source = "snapshot";
    st.all = [];
    st.visible = [];
    closeCard();
  }

  function setRegion(id, opts) {
    var r = region(id);
    st.regionId = r.id;
    st.origin = "region";
    st.allow20 = r.allow20 !== false;
    st.metro = !st.allow20;
    if (st.radius > 3000) st.radius = 3000;   /* 반경 버튼은 1km·3km 뿐(5·20km 제거) */
    st.center = { lat: r.lat, lng: r.lng };
    resetStateForNewCenter();
    if (st.ready) {
      st.loading.tiles = false;
      setView(st.center, st.radius >= 20000 ? (r.zoom || 12) : (r.zoom || 15));
      if (st.ring) st.ring.setRadius(st.radius);
      /* 20km 반경을 고른 상태에서 지역만 바꾸면 반경 전체가 보이도록 맞춘다 */
      if (st.radius >= 20000) fitRing();
    }
    /* v4.93 — opts.preview 면 조회하지 않고 미리 저장한 좌표만 그린다(첫 화면) */
    if (opts && opts.preview) { renderPreview(); return; }
    renderMarkers();
    load();
  }

  /* 동네·역 이름 검색 결과(카카오 장소 검색)로 임의 좌표를 볼 때.
     origin 을 넘기면 그 값으로 남긴다 — 마지막 검색 위치 복원(geo=내 위치, map=지도 중심)에도 쓴다. */
  function setPoint(point, origin, opts) {
    if (!point || !isFinite(point.lat) || !isFinite(point.lng)) return;
    st.origin = origin === "geo" || origin === "map" ? origin : "search";
    st.regionId = "";
    st.center = { lat: Number(point.lat), lng: Number(point.lng) };
    st.metro = metroRegions().some(function (r) {
      return meters(st.center, { lat: r.lat, lng: r.lng }) < METRO_RADIUS_M;
    });
    st.allow20 = !st.metro;
    if (st.radius > 3000) st.radius = 3000;   /* 반경 버튼은 1km·3km 뿐(5·20km 제거) */
    resetStateForNewCenter();
    if (st.ready) {
      st.loading.tiles = false;
      setView(st.center, st.radius >= 20000 ? 12 : 15);
      if (st.ring) st.ring.setRadius(st.radius);
      if (st.radius >= 20000) fitRing();
    }
    /* v4.93 — opts.preview 면 조회하지 않고 미리 저장한 좌표만 그린다(첫 화면) */
    if (opts && opts.preview) { renderPreview(); return; }
    renderMarkers();
    load();
  }

  /* ------------------------------------------------ 조회 전 첫 화면 (v4.93) */
  /* 첫 진입에서는 카카오 장소 검색도, 중계 재고 조회도, 이마트·롯데 조회도 하지 않는다.
     저장해 둔 위치로 지도만 옮기고, 미리 저장한 매장 좌표(data-osm 스냅샷)를 이름만 그려
     화면이 비지 않게 한다. 실제 조회는 [선택 지역 찾기]·[내 위치로 찾기]·반경처럼
     사용자가 직접 누를 때 load() 로 시작한다(사용자 요청: 2026-12-04). */
  function renderPreview() {
    var seq = ++st.seq;          /* 진행 중이던 조회 결과가 있으면 버린다 */
    st.started = true;           /* v4.93 — 이제 다음 load() 는 사용자가 시작한 조회다(진행률 패널 노출) */
    st.loading.tiles = false;
    st.loading.data = false;
    st.lastError = null;
    st.pendingLive = false;
    st.dragPending = null;
    st.bootPreview = true;
    st.fetchedRadius = st.radius;
    st.fetchedBand = radiusBand(st.radius);
    function draw(ok) {
      if (seq !== st.seq) return;
      var rows = ok ? snapshotList() : [];
      st.snapshotEmpty = rows.length === 0;
      st.all = mergeToys(prepare(rows, st.center, "snapshot")
        .concat(prepare(builtinOffline(st.center, st.radius), "snapshot")));
      st.source = "snapshot";
      renderMarkers();
      pushLoading();
      pushData();
      emit("pokemoa:preview", {
        regionId: st.regionId,
        origin: st.origin,
        center: st.center,
        radius: st.radius,
        total: st.all.length
      });
    }
    if (D.osmSnapshot) { draw(true); return; }
    /* 스냅샷(152KB)은 필요해질 때 한 번만 받아 온다 */
    loadOsmSnapshot(function (ok) { draw(ok); });
  }

  /* 동네·역 이름 → 좌표 (카카오 장소 검색). 결과는 callback(list)로 돌려준다. */
  function searchPlaces(query, cb) {
    if (!query || !window.kakao || !window.kakao.maps || !window.kakao.maps.services) {
      if (cb) cb([]);
      return;
    }
    var P = window.kakao.maps.services;
    try {
      placesService().keywordSearch(query, function (data, status) {
        if (!cb) return;
        if (status !== P.Status.OK || !data) { cb([]); return; }
        cb(data.slice(0, 6).map(function (p) {
          return {
            name: p.place_name,
            address: p.road_address_name || p.address_name || "",
            category: p.category_name || "",
            lat: Number(p.y),
            lng: Number(p.x)
          };
        }).filter(function (p) { return isFinite(p.lat) && isFinite(p.lng); }));
      }, { size: 6, sort: P.SortBy.ACCURACY });
    } catch (e) {
      if (cb) cb([]);
    }
  }

  function locate() {
    if (!navigator.geolocation) {
      emit("pokemoa:geo-error", { message: "이 브라우저는 위치 정보를 지원하지 않습니다. 지역을 선택해 주세요." });
      return;
    }
    hideResearch();   /* v4.94 — [내 위치로 찾기]가 새 조회를 시작하니 플로팅 버튼은 내린다 */
    st.geoBusy = true;
    pushData();
    emit("pokemoa:geo-start", {});
    navigator.geolocation.getCurrentPosition(function (pos) {
      st.geoBusy = false;
      st.origin = "geo";
      st.center = { lat: pos.coords.latitude, lng: pos.coords.longitude };
      st.metro = metroRegions().some(function (r) {
        return meters(st.center, { lat: r.lat, lng: r.lng }) < METRO_RADIUS_M;
      });
      st.allow20 = !st.metro;
      if (st.radius > 3000) st.radius = 3000;   /* 반경 버튼은 1km·3km 뿐(5·20km 제거) */
      st.fetchedRadius = st.radius;
      st.fetchedBand = radiusBand(st.radius);
      st.regionId = "";
      if (st.ready) {
        st.loading.tiles = false;
        setView(st.center, 15);
        if (st.meMarker) { try { st.meMarker.setMap(null); } catch (e) {} }
        var node = document.createElement("div");
        node.className = "pm-me";
        node.innerHTML = '<span class="pm-me-dot"></span><span class="pm-me-label">내 위치</span>';
        st.meMarker = new window.kakao.maps.CustomOverlay({
          position: latlng(st.center.lat, st.center.lng),
          content: node,
          xAnchor: 0.5,
          yAnchor: 0.5,
          zIndex: 950
        });
        st.meMarker.setMap(st.map);
      }
      emit("pokemoa:geo-done", { lat: st.center.lat, lng: st.center.lng });
      load();
    }, function (err) {
      st.geoBusy = false;
      var msg = "위치를 가져오지 못했습니다.";
      if (err && err.code === 1) msg = "브라우저 위치 권한이 차단되어 있습니다. 주소창의 위치 권한을 허용하거나 아래 지역을 선택해 주세요.";
      else if (err && err.code === 2) msg = "현재 위치를 확인할 수 없습니다. 잠시 후 다시 시도하거나 지역을 선택해 주세요.";
      else if (err && err.code === 3) msg = "위치 확인 시간이 초과되었습니다. 다시 시도하거나 지역을 선택해 주세요.";
      pushData();
      emit("pokemoa:geo-error", { message: msg });
    }, { enableHighAccuracy: true, timeout: 10000, maximumAge: 30000 });
  }

  function retry() {
    load();
  }

  function focusStore(id) {
    var s = findAnyStore(id);
    if (!s) return;
    if (st.ready) {
      programMove();
      st.map.setLevel(Math.min(st.map.getLevel(), 4));
      st.map.panTo(latlng(s.lat, s.lng));
    }
    select(id, false);
  }

  /* 지도를 못 쓰는 주소(미등록 도메인·차단)에서 지도 자리에 남기는 안내 */
  function sdkNoticeHtml() {
    return '<div class="pm-sdk-note" role="status">' +
      '<strong>지도를 불러오지 못했습니다</strong>' +
      '<p>지도 표시가 안 되는 주소에서는 매장 목록과 위치만 보여 드립니다. ' +
      '<a href="https://pokemoa.co.kr/" target="_blank" rel="noopener">pokemoa.co.kr</a>에서 열면 지도가 함께 나옵니다.</p>' +
      '</div>';
  }

  function showSdkNotice() {
    if (!el.container) return;
    var old = el.container.querySelector(".pm-sdk-note-wrap");
    if (old) old.parentNode.removeChild(old);
    var wrap = document.createElement("div");
    wrap.className = "pm-sdk-note-wrap";
    wrap.innerHTML = sdkNoticeHtml();
    el.container.appendChild(wrap);
  }

  /* 첫 조회를 어디서 시작할지 — 마지막 검색 위치(localStorage)·?region= 쿼리로 넘어온 값.
     { mode: "region", regionId, radius } 또는 { mode: "point", lat, lng, radius, origin }
     좌표·지역이 잘못됐으면 null 을 돌려주고 부르는 쪽이 기본값(서울 광화문)을 쓴다. */
  function applyStart(start) {
    if (!start || typeof start !== "object") return null;
    var radius = Number(start.radius);
    if (isFinite(radius) && radius >= 500 && radius <= 3000) st.radius = radius;
    if (start.mode === "point") {
      var plat = Number(start.lat), plng = Number(start.lng);
      if (!isFinite(plat) || !isFinite(plng) || plat < -90 || plat > 90 || plng < -180 || plng > 180) return null;
      var origin = start.origin === "geo" || start.origin === "map" ? start.origin : "search";
      /* 지도(SDK)는 아직 없으므로 중심·반경·도심 여부만 먼저 맞춰 두고,
         실제 지도 이동·조회는 SDK 가 준비된 뒤 setPoint 로 한다 */
      st.origin = origin;
      st.regionId = "";
      st.center = { lat: plat, lng: plng };
      st.metro = metroRegions().some(function (r) {
        return meters(st.center, { lat: r.lat, lng: r.lng }) < METRO_RADIUS_M;
      });
      st.allow20 = !st.metro;
      if (st.radius > 3000) st.radius = 3000;   /* 반경 버튼은 1km·3km 뿐(5·20km 제거) */
      return { mode: "point", lat: plat, lng: plng, origin: origin };
    }
    var r = findRegion(start.regionId);
    if (!r) return null;
    st.regionId = r.id;
    st.origin = "region";
    st.allow20 = r.allow20 !== false;
    st.metro = !st.allow20;
    if (st.radius > 3000) st.radius = 3000;   /* 반경 버튼은 1km·3km 뿐(5·20km 제거) */
    st.center = { lat: r.lat, lng: r.lng };
    return { mode: "region", regionId: r.id };
  }

  function init(opts) {
    el.container = opts.container;
    el.card = opts.card;
    var start = applyStart(opts.start);
    /* 첫 화면 — v4.93 부터는 조회하지 않는다. 저장 위치로 지도만 옮기고
       미리 저장한 매장 좌표를 이름만 그린다. 조회는 [선택 지역 찾기]에서 시작한다. */
    function firstSearch() {
      if (start && start.mode === "point") setPoint({ lat: start.lat, lng: start.lng }, start.origin, { preview: true });
      else setRegion(st.regionId, { preview: true });
    }

    ensureKakao(function (ok) {
      if (!ok) {
        st.sdkError = true;
        st.ready = false;
        st.loading.tiles = false;
        showSdkNotice();
        emit("pokemoa:loading", { active: false, phase: "error", message: "지도를 불러오지 못했습니다", progress: 0 });
        emit("pokemoa:sdk-error", {
          message: "지도를 불러오지 못해 미리 저장한 매장 목록으로 표시합니다."
        });
        firstSearch();
        return;
      }
      buildMap();
      firstSearch();
    });

    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && st.selectedId) closeCard();
    });

    return API;
  }

  var API = {
    init: init,
    setRegion: setRegion,
    setPoint: setPoint,
    searchPlaces: searchPlaces,
    setBrand: setBrand,
    setProduct: setProduct,
    setStockOnly: setStockOnly,
    setHideUndisclosed: setHideUndisclosed,
    setRadius: setRadius,
    locate: locate,
    retry: retry,
    focusStore: focusStore,
    closeCard: closeCard,
    getState: function () { return st; },
    getVisible: function () { return st.visible.slice(); },
    applyRelay: applyRelay,
    clearRelay: clearRelay,
    /* 재고 신선도 — app.js·figure.js 가 같은 기준(15분 지연·1시간 중계 끊김)을 쓰게 노출 */
    setRelayLink: setRelayLink,
    freshnessNow: relayFreshnessNow,
    syncFreshness: syncRelayFreshness,
    /* 카드 용품 판별기 — 진행률 패널·롯데마트 조회가 같은 규칙을 쓰도록 노출한다 */
    isCardAccessory: isCardAccessory,
    applyEmart: applyEmart,
    clearEmart: clearEmart,
    refreshEmart: refreshEmart,
    invalidate: function () { if (st.ready && st.map.relayout) { try { st.map.relayout(); } catch (e) {} } }
  };
  /* 카드 용품 규칙을 전역에도 둔다 — app.js(진행률 패널)·lottemart.js(롯데마트 조회)가 같은 규칙을
     쓰기 위해서다. lottemart.js 는 이 파일보다 먼저 로드되지만 조회는 화면이 뜬 뒤에 도므로,
     아래는 실행 시점에 window.PokeMoaCardNames 를 찾아 쓴다. */
  window.PokeMoaCardNames = { isAccessory: isCardAccessory };
  /* 신선도 도우미도 전역에 둔다 — app.js(목록 칩)·figure.js(패널 문구)가 같은 함수로
     "3분 전 (15:04)" 를 만든다. 기준값(FRESH_STALE_MS·FRESH_OFFLINE_MS)도 함께 넘긴다. */
  window.PokeMoaFreshness = {
    of: storeFreshness,
    at: freshnessOf,
    ago: agoLabel,
    clock: clockStamp,
    staleMs: FRESH_STALE_MS,
    offlineMs: FRESH_OFFLINE_MS
  };
  return API;
})();
