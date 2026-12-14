/* 포켓몬카드모아 — 하단 애드센스 수동 광고 슬롯 (2026-12-14)
 *
 * 푸터 바로 위, 콘텐츠 하단의 <div class="ad-slot ad-slot-bottom" data-moa-ad="bottom"> 자리에
 * ads-config.js 의 설정을 읽어 광고를 그립니다.
 *
 *   enabled !== true            → 슬롯 div 를 DOM 에서 지웁니다(빈 박스·여백 0).
 *   bottomSlot 이 비어 있음      → 마찬가지로 지웁니다. 승인 뒤 슬롯 ID 를 채우기 전까지의 상태입니다.
 *   둘 다 채워짐                 → <ins class="adsbygoogle"> 를 넣고 push({}) 한 번.
 *
 * CSS 의 `.ad-slot-bottom:empty { display: none }` 은 스크립트가 돌지 못하는 환경(자바스크립트 차단 등)을
 * 위한 이중 안전장치입니다 — 스크립트가 없어도 빈 div 는 화면에 아무것도 그리지 않습니다.
 * 앱 WebView 처럼 서버가 <meta name="moa-ads" content="off"> 를 넣어 내려보내는 화면에서도 그리지 않습니다.
 */
(function () {
  "use strict";

  var nodes = Array.prototype.slice.call(document.querySelectorAll("[data-moa-ad]"));
  if (!nodes.length) return;

  function drop() {
    nodes.forEach(function (node) {
      node.setAttribute("data-moa-ad-state", "empty");
      node.innerHTML = "";
      if (node.parentNode) node.parentNode.removeChild(node);
    });
  }

  var cfg = window.POKEMOA_ADS || {};
  var client = String(cfg.client || "").trim();
  var unit = String(cfg.bottomSlot || "").trim().replace(/\s+/g, "");

  /* 승인 전 기본값(enabled:false·슬롯 없음)과 잘못된 값이면 아무것도 그리지 않습니다. */
  var valid = cfg.enabled === true && /^ca-pub-\d{10,}$/.test(client) && /^\d{4,}$/.test(unit);
  if (!valid) { drop(); return; }

  if (document.querySelector('meta[name="moa-ads"][content="off"]')) { drop(); return; }

  /* 애드센스 라이브러리는 각 페이지 <head> 가 이미 싣고 있습니다 — 없을 때만 한 번 더 넣습니다(중복 로드 방지). */
  if (!document.querySelector('script[src*="pagead2.googlesyndication.com/pagead/js/adsbygoogle.js"]')) {
    var lib = document.createElement("script");
    lib.async = true;
    lib.crossOrigin = "anonymous";
    lib.src = "https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=" + encodeURIComponent(client);
    document.head.appendChild(lib);
  }

  nodes.forEach(function (node) {
    node.innerHTML = "";

    var ins = document.createElement("ins");
    ins.className = "adsbygoogle";
    ins.style.display = "block";
    ins.style.width = "100%";
    ins.style.height = "100%";
    ins.setAttribute("data-ad-client", client);
    ins.setAttribute("data-ad-slot", unit);
    ins.setAttribute("data-ad-format", String(cfg.bottomFormat || "horizontal"));
    /* 컨테이너 폭에 맞춰 그리고, 화면 폭 전체로 넓어지지 않게 합니다(full-width-responsive=false).
     * 그래야 소식 글처럼 좌우 여백이 있는 본문 안에서도 광고가 본문 밖으로 넘치지 않습니다. */
    ins.setAttribute("data-full-width-responsive", "false");
    node.appendChild(ins);
    node.setAttribute("data-moa-ad-state", "live");

    try {
      (window.adsbygoogle = window.adsbygoogle || []).push({});
    } catch (err) {
      /* 광고 라이브러리가 막힌 환경(광고 차단 등)에서도 페이지 스크립트를 멈추지 않습니다. */
    }
  });
})();
