/* 포켓몬카드모아 — 하단 수동 광고 슬롯 (구글 애드센스 2026-12-14 · 카카오 애드핏 투트랙 대비 2026-12-21)
 *
 * 푸터 바로 위, 콘텐츠 하단의 <div class="ad-slot ad-slot-bottom" data-moa-ad="bottom"> 자리에
 * ads-config.js 의 설정을 읽어 광고를 그립니다. 한 자리에 한 광고망만 그립니다.
 *
 *   [구글 애드센스] enabled === true && client(ca-pub-…) && bottomSlot(숫자)
 *   [카카오 애드핏] adfit.enabled === true && adfit.unitId(DAN-…) && adfit.width/height
 *   둘 다 아님                   → 슬롯 div 를 DOM 에서 지웁니다(빈 박스·여백 0).
 *   애드센스가 켜져 있으면 애드센스, 아니면 애드핏 — 승인된 한쪽만 켜면 됩니다.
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

  /* 애드센스: 승인 전 기본값(enabled:false·슬롯 없음)과 잘못된 값이면 그리지 않습니다. */
  var adsenseValid = cfg.enabled === true && /^ca-pub-\d{10,}$/.test(client) && /^\d{4,}$/.test(unit);

  /* 카카오 애드핏: 기본값 OFF. unitId 는 AdFit 광고 단위 코드(DAN-…) 형식만 받습니다. */
  var adfit = cfg.adfit && typeof cfg.adfit === "object" ? cfg.adfit : {};
  var adfitUnit = String(adfit.unitId || "").trim();
  var adfitWidth = Number(adfit.width);
  var adfitHeight = Number(adfit.height);
  var adfitValid = adfit.enabled === true && /^DAN-[A-Za-z0-9]+$/.test(adfitUnit)
    && adfitWidth > 0 && adfitHeight > 0;

  if (!adsenseValid && !adfitValid) { drop(); return; }

  if (document.querySelector('meta[name="moa-ads"][content="off"]')) { drop(); return; }

  if (adsenseValid) {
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
    return;
  }

  /* 카카오 애드핏 — SDK 는 켜져 있을 때만 ba.min.js 를 한 번 받습니다. */
  nodes.forEach(function (node) {
    node.innerHTML = "";

    var ins = document.createElement("ins");
    ins.className = "kakao_ad_area";
    ins.style.display = "none";
    ins.style.width = "100%";
    ins.setAttribute("data-ad-unit", adfitUnit);
    ins.setAttribute("data-ad-width", String(adfitWidth));
    ins.setAttribute("data-ad-height", String(adfitHeight));
    /* 광고 없음(NO-AD) 응답이면 빈 자리를 남기지 않도록 슬롯을 비웁니다. */
    ins.setAttribute("data-ad-onfail", "moaAdfitNoAd");
    node.appendChild(ins);
    node.setAttribute("data-moa-ad-state", "live");
  });

  window.moaAdfitNoAd = function (ins) {
    if (!ins) return;
    var node = ins.parentNode;
    if (node) {
      node.innerHTML = "";
      node.setAttribute("data-moa-ad-state", "empty");
    }
  };

  if (!document.querySelector('script[src*="kas/static/ba.min.js"]')) {
    var ba = document.createElement("script");
    ba.async = true;
    ba.type = "text/javascript";
    ba.charset = "utf-8";
    ba.src = "https://t1.kakaocdn.net/kas/static/ba.min.js";
    document.body.appendChild(ba);
  }
})();
